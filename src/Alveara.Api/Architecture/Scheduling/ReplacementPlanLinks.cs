using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Architecture.Treatment;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.Scheduling;

/// <summary>
/// ALV-N036 (brief rev3 section 5.4): the treatment-plan items an original books, carried to its replacement. Each item whose latest link row is Linked to the original gets a new Linked row to
/// the replacement (next sequence), a plan event and a PHI-free audit row (<see cref="BookingTreatmentLinks.StageAsync"/>); the original's rows are never changed. Every carried item must still be
/// eligible (not withdrawn, accepted, not completed, plan Proposed): otherwise the whole replacement is refused 409 <c>plan_item_conflict</c> (Q-2). Inside the transaction the plan rows are held
/// <c>WITH (UPDLOCK, HOLDLOCK)</c> and touched in the same save, so a plan edit that read before the replacement fails its own row-version check afterwards.
/// </summary>
internal static class ReplacementPlanLinks
{
    private const string Refusal = "A procedure this appointment books was withdrawn, completed or changed. Nothing was changed; unlink it or check the treatment plan and try again.";

    /// <summary>The plans of the items currently linked to the original (latest link row Linked to it), in id order.</summary>
    public static async Task<IReadOnlyList<Guid>> PlanIdsAsync(AlveraDbContext db, Guid originalId, CancellationToken ct) =>
        (await CurrentAsync(db, originalId, ct)).Select(l => l.PlanId).Distinct().Order().ToList();

    /// <summary>Holds each plan row until the transaction ends (plan-id order; after the scheduling locks, never before them).</summary>
    public static async Task LockPlansAsync(AlveraDbContext db, IReadOnlyList<Guid> planIds, CancellationToken ct)
    {
        foreach (var planId in planIds)
            await db.Database.ExecuteSqlRawAsync("SELECT [Id] FROM [TreatmentPlans] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {0}", [planId], ct);
    }

    /// <summary>The carried items with their next link sequence; refuses the whole replacement if any of them is no longer eligible.</summary>
    public static async Task<IReadOnlyList<BookingTreatmentLinks.Checked>> CheckAsync(AlveraDbContext db, Guid originalId, CancellationToken ct)
    {
        var current = await CurrentAsync(db, originalId, ct);
        if (current.Count == 0) return [];
        var ids = current.Select(l => l.ItemId).ToList();
        var items = await db.TreatmentPlanItems.AsNoTracking().Where(i => ids.Contains(i.Id)).ToListAsync(ct);
        var planIds = items.Select(i => i.PlanId).Distinct().ToList();
        var plans = await db.TreatmentPlans.AsNoTracking().Where(p => planIds.Contains(p.Id)).ToDictionaryAsync(p => p.Id, ct);
        var states = (await db.TreatmentPlanItemStates.AsNoTracking().Where(s => ids.Contains(s.ItemId)).ToListAsync(ct))
            .GroupBy(s => s.ItemId).ToDictionary(g => g.Key, g => g.OrderByDescending(s => s.Sequence).First());
        if (items.Count != ids.Count || items.Any(i => i.WithdrawnAtUtc is not null || plans[i.PlanId].Status != TreatmentPlanStatuses.Proposed
                || states.GetValueOrDefault(i.Id) is not { Acceptance: ItemAcceptance.Accepted } s || s.Completion == ItemCompletion.Completed))
            throw new SchedulingException("plan_item_conflict", Refusal, 409);
        var procedureIds = items.Select(i => i.ProcedureId).Distinct().ToList();
        var codes = await db.ProcedureDefinitions.AsNoTracking().Where(d => procedureIds.Contains(d.Id)).ToDictionaryAsync(d => d.Id, d => d.Code, ct);
        var next = current.ToDictionary(l => l.ItemId, l => l.Sequence + 1);
        return items.OrderBy(i => i.PlanId).ThenBy(i => i.ItemNumber).Select(i => new BookingTreatmentLinks.Checked(i, plans[i.PlanId], codes[i.ProcedureId], next[i.Id])).ToList();
    }

    /// <summary>Stages the carried links (with their plan events and audit rows) and touches each affected plan, in the caller's save.</summary>
    public static async Task StageAsync(AlveraDbContext db, IPracticeClock clock, Appointment replacement, IReadOnlyList<BookingTreatmentLinks.Checked> carried, Guid actor, CancellationToken ct)
    {
        if (carried.Count == 0) return;
        await BookingTreatmentLinks.StageAsync(db, clock, replacement, carried, actor, ct, how: "carried over when the appointment was replaced");
        var planIds = carried.Select(c => c.Plan.Id).Distinct().ToList();
        foreach (var plan in await db.TreatmentPlans.Where(p => planIds.Contains(p.Id)).ToListAsync(ct))
            TreatmentPlanService.MarkChanged(plan, actor, replacement.CreatedAtUtc);
    }

    private static async Task<List<TreatmentPlanItemAppointmentLink>> CurrentAsync(AlveraDbContext db, Guid originalId, CancellationToken ct)
    {
        var itemIds = await db.TreatmentPlanItemAppointmentLinks.AsNoTracking().Where(l => l.AppointmentId == originalId).Select(l => l.ItemId).Distinct().ToListAsync(ct);
        if (itemIds.Count == 0) return [];
        return (await db.TreatmentPlanItemAppointmentLinks.AsNoTracking().Where(l => itemIds.Contains(l.ItemId)).ToListAsync(ct))
            .GroupBy(l => l.ItemId).Select(g => g.OrderByDescending(l => l.Sequence).First())
            .Where(l => l.Action == AppointmentLinkActions.Linked && l.AppointmentId == originalId).ToList();
    }
}
