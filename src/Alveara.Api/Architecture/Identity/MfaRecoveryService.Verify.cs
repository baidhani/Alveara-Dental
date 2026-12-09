using System.Security.Cryptography;
using System.Text;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.Identity;

/// <summary>
/// ALV-N033 brief 4.4 and 5.4: the employee's verification, and the binding check shared by the recovery gate and the enrolment service.
/// Verification commits the binding, the stamp rotation, the revocation of every open session and the NEW session's AuditSessions row in ONE transaction; only then
/// does the controller sign the cookie (strict issuer, no fallback). Any failure inside that transaction answers 503 <c>mfa_recovery_unavailable</c>, logged with its
/// error class, and promises nothing about the code (the commit outcome may be unknown; D-10 recovery is an administrator reissue).
/// </summary>
public sealed partial class MfaRecoveryService
{
    public async Task<MfaRecoveryVerified> VerifyAsync(Guid userId, string code, CancellationToken ct = default)
    {
        var account = await db.UserAccounts.AsNoTracking().SingleOrDefaultAsync(u => u.Id == userId, ct) ?? throw new AccountNotFoundException(userId);
        if (!account.MfaRecoveryRequired) throw MfaRecoveryException.NotInRecovery();
        var now = Now;
        var current = await db.MfaRecoveryHandoffs.AsNoTracking()
            .SingleOrDefaultAsync(h => h.UserAccountId == userId && h.CompletedAtUtc == null && h.VoidedAtUtc == null, ct);
        if (current is null || current.VerifiedAtUtc is not null) throw MfaRecoveryException.NothingPending();   // Voided, Bound, Lapsed, Completed, or no record
        if (now >= current.ExpiresAtUtc)
        {
            AuditService.Record(db, AuditEventTypes.MfaRecoveryVerifyFailed, EntityType, userId, userId, $"MFA recovery verification failed: outcome=expired; handoff={current.Id}.");
            await db.SaveChangesAsync(ct);
            throw MfaRecoveryException.CodeExpired();
        }

        var hash = MfaRecoveryHandoffCode.Hash(code);
        if (!CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(hash), Encoding.ASCII.GetBytes(current.CodeHash)))
            await RecordWrongCodeAsync(userId, current.Id, now, ct);   // always throws

