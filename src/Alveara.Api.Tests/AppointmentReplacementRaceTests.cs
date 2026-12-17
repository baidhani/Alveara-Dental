using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Data;
using Xunit;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N036 (brief rev3 sections 5 and 11, race tests) against real SQL Server on two connections: a blocked time, a booking into the target slot, a check-in, a cancel and a reschedule of the
/// original each commit WHILE the replacement has read and passed its early checks and waits on its scheduling locks (order forced by a lock the test holds). The replacement then re-checks under
/// its locks and is refused, the original keeps exactly the competitor's result, and no replacement exists. A booking racing the replacement without a forced order: exactly one of the two holds
/// the slot. (Two replacements of one original with different keys: <see cref="AppointmentReplacementTests"/>.)
/// </summary>
public class AppointmentReplacementRaceTests : IAsyncLifetime
{
    private readonly TestDatabaseFixture _fixture = new();
    private SchedulingTestSupport _s = null!;
    private Guid _ann, _bo;

    public Task InitializeAsync() => _fixture.InitializeOwnerAsync(async () =>
    {
        _s = new SchedulingTestSupport(_fixture);
        await _s.ArrangeAsync();
        _ann = await _s.PatientAsync();
        _bo = await _s.PatientAsync("Bo", "Hart");
    });
    public Task DisposeAsync() => _fixture.DisposeAsync();

    /// <summary>The original: Ann's exam with Dr. Rivera (A) in Op 1 at 09:00; the replacement moves it to Dr. Patel (B), same slot and room. Its first lock is Op 1's.</summary>
    private async Task<AppointmentView> OriginalAsync() => (await _s.ScheduleAsync(_s.Request(_ann, At(9)))).Appointment;

    private async Task ReplaceAsync(AppointmentView a, AlveraDbContext? context = null)
    {
        await using var db = context ?? _fixture.CreateContext();
        await AppointmentReplacementTests.Service(db).ReplaceAsync(a.Id,
            new ReplaceAppointmentRequest(a.RowVersion, a.AppointmentTypeId, null, _s.ProviderB, null, null, "Dr. Patel takes the exam", null), "race-key-1", _s.OfficeManager, default);
    }

    private Task<Exception?> ReplaceWhileAsync(AppointmentView a, Func<Task> competitor) =>
        ReplacementRaceSupport.CompetitorFirstAsync(_fixture, ReplacementRaceSupport.OperatoryLock(a.OperatoryId), () => ReplaceAsync(a), competitor);

    /// <summary>No replacement exists and the original is not marked replaced.</summary>
    private async Task AssertNoReplacementAsync(Guid original)
    {
        await using var db = _fixture.CreateContext();
        Assert.False(await db.Appointments.AnyAsync(x => x.ReplacesAppointmentId == original));
        var now = await db.Appointments.AsNoTracking().SingleAsync(x => x.Id == original);
        Assert.NotEqual(AppointmentCancelCategories.Replaced, now.CancelCategory);
        Assert.Equal(0, await db.AppointmentEvents.CountAsync(e => e.EventType == AppointmentEventTypes.Replaced || e.EventType == AppointmentEventTypes.Replaces));
    }

    [Fact]
    public async Task A_block_for_the_new_provider_committed_while_the_replacement_waits_refuses_it_and_the_original_stays()
    {
        var a = await OriginalAsync();
        var count = await _s.CountAsync();
        var refusal = await ReplaceWhileAsync(a, () => _s.BlockProviderAsync(_s.ProviderB, At(8), At(11)));
        Assert.Equal("provider_unavailable", Assert.IsType<SchedulingException>(refusal).Code);
        var now = await _s.ReloadAsync(a.Id);
        Assert.Equal((a.Status, a.FlowState, a.RowVersion), (now.Status, now.FlowState, now.RowVersion));
        Assert.Equal(count, await _s.CountAsync());
        await AssertNoReplacementAsync(a.Id);
    }

