using Microsoft.EntityFrameworkCore;

namespace Alveara.Api.Architecture.Identity;

/// <summary>ALV-N027 (Amendment A2): a reissue was refused before anything changed. <see cref="Rule"/> is the stable code the client and the audit use.</summary>
public class TemporaryPasswordReissueRefusedException(string rule, string message) : Exception(message)
{
    public string Rule { get; } = rule;
}

/// <summary>ALV-N027 (Amendment A2): the new temporary password (shown once, never stored in plain text) and when it stops signing in.</summary>
public sealed record TemporaryPasswordReissue(Guid UserAccountId, string TemporaryPassword, DateTimeOffset ExpiresAtUtc);

/// <summary>
/// ALV-N027 (U-047, Amendment A2): the onboarding temporary-password lifecycle. Kept in its own file so AccountService (grandfathered over the size ceiling)
/// does not grow; it shares that class's locked-load, target-rule and refusal helpers.
/// <list type="bullet">
/// <item>Expiry: a temporary password stops signing in at issue time + 240 h (<see cref="StaffMemberService.TemporaryPasswordLifetime"/>); "at or after the
/// expiry instant" is expired.</item>
/// <item>Reissue: only for an enabled, onboarding-pending (<see cref="UserAccount.MustChangePassword"/>) account that is not the Deployment Administrator,
/// under the existing account-target rules. Under the target row's update lock, in one transaction: new hash, forced change kept, expiry reset, lockout
/// cleared, security stamp rotated, open sessions revoked, every outstanding reset token invalidated, one <c>TemporaryPasswordReissued</c> row (ids only).
/// Concurrent reissues serialize on the lock, so the later commit's password is the only one that works.</item>
/// </list>
/// Failure behaviour: any refusal rolls back and records one PHI-free refusal row with its rule code; a database failure rolls back and propagates (nothing
/// half-applied, nothing to retry automatically - the administrator presses the button again). The password never reaches a log or an audit row.
/// </summary>
public partial class AccountService
{
    public const string TemporaryPasswordNotPending = "temporary_password_not_pending";
    public const string ReissueAccountDisabled = "account_disabled";
    public const string DeploymentAccountRecoveryRequired = "deployment_account_recovery_required";

    /// <summary>True when the account is still onboarding and its temporary password's expiry instant has been reached.</summary>
    internal bool IsTemporaryPasswordExpired(UserAccount account) =>
        account.MustChangePassword && account.TemporaryPasswordExpiresAtUtc is { } expires && expires <= Now;

    public async Task<TemporaryPasswordReissue> ReissueTemporaryPasswordAsync(Guid targetUserAccountId, Guid performedByUserAccountId, CancellationToken cancellationToken = default)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        try
        {
            var account = await LoadLockedAsync(targetUserAccountId, cancellationToken);
            // The context may already track an older copy of this row (identity resolution returns it, with stale values): re-read it under the lock, so the
            // rules and the writes below see the row as stored (otherwise "clear the failed count" can match the stale copy and save nothing).
            await db.Entry(account).ReloadAsync(cancellationToken);
            if (account.AccountKind == AccountKind.DeploymentAdministrator)
                throw new TemporaryPasswordReissueRefusedException(DeploymentAccountRecoveryRequired,
                    "The Deployment Administrator is recovered from the server console, not by a temporary password.");
            if (account.IsDisabled)
                throw new TemporaryPasswordReissueRefusedException(ReissueAccountDisabled, "Enable this account before reissuing its temporary password.");
            if (!account.MustChangePassword)
                throw new TemporaryPasswordReissueRefusedException(TemporaryPasswordNotPending,
                    "This person has already chosen their own password. Issue a password reset instead.");
            var actorNote = await ApplyTargetRulesAsync(performedByUserAccountId, account, AccountAction.ReissueTemporaryPassword, cancellationToken);

            var password = TemporaryPasswordGenerator.Generate();
            var now = Now;
            account.PasswordHash = Pbkdf2PasswordHasher.Hash(password);
            account.MustChangePassword = true;
            account.TemporaryPasswordExpiresAtUtc = now + StaffMemberService.TemporaryPasswordLifetime;
            account.FailedLoginAttempts = 0;
            account.LockedOutUntilUtc = null;
            BumpSecurityStamp(account);
            await db.Set<PasswordResetToken>().Where(t => t.UserAccountId == account.Id && t.UsedAtUtc == null)
                .ExecuteUpdateAsync(s => s.SetProperty(t => t.UsedAtUtc, now), cancellationToken);   // an outstanding reset token no longer works
            await Alveara.Api.Architecture.Auditing.AuditSessionStore.RevokeOpenAsync(db, account.Id, performedByUserAccountId, now, cancellationToken);
            AddAudit(AuditEventTypes.TemporaryPasswordReissued, account.Id, performedByUserAccountId, $"A temporary password was reissued; it must be changed at first sign-in.{actorNote}");
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return new TemporaryPasswordReissue(account.Id, password, account.TemporaryPasswordExpiresAtUtc.Value);
        }
        catch (TemporaryPasswordReissueRefusedException ex)
        {
            await RefuseAsync(transaction, performedByUserAccountId, targetUserAccountId, ex.Rule, cancellationToken);
            throw;
        }
        catch (AccountTargetNotAllowedException ex)
        {
            await RefuseAsync(transaction, performedByUserAccountId, targetUserAccountId, ex.Rule, cancellationToken);
            throw;
        }
    }
}
