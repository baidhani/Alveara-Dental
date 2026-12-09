using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.Identity;

/// <summary>
/// ALV-N033 (U-051): administrator-assisted staff MFA reset (docs/design/ALV-N033_PRE_IMPLEMENTATION_BRIEF.md, revision 4).
/// This file: the administrator actions, reset (5.2) and reissue (5.3). <c>MfaRecoveryService.Verify.cs</c>: the employee's verification (4.4) and the binding check.
/// Order for both actions (5.1): actor condition, step-up, then one transaction taking the administrator guard, the Practice Owner designation and the target row
/// (in that lock order), then the target rules (3.2), then the state. Refusals follow the layer table in section 6.
/// Failure modes handled: a refused rule or state rolls the whole transaction back and records the refusal on its own (ids and the rule only); a database failure
/// inside the transaction rolls back and propagates (the caller's 500/503 mapping); the code is returned once and never logged or audited.
/// Not handled here: rate limiting, CSRF and the permission check (route filters), and gate enforcement (the recovery gate middleware).
/// </summary>
public sealed partial class MfaRecoveryService(AlveraDbContext db, AccountService accounts, ILogger<MfaRecoveryService> logger, IPracticeClock? clock = null)
{
    private const string EntityType = "UserAccount";

    /// <summary>Test hook: runs inside the verify transaction, after the stamp rotation and before the AuditSessions insert (brief 10.1, commit-before-cookie).</summary>
    public Func<Task>? BeforeVerifySessionInsert { get; set; }

    /// <summary>Test hook: runs after the administrator's step-up passed and before the action's transaction (the actor's factor changes here in the tests).</summary>
    public Func<Task>? AfterActorStepUp { get; set; }

    /// <summary>Test hook: runs in verify after the code matched and before its transaction starts (verify-versus-reissue race, both orders).</summary>
    public Func<Task>? BeforeVerifyTransaction { get; set; }

    /// <summary>Test hook: runs inside the reset/reissue transaction, just before its save (brief 5.5, injected fault before commit).</summary>
    public Func<Task>? BeforeAdministratorActionSave { get; set; }

    private DateTimeOffset Now => clock?.UtcNow ?? DateTimeOffset.UtcNow;

    public async Task<MfaResetResult> ResetAsync(Guid actorId, Guid targetId, MfaRecoveryRequest request, CancellationToken ct = default)
    {
        var actor = await AuthorizeActorAsync(actorId, request, ct);
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        try
        {
            var target = await LockTargetAndApplyRulesAsync(actor, targetId, ct);
            if (target.MfaRecoveryRequired) return new MfaResetResult(false, null, null);   // 5.2 row 1: the first code stays valid; nothing touched, no audit
            if (!target.MfaEnabled) throw MfaRecoveryException.NotEnabled();               // 5.2 row 3 (pending-only included)

            var now = Now;
            target.MfaEnabled = false;
            target.MfaSecretProtected = null;
            target.PendingMfaSecretProtected = null;
            target.MustEnrollMfa = true;
            target.MfaRecoveryRequired = true;
            var codesRevoked = await db.Set<MfaRecoveryCode>().Where(c => c.UserAccountId == target.Id).ExecuteDeleteAsync(ct);   // active and pending
            target.SecurityStamp = Guid.NewGuid();
            await AuditSessionStore.RevokeOpenAsync(db, target.Id, actor.Id, now, ct);
            var (handoff, code) = NewHandoff(target.Id, actor.Id, request, MfaRecoveryHandoffKind.Reset, now);
            AuditService.Record(db, AuditEventTypes.MfaResetByAdministrator, EntityType, target.Id, actor.Id,
                $"MFA reset by an administrator: reason={request.ReasonCode}; verification={request.VerificationMethod}; recoveryCodesRevoked={codesRevoked}; handoff={handoff.Id}; expiresAtUtc={handoff.ExpiresAtUtc:O}.");
            if (BeforeAdministratorActionSave is { } hook) await hook();
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return new MfaResetResult(true, code, handoff.ExpiresAtUtc);
        }
        catch (Exception ex) when (IsRefusal(ex))
        {
            await RefuseAsync(transaction, actor, targetId, RuleOf(ex), ct);
            throw;
        }
    }

