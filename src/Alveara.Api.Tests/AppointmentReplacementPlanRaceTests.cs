using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Architecture.Treatment;
using Alveara.Api.Data;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N036 (brief rev3 section 5.4 and section 11, race tests) against real SQL Server on two connections: plan edits and manual link changes racing a replacement of the appointment that books
/// the item.
/// <list type="bullet">
/// <item><b>Plan edit first</b> (it commits while the replacement waits on its scheduling locks): withdrawal, plan withdrawal and decline refuse the replacement 409 <c>plan_item_conflict</c> with
/// the original and its link exactly as they were; an unlink first leaves nothing to carry; a manual link to the original first is carried to the replacement.</item>
/// <item><b>Replacement first</b> (it is paused inside its transaction after its eligibility re-read, holding its locks and the plan rows): a decline, an item withdrawal and a plan withdrawal wait
/// on the plan row and are then refused by their row-version check; an unlink commits and the replacement's link save hits the unique (item, sequence) index, so the replacement is refused
/// <c>plan_item_conflict</c> and rolled back; a manual link to the original waits on the patient lock and is then refused <c>appointment_not_active</c>.</item>
/// </list>
/// </summary>
public class AppointmentReplacementPlanRaceTests : TreatmentPlanTestBase
{
    private static readonly TimeSpan Patience = TimeSpan.FromSeconds(8);

    private async Task<(PlanView Plan, Guid Item)> AcceptedItemAsync()
    {
        var proc = await ProcedureAsync(code: $"LOCAL-{Guid.NewGuid():N}"[..14]);
        var plan = await CreateAsync([Item(await DiagnosisAsync(), proc.Summary.Id)]);
        plan = await Svc(s => s.DecideItemAsync(plan.Id, plan.Items[0].Id, "Accepted", null, null, plan.RowVersion, S.Actor, default));
        return (plan, plan.Items[0].Id);
    }

    private async Task<(PlanView Plan, Guid Item, Guid Original)> LinkedAsync()
    {
        var (plan, item) = await AcceptedItemAsync();
        var original = await AppointmentAsync();
        await Svc(s => s.LinkAppointmentAsync(plan.Id, item, original, S.Actor, default));
        return (await Svc(s => s.GetAsync(plan.Id, default)), item, original);
    }

    private async Task<ReplaceResult> ReplaceAsync(Guid original, AlveraDbContext? context = null)
    {
        var a = await S.ReloadAsync(original);
        await using var db = context ?? Fixture.CreateContext();
        return await AppointmentReplacementTests.Service(db).ReplaceAsync(a.Id,
            new ReplaceAppointmentRequest(a.RowVersion, S.Long60, null, a.ProviderId, null, null, "Longer visit needed", null), "plan-race-1", S.OfficeManager, default);
    }

    private Task<Exception?> ReplaceWhileAsync(Guid original, Func<Task> competitor) =>
        ReplacementRaceSupport.CompetitorFirstAsync(Fixture, ReplacementRaceSupport.OperatoryLock(S.Op1), () => ReplaceAsync(original), competitor);

    /// <summary>Starts the replacement, waits until it is paused after its eligibility re-read under the locks, starts <paramref name="competitor"/>, reports whether the competitor had to wait,
    /// then lets the replacement finish. Returns (replacement, competitor, competitor waited).</summary>
    private async Task<(Task<ReplaceResult> Replacement, Task Competitor, bool Waited)> ReplacementFirstAsync(Guid original, Func<Task> competitor)
    {
        var gate = new GateAfterEligibility();
        var replacement = Task.Run(() => ReplaceAsync(original, ReplacementRaceSupport.GatedContext(Fixture, gate)));
        await gate.Reached.Task.WaitAsync(Patience);
        var other = Task.Run(competitor);
        var waited = await ReplacementRaceSupport.WaitUntilBlockedAsync(Fixture, other);
        gate.Release.SetResult();
        try { await replacement; } catch { /* the caller asserts the replacement's own outcome */ }
        try { await other; } catch { /* the caller asserts the competitor's own outcome */ }
        return (replacement, other, waited);
    }

