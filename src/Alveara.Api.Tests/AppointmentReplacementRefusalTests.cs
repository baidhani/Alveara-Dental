using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Architecture.Treatment;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N036 (brief rev3 sections 10.1 and 11: "one test per guard code, availability reason, state"): the refusals not already covered by <see cref="AppointmentReplacementTests"/>, each on an
/// original that books a treatment-plan item, and each leaving the original exactly as it was (status, visit state, category, row version) AND its plan-item link unchanged, with no replacement.
/// Covered elsewhere: permission, reason, key, unchanged, stale row version, cancelled/checked-in/already replaced, provider double-booked, blocked time, start required/in the past
/// (<see cref="AppointmentReplacementTests"/>); plan-item conflict (<see cref="AppointmentReplacementPlanLinkTests"/> and the plan race tests). Also: a replay after the replacement was
/// rescheduled returns the current views and keeps the move.
/// </summary>
public class AppointmentReplacementRefusalTests : TreatmentPlanTestBase
{
    private static readonly DateTime NineLocal = new(2030, 2, 4, 9, 0, 0);   // the linked original: Monday 2030-02-04 15:00 UTC = 09:00 practice time, Dr. Rivera (A), Op 1, 30 minutes

    private async Task<(Guid Item, AppointmentView Original)> LinkedAsync()
    {
        var proc = await ProcedureAsync(code: $"LOCAL-{Guid.NewGuid():N}"[..14]);
        var plan = await CreateAsync([Item(await DiagnosisAsync(), proc.Summary.Id)]);
        plan = await Svc(s => s.DecideItemAsync(plan.Id, plan.Items[0].Id, "Accepted", null, null, plan.RowVersion, S.Actor, default));
        var original = await AppointmentAsync();
        await Svc(s => s.LinkAppointmentAsync(plan.Id, plan.Items[0].Id, original, S.Actor, default));
        return (plan.Items[0].Id, await S.ReloadAsync(original));
    }

    private async Task<ReplaceResult> ReplaceAsync(AppointmentView a, Guid? type = null, Guid? provider = null, Guid? operatory = null, DateTime? start = null, int? duration = null, string key = "refusal-key-1")
    {
        await using var db = Fixture.CreateContext();
        return await AppointmentReplacementTests.Service(db).ReplaceAsync(a.Id,
            new ReplaceAppointmentRequest(a.RowVersion, type ?? S.Long60, duration, provider ?? a.ProviderId, operatory, start, "Longer visit needed", null), key, S.OfficeManager, default);
    }

    /// <summary>Refused with <paramref name="code"/> (and availability <paramref name="reason"/>); the original, its link and the appointment count are exactly as before.</summary>
    private async Task AssertRefusedAndIntactAsync(Guid item, AppointmentView before, Func<Task> replace, string code, string? reason = null)
    {
        var count = await S.CountAsync();
        var refusal = await Assert.ThrowsAsync<SchedulingException>(replace);
        Assert.Equal((code, reason), (refusal.Code, reason is null ? null : refusal.Reason));
        var now = await S.ReloadAsync(before.Id);
        Assert.Equal((before.Status, before.FlowState, before.CancelCategory, before.RowVersion, (Guid?)null), (now.Status, now.FlowState, now.CancelCategory, now.RowVersion, now.ReplacedByAppointmentId));
        Assert.Equal(count, await S.CountAsync());
        await using var db = Fixture.CreateContext();
        var links = await db.TreatmentPlanItemAppointmentLinks.AsNoTracking().Where(l => l.ItemId == item).Select(l => new { l.Sequence, l.Action, l.AppointmentId }).ToListAsync();
        Assert.Equal((1, AppointmentLinkActions.Linked, before.Id), (Assert.Single(links).Sequence, links[0].Action, links[0].AppointmentId));
    }

