using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.ConfirmationReminders;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Architecture.Scheduling;
using Xunit;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N031 S3 (brief rev2 section 6; R01 items 1 and 2; owner S3 instruction): what a front-desk user sees. The list, the Important count and the banner agree, by one
/// precedence rule, when an appointment is confirmed, cancelled or past its start (a past appointment that was never confirmed is No longer due, never Open; a confirmed
/// one later cancelled is No longer due); the stored rows never change; handled reminders sort below the rest of their day. A summary's link opens exactly the range
/// stored when it was sent, even after a calendar edit, and that list holds every appointment of the range (weekend and closure included) and nothing outside it.
/// Reminders are created by the real job on a frozen America/Chicago clock; reads use the same clock moved forward.
/// </summary>
public class ConfirmationReminderDisplayTests : IAsyncLifetime
{
    private readonly TestDatabaseFixture _fixture = new();
    private readonly FrozenPracticeClock _clock = new(new DateTimeOffset(2030, 2, 1, 12, 0, 0, TimeSpan.Zero));
    private SchedulingTestSupport _s = null!;

    public Task InitializeAsync() => _fixture.InitializeOwnerAsync(async () =>
    {
        _s = new SchedulingTestSupport(_fixture);
        await _s.ArrangeAsync();
        await using var db = _fixture.CreateContext();
        await new PracticeConfigurationService(db, _s.VisitDayClock).SavePracticeAsync("Alveara Dental", null, null, null, _s.Actor, default);
        await TestStaff.Service(db, Clock).ReplaceCurrentAsync(_s.ProviderA, [.. Enum.GetValues<DayOfWeek>().Select(d => new AvailabilityWindow(d, "08:00", "17:00"))], _s.Actor);
    });
    public Task DisposeAsync() => _fixture.DisposeAsync();

    private DateTimeOffset At(int month, int day, int hour, int minute = 0) => _clock.FromPracticeLocal(new DateTime(2030, month, day, hour, minute, 0));

    private async Task<T> AtAsync<T>(DateTimeOffset at, Func<Alveara.Api.Data.AlveraDbContext, Task<T>> action)
    {
        _clock.Now = at;
        await using var db = _fixture.CreateContext();
        return await action(db);
    }

    private Task<ConfirmationPassResult> PassAsync(DateTimeOffset at) => AtAsync(at, db => new ConfirmationReminderService(db, _clock).RunPassAsync(default));
    private Task<NotificationSummary> SummaryAsync(DateTimeOffset at) => AtAsync(at, db => new NotificationService(db, _clock).SummaryAsync(_s.DeskUser, default));
    private Task<NotificationPage> ListAsync(DateTimeOffset at) => AtAsync(at, db => new NotificationService(db, _clock).ListAsync(_s.DeskUser, NotificationService.Unread, 1, 100, default));
    private Task<PracticeCalendarView> CalendarAsync(DateTimeOffset at, Func<PracticeCalendarService, Task<PracticeCalendarView>> action) => AtAsync(at, db => action(new PracticeCalendarService(db, _clock)));

    private async Task<Guid> BookAsync(int month, int day, int hour)
    {
        var patient = await _s.PatientAsync($"Pat{(char)('a' + month)}{(char)('a' + day)}{(char)('a' + hour)}", "Lee");
        return (await _s.ScheduleAsync(_s.Request(patient, new DateTime(2030, month, day, hour, 0, 0), type: _s.Short30))).Appointment.Id;
    }

    private async Task<string> StoredRowsAsync()
    {
        await using var db = _fixture.CreateContext();
        var rows = await db.Notifications.AsNoTracking().OrderBy(n => n.Id).ToListAsync();
        return string.Join("\n", rows.Select(n => $"{n.Id}|{n.Kind}|{n.Priority}|{n.SourceKey}|{n.RelatedAppointmentId}|{n.RelatedRangeFromDate}|{n.RelatedRangeToDate}|{n.CreatedAtUtc:O}|{Convert.ToBase64String(n.RowVersion)}"));
    }

