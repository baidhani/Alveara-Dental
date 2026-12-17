using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Architecture.Treatment;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N036 (brief rev3 section 5.4) against real SQL Server: a replacement carries the original's live plan-item links (new Linked rows, plan events, the original's rows unchanged), touches
/// each affected plan so a plan edit that read before it fails its own row-version check, refuses the whole replacement when a carried item is no longer eligible (nothing written), and a manual
/// link to the cancelled original is refused (the shared LinkAppointmentAsync re-reads the appointment under the patient's scheduling lock).
/// </summary>
public class AppointmentReplacementPlanLinkTests : TreatmentPlanTestBase
{
    private async Task<(PlanView Plan, Guid Item, Guid Appointment)> LinkedAsync()
    {
        var proc = await ProcedureAsync(code: $"LOCAL-{Guid.NewGuid():N}"[..14]);
        var plan = await CreateAsync([Item(await DiagnosisAsync(), proc.Summary.Id)]);
        plan = await Svc(s => s.DecideItemAsync(plan.Id, plan.Items[0].Id, "Accepted", null, null, plan.RowVersion, S.Actor, default));
        var appointment = await AppointmentAsync();
        await Svc(s => s.LinkAppointmentAsync(plan.Id, plan.Items[0].Id, appointment, S.Actor, default));
        return (await Svc(s => s.GetAsync(plan.Id, default)), plan.Items[0].Id, appointment);
    }

    private async Task<ReplaceResult> ReplaceAsync(Guid appointment, string key = "replace-plan-1")
    {
        var a = await S.ReloadAsync(appointment);
        await using var db = Fixture.CreateContext();
        return await AppointmentReplacementTests.Service(db).ReplaceAsync(a.Id,
            new ReplaceAppointmentRequest(a.RowVersion, S.Long60, null, a.ProviderId, null, null, "Longer visit needed", null), key, S.OfficeManager, default);
    }

    [Fact]
    public async Task The_live_link_moves_to_the_replacement_and_the_original_rows_stay()
    {
        var (plan, item, original) = await LinkedAsync();
        var r = (await ReplaceAsync(original)).Replacement;

        Assert.Equal(r.Id, (await Svc(s => s.GetAsync(plan.Id, default))).Items[0].Appointment!.AppointmentId);
        await using var db = Fixture.CreateContext();
        var rows = await db.TreatmentPlanItemAppointmentLinks.AsNoTracking().Where(l => l.ItemId == item).OrderBy(l => l.Sequence).Select(l => new { l.Sequence, l.Action, l.AppointmentId }).ToListAsync();
        Assert.Equal([(1, AppointmentLinkActions.Linked, original), (2, AppointmentLinkActions.Linked, r.Id)], rows.Select(x => (x.Sequence, x.Action, x.AppointmentId)));
        Assert.Equal(2, await db.TreatmentPlanEvents.CountAsync(e => e.PlanId == plan.Id && e.ChangeType == TreatmentPlanChanges.AppointmentLinked));
        Assert.Single(await db.AuditLogEntries.Where(e => e.EventType == "TreatmentPlanItemAppointmentLinked").Select(e => e.Details).ToListAsync(),
            d => d.Contains("carried over when the appointment was replaced"));
    }

    [Fact]
    public async Task A_plan_edit_that_read_before_the_replacement_fails_its_row_version_check()
    {
        var (plan, item, original) = await LinkedAsync();
        await ReplaceAsync(original);
        await Assert.ThrowsAsync<ConcurrencyConflictException>(() => Svc(s => s.DecideItemAsync(plan.Id, item, "Declined", "Changed mind", null, plan.RowVersion, S.Actor, default)));
    }

    [Fact]
    public async Task A_carried_item_that_is_no_longer_eligible_refuses_the_whole_replacement_and_nothing_is_written()
    {
        var (plan, item, original) = await LinkedAsync();
        await LegacyComplete(plan.Id, item);
        var before = await S.ReloadAsync(original);
        var count = await S.CountAsync();

        var refusal = await Assert.ThrowsAsync<SchedulingException>(() => ReplaceAsync(original));
        Assert.Equal(("plan_item_conflict", 409), (refusal.Code, refusal.StatusCode));
        var after = await S.ReloadAsync(original);
        Assert.Equal((before.Status, before.RowVersion), (after.Status, after.RowVersion));
        Assert.Equal(count, await S.CountAsync());
        await using var db = Fixture.CreateContext();
        Assert.Equal(1, await db.TreatmentPlanItemAppointmentLinks.CountAsync(l => l.ItemId == item));
    }

    [Fact]
    public async Task A_manual_link_to_the_replaced_original_is_refused()
    {
        var (plan, _, original) = await LinkedAsync();
        await ReplaceAsync(original);
        var proc = await ProcedureAsync(code: $"LOCAL-{Guid.NewGuid():N}"[..14]);
        var other = await CreateAsync([Item(await DiagnosisAsync(), proc.Summary.Id)]);
        other = await Svc(s => s.DecideItemAsync(other.Id, other.Items[0].Id, "Accepted", null, null, other.RowVersion, S.Actor, default));
        var refusal = await Refused(() => Svc(s => s.LinkAppointmentAsync(other.Id, other.Items[0].Id, original, S.Actor, default)));
        Assert.Equal("appointment_not_active", refusal.Code);
        _ = plan;
    }
}
