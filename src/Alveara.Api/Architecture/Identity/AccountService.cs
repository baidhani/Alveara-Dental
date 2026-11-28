using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Architecture.Permissions;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.Identity;

public class InvalidLoginException() : Exception("Invalid username or password.");

public class AccountLockedOutException(DateTimeOffset lockedOutUntilUtc)
    : Exception($"Account is locked until {lockedOutUntilUtc:O}.")
{
    public DateTimeOffset LockedOutUntilUtc { get; } = lockedOutUntilUtc;
}

public class AccountDisabledException() : Exception("This account has been disabled.");
public class AccountNotFoundException(Guid userAccountId) : Exception($"No account with id '{userAccountId}' exists.");
public class InvalidOrExpiredMfaChallengeException() : Exception("Invalid or expired MFA challenge.");
public class InvalidMfaCodeException() : Exception("Invalid MFA code.");
public class MfaNotEnabledException() : Exception("MFA is not enabled for this account.");
public class InvalidOrExpiredResetTokenException() : Exception("Invalid or expired password reset token.");
/// <summary>ALV-N027 (U-047): the password was correct, but it is a temporary password past its 240-hour expiry.</summary>
public class TemporaryPasswordExpiredException() : Exception("This temporary password has expired. Ask an administrator to reissue it or issue a password reset.");

// R02 (review finding ALV-001-C01-R01-01): replacing an already-established MFA factor requires
// step-up reauthentication (the caller's current password), not just an active session.
public class CurrentPasswordRequiredToReplaceMfaException() : Exception("Current password is required to replace an existing MFA factor.");
public class InvalidCurrentPasswordException() : Exception("Current password is incorrect.");
/// <summary>ALV-N030: the new password chosen in a self-service change is not acceptable; <see cref="Code"/> says why.</summary>
public class NewPasswordRejectedException(string code) : Exception(code)
{
    public string Code { get; } = code;
}
public class InvalidSessionTimeoutException(int minutes) : Exception($"Session timeout of {minutes} minutes is outside the allowed range.");

/// <summary>An in-progress login that has passed the password check but still needs an MFA code.</summary>
public class MfaChallengeRequiredException(string challengeToken) : Exception("MFA code required.")
{
    public string ChallengeToken { get; } = challengeToken;
}