    private static NotificationView ReminderFor(NotificationPage page, Guid appointment, Dictionary<Guid, Guid> byNotification) =>
        page.Items.Single(i => byNotification.TryGetValue(i.Id, out var a) && a == appointment);

    private async Task<Dictionary<Guid, Guid>> AppointmentByNotificationAsync()
    {
        await using var db = _fixture.CreateContext();
        return await db.Notifications.AsNoTracking().Where(n => n.RelatedAppointmentId != null).ToDictionaryAsync(n => n.Id, n => n.RelatedAppointmentId!.Value);
    }

    /// <summary>The agreement check: Important count = Open reminders shown Important in the list; the banner time exists exactly when one is unread and Open.</summary>
    private static void AssertAgree(NotificationPage list, NotificationSummary summary)
    {
        var important = list.Items.Where(i => i.DisplayPriority == NotificationPriorities.Important).ToList();
        Assert.Equal(important.Count, summary.UnreadImportant);
        Assert.Equal(list.Items.Count, summary.Unread);
        Assert.All(list.Items.Where(i => i.ReminderState is not null), i =>
            Assert.Equal(i.ReminderState == ConfirmationReminderStates.Open ? NotificationPriorities.Important : NotificationPriorities.Normal, i.DisplayPriority));
        Assert.Equal(important.Count == 0 ? null : important.Max(i => i.CreatedAtUtc), summary.NewestBannerAtUtc);
    }

    [Fact]
    public async Task List_count_and_banner_agree_as_appointments_are_confirmed_cancelled_or_pass_their_start_and_the_stored_rows_never_change()
    {
        await CalendarAsync(At(2, 1, 10), c => c.ConfirmAsync(1, _s.DeskUser, default));
        var stays = await BookAsync(2, 5, 15);
        var confirmed = await BookAsync(2, 5, 13);
        var cancelled = await BookAsync(2, 5, 14);
        var past = await BookAsync(2, 5, 9);                                                                   // never confirmed; its start passes first
        var confirmedThenCancelled = await BookAsync(2, 5, 16);
        await PassAsync(At(2, 4, 9));
        var byNotification = await AppointmentByNotificationAsync();
        var stored = await StoredRowsAsync();

        var monday = await ListAsync(At(2, 4, 10));
        Assert.All(monday.Items.Where(i => i.ReminderState is not null), i => Assert.Equal(ConfirmationReminderStates.Open, i.ReminderState));
        Assert.Equal(5, (await SummaryAsync(At(2, 4, 10))).UnreadImportant);
        AssertAgree(monday, await SummaryAsync(At(2, 4, 10)));

        await _s.MoveAsync(await _s.ReloadAsync(confirmed), VisitStates.Confirmed);
        await _s.MoveAsync(await _s.ReloadAsync(confirmedThenCancelled), VisitStates.Confirmed);
        foreach (var id in new[] { cancelled, confirmedThenCancelled })
        {
            var a = await _s.ReloadAsync(id);
            await _s.ManageAsync(m => m.CancelAsync(a.Id, "patient", "Patient called", a.RowVersion, _s.Actor, default));
        }

        var tuesday = At(2, 5, 10);                                                                           // after 09:00: the 09:00 appointment has started
        var list = await ListAsync(tuesday);
        Assert.Equal(ConfirmationReminderStates.Open, ReminderFor(list, stays, byNotification).ReminderState);
        Assert.Equal(ConfirmationReminderStates.Confirmed, ReminderFor(list, confirmed, byNotification).ReminderState);
        Assert.Equal(ConfirmationReminderStates.NoLongerDue, ReminderFor(list, cancelled, byNotification).ReminderState);
        Assert.Equal(ConfirmationReminderStates.NoLongerDue, ReminderFor(list, past, byNotification).ReminderState);               // past, never confirmed: not Open
        Assert.Equal(ConfirmationReminderStates.NoLongerDue, ReminderFor(list, confirmedThenCancelled, byNotification).ReminderState);   // cancelled beats confirmed
        var summary = await SummaryAsync(tuesday);
        Assert.Equal(1, summary.UnreadImportant);
        AssertAgree(list, summary);
        Assert.Equal(stored, await StoredRowsAsync());                                                        // priority, times and row versions unchanged
        Assert.All(list.Items.Where(i => i.ReminderState is not null), i => Assert.Equal(NotificationPriorities.Important, i.Priority));   // the stored priority, still

        // within the day, handled reminders sort below the open entries
        var handled = list.Items.Select((i, index) => (i, index)).Where(x => x.i.ReminderState is ConfirmationReminderStates.Confirmed or ConfirmationReminderStates.NoLongerDue).Select(x => x.index).ToList();
        var others = list.Items.Select((i, index) => (i, index)).Where(x => x.i.ReminderState is null or ConfirmationReminderStates.Open).Select(x => x.index).ToList();
        Assert.True(others.Max() < handled.Min(), "a handled reminder sorted above an open entry of the same day");

        var afterAll = await ListAsync(At(2, 5, 17));                                                         // every start has passed
        var summaryAfterAll = await SummaryAsync(At(2, 5, 17));
        Assert.Equal((0, (DateTimeOffset?)null), (summaryAfterAll.UnreadImportant, summaryAfterAll.NewestBannerAtUtc));
        AssertAgree(afterAll, summaryAfterAll);
    }

