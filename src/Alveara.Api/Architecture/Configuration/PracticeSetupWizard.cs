using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Alveara.Api.Architecture.Configuration;

/// <summary>
/// ALV-N034 (combined pre-ALV-N028 brief rev4, section 3; decision D-2): the guided Practice Setup wizard's progress. One practice-level row
/// (<see cref="SingletonId"/>), so an ownership transfer mid-setup hands the progress to the new Practice Owner. It holds no configuration: every step writes
/// through the existing configuration APIs; this row records only where the owner is and whether setup was finished or dismissed.
/// </summary>
public class PracticeSetupProgress
{
    public static readonly Guid SingletonId = new("00000000-0000-0000-0000-00000000a534");
    public Guid Id { get; set; } = SingletonId;
    public string State { get; set; } = PracticeSetupStates.NotStarted;
    /// <summary>The last step the owner opened, 1 to <see cref="PracticeSetupSteps.Count"/>; null before the first visit.</summary>
    public int? LastStep { get; set; }
    public DateTimeOffset? StartedAtUtc { get; set; }
    public DateTimeOffset? CompletedAtUtc { get; set; }
    public DateTimeOffset? DismissedAtUtc { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }
    public Guid? UpdatedByUserAccountId { get; set; }
}

public static class PracticeSetupStates
{
    public const string NotStarted = "NotStarted";
    public const string InProgress = "InProgress";
    public const string Completed = "Completed";
    public const string Dismissed = "Dismissed";
}

public static class PracticeSetupSteps
{
    /// <summary>Practice, staff, providers, operatories, appointment types, availability, review (PD-04 lines 35 to 62).</summary>
    public const int Count = 7;
}

public static class PracticeSetupActions
{
    public const string Visit = "visit";
    public const string Finish = "finish";
    public const string Dismiss = "dismiss";
}

/// <summary>What a wizard request did: the new values and the audit event it needs, if any (null when nothing changed that is audited).</summary>
public sealed record PracticeSetupTransition(string State, int? LastStep, string? AuditEvent);

/// <summary>
/// The wizard's state rules, pure so every case is unit-tested. Visiting a step starts the wizard (audited once) or resumes it after a dismissal (audited);
/// Finish completes it once (a repeated Finish is a no-op); Dismiss keeps all progress and is a no-op once completed. Completed is never undone.
/// </summary>
public static class PracticeSetupRules
{
    public static PracticeSetupTransition Apply(string state, int? lastStep, string? action, int? step)
    {
        switch (action)
        {
            case PracticeSetupActions.Visit:
                if (step is not { } s || s < 1 || s > PracticeSetupSteps.Count)
                    throw new ConfigurationException("setup_step_invalid", $"The step must be between 1 and {PracticeSetupSteps.Count}.");
                return state switch
                {
                    PracticeSetupStates.NotStarted => new(PracticeSetupStates.InProgress, s, AuditEventTypes.PracticeSetupStarted),
                    PracticeSetupStates.Dismissed => new(PracticeSetupStates.InProgress, s, AuditEventTypes.PracticeSetupResumed),
                    _ => new(state, s, null),
                };
            case PracticeSetupActions.Finish:
                return state == PracticeSetupStates.Completed
                    ? new(state, lastStep, null)
                    : new(PracticeSetupStates.Completed, PracticeSetupSteps.Count, AuditEventTypes.PracticeSetupFinished);
            case PracticeSetupActions.Dismiss:
                return state is PracticeSetupStates.Completed or PracticeSetupStates.Dismissed
                    ? new(state, lastStep, null)
                    : new(PracticeSetupStates.Dismissed, lastStep, AuditEventTypes.PracticeSetupDismissed);
            default:
                throw new ConfigurationException("setup_action_invalid", "The action must be visit, finish or dismiss.");
        }
    }
}

public sealed record PracticeSetupView(string State, int? LastStep, DateTimeOffset? StartedAtUtc, DateTimeOffset? CompletedAtUtc, DateTimeOffset? DismissedAtUtc);

/// <summary>Thrown when the caller is not the active Practice Owner (answered 403 <c>not_practice_owner</c>; the refusal is audited first).</summary>
public sealed class NotPracticeOwnerException() : Exception("Only the Practice Owner can use the guided practice setup.");

