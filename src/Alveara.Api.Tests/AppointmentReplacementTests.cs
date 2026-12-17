using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;
using Xunit;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N036 (OD-33; brief rev3, approved R03; owner decisions Q-7 and E-1) against real SQL Server: Replace appointment cancels the original as <c>replaced</c> and creates a linked new appointment
/// in one save; it reuses the original's slot and room by default; a retry with the same key and request returns the first result (also after the replacement was edited), a different request
/// with the key is refused; every refusal - permission (audited), validation, unchanged, stale, not replaceable, unavailable, conflict - leaves the original exactly as it was and creates nothing;
/// two identical requests at once make one replacement; two different ones at once make one replacement and one refusal; and (Q-7) an eligible past-start original may be replaced into an
/// explicitly chosen future slot.
/// </summary>
public class AppointmentReplacementTests : IAsyncLifetime
{
    private const string Why = "Exam became a crown prep";
    private readonly TestDatabaseFixture _fixture = new();
    private SchedulingTestSupport _s = null!;
    private Guid _ann;

    public Task InitializeAsync() => _fixture.InitializeOwnerAsync(async () =>
    {
        _s = new SchedulingTestSupport(_fixture);
        await _s.ArrangeAsync();
        _ann = await _s.PatientAsync();
    });
    public Task DisposeAsync() => _fixture.DisposeAsync();

    internal static AppointmentReplacementService Service(AlveraDbContext db, IPracticeClock? clock = null) =>
        new(db, clock ?? Clock, new SchedulingConfiguration(db, clock ?? Clock), PolicyTestSupport.Defaults());

    private async Task<ReplaceResult> ReplaceAsync(AppointmentView a, Guid? type = null, Guid? provider = null, string key = "replace-key-1", string? reason = Why,
        int? duration = null, Guid? operatory = null, DateTime? start = null, string? notes = null, VisitActor? actor = null, IPracticeClock? clock = null, AlveraDbContext? context = null)
    {
        await using var db = context ?? _fixture.CreateContext();
        return await Service(db, clock).ReplaceAsync(a.Id, new ReplaceAppointmentRequest(a.RowVersion, type ?? _s.Short30, duration, provider ?? a.ProviderId, operatory, start, reason, notes),
            key, actor ?? _s.OfficeManager, default);
    }

    private async Task<AppointmentView> BookAsync(int hour = 9, Guid? provider = null, Guid? operatory = null) =>
        (await _s.ScheduleAsync(_s.Request(_ann, At(hour), provider, operatory))).Appointment;

    private static async Task<SchedulingException> RefusedAsync(Func<Task> action) => await Assert.ThrowsAsync<SchedulingException>(action);

    /// <summary>The original exactly as it was (status, visit state, category, version, note) and no replacement.</summary>
    private async Task AssertUntouchedAsync(AppointmentView before, int appointments)
    {
        var now = await _s.ReloadAsync(before.Id);
        Assert.Equal((before.Status, before.FlowState, before.CancelCategory, before.RowVersion, before.Notes, (Guid?)null),
            (now.Status, now.FlowState, now.CancelCategory, now.RowVersion, now.Notes, now.ReplacedByAppointmentId));
        Assert.Equal(appointments, await _s.CountAsync());
    }

    [Fact]
    public async Task A_replacement_cancels_the_original_as_replaced_and_books_a_linked_appointment_in_its_slot_and_room()
    {
        var a = await BookAsync();
        var result = await ReplaceAsync(a);

        Assert.True(result.Created);
        var (o, r) = (result.Original, result.Replacement);
        Assert.Equal((AppointmentStatuses.Cancelled, AppointmentCancelCategories.Replaced, Why, r.Id), (o.Status, o.CancelCategory, o.CancelReason, o.ReplacedByAppointmentId));
        Assert.Equal((AppointmentStatuses.Scheduled, VisitStates.Scheduled, a.Id, a.StartUtc, a.OperatoryId, _s.Short30, 30, a.PatientId),
            (r.Status, r.FlowState, r.ReplacesAppointmentId, r.StartUtc, r.OperatoryId, r.AppointmentTypeId, r.DurationMinutes, r.PatientId));
        var replaced = Assert.Single(await _s.HistoryAsync(a.Id), e => e.EventType == AppointmentEventTypes.Replaced);
        Assert.Equal((Why, AppointmentCancelCategories.Replaced, a.StartLocal, "Op 1"), (replaced.Reason, replaced.Category, replaced.NewStartLocal, replaced.NewOperatoryName));
        var replaces = Assert.Single(await _s.HistoryAsync(r.Id), e => e.EventType == AppointmentEventTypes.Replaces);
        Assert.Equal((Why, a.StartLocal), (replaces.Reason, replaces.PreviousStartLocal));
        await using var db = _fixture.CreateContext();
        Assert.Equal(1, await db.AuditLogEntries.CountAsync(e => e.EventType == SchedulingAuditEvents.Replaced && e.TargetUserAccountId == a.Id));
        Assert.Equal(1, await db.AuditLogEntries.CountAsync(e => e.EventType == SchedulingAuditEvents.Scheduled && e.TargetUserAccountId == r.Id));
        Assert.DoesNotContain(await db.AuditLogEntries.Select(e => e.Details).ToListAsync(), d => d != null && d.Contains(Why));   // the reason is staff wording, kept out of the audit
    }