    [Fact]
    public void The_rule_gives_one_state_in_precedence_order()
    {
        var now = new DateTimeOffset(2030, 2, 5, 16, 0, 0, TimeSpan.Zero);
        Appointment A(string status, string flow, int hoursAhead) => new() { Status = status, FlowState = flow, StartUtc = now.AddHours(hoursAhead) };
        Assert.Equal(ConfirmationReminderStates.Open, ConfirmationReminderState.Of(A(AppointmentStatuses.Scheduled, VisitStates.Scheduled, 1), false, now));
        Assert.Equal(ConfirmationReminderStates.Confirmed, ConfirmationReminderState.Of(A(AppointmentStatuses.Scheduled, VisitStates.Confirmed, 1), false, now));
        Assert.Equal(ConfirmationReminderStates.Confirmed, ConfirmationReminderState.Of(A(AppointmentStatuses.Scheduled, VisitStates.CheckedIn, 1), false, now));
        Assert.Equal(ConfirmationReminderStates.NoLongerDue, ConfirmationReminderState.Of(A(AppointmentStatuses.Scheduled, VisitStates.Scheduled, 0), false, now));   // at its start
        Assert.Equal(ConfirmationReminderStates.NoLongerDue, ConfirmationReminderState.Of(A(AppointmentStatuses.Scheduled, VisitStates.Confirmed, -1), false, now));  // past beats confirmed
        Assert.Equal(ConfirmationReminderStates.NoLongerDue, ConfirmationReminderState.Of(A(AppointmentStatuses.Cancelled, VisitStates.Confirmed, 1), false, now));
        Assert.Equal(ConfirmationReminderStates.NoLongerDue, ConfirmationReminderState.Of(A(AppointmentStatuses.NoShow, VisitStates.Scheduled, 1), false, now));
        Assert.Equal(ConfirmationReminderStates.NoLongerDue, ConfirmationReminderState.Of(A(AppointmentStatuses.Scheduled, VisitStates.Scheduled, 1), true, now));    // replaced
        Assert.Equal(ConfirmationReminderStates.NoLongerDue, ConfirmationReminderState.Of(null, false, now));
    }