        return await CommitVerificationAsync(account, current.Id, hash, now, ct);
    }

    /// <summary>One UPDATE counts the failure and voids at the fifth, so concurrent wrong codes void exactly at five (5.4). Throws the matching refusal.</summary>
    private async Task RecordWrongCodeAsync(Guid userId, Guid handoffId, DateTimeOffset now, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        await LockAccountAsync(db, userId, ct);                                                                       // lock order: account, then handoff
        var max = MfaRecoveryHandoffCode.MaxFailedAttempts;
        var reason = MfaRecoveryVoidReason.Attempts.ToString();
        var counted = await db.Database.SqlQuery<int>($@"UPDATE [MfaRecoveryHandoffs]
SET [FailedAttempts] = [FailedAttempts] + 1,
    [VoidedAtUtc] = CASE WHEN [FailedAttempts] + 1 >= {max} THEN {now} ELSE NULL END,
    [VoidReason] = CASE WHEN [FailedAttempts] + 1 >= {max} THEN {reason} ELSE NULL END
OUTPUT inserted.[FailedAttempts] AS [Value]
WHERE [Id] = {handoffId} AND [VerifiedAtUtc] IS NULL AND [CompletedAtUtc] IS NULL AND [VoidedAtUtc] IS NULL AND [ExpiresAtUtc] > {now};").ToListAsync(ct);
        if (counted.Count == 0) { await transaction.RollbackAsync(ct); throw MfaRecoveryException.NothingPending(); }   // a concurrent verify, void or reissue won
        var attempts = counted[0];
        AuditService.Record(db, AuditEventTypes.MfaRecoveryVerifyFailed, EntityType, userId, userId, $"MFA recovery verification failed: outcome=wrong; handoff={handoffId}; attempt={attempts}.");
        if (attempts >= max)
            AuditService.Record(db, AuditEventTypes.MfaRecoveryHandoffVoided, EntityType, userId, null, $"MFA recovery code voided: reason=attempts; handoff={handoffId}.");
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        throw MfaRecoveryException.WrongCode();
    }

    private async Task<MfaRecoveryVerified> CommitVerificationAsync(UserAccount account, Guid handoffId, string hash, DateTimeOffset now, CancellationToken ct)
    {
        var sessionId = Guid.NewGuid();
        var issuedAtUtc = DateTimeOffset.UtcNow;
        var sessionExpiresAtUtc = SessionCookies.DeadlineFor(account, issuedAtUtc);
        var newStamp = Guid.NewGuid();
        if (BeforeVerifyTransaction is { } before) await before();   // test hook: a reissue lands here in the verify-versus-reissue race (both orders)
        try
        {
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            var locked = await LockAccountAsync(db, account.Id, ct);                                                  // lock order: account first
            if (locked is not { MfaRecoveryRequired: true }) { await transaction.RollbackAsync(ct); throw MfaRecoveryException.NotInRecovery(); }
            var consumed = await db.MfaRecoveryHandoffs
                .Where(h => h.Id == handoffId && h.CodeHash == hash && h.VerifiedAtUtc == null && h.CompletedAtUtc == null && h.VoidedAtUtc == null && h.ExpiresAtUtc > now)
                .ExecuteUpdateAsync(s => s.SetProperty(h => h.VerifiedAtUtc, now).SetProperty(h => h.BoundSessionId, sessionId)
                    .SetProperty(h => h.BindingExpiresAtUtc, now.Add(MfaRecoveryHandoffCode.BindingLifetime)), ct);
            if (consumed == 0) { await transaction.RollbackAsync(ct); throw MfaRecoveryException.NothingPending(); }   // one success under concurrency

            await db.UserAccounts.Where(u => u.Id == account.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.SecurityStamp, newStamp), ct);
            await AuditSessionStore.RevokeOpenAsync(db, account.Id, account.Id, now, ct);
            if (BeforeVerifySessionInsert is { } hook) await hook();
            db.AuditSessions.Add(new AuditSession { SessionId = sessionId, UserId = account.Id, IssuedAtUtc = issuedAtUtc, ExpiresAtUtc = sessionExpiresAtUtc });
            AuditService.Record(db, AuditEventTypes.MfaRecoveryVerified, EntityType, account.Id, account.Id, $"MFA recovery verified: handoff={handoffId}; session={sessionId}.", correlationId: sessionId);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
        catch (Exception ex) when (ex is DbUpdateException or SqlException or InvalidOperationException or TimeoutException or MfaRecoveryTestFaultException)
        {
            db.ChangeTracker.Clear();
            logger.LogError("mfa_recovery_verify_failed error_class={ErrorClass} user_id={UserId}", ex.GetType().Name, account.Id);
            throw MfaRecoveryException.ServiceUnavailable();
        }
        account.SecurityStamp = newStamp;   // the detached copy now carries the committed stamp, for the cookie
        return new MfaRecoveryVerified(account, sessionId, sessionExpiresAtUtc);
    }

    /// <summary>
    /// Brief 4.4 step 3: true when <paramref name="sessionId"/> is the live bound session of <paramref name="userId"/> - the current handoff is bound to it, the binding
    /// has not expired, and the session's AuditSessions row exists and is open. Shared by the recovery gate, enrolment start and confirm.
    /// </summary>
    public static async Task<bool> IsLiveBoundSessionAsync(AlveraDbContext db, Guid userId, Guid? sessionId, DateTimeOffset now, CancellationToken ct)
    {
        if (sessionId is not { } sid) return false;
        var realNow = DateTimeOffset.UtcNow;
        return await db.MfaRecoveryHandoffs.AsNoTracking().AnyAsync(h =>
            h.UserAccountId == userId && h.CompletedAtUtc == null && h.VoidedAtUtc == null
            && h.BoundSessionId == sid && h.BindingExpiresAtUtc > now
            && db.AuditSessions.Any(s => s.SessionId == sid && s.UserId == userId && s.EndedAtUtc == null && s.ExpiresAtUtc > realNow), ct);
    }

    /// <summary>
    /// Lock order for every recovery and enrolment write (review correction): the ACCOUNT row first, then the handoff, then session rows. Taking the account row
    /// first serializes every path of one user (reset, reissue, verify, wrong code, enrolment start and confirm) on that row, so they cannot interleave or deadlock.
    /// Reads the latest committed values under an update lock held to the end of the caller's transaction. Null when the account does not exist.
    /// </summary>
    public static async Task<AccountRecoveryLock?> LockAccountAsync(AlveraDbContext db, Guid userId, CancellationToken ct)
    {
        if (db.Database.CurrentTransaction is null) throw new InvalidOperationException("The account lock is taken inside the operation's transaction.");
        return await db.Database.SqlQuery<AccountRecoveryLock>(
            $"SELECT [SecurityStamp], [MfaRecoveryRequired] FROM [UserAccounts] WITH (UPDLOCK, ROWLOCK, READCOMMITTEDLOCK) WHERE [Id] = {userId}").SingleOrDefaultAsync(ct);
    }

    /// <summary>
    /// The binding enforced AT THE WRITE (review correction): inside the caller's transaction, after <see cref="LockAccountAsync"/>, locks the current handoff and the
    /// bound session's AuditSessions row (update locks, latest committed) and returns true only when the binding is live - bound to <paramref name="sessionId"/>, not
    /// expired, the session row open and in date. The locks are held to commit, so a reissue, a revocation or a sign-out cannot end the binding between this check
    /// and the caller's write.
    /// </summary>
    public static async Task<bool> ClaimLiveBindingAsync(AlveraDbContext db, Guid userId, Guid? sessionId, DateTimeOffset now, CancellationToken ct)
    {
        if (db.Database.CurrentTransaction is null) throw new InvalidOperationException("The binding is claimed inside the writing transaction.");
        if (sessionId is not { } sid) return false;
        var realNow = DateTimeOffset.UtcNow;
        var live = await db.Database.SqlQuery<int>($@"SELECT COUNT(*) AS [Value]
FROM [MfaRecoveryHandoffs] h WITH (UPDLOCK, ROWLOCK, READCOMMITTEDLOCK)
JOIN [AuditSessions] s WITH (UPDLOCK, ROWLOCK, READCOMMITTEDLOCK) ON s.[SessionId] = h.[BoundSessionId]
WHERE h.[UserAccountId] = {userId} AND h.[CompletedAtUtc] IS NULL AND h.[VoidedAtUtc] IS NULL AND h.[BoundSessionId] = {sid} AND h.[BindingExpiresAtUtc] > {now}
  AND s.[UserId] = {userId} AND s.[EndedAtUtc] IS NULL AND s.[ExpiresAtUtc] > {realNow}").SingleAsync(ct);
        return live == 1;
    }

    /// <summary>The derived state of one handoff row (brief 4.3).</summary>
    private async Task<MfaRecoveryHandoffState> DeriveStateAsync(MfaRecoveryHandoff h, DateTimeOffset now, CancellationToken ct)
    {
        if (h.CompletedAtUtc is not null) return MfaRecoveryHandoffState.Completed;
        if (h.VoidedAtUtc is not null) return MfaRecoveryHandoffState.Voided;
        if (h.VerifiedAtUtc is null) return now >= h.ExpiresAtUtc ? MfaRecoveryHandoffState.Expired : MfaRecoveryHandoffState.Issued;
        return await IsLiveBoundSessionAsync(db, h.UserAccountId, h.BoundSessionId, now, ct) ? MfaRecoveryHandoffState.Bound : MfaRecoveryHandoffState.Lapsed;
    }
}
