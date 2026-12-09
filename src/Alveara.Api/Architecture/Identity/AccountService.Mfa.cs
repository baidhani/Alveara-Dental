using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Auditing;

namespace Alveara.Api.Architecture.Identity;

/// <summary>
/// The MFA half of <see cref="AccountService"/>: step-up re-authentication and self-service enrolment (start, confirm). Split out of AccountService.cs unchanged by
/// ALV-N033 (the file was over the 500-line ceiling); ALV-N033 then adds the recovery binding to enrolment here.
/// </summary>
public partial class AccountService
{
    /// <summary>
    /// ALV-N004: step-up reauthentication for a sensitive administrative action (backup recovery key,
    /// verification, restore). The current password is checked through the SAME lockout boundary as an
    /// ordinary login and MFA step-up - a stolen session cookie cannot use this as an unthrottled
    /// password oracle - and a wrong password is audited as its own event.
    /// </summary>
    public async Task ReauthenticateAsync(Guid userAccountId, string? currentPassword, CancellationToken cancellationToken = default)
    {
        var account = await db.UserAccounts.AsNoTracking().SingleOrDefaultAsync(u => u.Id == userAccountId, cancellationToken)
            ?? throw new AccountNotFoundException(userAccountId);
        if (string.IsNullOrEmpty(currentPassword)) throw new InvalidCurrentPasswordException();

        if (await RearmAndCheckLockoutAsync(account.Id, cancellationToken) is { } lockedUntil)
            throw new AccountLockedOutException(lockedUntil);

        if (account.PasswordHash is null || !Pbkdf2PasswordHasher.Verify(currentPassword, account.PasswordHash))
        {
            await using var failTransaction = await db.Database.BeginTransactionAsync(cancellationToken);
            var justLockedOutUntil = await RecordFailedAuthenticationAttemptAsync(
                account.Id, account.Username, AuditEventTypes.SensitiveActionStepUpFailed, "sensitive action step-up reauthentication", cancellationToken);
            await db.SaveChangesAsync(cancellationToken);
            await failTransaction.CommitAsync(cancellationToken);
            if (justLockedOutUntil is { } newLockoutUntil) throw new AccountLockedOutException(newLockoutUntil);
            throw new InvalidCurrentPasswordException();
        }

        await db.UserAccounts
            .Where(u => u.Id == account.Id && (u.LockedOutUntilUtc == null || u.LockedOutUntilUtc <= DateTimeOffset.UtcNow))
            .ExecuteUpdateAsync(s => s.SetProperty(u => u.FailedLoginAttempts, 0).SetProperty(u => u.LockedOutUntilUtc, (DateTimeOffset?)null), cancellationToken);
    }

