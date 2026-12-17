using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Logging;
using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Procedures;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.Treatment;

/// <summary>
/// STORY-015: treatment plans (writes here; the reads for screens are in <c>TreatmentPlanService.Queries.cs</c> and the item rules are in <c>TreatmentPlanService.Items.cs</c>).
///
/// How the promises are kept:
/// - <b>A plan links to a diagnosis, procedures and fee estimates.</b> Every item names one of the patient's current diagnoses and one active catalog procedure, and copies the fee of the exact
///   catalog version in effect that day (the snapshot contract ALV-N005 built), so a later catalog fee change cannot alter what a plan says.
/// - <b>A wrong entry is refused with a message per field</b> (a missing or foreign diagnosis, an unknown or inactive procedure, a tooth that does not fit the procedure) before anything is stored.
/// - <b>Nothing is deleted or edited in place.</b> A wrong item is withdrawn with a reason and the right one added; a plan that should not stand is withdrawn with a reason.
/// - <b>Every change is logged in the same save</b> - the row, its history event (who, when, why) and a PHI-free audit entry - so a change cannot exist without its log entry; if anything in the
///   save fails (including the log) nothing is stored and the caller is told so (<c>save_failed</c>, 503) without internals.
/// - <b>Repeats are quiet and stale edits are refused</b>: the same save key returns what the first save made, withdrawing something already withdrawn changes nothing, and a change made from an
///   out-of-date copy is a conflict.
/// </summary>
public partial class TreatmentPlanService(AlveraDbContext db, IPracticeClock clock, ProcedureCatalogService catalog, ILogger<TreatmentPlanService>? logger = null)
{
    private DateOnly Today() => DateOnly.FromDateTime(clock.ToPracticeLocal(clock.UtcNow).DateTime);

    /// <summary>Creates a plan with its first proposed procedures in one save. The save key makes a retry return the plan the first save made.</summary>
    public async Task<PlanView> CreateAsync(Guid patientId, PlanInput input, Guid actor, CancellationToken ct)
    {
        if (!await db.Patients.AsNoTracking().AnyAsync(p => p.Id == patientId, ct)) throw PatientNotFound();
        var errors = new Dictionary<string, string>();
        var key = TreatmentPlanRules.CleanKey(errors, "idempotencyKey", input.IdempotencyKey);
        if (key is not null)
        {
            var existing = await db.TreatmentPlans.AsNoTracking().Where(p => p.PatientId == patientId && p.IdempotencyKey == key).Select(p => (Guid?)p.Id).FirstOrDefaultAsync(ct);
            if (existing is not null) return await GetAsync(existing.Value, ct);
        }

        var title = TreatmentPlanRules.CleanTitle(errors, "title", input.Title);
        var inputs = input.Items ?? [];
        if (inputs.Count == 0) errors["items"] = "Add at least one proposed procedure.";
        else if (inputs.Count > TreatmentPlanRules.ItemsMax) errors["items"] = $"A plan can start with at most {TreatmentPlanRules.ItemsMax} procedures; add the rest afterwards.";

        var built = new List<BuiltItem>();
        for (var i = 0; i < Math.Min(inputs.Count, TreatmentPlanRules.ItemsMax); i++)
        {
            var item = await BuildItemAsync(patientId, inputs[i], $"items[{i}].", errors, ct);
            if (item is null) continue;
            var twin = built.FindIndex(b => b.SameAs(item));
            if (twin >= 0) errors[$"items[{i}]"] = $"This is the same procedure for the same diagnosis and place as item {twin + 1}.";
            else built.Add(item);
        }
        if (errors.Count > 0) throw TreatmentPlanRules.Invalid(errors);

        var now = clock.UtcNow;
        var plan = new TreatmentPlan { Id = Guid.NewGuid(), PatientId = patientId, IdempotencyKey = key!, Title = title!, Status = TreatmentPlanStatuses.Proposed, CreatedAtUtc = now, CreatedByUserId = actor };
        db.TreatmentPlans.Add(plan);
        StageEvent(plan, 1, TreatmentPlanChanges.Created, null, title, null, actor, now, 1);
        AuditService.Record(db, "TreatmentPlanCreated", nameof(TreatmentPlan), plan.Id, actor, $"Treatment plan created with {built.Count} proposed procedure{(built.Count == 1 ? "" : "s")} (practice fee estimate {built.Sum(b => b.Fee):F2} USD).");
        var number = 0;
        foreach (var b in built)
        {
            number++;
            var item = StageItem(plan, number, $"{key}:{number}", b, actor, now);
            StageEvent(plan, number + 1, TreatmentPlanChanges.ItemAdded, item.Id, null, null, actor, now, 1);
            AuditService.Record(db, "TreatmentPlanItemAdded", nameof(TreatmentPlan), plan.Id, actor, $"Procedure {b.ProcedureCode} proposed in a treatment plan (practice fee estimate {b.Fee:F2} USD).");
        }
        await StageRevisionAsync(plan, 1, TreatmentPlanChanges.Created, built.Count + 1, null, actor, now, null, ct);       // revision 1 holds the plan as created
        try
        {
            await SaveAsync(plan.Id, ct);
        }
        catch (ConcurrencyConflictException)
        {
            // the same save arrived twice at the same moment (the unique key): the first one stands
            db.ChangeTracker.Clear();
            var winner = await db.TreatmentPlans.AsNoTracking().Where(p => p.PatientId == patientId && p.IdempotencyKey == key).Select(p => (Guid?)p.Id).FirstOrDefaultAsync(ct);
            if (winner is not null) return await GetAsync(winner.Value, ct);
            throw;
        }
        return await GetAsync(plan.Id, ct);
    }