    public async Task<MfaReissueResult> ReissueAsync(Guid actorId, Guid targetId, MfaRecoveryRequest request, CancellationToken ct = default)
    {
        var actor = await AuthorizeActorAsync(actorId, request, ct);
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        try
        {
            var target = await LockTargetAndApplyRulesAsync(actor, targetId, ct);
            if (!target.MfaRecoveryRequired) throw MfaRecoveryException.NotInRecovery();

            var now = Now;
            var current = await db.MfaRecoveryHandoffs.AsNoTracking()
                .SingleOrDefaultAsync(h => h.UserAccountId == target.Id && h.CompletedAtUtc == null && h.VoidedAtUtc == null, ct);
            // the prior state comes from the current handoff, or else the most recent one (a voided handoff is not current); only an account with no handoff history
            // at all is the data anomaly worth a warning
            var previous = current ?? await db.MfaRecoveryHandoffs.AsNoTracking().Where(h => h.UserAccountId == target.Id)
                .OrderByDescending(h => h.IssuedAtUtc).ThenByDescending(h => h.Id).FirstOrDefaultAsync(ct);
            var previousState = previous is null ? "none" : (await DeriveStateAsync(previous, now, ct)).ToString();
            if (previous is null)
                logger.LogWarning("mfa_recovery_handoff_missing error_class={ErrorClass} user_id={UserId}", "MfaRecoveryHandoffMissing", target.Id);
            if (current is not null)   // voided BEFORE the new row is inserted, so the one-current index never sees two
                await db.MfaRecoveryHandoffs.Where(h => h.Id == current.Id && h.CompletedAtUtc == null && h.VoidedAtUtc == null)
                    .ExecuteUpdateAsync(s => s.SetProperty(h => h.VoidedAtUtc, now).SetProperty(h => h.VoidReason, (MfaRecoveryVoidReason?)MfaRecoveryVoidReason.Reissued), ct);

            target.PendingMfaSecretProtected = null;                                                                   // review point 2: the next bound session starts afresh
            await db.Set<MfaRecoveryCode>().Where(c => c.UserAccountId == target.Id && c.IsPending).ExecuteDeleteAsync(ct);
            target.SecurityStamp = Guid.NewGuid();
            await AuditSessionStore.RevokeOpenAsync(db, target.Id, actor.Id, now, ct);                               // ends any bound session and its binding
            var (handoff, code) = NewHandoff(target.Id, actor.Id, request, MfaRecoveryHandoffKind.Reissue, now);
            AuditService.Record(db, AuditEventTypes.MfaRecoveryHandoffReissued, EntityType, target.Id, actor.Id,
                $"MFA recovery code reissued: previousHandoff={previous?.Id.ToString() ?? "none"}; previousState={previousState}; handoff={handoff.Id}; reason={request.ReasonCode}; verification={request.VerificationMethod}; expiresAtUtc={handoff.ExpiresAtUtc:O}.");
            if (BeforeAdministratorActionSave is { } hook) await hook();
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return new MfaReissueResult(code, handoff.ExpiresAtUtc);
        }
        catch (Exception ex) when (IsRefusal(ex))
        {
            await RefuseAsync(transaction, actor, targetId, RuleOf(ex), ct);
            throw;
        }
    }

    /// <summary>
    /// Section 3.1 and the layer table: the actor must hold an active authenticator (checked first, explicitly, because the MFA step-up returns silently without one),
    /// then the password, then a current authenticator code. All before any target lookup.
    /// </summary>
    private async Task<UserAccount> AuthorizeActorAsync(Guid actorId, MfaRecoveryRequest request, CancellationToken ct)
    {
        var actor = await db.UserAccounts.AsNoTracking().SingleOrDefaultAsync(u => u.Id == actorId, ct) ?? throw new AccountNotFoundException(actorId);
        if (!actor.MfaEnabled || actor.MfaSecretProtected is null)
        {
            await AccountTargetRules.RecordRefusalAsync(db, actor.Id, actor.Role, actor.Id, MfaRecoveryException.ActorMfaRequired, ct);
            throw MfaRecoveryException.ActorNeedsMfa();
        }
        await accounts.ReauthenticateAsync(actor.Id, request.CurrentPassword, ct);
        await accounts.ReauthenticateMfaAsync(actor.Id, request.MfaCode, ct);
        if (AfterActorStepUp is { } hook) await hook();
        return actor;
    }

