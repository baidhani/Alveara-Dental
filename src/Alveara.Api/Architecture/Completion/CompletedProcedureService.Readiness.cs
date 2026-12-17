using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Treatment;

namespace Alveara.Api.Architecture.Completion;

/// <summary>
/// What a completion would do, before anyone submits it. The review screen shows this instead of working the rules out itself: which procedures can be completed (and why not), what each would do to the chart
/// and whether each would be charged. It uses the same refusal rule and the same chart resolution as the completion, reads only, and writes nothing. The server remains the authority: a submission is judged
/// again, and an ambiguous chart match is refused there too.
/// </summary>
public partial class CompletedProcedureService
{
    /// <summary>Readiness of the given procedures, or of every procedure that has not been withdrawn when none are given.</summary>
    public async Task<CompletionReadiness> ReadinessAsync(Guid planId, IReadOnlyList<Guid>? itemIds, CancellationToken ct)
    {
        var plan = await db.TreatmentPlans.AsNoTracking().SingleOrDefaultAsync(p => p.Id == planId, ct) ?? throw TreatmentPlanService.MissingPlan();
        var view = await plans.GetAsync(planId, ct);
        var items = await db.TreatmentPlanItems.AsNoTracking().Where(i => i.PlanId == planId).OrderBy(i => i.ItemNumber).ToListAsync(ct);
        var wanted = itemIds is null || itemIds.Count == 0 ? items.Where(i => i.WithdrawnAtUtc is null).ToList() : items.Where(i => itemIds.Contains(i.Id)).ToList();
        if (itemIds is { Count: > 0 } && wanted.Count != itemIds.Distinct().Count())
            throw TreatmentPlanRules.Invalid(new Dictionary<string, string> { ["itemIds"] = "Some of the selected procedures are not on this plan." });

        var history = (await plans.StateHistoryAsync(planId, ct)).ToDictionary(g => g.Key, g => g.ToList());
        var latest = history.ToDictionary(h => h.Key, h => h.Value.OrderByDescending(s => s.Sequence).First());
        // ALV-N028 U-135: the acceptance a performed-time rule compares with, per procedure: the completion's (CheckPerformedTime, only while the procedure is open)
        // or the adoption's (a legacy completion: the acceptance in force counts even though the procedure is Completed); null when neither applies
        DateTimeOffset? AcceptedAt(Guid id, bool legacyItem) => history.TryGetValue(id, out var rows) && (legacyItem || TreatmentPlanService.CompletionOfState(latest[id]) != ItemCompletion.Completed) ? CompletionRules.AcceptedAt(rows) : null;
        var reasons = wanted.ToDictionary(i => i.Id, i => RefusalReason(i, latest.GetValueOrDefault(i.Id)));
        var ready = wanted.Where(i => reasons[i.Id] is null).ToList();
        // ALV-008-C02: a procedure that is Completed with no completion record is a legacy completion that can be adopted; the screen is told so (and what adopting it would do to the chart and the charge) rather than inferring it
        var recorded = (await db.CompletedProcedures.AsNoTracking().Where(c => c.PlanId == planId).Select(c => c.PlanItemId).ToListAsync(ct)).ToHashSet();
        var legacy = wanted.Where(i => i.WithdrawnAtUtc is null && !recorded.Contains(i.Id) && TreatmentPlanService.CompletionOfState(latest.GetValueOrDefault(i.Id)) == ItemCompletion.Completed).Select(i => i.Id).ToHashSet();
        var choices = await ResolveChartAsync(plan, ready.Concat(wanted.Where(i => legacy.Contains(i.Id))).ToList(), ct);

        var ids = wanted.Select(i => i.Id).ToList();
        var charged = (await db.BillingEntries.AsNoTracking().Where(e => e.PlanItemId != null && ids.Contains(e.PlanItemId.Value)).Select(e => e.PlanItemId!.Value).ToListAsync(ct)).ToHashSet();
        var rows = wanted.Select(i =>
        {
            var v = view.Items.Single(x => x.Id == i.Id);
            var choice = choices.GetValueOrDefault(i.Id);
            return new ItemReadiness(i.Id, i.ItemNumber, v.ProcedureCode, v.ProcedureDescription, i.ToothKey, i.Surface, reasons[i.Id] is null && choice?.Outcome != Ambiguous, reasons[i.Id] ?? (choice?.Outcome == Ambiguous ? "ambiguous_chart_finding" : null),
                choice?.Outcome ?? ChartOutcomes.NotApplicable, choice?.Matches ?? 0, IsBillable(i), i.Fee, charged.Contains(i.Id), legacy.Contains(i.Id), AcceptedAt(i.Id, legacy.Contains(i.Id)));
        }).ToList();
        // ALV-N027 slice 6 Part B: filter and order in the database, then build the display string in memory (Display is not translatable).
        var providerRows = await (from p in db.ProviderProfiles.AsNoTracking() join s in db.StaffProfiles.AsNoTracking() on p.StaffProfileId equals s.Id where p.IsActive orderby s.DisplayName select new { p.Id, s.DisplayName, p.SpecialtyCode, p.SpecialtyCustomText }).ToListAsync(ct);
        var providers = providerRows.Select(p => new ProviderChoice(p.Id, p.DisplayName, Alveara.Api.Architecture.Configuration.SpecialtyCatalogueV1.Display(p.SpecialtyCode, p.SpecialtyCustomText))).ToList();
        var encounters = await db.Encounters.AsNoTracking().Where(e => e.PatientId == plan.PatientId).OrderByDescending(e => e.EncounterAtUtc).Take(50).Select(e => new EncounterChoice(e.Id, e.EncounterAtUtc, e.Status)).ToListAsync(ct);
        return new CompletionReadiness(planId, view.RowVersion, rows, providers, encounters, CompletionRules.NormalizeTime(clock.UtcNow));
    }
}