    [Fact]
    public async Task A_confirmed_appointment_can_be_replaced_and_a_new_provider_may_take_the_original_room()
    {
        var a = await _s.MoveAsync(await BookAsync(), VisitStates.Confirmed);
        var r = (await ReplaceAsync(a, type: a.AppointmentTypeId, provider: _s.ProviderB)).Replacement;
        Assert.Equal((_s.ProviderB, a.OperatoryId, a.StartUtc, 60), (r.ProviderId, r.OperatoryId, r.StartUtc, r.DurationMinutes));
    }

    [Fact]
    public async Task The_same_key_and_request_returns_the_first_result_even_after_the_replacement_was_edited()
    {
        var a = await BookAsync();
        var first = await ReplaceAsync(a);
        var count = await _s.CountAsync();
        var edited = await _s.ManageAsync(m => m.UpdateNotesAsync(first.Replacement.Id, "Bring the X-rays", first.Replacement.RowVersion, _s.Actor, default));

        var again = await ReplaceAsync(a);   // the stale row version the caller first sent does not matter for a replay
        Assert.False(again.Created);
        Assert.Equal((first.Replacement.Id, edited.RowVersion, "Bring the X-rays"), (again.Replacement.Id, again.Replacement.RowVersion, again.Replacement.Notes));
        Assert.Equal(count, await _s.CountAsync());
    }

    [Fact]
    public async Task The_key_with_a_different_request_or_another_original_is_refused()
    {
        var a = await BookAsync();
        await ReplaceAsync(a);
        Assert.Equal("idempotency_key_reused", (await RefusedAsync(() => ReplaceAsync(a, reason: "Another reason"))).Code);
        var b = await BookAsync(13);
        var count = await _s.CountAsync();
        Assert.Equal("idempotency_key_reused", (await RefusedAsync(() => ReplaceAsync(b))).Code);
        await AssertUntouchedAsync(b, count);
    }

    [Fact]
    public async Task A_key_used_by_a_plain_booking_is_refused()
    {
        await _s.ScheduleAsync(_s.Request(_ann, At(13)), "booking-key-1");
        var a = await BookAsync();
        Assert.Equal("idempotency_key_reused", (await RefusedAsync(() => ReplaceAsync(a, key: "booking-key-1"))).Code);
    }

    [Fact]
    public async Task A_caller_without_the_reassign_permission_is_refused_with_one_audit_row_and_nothing_else()
    {
        var a = await BookAsync();
        var count = await _s.CountAsync();
        var refusal = await RefusedAsync(() => ReplaceAsync(a, actor: _s.Desk));
        Assert.Equal(("replace_not_permitted", 403), (refusal.Code, refusal.StatusCode));
        await AssertUntouchedAsync(a, count);
        await using var db = _fixture.CreateContext();
        Assert.Equal(1, await db.AuditLogEntries.CountAsync(e => e.EventType == SchedulingAuditEvents.ReplaceRefused && e.TargetUserAccountId == a.Id));
    }

    [Theory]
    [InlineData(null, "reason_required")]
    [InlineData("   ", "reason_required")]
    [InlineData("401", "reason_too_long")]
    public async Task A_reason_is_required_and_at_most_400_characters(string? reason, string code)
    {
        var a = await BookAsync();
        var count = await _s.CountAsync();
        Assert.Equal(code, (await RefusedAsync(() => ReplaceAsync(a, reason: reason == "401" ? new string('x', 401) : reason))).Code);
        await AssertUntouchedAsync(a, count);
    }

    [Fact]
    public async Task A_reason_of_exactly_400_characters_is_accepted() =>
        Assert.True((await ReplaceAsync(await BookAsync(), reason: new string('x', 400))).Created);