    /// <summary>
    /// Changes the title. ALV-N023 (owner decision DR-5): a rename stays a revision and needs a brief reason, like Revise; the history keeps the reason and both titles (the revision before holds
    /// the old one). Saving the same title changes nothing; a withdrawn or finished plan cannot be renamed. (The reason is enforced here only: the database's reason check is not widened to
    /// Renamed because renames recorded before ALV-N023 have none.)
    /// </summary>
    public async Task<PlanView> RenameAsync(Guid planId, string? title, string? reason, string? rowVersion, Guid actor, CancellationToken ct)
    {
        var plan = await db.TreatmentPlans.SingleOrDefaultAsync(p => p.Id == planId, ct) ?? throw PlanNotFound();
        RequireProposed(plan);
        await RequireUnfinishedAsync(plan, ct);
        var errors = new Dictionary<string, string>();
        var t = TreatmentPlanRules.CleanTitle(errors, "title", title);
        if (errors.Count > 0) throw TreatmentPlanRules.Invalid(errors);
        var version = TreatmentPlanRules.ParseVersion(rowVersion);
        if (t == plan.Title) return await GetAsync(planId, ct);
        var why = TreatmentPlanRules.RequireReason(reason, "Say why this treatment plan is being renamed.");

        db.Entry(plan).Property(p => p.RowVersion).OriginalValue = version;
        var now = clock.UtcNow;
        plan.Title = t!;
        Touch(plan, actor, now);
        var eventNumber = await NextEventAsync(planId, ct);
        var revision = plan.CurrentRevision + 1;
        StageEvent(plan, eventNumber, TreatmentPlanChanges.Renamed, null, t, why, actor, now, revision);
        AuditService.Record(db, "TreatmentPlanRenamed", nameof(TreatmentPlan), planId, actor, $"Treatment plan {PlanRef(plan)} renamed (revision {revision}).", why);   // DR-7: no title
        await StageRevisionAsync(plan, revision, TreatmentPlanChanges.Renamed, eventNumber, why, actor, now, null, ct);
        await SaveAsync(planId, ct);
        return await GetAsync(planId, ct);
    }

    /// <summary>Withdraws a plan with a reason. Withdrawn is final; withdrawing a withdrawn plan changes nothing. Its items and history stay readable.</summary>
    public async Task<PlanView> WithdrawAsync(Guid planId, string? reason, string? rowVersion, Guid actor, CancellationToken ct)
    {
        await using var transaction = await HoldPlanRowAsync(planId, ct);   // ALV-N036 F-1/F-2: the plan row first, until commit
        var plan = await db.TreatmentPlans.SingleOrDefaultAsync(p => p.Id == planId, ct) ?? throw PlanNotFound();
        if (plan.Status == TreatmentPlanStatuses.Withdrawn) return await GetAsync(planId, ct);
        await RequireUnfinishedAsync(plan, ct);                                                                       // CR-3: a finished plan is never withdrawn
        var why = TreatmentPlanRules.RequireReason(reason, "Say why this treatment plan is being withdrawn.");
        db.Entry(plan).Property(p => p.RowVersion).OriginalValue = TreatmentPlanRules.ParseVersion(rowVersion);

        var now = clock.UtcNow;
        plan.Status = TreatmentPlanStatuses.Withdrawn;
        plan.WithdrawnAtUtc = now;
        plan.WithdrawnByUserId = actor;
        plan.WithdrawnReason = why;
        Touch(plan, actor, now);
        StageEvent(plan, await NextEventAsync(planId, ct), TreatmentPlanChanges.Withdrawn, null, null, why, actor, now);
        AuditService.Record(db, "TreatmentPlanWithdrawn", nameof(TreatmentPlan), planId, actor, $"Treatment plan {PlanRef(plan)} withdrawn.", why);
        await SaveAsync(planId, ct);
        await transaction.CommitAsync(ct);
        return await GetAsync(planId, ct);
    }

    // ---------- shared ----------

    private static TreatmentPlanException PatientNotFound() => new("patient_not_found", "That patient was not found.", 404);
    private static TreatmentPlanException PlanNotFound() => new("plan_not_found", "That treatment plan was not found.", 404);