    [Fact]
    public async Task A_booking_into_the_target_slot_committed_while_the_replacement_waits_refuses_it()
    {
        var a = await OriginalAsync();
        var count = await _s.CountAsync();
        var refusal = await ReplaceWhileAsync(a, () => _s.ScheduleAsync(_s.Request(_bo, At(9), _s.ProviderB, _s.Op2)));
        Assert.Equal("provider_double_booked", Assert.IsType<SchedulingException>(refusal).Code);
        var now = await _s.ReloadAsync(a.Id);
        Assert.Equal((a.Status, a.FlowState, a.RowVersion), (now.Status, now.FlowState, now.RowVersion));
        Assert.Equal(count + 1, await _s.CountAsync());
        await AssertNoReplacementAsync(a.Id);
    }

    [Fact]
    public async Task A_check_in_committed_while_the_replacement_waits_wins_and_the_replacement_is_a_concurrency_conflict()
    {
        var a = await _s.MoveAsync(await OriginalAsync(), VisitStates.Confirmed, _s.VisitDayClock);   // check-in follows confirmation (VisitStateMachine order)
        var refusal = await ReplaceWhileAsync(a, () => _s.MoveAsync(a, VisitStates.CheckedIn, _s.VisitDayClock));
        Assert.IsType<ConcurrencyConflictException>(refusal);
        Assert.Equal((AppointmentStatuses.Scheduled, VisitStates.CheckedIn), ((await _s.ReloadAsync(a.Id)).Status, (await _s.ReloadAsync(a.Id)).FlowState));
        await AssertNoReplacementAsync(a.Id);
    }

    [Fact]
    public async Task A_cancel_committed_while_the_replacement_waits_wins_and_the_replacement_is_a_concurrency_conflict()
    {
        var a = await OriginalAsync();
        var refusal = await ReplaceWhileAsync(a, () => _s.ManageAsync(m => m.CancelAsync(a.Id, "patient", "Patient called", a.RowVersion, _s.Actor, default)));
        Assert.IsType<ConcurrencyConflictException>(refusal);
        var now = await _s.ReloadAsync(a.Id);
        Assert.Equal((AppointmentStatuses.Cancelled, "patient"), (now.Status, now.CancelCategory));
        await AssertNoReplacementAsync(a.Id);
    }

    [Fact]
    public async Task A_reschedule_committed_while_the_replacement_waits_wins_and_the_replacement_is_a_concurrency_conflict()
    {
        var a = await OriginalAsync();
        var refusal = await ReplaceWhileAsync(a, () => _s.ManageAsync(m => m.RescheduleAsync(a.Id, new RescheduleRequest(_s.ProviderA, _s.Op2, At(13), null, a.RowVersion), _s.Actor, default)));
        Assert.IsType<ConcurrencyConflictException>(refusal);
        var now = await _s.ReloadAsync(a.Id);
        Assert.Equal((AppointmentStatuses.Scheduled, _s.Op2, At(13).ToString("yyyy-MM-ddTHH:mm")), (now.Status, now.OperatoryId, now.StartLocal));
        await AssertNoReplacementAsync(a.Id);
    }

    [Fact]
    public async Task A_booking_and_a_replacement_racing_for_one_slot_never_both_hold_it()
    {
        var a = await OriginalAsync();
        async Task<string> Outcome(Func<Task> action)
        {
            try { await action(); return "ok"; }
            catch (SchedulingException ex) { return ex.Code; }
        }
        var outcomes = await Task.WhenAll(
            Outcome(() => ReplaceAsync(a, _s.SlowSaveContext(TimeSpan.FromMilliseconds(400)))),
            Outcome(async () =>
            {
                await using var db = _s.SlowSaveContext(TimeSpan.FromMilliseconds(400));
                await _s.Scheduler(db).ScheduleAsync(_s.Request(_bo, At(9), _s.ProviderB, _s.Op2), "race-booking-1", _s.Actor, default);
            }));
        Assert.Single(outcomes, o => o == "ok");
        Assert.Single(outcomes, o => o == "provider_double_booked");
        await using var check = _fixture.CreateContext();
        Assert.Equal(1, await check.Appointments.CountAsync(x => x.ProviderProfileId == _s.ProviderB && x.Status == AppointmentStatuses.Scheduled));
        if (outcomes[0] != "ok") Assert.Equal(AppointmentStatuses.Scheduled, (await _s.ReloadAsync(a.Id)).Status);   // the replacement lost: the original is still booked
    }
}