    [Theory]
    [InlineData("")]
    [InlineData("short")]
    public async Task An_idempotency_key_is_required(string key)
    {
        var a = await BookAsync();
        Assert.Equal("idempotency_key_required", (await RefusedAsync(() => ReplaceAsync(a, key: key))).Code);
    }

    [Fact]
    public async Task Nothing_changing_is_refused_with_a_pointer_to_reschedule()
    {
        var a = await BookAsync();
        var count = await _s.CountAsync();
        var refusal = await RefusedAsync(() => ReplaceAsync(a, type: a.AppointmentTypeId, start: At(11)));   // only the slot differs
        Assert.Equal(("replacement_unchanged", 400), (refusal.Code, refusal.StatusCode));
        await AssertUntouchedAsync(a, count);
    }

    [Fact]
    public async Task A_stale_row_version_is_the_shared_concurrency_conflict_and_nothing_is_written()
    {
        var a = await BookAsync();
        await _s.ManageAsync(m => m.UpdateNotesAsync(a.Id, "Changed meanwhile", a.RowVersion, _s.Actor, default));
        var current = await _s.ReloadAsync(a.Id);
        var count = await _s.CountAsync();
        await Assert.ThrowsAsync<ConcurrencyConflictException>(() => ReplaceAsync(a));
        await AssertUntouchedAsync(current, count);
    }

    [Fact]
    public async Task A_cancelled_a_checked_in_or_an_already_replaced_appointment_is_not_replaceable()
    {
        var c = await BookAsync(13);
        c = await _s.ManageAsync(m => m.CancelAsync(c.Id, AppointmentCancelCategories.Patient, null, c.RowVersion, _s.Actor, default));
        Assert.Equal("appointment_not_replaceable", (await RefusedAsync(() => ReplaceAsync(c, key: "replace-key-c"))).Code);

        var arrived = await _s.WalkAsync(await BookAsync(15), VisitStates.CheckedIn);
        var count = await _s.CountAsync();
        Assert.Equal("appointment_not_replaceable", (await RefusedAsync(() => ReplaceAsync(arrived, key: "replace-key-d", clock: _s.VisitDayClock))).Code);
        await AssertUntouchedAsync(arrived, count);

        var a = await BookAsync(16);
        await ReplaceAsync(a, key: "replace-key-e");
        var replaced = await _s.ReloadAsync(a.Id);   // current version: the stale one would be the concurrency conflict first (brief step 9 order)
        Assert.Equal("appointment_not_replaceable", (await RefusedAsync(() => ReplaceAsync(replaced, key: "replace-key-f", reason: "Second try"))).Code);
    }

    [Fact]
    public async Task A_conflict_with_another_appointment_refuses_and_is_audited_while_the_original_stays()
    {
        var a = await BookAsync(9);
        await BookAsync(10, provider: _s.ProviderB, operatory: _s.Op2);   // Dr. Patel is busy 10:00-11:00 in Op 2
        var count = await _s.CountAsync();
        var refusal = await RefusedAsync(() => ReplaceAsync(a, type: a.AppointmentTypeId, provider: _s.ProviderB, duration: 90));   // 09:00-10:30 overlaps Dr. Patel's 10:00
        Assert.Equal("provider_double_booked", refusal.Code);
        await AssertUntouchedAsync(a, count);
        await using var db = _fixture.CreateContext();
        Assert.Equal(1, await db.AuditLogEntries.CountAsync(e => e.EventType == SchedulingAuditEvents.Rejected));
    }

    [Fact]
    public async Task An_unavailable_new_provider_is_refused_and_nothing_is_written()
    {
        var a = await BookAsync();
        await _s.BlockProviderAsync(_s.ProviderB, At(8), At(12));
        var count = await _s.CountAsync();
        var refusal = await RefusedAsync(() => ReplaceAsync(a, provider: _s.ProviderB));
        Assert.Equal(("provider_unavailable", "blocked_time"), (refusal.Code, refusal.Reason));
        await AssertUntouchedAsync(a, count);
    }

    [Fact]
    public async Task Q7_a_past_start_original_needs_an_explicit_future_slot_and_can_then_be_replaced()
    {
        var a = await BookAsync(9);
        var afterStart = new TestClock(new DateTimeOffset(2030, 1, 14, 10, 30, 0, TimeSpan.FromHours(-6)));
        var count = await _s.CountAsync();
        Assert.Equal("start_required", (await RefusedAsync(() => ReplaceAsync(a, clock: afterStart))).Code);
        Assert.Equal("start_in_past", (await RefusedAsync(() => ReplaceAsync(a, start: At(10), clock: afterStart))).Code);
        await AssertUntouchedAsync(a, count);

        var r = (await ReplaceAsync(a, start: At(14), clock: afterStart)).Replacement;
        Assert.Equal((At(14).ToString("yyyy-MM-ddTHH:mm"), a.Id), (r.StartLocal, r.ReplacesAppointmentId));
    }