    /// <summary>
    /// ALV-N030-C01 (brief 18.5, owner Q5): the second step-up factor. Does nothing when the account has no MFA. Otherwise a current authenticator code is required
    /// (<see cref="MfaStepUpRequiredException"/> when missing); recovery codes are not accepted here. A wrong code is audited as <c>MfaStepUpFailed</c> and counts
    /// through the same lockout boundary as sign-in.
    /// </summary>
    public async Task ReauthenticateMfaAsync(Guid userAccountId, string? code, CancellationToken cancellationToken = default)
    {
        var account = await db.UserAccounts.AsNoTracking().SingleOrDefaultAsync(u => u.Id == userAccountId, cancellationToken)
            ?? throw new AccountNotFoundException(userAccountId);
        if (!account.MfaEnabled || account.MfaSecretProtected is null) return;
        if (string.IsNullOrWhiteSpace(code)) throw new MfaStepUpRequiredException();
        if (await RearmAndCheckLockoutAsync(account.Id, cancellationToken) is { } lockedUntil) throw new AccountLockedOutException(lockedUntil);
        var secret = Convert.FromBase64String(MfaSecretProtector.Unprotect(account.MfaSecretProtected));
        if (Totp.Verify(secret, code.Trim())) return;
        await using var failTransaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var justLockedOutUntil = await RecordFailedAuthenticationAttemptAsync(account.Id, account.Username, AuditEventTypes.MfaStepUpFailed, "MFA step-up reauthentication", cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await failTransaction.CommitAsync(cancellationToken);
        if (justLockedOutUntil is { } newLockoutUntil) throw new AccountLockedOutException(newLockoutUntil);
        throw new InvalidMfaCodeException();
    }

    /// <summary>
    /// R02 (review finding ALV-001-C01-R01-01): generates a new TOTP secret and recovery codes as
    /// a PENDING set only - the account's active factor (<see cref="UserAccount.MfaSecretProtected"/>,
    /// <see cref="UserAccount.MfaEnabled"/>) and existing (non-pending) recovery codes are left
    /// completely untouched until <see cref="ConfirmMfaEnrollmentAsync"/> verifies a code against
    /// the new secret. Starting (and abandoning) enrollment can therefore never disable an
    /// established factor. Replacing an already-active factor additionally requires the caller's
    /// current password as step-up reauthentication.
    /// ALV-N033 (brief 4.4 step 3, 4.5, 5.5): an account in MFA recovery may start enrolment only from its live bound session (<paramref name="sessionId"/>), else 409
    /// <c>mfa_recovery_verification_required</c>; and the pending write is conditional on the security stamp read here, so a concurrent reset or reissue (both rotate it)
    /// makes this start write nothing (409 <c>mfa_enrollment_state_changed</c>).
    /// </summary>
    public async Task<(string Base32Secret, IReadOnlyList<string> RecoveryCodes)> BeginMfaEnrollmentAsync(Guid userAccountId, string? currentPassword = null, CancellationToken cancellationToken = default,
        Guid? sessionId = null)
    {
        // AsNoTracking + ExecuteUpdateAsync throughout (matching ConfirmMfaEnrollmentAsync's
        // style) rather than a tracked load/mutate/SaveChanges: this method and Confirm can be
        // called back-to-back against the *same* DbContext (every test in this file does exactly
        // that), and a tracked entity left in the change tracker here would shadow Confirm's own
        // fresh reads of the same row with stale in-memory values.
        var account = await db.UserAccounts.AsNoTracking().SingleOrDefaultAsync(u => u.Id == userAccountId, cancellationToken)
            ?? throw new AccountNotFoundException(userAccountId);
        if (account.MfaRecoveryRequired) await EnsureLiveRecoveryBindingAsync(account.Id, sessionId, cancellationToken);

        var isReplacement = account.MfaEnabled;
        if (isReplacement)
        {
            if (string.IsNullOrEmpty(currentPassword))
            {
                throw new CurrentPasswordRequiredToReplaceMfaException();
            }

            // R03 (review finding ALV-001-C01-R02-02): the step-up password check shares the
            // exact same lockout boundary as an ordinary login - a stolen authenticated cookie
            // cannot use this endpoint as an unthrottled password oracle. A currently-locked
            // account is rejected here too, before even attempting the comparison.
            if (await RearmAndCheckLockoutAsync(account.Id, cancellationToken) is { } lockedUntil)
            {
                throw new AccountLockedOutException(lockedUntil);
            }

            if (account.PasswordHash is null || !Pbkdf2PasswordHasher.Verify(currentPassword, account.PasswordHash))
            {
                await using var failTransaction = await db.Database.BeginTransactionAsync(cancellationToken);
                var justLockedOutUntil = await RecordFailedAuthenticationAttemptAsync(
                    account.Id, account.Username, AuditEventTypes.MfaStepUpFailed, "MFA step-up reauthentication", cancellationToken);
                await db.SaveChangesAsync(cancellationToken);
                await failTransaction.CommitAsync(cancellationToken);

                if (justLockedOutUntil is { } newLockoutUntil)
                {
                    throw new AccountLockedOutException(newLockoutUntil);
                }
                throw new InvalidCurrentPasswordException();
            }

            if (TestHook_BeforeStepUpConditionalReset is not null)
            {
                await TestHook_BeforeStepUpConditionalReset();
            }

            // Correct step-up password: reset the counter, matching a successful login's
            // convention exactly - the conditional clear's affected-row count is checked (R04,
            // review finding ALV-001-C01-R03-01), not just its WHERE clause. A concurrent failing
            // request that crosses the lockout threshold between the check above and this update
            // wins the race: this correct-password attempt is rejected and no pending MFA
            // material is created or replaced.
            var rowsCleared = await db.UserAccounts
                .Where(u => u.Id == account.Id && (u.LockedOutUntilUtc == null || u.LockedOutUntilUtc <= DateTimeOffset.UtcNow))
                .ExecuteUpdateAsync(s => s
                    .SetProperty(u => u.FailedLoginAttempts, 0)
                    .SetProperty(u => u.LockedOutUntilUtc, (DateTimeOffset?)null), cancellationToken);

            if (rowsCleared == 0)
            {
                var nowLocked = await db.UserAccounts.AsNoTracking().SingleAsync(u => u.Id == account.Id, cancellationToken);
                throw new AccountLockedOutException(nowLocked.LockedOutUntilUtc ?? DateTimeOffset.UtcNow.Add(LockoutDuration));
            }
        }

        var secretBytes = Totp.GenerateSecret();
        var protectedSecret = MfaSecretProtector.Protect(Convert.ToBase64String(secretBytes));

        if (TestHook_BeforeEnrollmentPendingWrite is not null) await TestHook_BeforeEnrollmentPendingWrite();   // ALV-N033 (5.5): a reset or reissue lands here in the race tests

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

        // ALV-N033 (review correction): the binding is enforced AT the write - account row locked first, then (in recovery) the live binding claimed under lock
        // and held to commit; a stamp that moved since the read means a reset or reissue intervened.
        var stampRead = account.SecurityStamp;
        var locked = await MfaRecoveryService.LockAccountAsync(db, userAccountId, cancellationToken);
        if (locked is null || locked.SecurityStamp != stampRead)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw MfaRecoveryException.StateChanged();
        }
        if (locked.MfaRecoveryRequired && !await MfaRecoveryService.ClaimLiveBindingAsync(db, userAccountId, sessionId, clock?.UtcNow ?? DateTimeOffset.UtcNow, cancellationToken))
        {
            await transaction.RollbackAsync(cancellationToken);
            throw MfaRecoveryException.NeedsVerification();
        }
        var written = await db.UserAccounts.Where(u => u.Id == userAccountId && u.SecurityStamp == stampRead)
            .ExecuteUpdateAsync(s => s.SetProperty(u => u.PendingMfaSecretProtected, protectedSecret), cancellationToken);
        if (written == 0)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw MfaRecoveryException.StateChanged();   // the stamp rotated since the read: nothing written
        }