/// <summary>
/// ALV-001-C01 / STORY-001: account registration, authentication, lockout, MFA, first-admin
/// bootstrap, and administrative account/role management. Every state-changing operation that
/// touches account or role state writes its audit entry in the same transaction as the change,
/// so an audit write can never succeed or fail independently of what it documents.
/// </summary>
public partial class AccountService(AlveraDbContext db, IDataProtectionProvider dataProtectionProvider, IEffectivePermissions? permissions = null,
    Alveara.Api.Architecture.Time.IPracticeClock? clock = null)
{
    private const int UniqueConstraintViolation = 2627;
    private const int UniqueIndexViolation = 2601;
    private const int MaxFailedLoginAttempts = 5;
    private static readonly TimeSpan LockoutDuration = TimeSpan.FromMinutes(15);
    private static readonly TimeSpan MfaChallengeLifetime = TimeSpan.FromMinutes(5);
    private static readonly TimeSpan ResetTokenLifetime = TimeSpan.FromHours(1);
    private const int RecoveryCodeCount = 10;

    /// <summary>ALV-N027 (U-047): the instant temporary-password expiry is judged against - the practice clock when one is supplied (production DI and the
    /// expiry tests), otherwise the system clock (older tests that build the service by hand).</summary>
    private DateTimeOffset Now => clock?.UtcNow ?? DateTimeOffset.UtcNow;

    /// <summary>Public so backup restore validation can prove restored keys decrypt restored MFA secrets (ALV-N004).</summary>
    public const string MfaSecretProtectorPurpose = "Alveara.MfaSecret.v1";
    private IDataProtector MfaSecretProtector => dataProtectionProvider.CreateProtector(MfaSecretProtectorPurpose);
    private IDataProtector MfaChallengeProtector => dataProtectionProvider.CreateProtector("Alveara.MfaChallenge.v1");

    // R06 (review finding ALV-001-C01-R05-01/-02): narrow, test-only coordination seams - null and
    // therefore a no-op in production - that let a test deterministically pause execution at an
    // exact point in a race window instead of relying on uncontrolled task scheduling. Each is
    // awaited only when a test has set it; nothing about the production code path changes.
    internal Func<Task>? TestHook_BeforeStepUpConditionalReset { get; set; }
    internal Func<Task>? TestHook_AfterRecoveryCodeVerifiedBeforeConsumption { get; set; }
    internal Func<Task>? TestHook_AfterRecoveryCodeConsumedBeforeCommit { get; set; }

    /// <summary>ALV-N020 (F-151, F-166): surrounding white space in a typed username is never part of the name. SQL Server's
    /// equality ignores trailing spaces, so ' dentist1 ' used to sign in as dentist1 and be audited with the spaces.</summary>
    internal static string NormalizeUsername(string? username) => (username ?? string.Empty).Trim();

    // ALV-N030: self-service sign-up (RegisterAsync) and the static-secret first-admin bootstrap (BootstrapFirstAdminAsync) were removed. New staff come from
    // StaffMemberService (profile and login together); the first administrator comes from DeploymentSetupService (first-run setup token).

    // ---------- Login, lockout (rearm-safe, concurrency-safe), MFA gate ----------

    /// <summary>
    /// Password check, disabled-account check, and lockout with correct rearm-after-expiry and
    /// race-safety, all as a single flow:
    ///
    /// 1. A stale (expired) lockout is atomically cleared as the very first step of every login
    ///    attempt — via a conditional UPDATE, not load-modify-save — so a fresh failure streak
    ///    after expiry starts counting from zero and can trigger a genuinely new lockout
    ///    ("rearm"). Two callers racing this same clear cannot double-apply it: the WHERE clause
    ///    only matches while a stale lock still stands, so the second racer's UPDATE simply
    ///    affects zero rows.
    /// 2. A wrong password increments the counter with a single atomic UPDATE (col = col + 1,
    ///    evaluated server-side under row locking — no lost increments under concurrent
    ///    failures), then — only if not already actively locked — atomically sets a new lockout.
    /// 3. A correct password does not simply "succeed": it attempts an atomic conditional clear
    ///    (reset counter, clear lock) that only applies while the account is NOT currently
    ///    actively locked. If a concurrent failing request won the race and set an active lock in
    ///    the meantime, this conditional UPDATE affects zero rows and the correct-password login
    ///    is rejected — the specific fix for "a stale successful-login request cannot clear a
    ///    lockout triggered concurrently."
    ///
    /// Unknown usernames run an equivalent PBKDF2 verification against a fixed dummy hash before
    /// failing, so the unknown-user and wrong-password paths perform the same cryptographic work
    /// and do not differ in a way that leaks account existence via response timing.
    /// </summary>
    public async Task<UserAccount> LoginAsync(string username, string password, CancellationToken cancellationToken = default)
    {
        username = NormalizeUsername(username);                                                     // ALV-N020 F-151/F-166: ' dentist1 ' signs in and is audited as 'dentist1'
        var account = await db.UserAccounts.AsNoTracking().SingleOrDefaultAsync(u => u.Username == username, cancellationToken);
        if (account is null)
        {
            Pbkdf2PasswordHasher.Verify(password, Pbkdf2PasswordHasher.DummyHashForUnknownUser);
            throw new InvalidLoginException();
        }

        if (account.IsDisabled)
        {
            // Still pays the real PBKDF2 cost so a disabled-account probe isn't itself a distinct
            // timing signal from a normal wrong-password attempt.
            if (account.PasswordHash is not null) Pbkdf2PasswordHasher.Verify(password, account.PasswordHash);
            throw new AccountDisabledException();
        }

        var now = DateTimeOffset.UtcNow;

        // Step 1: rearm a stale lock before doing anything else.
        await db.UserAccounts.Where(u => u.Id == account.Id && u.LockedOutUntilUtc != null && u.LockedOutUntilUtc <= now)
            .ExecuteUpdateAsync(s => s
                .SetProperty(u => u.FailedLoginAttempts, 0)
                .SetProperty(u => u.LockedOutUntilUtc, (DateTimeOffset?)null), cancellationToken);

        var current = await db.UserAccounts.AsNoTracking().SingleAsync(u => u.Id == account.Id, cancellationToken);
        if (current.LockedOutUntilUtc is { } lockedUntil && lockedUntil > now)
        {
            throw new AccountLockedOutException(lockedUntil); // fast-path reject; final authority is step 3 below for the success path
        }

        var passwordCorrect = account.PasswordHash is not null && Pbkdf2PasswordHasher.Verify(password, account.PasswordHash);

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

        if (!passwordCorrect)
        {
            var justLockedOutUntil = await RecordFailedAuthenticationAttemptAsync(
                account.Id, username, AuditEventTypes.LoginFailed, "login", cancellationToken);
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            if (justLockedOutUntil is { } lockoutUntil)
            {
                throw new AccountLockedOutException(lockoutUntil);
            }
            throw new InvalidLoginException();
        }

        // ALV-N027 (U-047): a correct but expired temporary password is refused here - only after the password verified, so a wrong guess never learns the
        // state - and counts as a failed attempt against the same lockout.
        if (IsTemporaryPasswordExpired(account))
        {
            var lockedBecauseExpired = await RecordFailedAuthenticationAttemptAsync(
                account.Id, username, AuditEventTypes.TemporaryPasswordExpired, "expired temporary password", cancellationToken);
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            if (lockedBecauseExpired is { } expiredLockoutUntil) throw new AccountLockedOutException(expiredLockoutUntil);
            throw new TemporaryPasswordExpiredException();
        }

        // Correct password: only actually succeeds if the atomic conditional clear affects a row.
        var rowsCleared = await db.UserAccounts
            .Where(u => u.Id == account.Id && (u.LockedOutUntilUtc == null || u.LockedOutUntilUtc <= DateTimeOffset.UtcNow))
            .ExecuteUpdateAsync(s => s
                .SetProperty(u => u.FailedLoginAttempts, 0)
                .SetProperty(u => u.LockedOutUntilUtc, (DateTimeOffset?)null), cancellationToken);

        if (rowsCleared == 0)
        {
            // A concurrent failing request won the race and locked the account after our earlier
            // check. This correct-password attempt must not be admitted.
            var nowLocked = await db.UserAccounts.AsNoTracking().SingleAsync(u => u.Id == account.Id, cancellationToken);
            await transaction.CommitAsync(cancellationToken); // nothing of ours to persist; just release cleanly
            throw new AccountLockedOutException(nowLocked.LockedOutUntilUtc ?? DateTimeOffset.UtcNow.Add(LockoutDuration));
        }

        var refreshed = await db.UserAccounts.AsNoTracking().SingleAsync(u => u.Id == account.Id, cancellationToken);

        if (refreshed.MfaEnabled)
        {
            // R02 (review finding ALV-001-C01-R01-04): password verification alone is not a
            // successful login while MFA is enabled - that used to be recorded as LoginSucceeded,
            // which was misleading. The real success event now fires only from
            // CompleteMfaChallengeAsync, once the second factor is actually verified.
            var challengeToken = IssueMfaChallenge(refreshed.Id, refreshed.SecurityStamp);
            AddAudit(AuditEventTypes.PasswordVerifiedMfaPending, account.Id, account.Id, $"Password verified for '{username}'; MFA challenge issued.");
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            throw new MfaChallengeRequiredException(challengeToken);
        }

        AddAudit(AuditEventTypes.LoginSucceeded, account.Id, account.Id, $"Successful login for '{account.Username}'.");
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return refreshed;
    }

    // ---------- MFA ----------

    /// <summary>
    /// The challenge is bound to the account's SecurityStamp at issue time (review finding
    /// ALV-001-C01-R01-02): any stamp-rotating operation implicitly invalidates every outstanding
    /// challenge. R03 (review finding ALV-001-C01-R02-01): the challenge is also now backed by a
    /// durable, one-time-consumable <see cref="MfaChallenge"/> row - the protected token carries
    /// only its id (plus a stamp/expiry copy for a fast DB-free rejection of an obviously stale
    /// token), and that row, not the token's mere validity, is what <see cref="CompleteMfaChallengeAsync"/>
    /// atomically consumes on success. Adds to <c>db</c>'s pending change set; the caller is
    /// responsible for calling <c>SaveChangesAsync</c> (matches <c>AddAudit</c>'s existing
    /// convention in this class).
    /// </summary>
    private string IssueMfaChallenge(Guid userAccountId, Guid securityStamp)
    {
        var challengeId = Guid.NewGuid();
        var expiresAtUtc = DateTimeOffset.UtcNow.Add(MfaChallengeLifetime);
        db.Set<MfaChallenge>().Add(new MfaChallenge
        {
            Id = challengeId,
            UserAccountId = userAccountId,
            SecurityStamp = securityStamp,
            ExpiresAtUtc = expiresAtUtc,
        });
        var payload = JsonSerializer.Serialize(new MfaChallengePayload(challengeId, userAccountId, securityStamp, expiresAtUtc));
        return MfaChallengeProtector.Protect(payload);
    }

    private record MfaChallengePayload(Guid ChallengeId, Guid UserAccountId, Guid SecurityStamp, DateTimeOffset ExpiresAtUtc);

    /// <summary>Completes a login that <see cref="LoginAsync"/> paused for an MFA code.</summary>
    public async Task<UserAccount> CompleteMfaChallengeAsync(string challengeToken, string code, CancellationToken cancellationToken = default)
    {
        MfaChallengePayload payload;
        try
        {
            payload = JsonSerializer.Deserialize<MfaChallengePayload>(MfaChallengeProtector.Unprotect(challengeToken))
                ?? throw new InvalidOrExpiredMfaChallengeException();
        }
        catch (Exception ex) when (ex is not InvalidOrExpiredMfaChallengeException)
        {
            throw new InvalidOrExpiredMfaChallengeException();
        }

        if (payload.ExpiresAtUtc < DateTimeOffset.UtcNow)
        {
            throw new InvalidOrExpiredMfaChallengeException();
        }

        // AsNoTracking: an earlier tracked load of this same account elsewhere in this DbContext
        // (e.g. ChangeRoleAsync/SetAccountEnabledAsync during setup) would otherwise shadow this
        // read with a stale SecurityStamp, defeating the very check this method exists to make.
        var account = await db.UserAccounts.AsNoTracking().SingleOrDefaultAsync(u => u.Id == payload.UserAccountId, cancellationToken);
        if (account is null || account.IsDisabled || !account.MfaEnabled || account.MfaSecretProtected is null
            || account.SecurityStamp != payload.SecurityStamp)
        {
            // A stamp mismatch is treated identically to expiry/invalidity - it never reveals
            // *why* the challenge no longer works (e.g. "your session was revoked"), which would
            // itself be an information leak about account state.
            throw new InvalidOrExpiredMfaChallengeException();
        }

        var secret = Convert.FromBase64String(MfaSecretProtector.Unprotect(account.MfaSecretProtected));
        if (Totp.Verify(secret, code))
        {
            // R04 (review finding ALV-001-C01-R03-02): challenge consumption now happens inside
            // the same transaction as the audit write (success or rejection), not as a
            // separately-committing call beforehand - a failure between the two can no longer
            // leave a consumed challenge with no corresponding audit trail.
            await using var successTransaction = await db.Database.BeginTransactionAsync(cancellationToken);
            if (!await TryConsumeChallengeAsync(payload.ChallengeId, account.Id, cancellationToken))
            {
                // Correct code, but this exact challenge was already consumed by an earlier (or
                // concurrently racing) completion - reject the replay rather than mint a second
                // session. Same public exception as any other invalid/expired challenge: it never
                // distinguishes "replayed" from "just expired." The audit trail is privacy-safe:
                // it never logs the token or code.
                AddAudit(AuditEventTypes.MfaChallengeReplayRejected, account.Id, account.Id,
                    $"Rejected an MFA challenge completion attempt for '{account.Username}': the challenge was already consumed, expired, or revoked.");
                await db.SaveChangesAsync(cancellationToken);
                await successTransaction.CommitAsync(cancellationToken);
                throw new InvalidOrExpiredMfaChallengeException();
            }

            AddAudit(AuditEventTypes.MfaChallengeSucceeded, account.Id, account.Id, $"MFA challenge completed via authenticator code for '{account.Username}'.");
            AddAudit(AuditEventTypes.LoginSucceeded, account.Id, account.Id, $"Successful login for '{account.Username}' (MFA).");
            await db.SaveChangesAsync(cancellationToken);
            await successTransaction.CommitAsync(cancellationToken);
            return account;
        }

        // Fall back to a one-time recovery code.
        var recoveryCodes = await db.Set<MfaRecoveryCode>()
            .Where(r => r.UserAccountId == account.Id && r.UsedAtUtc == null && !r.IsPending)
            .ToListAsync(cancellationToken);
        foreach (var recoveryCode in recoveryCodes)
        {
            if (Pbkdf2PasswordHasher.Verify(code, recoveryCode.CodeHash))
            {
                if (TestHook_AfterRecoveryCodeVerifiedBeforeConsumption is not null)
                {
                    await TestHook_AfterRecoveryCodeVerifiedBeforeConsumption();
                }

                // Consume the challenge itself, the specific recovery code, and the resulting
                // audit entry all inside one transaction (R04, review finding
                // ALV-001-C01-R03-02) - a rollback restores all three together.
                await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

                if (!await TryConsumeChallengeAsync(payload.ChallengeId, account.Id, cancellationToken))
                {
                    AddAudit(AuditEventTypes.MfaChallengeReplayRejected, account.Id, account.Id,
                        $"Rejected an MFA challenge completion attempt for '{account.Username}': the challenge was already consumed, expired, or revoked.");
                    await db.SaveChangesAsync(cancellationToken);
                    await transaction.CommitAsync(cancellationToken);
                    throw new InvalidOrExpiredMfaChallengeException();
                }

                var rows = await db.Set<MfaRecoveryCode>()
                    .Where(r => r.Id == recoveryCode.Id && r.UsedAtUtc == null)
                    .ExecuteUpdateAsync(s => s.SetProperty(r => r.UsedAtUtc, DateTimeOffset.UtcNow), cancellationToken);
                if (rows == 0)
                {
                    // R05 (review finding ALV-001-C01-R04-02): a DIFFERENT concurrently-completing
                    // challenge already consumed this exact recovery code before this one's
                    // conditional update ran. Rolling back (rather than committing) undoes THIS
                    // challenge's own consumption too, so it is never left partially consumed with
                    // no owning success/failure audit - this attempt genuinely failed with this
                    // code and must not burn the challenge for it. The loop's fallthrough below
                    // (or the next matching code, if any) records the one failure audit.
                    await transaction.RollbackAsync(cancellationToken);
                    continue;
                }

                if (TestHook_AfterRecoveryCodeConsumedBeforeCommit is not null)
                {
                    await TestHook_AfterRecoveryCodeConsumedBeforeCommit();
                }

                AddAudit(AuditEventTypes.MfaRecoveryCodeUsed, account.Id, account.Id, $"One-time recovery code consumed for '{account.Username}'.");
                AddAudit(AuditEventTypes.LoginSucceeded, account.Id, account.Id, $"Successful login for '{account.Username}' (MFA recovery code).");
                await db.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return account;
            }
        }

        await using var failureTransaction = await db.Database.BeginTransactionAsync(cancellationToken);
        AddAudit(AuditEventTypes.MfaChallengeFailed, account.Id, account.Id, $"MFA challenge failed (invalid code) for '{account.Username}'.");
        await db.SaveChangesAsync(cancellationToken);
        await failureTransaction.CommitAsync(cancellationToken);
        throw new InvalidMfaCodeException();
    }

    /// <summary>Atomically marks an MFA challenge consumed, gated on it not already being consumed
    /// (or expired/belonging to a different account) - a single conditional UPDATE, not
    /// read-then-write, so two concurrent completions of the exact same challenge can affect at
    /// most one row between them. Returns false if the challenge was already consumed, doesn't
    /// exist, has expired, or belongs to a different account.</summary>
    private async Task<bool> TryConsumeChallengeAsync(Guid challengeId, Guid userAccountId, CancellationToken cancellationToken)
    {
        var rows = await db.Set<MfaChallenge>()
            .Where(c => c.Id == challengeId && c.UserAccountId == userAccountId
                && c.ConsumedAtUtc == null && c.ExpiresAtUtc > DateTimeOffset.UtcNow)
            .ExecuteUpdateAsync(s => s.SetProperty(c => c.ConsumedAtUtc, DateTimeOffset.UtcNow), cancellationToken);
        return rows > 0;
    }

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
    /// </summary>
    public async Task<(string Base32Secret, IReadOnlyList<string> RecoveryCodes)> BeginMfaEnrollmentAsync(Guid userAccountId, string? currentPassword = null, CancellationToken cancellationToken = default)
    {
        // AsNoTracking + ExecuteUpdateAsync throughout (matching ConfirmMfaEnrollmentAsync's
        // style) rather than a tracked load/mutate/SaveChanges: this method and Confirm can be
        // called back-to-back against the *same* DbContext (every test in this file does exactly
        // that), and a tracked entity left in the change tracker here would shadow Confirm's own
        // fresh reads of the same row with stale in-memory values.
        var account = await db.UserAccounts.AsNoTracking().SingleOrDefaultAsync(u => u.Id == userAccountId, cancellationToken)
            ?? throw new AccountNotFoundException(userAccountId);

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

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

        await db.UserAccounts.Where(u => u.Id == userAccountId)
            .ExecuteUpdateAsync(s => s.SetProperty(u => u.PendingMfaSecretProtected, protectedSecret), cancellationToken);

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
    /// who just confirmed MFA from being silently signed out by their own action.</summary>
    public async Task<UserAccount> ConfirmMfaEnrollmentAsync(Guid userAccountId, string code, CancellationToken cancellationToken = default)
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
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var pendingSecretAtStart = account.PendingMfaSecretProtected;
        var rows = await db.UserAccounts
            .Where(u => u.Id == userAccountId && u.PendingMfaSecretProtected == pendingSecretAtStart)
            .ExecuteUpdateAsync(s => s
                .SetProperty(u => u.MfaSecretProtected, u => u.PendingMfaSecretProtected)
                .SetProperty(u => u.PendingMfaSecretProtected, (string?)null)
                .SetProperty(u => u.MfaEnabled, true)
                .SetProperty(u => u.MustEnrollMfa, false)   // ALV-N030-C02 (brief 19.5 item 3): cleared with the activation, in the same guarded update
                .SetProperty(u => u.SecurityStamp, Guid.NewGuid()), cancellationToken);
        if (rows == 0)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new MfaNotEnabledException(); // already confirmed (or replaced again) by a concurrent request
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

    // ---------- Administrative operations ----------

    public async Task<UserAccount> ChangeRoleAsync(Guid targetUserAccountId, Role newRole, Guid performedByUserAccountId, CancellationToken cancellationToken = default)
    {
        if (!Enum.IsDefined(newRole))
        {
            throw new ArgumentOutOfRangeException(nameof(newRole), newRole, "Unknown role.");
        }

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        try
        {
            await AdminAvailabilityGuard.AcquireAsync(db, cancellationToken);                                       // ALV-N017: one administrator-availability decision at a time
            var account = await LoadLockedAsync(targetUserAccountId, cancellationToken);

            var previousRole = account.Role;
            if (previousRole != newRole)
            {
                if (previousRole == Role.Admin && newRole != Role.Admin)   // ALV-N030-C01 E3: the owner's login stays an Administrator until ownership is transferred
                    await PracticeOwnerGuard.EnsureNotOwnerAccountAsync(db, account.Id, PracticeOwnerGuard.RoleChangeMessage, cancellationToken);
                if (previousRole == Role.Admin && !account.IsDisabled) await AdminAvailabilityGuard.EnsureAnotherAsync(db, account.Id, cancellationToken);
                account.Role = newRole;
                BumpSecurityStamp(account);
                await AuditSessionStore.RevokeOpenAsync(db, account.Id, performedByUserAccountId, DateTimeOffset.UtcNow, cancellationToken);   // ALV-N025 (BR-01): the stamp rotated: open sessions close as Revoked, in this save
                AddAudit(AuditEventTypes.RoleChanged, account.Id, performedByUserAccountId,
                    $"Role changed for '{account.Username}' from {previousRole} to {newRole}.");
                await db.SaveChangesAsync(cancellationToken);
            }

            await transaction.CommitAsync(cancellationToken);
            return account;
        }
        catch (Exception ex) when (ex is LastAdminException or AdminGuardBusyException or OwnerTransferRequiredException)
        {
            await RefuseAsync(transaction, performedByUserAccountId, targetUserAccountId, RuleOf(ex), cancellationToken);
            throw;
        }
    }

    public async Task<UserAccount> SetAccountEnabledAsync(Guid targetUserAccountId, bool enabled, Guid performedByUserAccountId, CancellationToken cancellationToken = default)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        try
        {
            await AdminAvailabilityGuard.AcquireAsync(db, cancellationToken);                                       // ALV-N017: one administrator-availability decision at a time
            var account = await LoadLockedAsync(targetUserAccountId, cancellationToken);
            var actorNote = await ApplyTargetRulesAsync(performedByUserAccountId, account, enabled ? AccountAction.SetEnabled : AccountAction.Disable, cancellationToken);

            if (account.IsDisabled != !enabled)
            {
                if (!enabled) await PracticeOwnerGuard.EnsureNotOwnerAccountAsync(db, account.Id, PracticeOwnerGuard.DisableMessage, cancellationToken);   // ALV-N030-C01 E5
                if (!enabled && account.Role == Role.Admin) await AdminAvailabilityGuard.EnsureAnotherAsync(db, account.Id, cancellationToken);
                account.IsDisabled = !enabled;
                BumpSecurityStamp(account);
                await AuditSessionStore.RevokeOpenAsync(db, account.Id, performedByUserAccountId, DateTimeOffset.UtcNow, cancellationToken);   // ALV-N025 (BR-01): the stamp rotated: open sessions close as Revoked, in this save
                AddAudit(enabled ? AuditEventTypes.AccountEnabled : AuditEventTypes.AccountDisabled, account.Id, performedByUserAccountId,
                    $"Account '{account.Username}' {(enabled ? "enabled" : "disabled")}.{actorNote}");
                await db.SaveChangesAsync(cancellationToken);
            }

            await transaction.CommitAsync(cancellationToken);
            return account;
        }
        catch (Exception ex) when (ex is LastAdminException or AdminGuardBusyException or AccountTargetNotAllowedException or OwnerTransferRequiredException)
        {
            await RefuseAsync(transaction, performedByUserAccountId, targetUserAccountId, RuleOf(ex), cancellationToken);
            throw;
        }
    }

    /// <summary>
    /// ALV-N020 (F-021): disables the login linked to a staff profile that is being inactivated, inside the CALLER's open transaction (it neither commits nor rolls
    /// back), so the profile change and the account change persist together or not at all. It applies every existing account-disable protection: the administrator
    /// availability lock, the row lock, the target rules for a non-administrator actor, the last-administrator guard, the security-stamp rotation that ends every
    /// session, and the <c>AccountDisabled</c> audit entry. Returns false when the account was already disabled (nothing to do). Throws
    /// <see cref="LastAdminException"/>, <see cref="AdminGuardBusyException"/> or <see cref="AccountTargetNotAllowedException"/> exactly as
    /// <see cref="SetAccountEnabledAsync"/> does.
    /// </summary>
    internal Task<bool> DisableForStaffInactivationAsync(Guid accountId, Guid performedByUserAccountId, string staffDisplayName, CancellationToken cancellationToken) =>
        DisableInTransactionAsync(accountId, performedByUserAccountId, $"because its staff profile '{staffDisplayName}' was inactivated", cancellationToken);

    /// <summary>The same protected disable inside the CALLER's transaction, with the caller's reason in the audit text (ALV-N030-C01: transfer and disable, brief 18.5).</summary>
    internal async Task<bool> DisableInTransactionAsync(Guid accountId, Guid performedByUserAccountId, string because, CancellationToken cancellationToken)
    {
        if (db.Database.CurrentTransaction is null) throw new InvalidOperationException("The login must be disabled inside the caller's transaction.");
        await AdminAvailabilityGuard.AcquireAsync(db, cancellationToken);
        var account = await LoadLockedAsync(accountId, cancellationToken);
        var actorNote = await ApplyTargetRulesAsync(performedByUserAccountId, account, AccountAction.Disable, cancellationToken);
        if (account.IsDisabled) return false;
        await PracticeOwnerGuard.EnsureNotOwnerAccountAsync(db, account.Id, PracticeOwnerGuard.DisableMessage, cancellationToken);   // ALV-N030-C01 E5 (backstop for E4)
        if (account.Role == Role.Admin) await AdminAvailabilityGuard.EnsureAnotherAsync(db, account.Id, cancellationToken);
        account.IsDisabled = true;
        BumpSecurityStamp(account);
        await AuditSessionStore.RevokeOpenAsync(db, account.Id, performedByUserAccountId, DateTimeOffset.UtcNow, cancellationToken);   // ALV-N025 (BR-01): the stamp rotated: open sessions close as Revoked, in this save
        AddAudit(AuditEventTypes.AccountDisabled, account.Id, performedByUserAccountId,
            $"Account '{account.Username}' disabled {because}.{actorNote}");
        await db.SaveChangesAsync(cancellationToken);
        return true;
    }

    /// <summary>
    /// ALV-N030-C01 (brief 18.6, owner Q6): console recovery's reset of the Deployment Administrator, inside the CALLER's transaction. New password (no forced
    /// change), enabled, lockout cleared, MFA turned off (secret and pending secret cleared, every recovery code removed), security stamp rotated and every open
    /// session closed. Kept here because only this service writes an account's enabled state. Returns how many recovery codes were removed and whether MFA was on.
    /// </summary>
    internal async Task<(int RecoveryCodesRevoked, bool MfaTurnedOff)> ResetForRecoveryInTransactionAsync(Guid accountId, string newPassword, CancellationToken cancellationToken)
    {
        if (db.Database.CurrentTransaction is null) throw new InvalidOperationException("The recovery reset must run inside the recovery's transaction.");
        await AdminAvailabilityGuard.AcquireAsync(db, cancellationToken);
        var account = await LoadLockedAsync(accountId, cancellationToken);
        var mfaWasOn = account.MfaEnabled || account.MfaSecretProtected is not null || account.PendingMfaSecretProtected is not null;
        account.PasswordHash = Pbkdf2PasswordHasher.Hash(newPassword);
        account.IsDisabled = false;
        account.FailedLoginAttempts = 0;
        account.LockedOutUntilUtc = null;
        account.MustChangePassword = false;
        account.MfaEnabled = false;
        account.MfaSecretProtected = null;
        account.PendingMfaSecretProtected = null;
        account.MustEnrollMfa = true;   // ALV-N030-C02 (brief 19.5 item 2): recovery turned MFA off, so the recovered Deployment Administrator must enrol again
        BumpSecurityStamp(account);
        var revoked = await db.MfaRecoveryCodes.Where(c => c.UserAccountId == accountId).ExecuteDeleteAsync(cancellationToken);
        await AuditSessionStore.RevokeOpenAsync(db, account.Id, null, DateTimeOffset.UtcNow, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        return (revoked, mfaWasOn);
    }

    private const int MinSessionTimeoutMinutes = 5;
    private const int MaxSessionTimeoutMinutes = 1440; // 24 hours

    /// <summary>R02 (review finding ALV-001-C01-R01-05): an authorized, validated way to configure
    /// an account's session timeout - previously the field existed and was enforced but had no
    /// API/UI to actually set it.</summary>
    public async Task<UserAccount> SetSessionTimeoutAsync(Guid targetUserAccountId, int sessionTimeoutMinutes, Guid performedByUserAccountId, CancellationToken cancellationToken = default)
    {
        if (sessionTimeoutMinutes < MinSessionTimeoutMinutes || sessionTimeoutMinutes > MaxSessionTimeoutMinutes)
        {
            throw new InvalidSessionTimeoutException(sessionTimeoutMinutes);
        }

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        try
        {
            var account = await LoadLockedAsync(targetUserAccountId, cancellationToken);
            var actorNote = await ApplyTargetRulesAsync(performedByUserAccountId, account, AccountAction.SetSessionTimeout, cancellationToken);

            if (account.SessionTimeoutMinutes != sessionTimeoutMinutes)
            {
                var previous = account.SessionTimeoutMinutes;
                account.SessionTimeoutMinutes = sessionTimeoutMinutes;
                AddAudit(AuditEventTypes.SessionTimeoutChanged, account.Id, performedByUserAccountId,
                    $"Session timeout for '{account.Username}' changed from {previous} to {sessionTimeoutMinutes} minutes.{actorNote}");
                await db.SaveChangesAsync(cancellationToken);
            }

            await transaction.CommitAsync(cancellationToken);
            return account;
        }
        catch (AccountTargetNotAllowedException ex)
        {
            await RefuseAsync(transaction, performedByUserAccountId, targetUserAccountId, ex.Rule, cancellationToken);
            throw;
        }
    }

    /// <summary>Admin-issued, one-time, short-lived reset token. The raw token is returned once and never stored.</summary>
    public async Task<string> IssuePasswordResetTokenAsync(Guid targetUserAccountId, Guid performedByUserAccountId, CancellationToken cancellationToken = default)
    {
        _ = await db.UserAccounts.SingleOrDefaultAsync(u => u.Id == targetUserAccountId, cancellationToken)
            ?? throw new AccountNotFoundException(targetUserAccountId);

        var rawToken = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(24));

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        db.Set<PasswordResetToken>().Add(new PasswordResetToken
        {
            Id = Guid.NewGuid(),
            UserAccountId = targetUserAccountId,
            TokenHash = Pbkdf2PasswordHasher.Hash(rawToken),
            ExpiresAtUtc = DateTimeOffset.UtcNow.Add(ResetTokenLifetime),
            CreatedAtUtc = DateTimeOffset.UtcNow,
        });
        AddAudit(AuditEventTypes.PasswordResetIssued, targetUserAccountId, performedByUserAccountId, "Password reset token issued.");
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return rawToken;
    }

    public async Task ResetPasswordAsync(Guid targetUserAccountId, string rawToken, string newPassword, CancellationToken cancellationToken = default)
    {
        var candidates = await db.Set<PasswordResetToken>()
            .Where(t => t.UserAccountId == targetUserAccountId && t.UsedAtUtc == null && t.ExpiresAtUtc > DateTimeOffset.UtcNow)
            .ToListAsync(cancellationToken);

        var match = candidates.FirstOrDefault(t => Pbkdf2PasswordHasher.Verify(rawToken, t.TokenHash));
        if (match is null)
        {
            throw new InvalidOrExpiredResetTokenException();
        }

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var rows = await db.Set<PasswordResetToken>()
            .Where(t => t.Id == match.Id && t.UsedAtUtc == null)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.UsedAtUtc, DateTimeOffset.UtcNow), cancellationToken);
        if (rows == 0)
        {
            await transaction.CommitAsync(cancellationToken);
            throw new InvalidOrExpiredResetTokenException(); // consumed by a concurrent request
        }

        var account = await db.UserAccounts.SingleAsync(u => u.Id == targetUserAccountId, cancellationToken);
        account.PasswordHash = Pbkdf2PasswordHasher.Hash(newPassword);
        account.FailedLoginAttempts = 0;
        account.LockedOutUntilUtc = null;
        account.MustChangePassword = false;   // ALV-N030 (R01 CR-4): a completed reset clears a forced change - the recovery path for a lost temporary password
        account.TemporaryPasswordExpiresAtUtc = null;   // ALV-N027 (U-047, Amendment A2): the chosen password is permanent
        BumpSecurityStamp(account);
        await AuditSessionStore.RevokeOpenAsync(db, account.Id, account.Id, DateTimeOffset.UtcNow, cancellationToken);   // ALV-N025 (BR-01): the stamp rotated: open sessions close as Revoked, in this save
        AddAudit(AuditEventTypes.PasswordReset, account.Id, account.Id, "Password reset completed.");
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    /// <summary>
    /// ALV-N030: a signed-in user changes their own password (the only way out of a forced change other than an administrator's reset). The current password
    /// must verify; the new one must be at least <see cref="DeploymentSetupService.MinimumPasswordLength"/> characters and differ from the current one. On success,
    /// in one transaction: the new hash, <see cref="UserAccount.MustChangePassword"/> cleared, the security stamp rotated (every earlier cookie, this one included,
    /// stops working and its session row closes as Revoked) and one <see cref="AuditEventTypes.PasswordChanged"/> row that says whether the change was forced.
    /// The caller re-issues the session. A wrong current password changes nothing and is not counted toward lockout (the caller is already signed in).
    /// </summary>
    public async Task<UserAccount> ChangeOwnPasswordAsync(Guid userAccountId, string? currentPassword, string? newPassword, CancellationToken cancellationToken = default)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var account = await LoadLockedAsync(userAccountId, cancellationToken);
        if (account.PasswordHash is null || string.IsNullOrEmpty(currentPassword) || !Pbkdf2PasswordHasher.Verify(currentPassword, account.PasswordHash))
            throw new InvalidCurrentPasswordException();
        if ((newPassword ?? string.Empty).Length < DeploymentSetupService.MinimumPasswordLength) throw new NewPasswordRejectedException("password_too_short");
        if (newPassword == currentPassword) throw new NewPasswordRejectedException("password_unchanged");

        var wasForced = account.MustChangePassword;
        account.PasswordHash = Pbkdf2PasswordHasher.Hash(newPassword!);
        account.MustChangePassword = false;
        account.TemporaryPasswordExpiresAtUtc = null;   // ALV-N027 (U-047): the chosen password is permanent
        BumpSecurityStamp(account);
        await AuditSessionStore.RevokeOpenAsync(db, account.Id, account.Id, DateTimeOffset.UtcNow, cancellationToken);
        AddAudit(AuditEventTypes.PasswordChanged, account.Id, account.Id,
            wasForced ? "Password changed by the account holder (required change at first sign-in)." : "Password changed by the account holder.");
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return account;
    }

    /// <summary>Invalidates every existing session for the account by rotating its security stamp.</summary>
    public async Task RevokeAllSessionsAsync(Guid targetUserAccountId, Guid performedByUserAccountId, CancellationToken cancellationToken = default)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        try
        {
            var account = await LoadLockedAsync(targetUserAccountId, cancellationToken);
            var actorNote = await ApplyTargetRulesAsync(performedByUserAccountId, account, AccountAction.RevokeSessions, cancellationToken);
            BumpSecurityStamp(account);
            await AuditSessionStore.RevokeOpenAsync(db, account.Id, performedByUserAccountId, DateTimeOffset.UtcNow, cancellationToken);   // ALV-N025 (BR-01): the stamp rotated: open sessions close as Revoked, in this save
            AddAudit(AuditEventTypes.SessionsRevoked, account.Id, performedByUserAccountId, $"All sessions revoked for '{account.Username}'.{actorNote}");
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        catch (AccountTargetNotAllowedException ex)
        {
            await RefuseAsync(transaction, performedByUserAccountId, targetUserAccountId, ex.Rule, cancellationToken);
            throw;
        }
    }

    // ---------- helpers ----------

    /// <summary>
    /// R03 (review finding ALV-001-C01-R02-02): the shared lockout boundary an authentication-
    /// adjacent failure counts against - extracted from <see cref="LoginAsync"/>'s original
    /// inline logic so <see cref="BeginMfaEnrollmentAsync"/>'s step-up password check can share
    /// the exact same threshold/lockout state rather than being a separate, unthrottled password
    /// oracle. Increments the account's <see cref="UserAccount.FailedLoginAttempts"/> counter
    /// (atomically, via <c>ExecuteUpdateAsync</c>) and locks the account if the threshold is
    /// reached. Returns the new lockout timestamp if this call is the one that crossed the
    /// threshold, otherwise null. Caller is responsible for wrapping this in a transaction and
    /// calling <c>SaveChangesAsync</c> (this method only adds the audit entry to the pending
    /// change set, matching <c>AddAudit</c>'s existing convention).
    /// </summary>
    private async Task<DateTimeOffset?> RecordFailedAuthenticationAttemptAsync(
        Guid accountId, string username, string auditEventType, string attemptKind, CancellationToken cancellationToken)
    {
        await db.UserAccounts.Where(u => u.Id == accountId)
            .ExecuteUpdateAsync(s => s.SetProperty(u => u.FailedLoginAttempts, u => u.FailedLoginAttempts + 1), cancellationToken);
        var afterIncrement = await db.UserAccounts.AsNoTracking().SingleAsync(u => u.Id == accountId, cancellationToken);

        AddAudit(auditEventType, accountId, accountId,
            $"Failed {attemptKind} attempt {afterIncrement.FailedLoginAttempts} of {MaxFailedLoginAttempts} for '{username}'.");

        if (afterIncrement.FailedLoginAttempts >= MaxFailedLoginAttempts)
        {
            var lockoutUntil = DateTimeOffset.UtcNow.Add(LockoutDuration);
            var rowsLocked = await db.UserAccounts
                .Where(u => u.Id == accountId && (u.LockedOutUntilUtc == null || u.LockedOutUntilUtc <= DateTimeOffset.UtcNow))
                .ExecuteUpdateAsync(s => s.SetProperty(u => u.LockedOutUntilUtc, lockoutUntil), cancellationToken);
            if (rowsLocked > 0)
            {
                AddAudit(AuditEventTypes.AccountLockedOut, accountId, accountId,
                    $"Account '{username}' locked out until {lockoutUntil:O} after {afterIncrement.FailedLoginAttempts} failed attempts.");
                return lockoutUntil;
            }
        }
        return null;
    }

    /// <summary>Rearms a stale lock (clears it if expired) and returns the account's current
    /// lockout timestamp, if still actively locked. Shared by <see cref="LoginAsync"/> and
    /// <see cref="BeginMfaEnrollmentAsync"/>'s step-up check - both must rearm before deciding
    /// whether an attempt is currently blocked.</summary>
    private async Task<DateTimeOffset?> RearmAndCheckLockoutAsync(Guid accountId, CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        await db.UserAccounts.Where(u => u.Id == accountId && u.LockedOutUntilUtc != null && u.LockedOutUntilUtc <= now)
            .ExecuteUpdateAsync(s => s
                .SetProperty(u => u.FailedLoginAttempts, 0)
                .SetProperty(u => u.LockedOutUntilUtc, (DateTimeOffset?)null), cancellationToken);
        var current = await db.UserAccounts.AsNoTracking().SingleAsync(u => u.Id == accountId, cancellationToken);
        return current.LockedOutUntilUtc is { } lockedUntil && lockedUntil > now ? lockedUntil : null;
    }

    private static void BumpSecurityStamp(UserAccount account) => account.SecurityStamp = Guid.NewGuid();

    // ---------- ALV-N017: the account-administration safety rules ----------

    /// <summary>Loads the account and holds an update lock on its row until the transaction ends, so the rules below are checked against the row as it will be written (a role change cannot slip in between).</summary>
    private async Task<UserAccount> LoadLockedAsync(Guid id, CancellationToken ct) =>
        await db.UserAccounts.FromSqlInterpolated($"SELECT * FROM [UserAccounts] WITH (UPDLOCK, ROWLOCK) WHERE [Id] = {id}").SingleOrDefaultAsync(ct)
            ?? throw new AccountNotFoundException(id);

    /// <summary>
    /// Refuses any self-disable first (ALV-N027, U-053, every role). Then, when the acting account is not an administrator, applies the target rules (<see cref="AccountTargetRules"/>); throws <see cref="AccountTargetNotAllowedException"/> when one fails. Returns the note appended to
    /// the audit entry of an allowed action by a non-administrator (the actor's role), or an empty string. An actor that is not an account (a test or a job passing an unknown id) is not restricted here: every
    /// request that reaches this method has an authenticated, existing account behind it.
    /// </summary>
    private async Task<string> ApplyTargetRulesAsync(Guid actorId, UserAccount target, AccountAction action, CancellationToken ct)
    {
        // ALV-N027 (U-053): no signed-in account may disable itself, whatever its role - checked BEFORE the administrator shortcut, so an administrator, the
        // Deployment Administrator and the Practice Owner are refused too. Same rule code, status and refusal audit as the non-administrator rule. Another
        // authorized account can still disable it, under the last-administrator, Deployment Administrator and Practice Owner rules.
        if (action == AccountAction.Disable && actorId == target.Id) throw new AccountTargetNotAllowedException(AccountTargetRules.SelfDisable);
        var actor = await db.UserAccounts.AsNoTracking().SingleOrDefaultAsync(u => u.Id == actorId, ct);
        if (actor is null || actor.Role == Role.Admin) return "";
        var effective = permissions ?? throw new InvalidOperationException("The effective-permission service is required when a non-administrator administers accounts.");
        var failed = await AccountTargetRules.EvaluateAsync(effective, actor, target, action, ct);
        if (failed is not null) throw new AccountTargetNotAllowedException(failed);
        return $" Performed by a {actor.Role} under the account target rules.";
    }

    private static string RuleOf(Exception ex) => ex switch
    {
        LastAdminException => "last_admin",
        AdminGuardBusyException => "admin_guard_busy",
        AccountTargetNotAllowedException t => t.Rule,
        OwnerTransferRequiredException => PracticeOwnerGuard.TransferRequired,
        _ => "refused",
    };

    /// <summary>Undoes the refused operation and records the refusal on its own (ids and the rule only), so nothing is half-applied and the attempt is still on record.</summary>
    private async Task RefuseAsync(Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction transaction, Guid actorId, Guid targetId, string rule, CancellationToken ct)
    {
        await transaction.RollbackAsync(ct);
        db.ChangeTracker.Clear();
        var actor = await db.UserAccounts.AsNoTracking().SingleOrDefaultAsync(u => u.Id == actorId, ct);
        await AccountTargetRules.RecordRefusalAsync(db, actorId, actor?.Role ?? Role.Unassigned, targetId, rule, ct);
    }

    // ALV-002-C01: every account/role audit write in this service now goes through the shared
    // AuditService primitive - this wrapper exists only so all 20+ existing call sites keep their
    // exact original call shape (no behavior or schema change for STORY-002/ALV-001-C01's own
    // passing tests), while genuinely routing through the shared path other domains will use too.
    private void AddAudit(string eventType, Guid targetUserAccountId, Guid? performedByUserAccountId, string details) =>
        AuditService.Record(db, eventType, entityType: "UserAccount", targetUserAccountId, performedByUserAccountId, details);

    private static bool IsUniqueConstraintViolation(DbUpdateException ex) =>
        ex.InnerException is SqlException sqlEx &&
        sqlEx.Errors.Cast<SqlError>().Any(e => e.Number is UniqueConstraintViolation or UniqueIndexViolation);

    private const int PrimaryKeyViolation = 2627; // SQL Server reuses 2627 for both PK and unique-constraint violations

    private static bool IsPrimaryKeyViolation(DbUpdateException ex) =>
        ex.InnerException is SqlException sqlEx &&
        sqlEx.Errors.Cast<SqlError>().Any(e => e.Number == PrimaryKeyViolation);
}