    [Fact]
    public async Task Two_identical_requests_at_once_make_one_replacement_and_both_succeed()
    {
        var a = await BookAsync();
        var results = await Task.WhenAll(
            ReplaceAsync(a, context: _s.SlowSaveContext(TimeSpan.FromMilliseconds(400))),
            ReplaceAsync(a, context: _s.SlowSaveContext(TimeSpan.FromMilliseconds(400))));
        Assert.Equal([false, true], results.Select(r => r.Created).Order());
        Assert.Equal(results[0].Replacement.Id, results[1].Replacement.Id);
        await using var db = _fixture.CreateContext();
        Assert.Equal(1, await db.Appointments.CountAsync(x => x.ReplacesAppointmentId == a.Id));
    }

    [Fact]
    public async Task Two_different_requests_at_once_make_one_replacement_and_one_refusal()
    {
        var a = await BookAsync();
        var attempts = new[] { "replace-key-x", "replace-key-y" }.Select(async key =>
        {
            try { return (await ReplaceAsync(a, key: key, context: _s.SlowSaveContext(TimeSpan.FromMilliseconds(400)))).Created ? "created" : "replay"; }
            catch (ConcurrencyConflictException) { return "stale"; }
            catch (SchedulingException ex) { return ex.Code; }
        });
        var outcomes = await Task.WhenAll(attempts);
        Assert.Single(outcomes, o => o == "created");
        Assert.Single(outcomes, o => o is "stale" or "appointment_not_replaceable");
        await using var db = _fixture.CreateContext();
        Assert.Equal(1, await db.Appointments.CountAsync(x => x.ReplacesAppointmentId == a.Id));
    }

    [Fact]
    public async Task A_cancel_by_a_person_still_refuses_the_system_category()
    {
        var a = await BookAsync();
        var refusal = await RefusedAsync(() => _s.ManageAsync(m => m.CancelAsync(a.Id, AppointmentCancelCategories.Replaced, null, a.RowVersion, _s.Actor, default)));
        Assert.Equal("invalid_category", refusal.Code);
    }

    [Fact]
    public async Task An_identical_retry_after_a_default_changed_is_still_the_replay_with_the_stored_values()
    {
        var a = await BookAsync();
        a = await _s.ManageAsync(m => m.UpdateNotesAsync(a.Id, "Original note", a.RowVersion, _s.Actor, default));
        var first = await ReplaceAsync(a);   // duration and notes omitted: the type's 30 minutes and the original's note are resolved once and stored
        Assert.Equal((30, "Original note"), (first.Replacement.DurationMinutes, first.Replacement.Notes));
        await using (var db = _fixture.CreateContext())
        {
            await db.Database.ExecuteSqlRawAsync("UPDATE [AppointmentTypes] SET [DefaultDurationMinutes] = 45 WHERE [Id] = {0}", _s.Short30);
            await db.Database.ExecuteSqlRawAsync("UPDATE [Appointments] SET [Notes] = N'Changed afterwards' WHERE [Id] = {0}", a.Id);
        }
        var count = await _s.CountAsync();
        var again = await ReplaceAsync(a);
        Assert.Equal((false, first.Replacement.Id, 30, "Original note"), (again.Created, again.Replacement.Id, again.Replacement.DurationMinutes, again.Replacement.Notes));
        Assert.Equal(count, await _s.CountAsync());
        Assert.Equal("idempotency_key_reused", (await RefusedAsync(() => ReplaceAsync(a, notes: "Original note"))).Code);   // an explicit note is another request than "copy"
    }

    [Fact]
    public async Task A_save_failure_rolls_everything_back()
    {
        var a = await BookAsync();
        var count = await _s.CountAsync();
        await Assert.ThrowsAnyAsync<Exception>(() => ReplaceAsync(a, context: _s.FailingAuditContext()));
        await AssertUntouchedAsync(a, count);
        await using var db = _fixture.CreateContext();
        Assert.Equal(0, await db.AppointmentEvents.CountAsync(e => e.EventType == AppointmentEventTypes.Replaced || e.EventType == AppointmentEventTypes.Replaces));
    }
}