    private async Task<List<(int Sequence, string Action, Guid Appointment)>> LinkRowsAsync(Guid item)
    {
        await using var db = Fixture.CreateContext();
        return (await db.TreatmentPlanItemAppointmentLinks.AsNoTracking().Where(l => l.ItemId == item).OrderBy(l => l.Sequence).Select(l => new { l.Sequence, l.Action, l.AppointmentId }).ToListAsync())
            .Select(x => (x.Sequence, x.Action, x.AppointmentId)).ToList();
    }

    /// <summary>The original is still booked and not replaced; the item's link rows are exactly <paramref name="rows"/>.</summary>
    private async Task AssertOriginalAndLinksAsync(Guid original, Guid item, params (int, string, Guid)[] rows)
    {
        var now = await S.ReloadAsync(original);
        Assert.Equal((AppointmentStatuses.Scheduled, (Guid?)null), (now.Status, now.ReplacedByAppointmentId));
        await using var db = Fixture.CreateContext();
        Assert.False(await db.Appointments.AnyAsync(a => a.ReplacesAppointmentId == original));
        Assert.Equal(rows, await LinkRowsAsync(item));
    }

    private static void AssertConflict(Task competitor) =>
        Assert.True(competitor.Exception?.InnerException is ConcurrencyConflictException, competitor.Exception?.InnerException?.ToString() ?? "the competitor saved");

    private static void AssertPlanConflict(Exception? refusal) => Assert.Equal("plan_item_conflict", Assert.IsType<SchedulingException>(refusal).Code);

    // ---------------- plan edit first ----------------

    [Fact]
    public async Task An_item_withdrawal_first_refuses_the_replacement_and_leaves_the_original_and_its_link()
    {
        var (plan, item, original) = await LinkedAsync();
        AssertPlanConflict(await ReplaceWhileAsync(original, () => Svc(s => s.WithdrawItemAsync(plan.Id, item, "No longer needed", plan.RowVersion, S.Actor, default))));
        await AssertOriginalAndLinksAsync(original, item, (1, AppointmentLinkActions.Linked, original));
    }

    [Fact]
    public async Task A_plan_withdrawal_first_refuses_the_replacement_and_leaves_the_original_and_its_link()
    {
        var (plan, item, original) = await LinkedAsync();
        AssertPlanConflict(await ReplaceWhileAsync(original, () => Svc(s => s.WithdrawAsync(plan.Id, "Patient moved away", plan.RowVersion, S.Actor, default))));
        await AssertOriginalAndLinksAsync(original, item, (1, AppointmentLinkActions.Linked, original));
    }

    [Fact]
    public async Task A_decline_first_refuses_the_replacement_and_leaves_the_original_and_its_link()
    {
        var (plan, item, original) = await LinkedAsync();
        AssertPlanConflict(await ReplaceWhileAsync(original, () => Svc(s => s.DecideItemAsync(plan.Id, item, "Declined", "Changed mind", null, plan.RowVersion, S.Actor, default))));
        await AssertOriginalAndLinksAsync(original, item, (1, AppointmentLinkActions.Linked, original));
    }

    [Fact]
    public async Task An_unlink_first_leaves_nothing_to_carry_and_the_replacement_books_without_it()
    {
        var (plan, item, original) = await LinkedAsync();
        Assert.Null(await ReplaceWhileAsync(original, () => Svc(s => s.UnlinkAppointmentAsync(plan.Id, item, "Booked elsewhere", S.Actor, default))));
        Assert.Equal([(1, AppointmentLinkActions.Linked, original), (2, AppointmentLinkActions.Unlinked, original)], await LinkRowsAsync(item));
    }

    [Fact]
    public async Task A_manual_link_to_the_original_first_is_carried_to_the_replacement()
    {
        var (_, first, original) = await LinkedAsync();
        var (second, item) = await AcceptedItemAsync();
        Assert.Null(await ReplaceWhileAsync(original, () => Svc(s => s.LinkAppointmentAsync(second.Id, item, original, S.Actor, default))));
        await using var db = Fixture.CreateContext();
        var replacement = await db.Appointments.AsNoTracking().Where(a => a.ReplacesAppointmentId == original).Select(a => a.Id).SingleAsync();
        Assert.Equal([(1, AppointmentLinkActions.Linked, original), (2, AppointmentLinkActions.Linked, replacement)], await LinkRowsAsync(item));
        Assert.Equal([(1, AppointmentLinkActions.Linked, original), (2, AppointmentLinkActions.Linked, replacement)], await LinkRowsAsync(first));
    }