    [Fact]
    public async Task A_room_held_by_another_appointment_is_refused_and_the_original_and_its_link_stay()
    {
        var (item, original) = await LinkedAsync();
        await S.ScheduleAsync(S.Request(await S.PatientAsync("Bo", "Hart"), NineLocal, S.ProviderB, S.Op2, S.Short30));
        await AssertRefusedAndIntactAsync(item, original, () => ReplaceAsync(original, operatory: S.Op2), "operatory_conflict");
    }

    [Fact]
    public async Task The_patient_booked_elsewhere_at_that_time_is_refused_and_the_original_and_its_link_stay()
    {
        var (item, original) = await LinkedAsync();
        await S.ScheduleAsync(S.Request(Ann, NineLocal.AddMinutes(30), S.ProviderB, S.Op2, S.Short30));   // Ann 09:30-10:00 with Dr. Patel; the 60-minute replacement runs to 10:00
        await AssertRefusedAndIntactAsync(item, original, () => ReplaceAsync(original), "patient_double_booked");
    }

    [Fact]
    public async Task An_inactive_new_provider_is_refused_and_the_original_and_its_link_stay()
    {
        var (item, original) = await LinkedAsync();
        await using (var db = Fixture.CreateContext())
            await db.Database.ExecuteSqlRawAsync("UPDATE [ProviderProfiles] SET [IsActive] = 0 WHERE [Id] = {0}", S.ProviderB);
        await AssertRefusedAndIntactAsync(item, original, () => ReplaceAsync(original, provider: S.ProviderB), "provider_unavailable", "provider_inactive");
    }

    [Fact]
    public async Task A_time_outside_the_new_providers_hours_is_refused_and_the_original_and_its_link_stay()
    {
        var (item, original) = await LinkedAsync();
        await AssertRefusedAndIntactAsync(item, original, () => ReplaceAsync(original, start: NineLocal.AddHours(9)), "provider_unavailable", "outside_working_hours");
    }

    [Fact]
    public async Task A_time_across_the_daylight_saving_change_is_refused_and_the_original_and_its_link_stay()
    {
        var (item, original) = await LinkedAsync();
        await AssertRefusedAndIntactAsync(item, original, () => ReplaceAsync(original, start: new DateTime(2030, 3, 10, 1, 30, 0)), "provider_unavailable", "crosses_dst_transition");
    }

    [Fact]
    public async Task An_unknown_type_or_an_invalid_length_is_refused_and_the_original_and_its_link_stay()
    {
        var (item, original) = await LinkedAsync();
        await AssertRefusedAndIntactAsync(item, original, () => ReplaceAsync(original, type: Guid.NewGuid()), "appointment_type_not_found");
        await AssertRefusedAndIntactAsync(item, original, () => ReplaceAsync(original, duration: 7, key: "refusal-key-2"), "invalid_duration");
    }

    [Fact]
    public async Task A_no_show_original_is_not_replaceable()
    {
        var (item, original) = await LinkedAsync();
        await EndAppointmentAsync(original.Id, AppointmentStatuses.NoShow);
        var noShow = await S.ReloadAsync(original.Id);   // its current version: a stale one is the concurrency conflict first (brief step 9 order)
        await AssertRefusedAndIntactAsync(item, noShow, () => ReplaceAsync(noShow), "appointment_not_replaceable");
    }

    [Fact]
    public async Task A_replay_after_the_replacement_was_rescheduled_returns_the_current_views_and_keeps_the_move()
    {
        var (_, original) = await LinkedAsync();
        var first = await ReplaceAsync(original);
        var moved = await S.ManageAsync(m => m.RescheduleAsync(first.Replacement.Id,
            new RescheduleRequest(first.Replacement.ProviderId, first.Replacement.OperatoryId, NineLocal.AddHours(4), null, first.Replacement.RowVersion), S.Actor, default));
        var count = await S.CountAsync();
        var again = await ReplaceAsync(original);
        Assert.Equal((false, first.Replacement.Id, moved.StartLocal, moved.RowVersion), (again.Created, again.Replacement.Id, again.Replacement.StartLocal, again.Replacement.RowVersion));
        Assert.Equal(count, await S.CountAsync());
    }
}