        var recoveryCodes = new List<string>(RecoveryCodeCount);
        var existingPending = db.Set<MfaRecoveryCode>().Where(r => r.UserAccountId == userAccountId && r.IsPending);
        db.Set<MfaRecoveryCode>().RemoveRange(existingPending); // only ever removes a prior, still-unconfirmed pending set
        for (var i = 0; i < RecoveryCodeCount; i++)
        {
            var raw = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(6));
            recoveryCodes.Add(raw);
            db.Set<MfaRecoveryCode>().Add(new MfaRecoveryCode
            {
                Id = Guid.NewGuid(),
                UserAccountId = userAccountId,
                CodeHash = Pbkdf2PasswordHasher.Hash(raw),
                CreatedAtUtc = DateTimeOffset.UtcNow,
                IsPending = true,
            });
        }

        AddAudit(isReplacement ? AuditEventTypes.MfaReplacementStarted : AuditEventTypes.MfaEnrollmentStarted, account.Id, account.Id,
            isReplacement ? $"MFA factor replacement started for '{account.Username}'; existing factor remains active until confirmed." : $"MFA enrollment started for '{account.Username}'.");
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return (Totp.ToBase32(secretBytes), recoveryCodes);
    }

    /// <summary>Returns the account as it stands immediately after confirmation (in particular, its
    /// freshly-rotated <see cref="UserAccount.SecurityStamp"/>) - ALV-N009: the caller's own
    /// current session's auth cookie is about to be stamped-invalid by that same rotation, so the
    /// controller needs this value to re-issue the cookie in the same request and keep the caller
    /// who just confirmed MFA from being silently signed out by their own action.
    /// ALV-N033 (brief 4.4 step 5): for an account in MFA recovery, only the live bound session (<paramref name="sessionId"/>) may confirm; the same guarded update clears
    /// <see cref="UserAccount.MfaRecoveryRequired"/>, and the handoff is completed conditional on still being bound to that session (else everything rolls back, 409).</summary>
    public async Task<UserAccount> ConfirmMfaEnrollmentAsync(Guid userAccountId, string code, CancellationToken cancellationToken = default, Guid? sessionId = null)
    {
        // AsNoTracking deliberately: every mutation below goes through ExecuteUpdateAsync (raw
        // SQL, bypassing the change tracker) for atomicity, so a tracked copy of this entity would
        // sit stale in the context's identity map afterward and shadow fresh reads by any other
        // code sharing this DbContext instance - the same reason LoginAsync loads untracked too.
        var account = await db.UserAccounts.AsNoTracking().SingleOrDefaultAsync(u => u.Id == userAccountId, cancellationToken)
            ?? throw new AccountNotFoundException(userAccountId);
        if (account.PendingMfaSecretProtected is null)
        {
            throw new MfaNotEnabledException();
        }
        if (account.MfaRecoveryRequired) await EnsureLiveRecoveryBindingAsync(account.Id, sessionId, cancellationToken);   // early answer; the write re-checks under lock

        var wasAlreadyEnabled = account.MfaEnabled;
        var secret = Convert.FromBase64String(MfaSecretProtector.Unprotect(account.PendingMfaSecretProtected));
        if (!Totp.Verify(secret, code))
        {
            throw new InvalidMfaCodeException();
        }

        // Atomic, concurrency-safe promotion: gated on PendingMfaSecretProtected still being set,
        // so two racing confirmations (or a confirmation racing a fresh BeginMfaEnrollmentAsync
        // call) can promote at most once. A losing racer's 0-row update is treated the same as
        // "nothing pending" rather than silently double-applying.
        if (TestHook_BeforeEnrollmentConfirmWrite is not null) await TestHook_BeforeEnrollmentConfirmWrite();   // ALV-N033: the binding ends here in the tests

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        // ALV-N033 (review correction): account row first; in recovery the live binding (handoff and open bound-session row) is claimed under lock and held to
        // commit, so the promotion, the flag clear and the completion below cannot outlive a binding ended by reissue, revocation or sign-out.
        var now = clock?.UtcNow ?? DateTimeOffset.UtcNow;
        var locked = await MfaRecoveryService.LockAccountAsync(db, userAccountId, cancellationToken);
        var inRecovery = locked?.MfaRecoveryRequired ?? false;
        if (inRecovery && !await MfaRecoveryService.ClaimLiveBindingAsync(db, userAccountId, sessionId, now, cancellationToken))
        {
            await transaction.RollbackAsync(cancellationToken);
            throw MfaRecoveryException.NeedsVerification();
        }
        var pendingSecretAtStart = account.PendingMfaSecretProtected;
        var rows = await db.UserAccounts
            .Where(u => u.Id == userAccountId && u.PendingMfaSecretProtected == pendingSecretAtStart)
            .ExecuteUpdateAsync(s => s
                .SetProperty(u => u.MfaSecretProtected, u => u.PendingMfaSecretProtected)
                .SetProperty(u => u.PendingMfaSecretProtected, (string?)null)
                .SetProperty(u => u.MfaEnabled, true)
                .SetProperty(u => u.MustEnrollMfa, false)   // ALV-N030-C02 (brief 19.5 item 3): cleared with the activation, in the same guarded update
                .SetProperty(u => u.MfaRecoveryRequired, false)   // ALV-N033 (4.1): cleared only here, in the same guarded update
                .SetProperty(u => u.SecurityStamp, Guid.NewGuid()), cancellationToken);
        if (rows == 0)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new MfaNotEnabledException(); // already confirmed (or replaced again) by a concurrent request
        }
        if (inRecovery)
        {
            var completed = await db.MfaRecoveryHandoffs   // the bound session row is locked open by the claim above
                .Where(h => h.UserAccountId == userAccountId && h.CompletedAtUtc == null && h.VoidedAtUtc == null && h.BoundSessionId == sessionId && h.BindingExpiresAtUtc > now
                    && db.AuditSessions.Any(s => s.SessionId == sessionId && s.UserId == userAccountId && s.EndedAtUtc == null))
                .ExecuteUpdateAsync(s => s.SetProperty(h => h.CompletedAtUtc, now), cancellationToken);
            if (completed == 0)
            {
                await transaction.RollbackAsync(cancellationToken);
                throw MfaRecoveryException.NeedsVerification();   // the binding ended between the check and the update: nothing promoted
            }
            AddAudit(AuditEventTypes.MfaRecoveryCompleted, account.Id, account.Id, $"MFA recovery completed (session {sessionId}).");
        }
        await AuditSessionStore.RevokeOpenAsync(db, account.Id, account.Id, DateTimeOffset.UtcNow, cancellationToken);   // ALV-N025 (BR-01): the stamp rotated: open sessions close as Revoked, in this save

        var oldActiveCodes = db.Set<MfaRecoveryCode>().Where(r => r.UserAccountId == userAccountId && !r.IsPending);
        db.Set<MfaRecoveryCode>().RemoveRange(oldActiveCodes);
        await db.Set<MfaRecoveryCode>()
            .Where(r => r.UserAccountId == userAccountId && r.IsPending)
            .ExecuteUpdateAsync(s => s.SetProperty(r => r.IsPending, false), cancellationToken);

        AddAudit(wasAlreadyEnabled ? AuditEventTypes.MfaReplaced : AuditEventTypes.MfaEnabled, account.Id, account.Id,
            wasAlreadyEnabled ? $"MFA factor replaced for '{account.Username}'; all sessions and prior challenges invalidated." : $"MFA enabled for '{account.Username}'.");
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return await db.UserAccounts.AsNoTracking().SingleAsync(u => u.Id == userAccountId, cancellationToken);
    }

    /// <summary>ALV-N033 test hook: runs in enrolment start between the account read and the stamp-conditional pending write (brief 5.5).</summary>
    public Func<Task>? TestHook_BeforeEnrollmentPendingWrite { get; set; }

    /// <summary>ALV-N033 test hook: runs in enrolment confirm between the early binding check and the writing transaction.</summary>
    public Func<Task>? TestHook_BeforeEnrollmentConfirmWrite { get; set; }

    /// <summary>ALV-N033 (4.5 defence in depth): the service repeats the gate's binding check; a missing, ended or expired binding is 409 <c>mfa_recovery_verification_required</c>.</summary>
    private async Task EnsureLiveRecoveryBindingAsync(Guid userAccountId, Guid? sessionId, CancellationToken ct)
    {
        var now = clock?.UtcNow ?? DateTimeOffset.UtcNow;
        if (!await MfaRecoveryService.IsLiveBoundSessionAsync(db, userAccountId, sessionId, now, ct)) throw MfaRecoveryException.NeedsVerification();
    }
}