/// <summary>
/// ALV-N034: reads and changes the wizard progress for the active Practice Owner only (server-enforced; the wizard grants no configuration permission).
/// A change runs in one serializable transaction with the row locked, so concurrent requests apply one after the other under <see cref="PracticeSetupRules"/>;
/// the audit entry is written in the same transaction. A refusal is audited on its own (ids only) before the 403.
/// Failure modes handled: not the owner (403), invalid action or step (400), first-row race (retried once as an update). A database failure surfaces with its own
/// error class from the shared save; nothing is swallowed.
/// </summary>
public sealed class PracticeSetupWizardService(AlveraDbContext db, IPracticeClock clock)
{
    public async Task<PracticeSetupView> GetAsync(Guid actor, CancellationToken ct)
    {
        await RequireOwnerAsync(actor, "read", ct);
        var row = await db.PracticeSetupProgress.AsNoTracking().SingleOrDefaultAsync(ct);
        return row is null ? new(PracticeSetupStates.NotStarted, null, null, null, null) : View(row);
    }

    public async Task<PracticeSetupView> ChangeAsync(Guid actor, string? action, int? step, CancellationToken ct)
    {
        await RequireOwnerAsync(actor, action ?? "change", ct);
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                return await ChangeOnceAsync(actor, action, step, ct);
            }
            catch (Exception ex) when (attempt < MaxAttempts && IsRetryable(ex))
            {
                db.ChangeTracker.Clear();   // another request created the row first, or the database chose this request as a deadlock victim: apply it again
            }
        }
    }

    /// <summary>Retry bound: the first-row race and a serializable deadlock are resolved by re-running the whole transaction, at most this many times in all.</summary>
    private const int MaxAttempts = 3;

    /// <summary>Only a duplicate key (2627, 2601) on the singleton row or a deadlock (1205) is retried; every other failure surfaces unchanged.</summary>
    private static bool IsRetryable(Exception ex)
    {
        for (var e = ex; e is not null; e = e.InnerException)
            if (e is Microsoft.Data.SqlClient.SqlException { Number: 2627 or 2601 or 1205 }) return true;
        return false;
    }

    private async Task<PracticeSetupView> ChangeOnceAsync(Guid actor, string? action, int? step, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
        var row = await db.PracticeSetupProgress.FromSqlInterpolated($"SELECT * FROM [PracticeSetupProgress] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {PracticeSetupProgress.SingletonId}")
            .SingleOrDefaultAsync(ct);
        var isNew = row is null;
        row ??= new PracticeSetupProgress();
        var t = PracticeSetupRules.Apply(row.State, row.LastStep, action, step);
        var now = clock.UtcNow;
        if (t.State != row.State || t.LastStep != row.LastStep || isNew)
        {
            if (t.State == PracticeSetupStates.InProgress && row.StartedAtUtc is null) row.StartedAtUtc = now;
            if (t.State == PracticeSetupStates.Completed && row.State != PracticeSetupStates.Completed) row.CompletedAtUtc = now;
            if (t.State == PracticeSetupStates.Dismissed && row.State != PracticeSetupStates.Dismissed) row.DismissedAtUtc = now;
            row.State = t.State;
            row.LastStep = t.LastStep;
            row.UpdatedAtUtc = now;
            row.UpdatedByUserAccountId = actor;
            if (isNew) db.PracticeSetupProgress.Add(row);
        }
        if (t.AuditEvent is { } evt)
            AuditService.Record(db, evt, nameof(PracticeSetupProgress), PracticeSetupProgress.SingletonId, actor, $"state={t.State}; step={t.LastStep?.ToString() ?? "none"}");
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return View(row);
    }

    private async Task RequireOwnerAsync(Guid actor, string attempted, CancellationToken ct)
    {
        var isOwner = await db.PracticeOwnerDesignations.AsNoTracking()
            .AnyAsync(d => d.EndedAtUtc == null && d.StaffProfile!.UserAccountId == actor && d.StaffProfile.IsActive, ct);
        if (isOwner) return;
        db.ChangeTracker.Clear();
        AuditService.Record(db, AuditEventTypes.PracticeSetupRefused, nameof(PracticeSetupProgress), PracticeSetupProgress.SingletonId, actor,
            $"rule=not_practice_owner; attempted={Sanitize(attempted)}");
        await db.SaveChangesAsync(ct);
        throw new NotPracticeOwnerException();
    }

    /// <summary>The attempted action is caller input; only the known words are stored, anything else is recorded as "other".</summary>
    private static string Sanitize(string attempted) =>
        attempted is "read" or "change" or PracticeSetupActions.Visit or PracticeSetupActions.Finish or PracticeSetupActions.Dismiss ? attempted : "other";

    private static PracticeSetupView View(PracticeSetupProgress r) => new(r.State, r.LastStep, r.StartedAtUtc, r.CompletedAtUtc, r.DismissedAtUtc);
}