    // ---------------- replacement first (paused between its checks and its save) ----------------

    [Fact]
    public async Task A_decline_during_the_replacement_waits_on_the_plan_row_and_is_then_refused_by_its_row_version()
    {
        var (plan, item, original) = await LinkedAsync();
        var (replacement, decline, waited) = await ReplacementFirstAsync(original, () => Svc(s => s.DecideItemAsync(plan.Id, item, "Declined", "Changed mind", null, plan.RowVersion, S.Actor, default)));
        Assert.True(replacement.IsCompletedSuccessfully, replacement.Exception?.ToString());
        AssertConflict(decline);
        Assert.True(waited, "the decline did not wait on the plan row held by the replacement");
        var view = await Svc(s => s.GetAsync(plan.Id, default));
        Assert.Equal((ItemAcceptance.Accepted, replacement.Result.Replacement.Id), (view.Items[0].Acceptance, view.Items[0].Appointment!.AppointmentId));
    }

    [Fact]
    public async Task An_item_withdrawal_during_the_replacement_waits_and_is_then_refused_by_its_row_version()
    {
        var (plan, item, original) = await LinkedAsync();
        var (replacement, withdrawal, waited) = await ReplacementFirstAsync(original, () => Svc(s => s.WithdrawItemAsync(plan.Id, item, "No longer needed", plan.RowVersion, S.Actor, default)));
        Assert.True(replacement.IsCompletedSuccessfully, replacement.Exception?.ToString());
        AssertConflict(withdrawal);
        Assert.True(waited, "the withdrawal did not wait on the plan row held by the replacement");
        var view = await Svc(s => s.GetAsync(plan.Id, default));
        Assert.Equal(((DateTimeOffset?)null, replacement.Result.Replacement.Id), (view.Items[0].WithdrawnAtUtc, view.Items[0].Appointment!.AppointmentId));
    }

    [Fact]
    public async Task A_plan_withdrawal_during_the_replacement_waits_and_is_then_refused_by_its_row_version()
    {
        var (plan, _, original) = await LinkedAsync();
        var (replacement, withdrawal, waited) = await ReplacementFirstAsync(original, () => Svc(s => s.WithdrawAsync(plan.Id, "Patient moved away", plan.RowVersion, S.Actor, default)));
        Assert.True(replacement.IsCompletedSuccessfully, replacement.Exception?.ToString());
        AssertConflict(withdrawal);
        Assert.True(waited, "the plan withdrawal did not wait on the plan row held by the replacement");
        Assert.Equal(TreatmentPlanStatuses.Proposed, (await Svc(s => s.GetAsync(plan.Id, default))).Status);
    }

    [Fact]
    public async Task An_unlink_during_the_replacement_wins_on_the_unique_sequence_and_the_replacement_is_rolled_back()
    {
        var (plan, item, original) = await LinkedAsync();
        var count = await S.CountAsync();
        var (replacement, unlink, _) = await ReplacementFirstAsync(original, () => Svc(s => s.UnlinkAppointmentAsync(plan.Id, item, "Booked elsewhere", S.Actor, default)));
        Assert.True(unlink.IsCompletedSuccessfully, unlink.Exception?.ToString());
        AssertPlanConflict(replacement.Exception?.InnerException);
        await AssertOriginalAndLinksAsync(original, item, (1, AppointmentLinkActions.Linked, original), (2, AppointmentLinkActions.Unlinked, original));
        Assert.Equal(count, await S.CountAsync());
    }

    [Fact]
    public async Task A_manual_link_to_the_original_during_the_replacement_waits_and_is_then_refused_as_not_active()
    {
        var (_, _, original) = await LinkedAsync();
        var (second, item) = await AcceptedItemAsync();
        var (replacement, link, waited) = await ReplacementFirstAsync(original, () => Svc(s => s.LinkAppointmentAsync(second.Id, item, original, S.Actor, default)));
        Assert.True(replacement.IsCompletedSuccessfully, replacement.Exception?.ToString());
        Assert.Equal("appointment_not_active", Assert.IsType<TreatmentPlanException>(link.Exception?.InnerException).Code);
        Assert.True(waited, "the manual link did not wait on the patient lock held by the replacement");
        Assert.Empty(await LinkRowsAsync(item));
    }
}