    /// <summary>
    /// Lock order (5.1): administrator guard, then the designation (read under UPDLOCK, HOLDLOCK), then the ACTOR and TARGET account rows in ascending id order
    /// (the shared 18.3a helper); after that the target's handoff and sessions (account first, as in every recovery path). Under the actor's lock the factor that
    /// passed step-up must still be the actor's active factor (review correction): a factor removed or replaced during the request refuses
    /// <c>actor_mfa_required</c> instead of letting the silent no-MFA return of the step-up pass. Then the target rules (3.2).
    /// </summary>
    private async Task<UserAccount> LockTargetAndApplyRulesAsync(UserAccount actor, Guid targetId, CancellationToken ct)
    {
        await AdminAvailabilityGuard.AcquireAsync(db, ct);
        var targetIsOwner = await PracticeOwnerGuard.IsOwnerAccountAsync(db, targetId, ct);
        await PracticeOwnerGuard.LockAccountsAsync(db, [actor.Id, targetId], ct);
        var actorFactor = await db.UserAccounts.AsNoTracking().Where(u => u.Id == actor.Id)
            .Select(u => new { u.MfaEnabled, u.MfaSecretProtected }).SingleOrDefaultAsync(ct);
        if (actorFactor is null || !actorFactor.MfaEnabled || actorFactor.MfaSecretProtected is null || actorFactor.MfaSecretProtected != actor.MfaSecretProtected)
            throw MfaRecoveryException.ActorNeedsMfa();
        var target = await db.UserAccounts.FromSqlInterpolated($"SELECT * FROM [UserAccounts] WITH (UPDLOCK, ROWLOCK) WHERE [Id] = {targetId}").SingleOrDefaultAsync(ct)
            ?? throw new AccountNotFoundException(targetId);
        if (MfaResetTargetRules.Evaluate(actor, target, targetIsOwner) is { } rule) throw new AccountTargetNotAllowedException(rule);
        return target;
    }

    private (MfaRecoveryHandoff Handoff, string Code) NewHandoff(Guid targetId, Guid actorId, MfaRecoveryRequest request, MfaRecoveryHandoffKind kind, DateTimeOffset now)
    {
        var code = MfaRecoveryHandoffCode.Generate();
        var handoff = new MfaRecoveryHandoff
        {
            Id = Guid.NewGuid(),
            UserAccountId = targetId,
            CodeHash = MfaRecoveryHandoffCode.Hash(code),
            IssuedAtUtc = now,
            ExpiresAtUtc = now.Add(MfaRecoveryHandoffCode.Lifetime),
            IssuedByUserAccountId = actorId,
            ReasonCode = request.ReasonCode,
            VerificationMethod = request.VerificationMethod,
            Kind = kind,
        };
        db.MfaRecoveryHandoffs.Add(handoff);
        return (handoff, code);
    }

    private static bool IsRefusal(Exception ex) =>
        ex is AccountTargetNotAllowedException or AdminGuardBusyException
        || ex is MfaRecoveryException { Code: MfaRecoveryException.MfaNotEnabled or MfaRecoveryException.NotRequired or MfaRecoveryException.ActorMfaRequired };

    private static string RuleOf(Exception ex) => ex switch
    {
        AccountTargetNotAllowedException t => t.Rule,
        AdminGuardBusyException => "admin_guard_busy",
        MfaRecoveryException m => m.Code,
        _ => "refused",
    };

    /// <summary>Undoes the refused action and records the refusal on its own (ids and the rule only), so nothing is half-applied and the attempt is still on record.</summary>
    private async Task RefuseAsync(IDbContextTransaction transaction, UserAccount actor, Guid targetId, string rule, CancellationToken ct)
    {
        await transaction.RollbackAsync(ct);
        db.ChangeTracker.Clear();
        var recordedTarget = rule == MfaRecoveryException.ActorMfaRequired ? actor.Id : targetId;   // section 6: the actor-condition refusal names the actor
        await AccountTargetRules.RecordRefusalAsync(db, actor.Id, actor.Role, recordedTarget, rule, ct);
    }
}