    [Fact]
    public async Task T21_a_summarys_link_opens_the_stored_range_even_after_a_calendar_edit_and_the_list_holds_every_appointment_of_it()
    {
        await CalendarAsync(At(2, 1, 9), c => c.AddClosureAsync("2030-02-11", "Staff training", 1, _s.DeskUser, default));   // Monday 11 closed
        await CalendarAsync(At(2, 1, 10), c => c.ConfirmAsync(2, _s.DeskUser, default));
        await AtAsync(At(2, 1, 10), async db =>
        {
            var service = new ConfirmationReminderSettingsService(db, _s.VisitDayClock);
            return await service.SaveAsync(true, false, 1, true, 1, (await service.GetAsync(default)).RowVersion, _s.DeskUser, default);   // summary only, N + M = 2
        });
        var inRange = new List<Guid>();
        foreach (var day in new[] { 9, 10, 11, 12 }) inRange.Add(await BookAsync(2, day, 9));                 // Sat, Sun, closed Mon, Tue
        var before = await BookAsync(2, 8, 9);                                                               // Fri 8: outside
        var after = await BookAsync(2, 13, 9);                                                               // Wed 13: outside
        await PassAsync(At(2, 7, 9));                                                                        // Thursday: window Sat 9 .. Tue 12

        await CalendarAsync(At(2, 7, 12), c => c.RemoveClosureAsync("2030-02-11", 2, _s.DeskUser, default));   // the calendar changes after the summary was sent
        await CalendarAsync(At(2, 7, 12, 5), c => c.SaveWeekAsync(
            [.. Enumerable.Range(0, 7).Select(d => new OpeningDayInput(d, true, "08:00"))], 3, _s.DeskUser, default));   // now open every day

        var summaryId = await AtAsync(At(2, 7, 13), db => db.Notifications.Where(n => n.RecipientUserId == _s.DeskUser && n.Kind == NotificationKinds.AppointmentConfirmSummary).Select(n => n.Id).SingleAsync());
        var link = await AtAsync(At(2, 7, 13), db => new ConfirmationListService(db, _clock).LinkAsync(_s.DeskUser, summaryId, default));
        Assert.Equal(("2030-02-09", "2030-02-12", (Guid?)null), (link.From, link.To, link.AppointmentId));
        Assert.Equal("/schedule/confirmations?from=2030-02-09&to=2030-02-12", link.Path);

        var list = await AtAsync(At(2, 7, 13), db => new ConfirmationListService(db, _clock).ListAsync(link.From, link.To, default));
        Assert.Equal(inRange, list.Items.Select(i => i.AppointmentId));
        Assert.DoesNotContain(before, list.Items.Select(i => i.AppointmentId));
        Assert.DoesNotContain(after, list.Items.Select(i => i.AppointmentId));
        Assert.All(list.Items, i => Assert.Equal(ConfirmationReminderStates.Open, i.State));
    }

    [Fact]
    public async Task A_reminders_link_opens_its_appointments_day_and_only_the_callers_own_confirmation_notifications_resolve()
    {
        await CalendarAsync(At(2, 1, 10), c => c.ConfirmAsync(1, _s.DeskUser, default));
        var appointment = await BookAsync(2, 5, 15);
        await PassAsync(At(2, 4, 9));
        var reminderId = (await AppointmentByNotificationAsync()).Single().Key;
        var link = await AtAsync(At(2, 4, 10), db => new ConfirmationListService(db, _clock).LinkAsync(_s.DeskUser, reminderId, default));
        Assert.Equal($"/schedule/confirmations?from=2030-02-05&to=2030-02-05&appointment={appointment}", link.Path);

        var notMine = await Assert.ThrowsAsync<NotificationException>(() => AtAsync(At(2, 4, 10), db => new ConfirmationListService(db, _clock).LinkAsync(_s.Actor, reminderId, default)));
        Assert.Equal(("notification_not_found", 404), (notMine.Code, notMine.StatusCode));
        var range = await Assert.ThrowsAsync<NotificationException>(() => AtAsync(At(2, 4, 10), db => new ConfirmationListService(db, _clock).ListAsync("2030-02-01", "2030-03-15", default)));
        Assert.Equal(("invalid_range", 400), (range.Code, range.StatusCode));
        await Assert.ThrowsAsync<NotificationException>(() => AtAsync(At(2, 4, 10), db => new ConfirmationListService(db, _clock).ListAsync("2030-02-06", "2030-02-05", default)));
    }
}