    private static void RequireProposed(TreatmentPlan plan)
    {
        if (plan.Status == TreatmentPlanStatuses.Withdrawn) throw new TreatmentPlanException("plan_withdrawn", "That treatment plan has been withdrawn, so it cannot be changed.", 409);
    }

    /// <summary>
    /// ALV-N023 (PD-14, CR-3, owner addendum 01): a Completed or Closed plan that contains completed care is read-only except its history, its patient copy and the warned "Revise anyway";
    /// a Closed plan without completed care (empty, or all declined) stays correctable.
    /// </summary>
    private async Task RequireUnfinishedAsync(TreatmentPlan plan, CancellationToken ct, bool reviseAnyway = false)
    {
        if (reviseAnyway) return;
        var (state, locked) = await PlanStateAsync(plan, ct);
        if (locked) throw new TreatmentPlanException("plan_finished", TreatmentPlanStateRules.LockedMessage(state), 409);
    }

    internal async Task<(string State, bool Locked)> PlanStateAsync(TreatmentPlan plan, CancellationToken ct)
    {
        var items = await db.TreatmentPlanItems.AsNoTracking().Where(i => i.PlanId == plan.Id).Select(i => new { i.Id, i.WithdrawnAtUtc }).ToListAsync(ct);
        var states = await CurrentStatesAsync(plan.Id, ct);
        var facts = items.Select(i => new TreatmentPlanStateRules.ItemFacts(i.WithdrawnAtUtc is not null, AcceptanceOf(states.GetValueOrDefault(i.Id)), CompletionOf(states.GetValueOrDefault(i.Id)))).ToList();
        var state = TreatmentPlanStateRules.Derive(plan.Status, facts);
        return (state, TreatmentPlanStateRules.IsLocked(state, facts));
    }

    /// <summary>DR-7: how an audit row names a plan - by its reference code, never its title.</summary>
    private static string PlanRef(TreatmentPlan plan) => plan.ReferenceCode is null ? "(no reference code)" : $"with reference {plan.ReferenceCode}";

    /// <summary>
    /// ALV-N036 (brief rev3 section 5.4; findings F-1 and F-2): an edit that can change whether a booked item may be carried by a replacement - item add, withdrawal and decision, whole-plan
    /// decision, plan withdrawal - holds the plan row <c>WITH (UPDLOCK, HOLDLOCK)</c> from its start until it commits, the lock a replacement takes. Its reads then see the row as it now is, so the
    /// caller's version is compared with the current row (a decision, which never writes the plan row, can no longer slip between a replacement's eligibility check and its commit: F-1), and it
    /// never holds item or event rows while waiting for the plan row (no lock cycle with a replacement's link save: F-2). Plan rows are always taken after scheduling locks, never before them.
    /// </summary>
    private async Task<IDbContextTransaction> HoldPlanRowAsync(Guid planId, CancellationToken ct)
    {
        var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        await db.Database.ExecuteSqlRawAsync("SELECT [Id] FROM [TreatmentPlans] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {0}", [planId], ct);
        return transaction;
    }

    private static void Touch(TreatmentPlan plan, Guid actor, DateTimeOffset now)
    {
        plan.UpdatedAtUtc = now;
        plan.UpdatedByUserId = actor;
    }

    private async Task<int> NextEventAsync(Guid planId, CancellationToken ct) =>
        (await db.TreatmentPlanEvents.AsNoTracking().Where(e => e.PlanId == planId).Select(e => (int?)e.EventNumber).MaxAsync(ct) ?? 0) + 1;

    private void StageEvent(TreatmentPlan plan, int number, string changeType, Guid? itemId, string? title, string? reason, Guid actor, DateTimeOffset now, int? revision = null) =>
        db.TreatmentPlanEvents.Add(new TreatmentPlanEvent { Id = Guid.NewGuid(), PlanId = plan.Id, PatientId = plan.PatientId, EventNumber = number, ChangeType = changeType, ItemId = itemId, Title = title, Reason = reason, RevisionNumber = revision, ActorUserId = actor, OccurredAtUtc = now });

    private async Task SaveAsync(Guid planId, CancellationToken ct)
    {
        try
        {
            await ConcurrencySaveGuard.SaveOrThrowConflictAsync(db, nameof(TreatmentPlan), planId, ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is SqlException { Number: 2601 or 2627 })
        {
            throw new ConcurrencyConflictException(nameof(TreatmentPlan), planId); // two writers claimed the same next item number, event number or save key
        }
        catch (DbUpdateException ex)
        {
            // the whole save was one transaction, so nothing was stored; say so without leaking internals. Error class only in the log: never the plan, the patient or the SQL text
            db.ChangeTracker.Clear();
            logger?.LogError("treatment_plan_save_failed error_class={ErrorClass} sql_error={SqlError}", ex.InnerException?.GetType().Name ?? ex.GetType().Name, (ex.InnerException as SqlException)?.Number);
            throw new TreatmentPlanException("save_failed", "The treatment plan could not be saved, so nothing was recorded. Try again; if it keeps failing, contact support.", 503, inner: ex);
        }
    }
}
