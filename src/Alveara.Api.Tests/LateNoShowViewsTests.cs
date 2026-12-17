using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Forms;
using Alveara.Api.Architecture.LateNoShow;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Data;
using Xunit;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N032 S3b (brief rev2 sections 3, 5.1 and 7): the read-time Late flag on the calendar and board views and the job agree (one rule, <c>LateArrival.IsLate</c>); the
/// late notice's state (Open / Rescheduled / Resolved) and the bell's Important count and banner time agree, with only an Open notice counted (T-12, T-12b, AC-9); the
/// history names an automatic no-show "No-show (automatic)" with actor "System" (D-3). The fee is switched off here: these tests are about display state only.
/// </summary>
public class LateNoShowViewsTests : LateNoShowFeeTestBase
{
    public override async Task InitializeAsync()
    {
        await base.InitializeAsync();
        await SettingsAsync(fee: false);
    }

    private NotificationService Bell(AlveraDbContext db) => new(db, JobClock);

    private async Task<(NotificationSummary Summary, List<NotificationView> List)> DeskBellAsync()
    {
        await using var db = Fixture.CreateContext();
        var summary = await Bell(db).SummaryAsync(S.DeskUser, default);
        var list = (await Bell(db).ListAsync(S.DeskUser, NotificationService.Unread, 1, 100, default)).Items.Where(n => n.Kind == NotificationKinds.AppointmentLate).ToList();
        return (summary, list);
    }

    private async Task<Dictionary<Guid, bool>> CalendarFlagsAsync()
    {
        await using var db = Fixture.CreateContext();
        var scheduler = new AppointmentScheduler(db, JobClock, new SchedulingConfiguration(db, JobClock));
        return (await scheduler.CalendarAsync(Local(0), Local(0, day: 15), null, null, default)).ToDictionary(v => v.Id, v => v.Late);
    }

    private async Task<Dictionary<Guid, bool>> BoardFlagsAsync()
    {
        await using var db = Fixture.CreateContext();
        var board = await new VisitBoardService(db, JobClock, new CheckInReadinessService(db)).BoardAsync(DateOnly.FromDateTime(Monday), false, default);
        return board.Visits.ToDictionary(v => v.Appointment.Id, v => v.Appointment.Late);
    }

    // ---------- the Late flag: calendar, board and job agree ----------

    [Fact]
    public async Task The_calendar_the_board_and_the_job_agree_on_which_appointments_are_late_and_the_flag_clears_on_check_in()
    {
        var late = await BookAsync(9, 0);                                                             // +11 at 09:11: late
        var notYet = await BookAsync(9, 5, Bo, S.ProviderB, S.Op2);                                   // +6: not yet
        var arrived = await BookAsync(8, 0, await S.PatientAsync("Cy", "Ng"), S.ProviderB, S.Op1);
        var cancelled = await BookAsync(8, 0, await S.PatientAsync("Di", "Ho"), S.ProviderA, S.Op2);
        JobClock.Now = Local(8, 2);
        await S.WalkAsync(arrived, VisitStates.CheckedIn, JobClock);
        await S.ManageAsync(m => m.CancelAsync(cancelled.Id, "patient", "Called", cancelled.RowVersion, S.Actor, default), JobClock);

        JobClock.Now = Local(9, 11);
        await PassAsync();
        await using (var db = Fixture.CreateContext())
        {
            var jobLate = (await db.Notifications.AsNoTracking().Where(n => n.Kind == NotificationKinds.AppointmentLate).Select(n => n.RelatedAppointmentId!.Value).ToListAsync()).ToHashSet();
            var calendar = await CalendarFlagsAsync();
            var board = await BoardFlagsAsync();
            foreach (var id in new[] { late.Id, notYet.Id, arrived.Id, cancelled.Id })
                Assert.Equal((jobLate.Contains(id), jobLate.Contains(id)), (calendar[id], board[id]));
            Assert.Equal(new[] { late.Id }, jobLate);
        }

        await S.WalkAsync(late, VisitStates.CheckedIn, JobClock);
        Assert.False((await CalendarFlagsAsync())[late.Id]);
        Assert.False((await BoardFlagsAsync())[late.Id]);
        Assert.Equal((AppointmentStatuses.Scheduled, 0), await AppointmentAsync(late.Id));               // the flag never touched the row (no no-show, row as checked in)
    }

    [Fact]
    public async Task An_undone_check_in_shows_Late_again_but_the_job_posts_no_notice_no_show_or_fee_for_it()
    {
        // S4 owner decision (2026-12-11), intentional: the badge tells staff the patient is waiting again past the threshold; the job leaves an appointment that was ever
        // checked in to staff (no late notice, no automatic no-show, no fee), even with both switched on.
        await SettingsAsync(auto: true, fee: true, amount: 25m);
        var a = await BookAsync(9, 0);
        JobClock.Now = Local(9, 2);
        var checkedIn = await S.WalkAsync(a, VisitStates.CheckedIn, JobClock);
        Assert.False((await CalendarFlagsAsync())[a.Id]);
        await S.FlowAsync(f => f.UndoCheckInAsync(a.Id, "Wrong patient", checkedIn.RowVersion, S.Desk, default), JobClock);

        JobClock.Now = Local(9, 31);                                                                  // past both thresholds
        var r = await PassAsync();
        Assert.Equal((0, 0, 0), (r.LateNotices, r.AutoNoShows, r.FeesPosted));
        Assert.True((await CalendarFlagsAsync())[a.Id]);
        Assert.True((await BoardFlagsAsync())[a.Id]);
        Assert.Equal((AppointmentStatuses.Scheduled, 0), await AppointmentAsync(a.Id));
        Assert.Empty(await FeesForAsync(a.Id));
        await using var db = Fixture.CreateContext();
        Assert.False(await db.Notifications.AnyAsync(n => n.Kind == NotificationKinds.AppointmentLate && n.RelatedAppointmentId == a.Id));
    }

    // ---------- R02 (review R01, AC-4, brief 5.1): the notice's time and its Visit board link ----------

    [Fact]
    public async Task A_late_notice_shows_its_stored_start_in_practice_time_and_links_to_that_days_board_even_after_a_reschedule()
    {
        var a = await BookAsync(9, 30);
        JobClock.Now = Local(9, 40);
        await PassAsync();
        var (_, list) = await DeskBellAsync();
        var notice = Assert.Single(list);
        Assert.Equal(("09:30", true), (notice.AppointmentTime, notice.HasBoardLink));                     // practice-local time of the stored start
        var day = DateOnly.FromDateTime(JobClock.ToPracticeLocal(a.StartUtc).DateTime).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        await using (var db = Fixture.CreateContext())
            Assert.Equal(new BoardLinkTarget($"/flow?date={day}", day), await Bell(db).BoardLinkAsync(S.DeskUser, notice.Id, default));

        var current = await S.ReloadAsync(a.Id);                                                       // moved to the next day: the old notice keeps its own start and day
        await S.ManageAsync(m => m.RescheduleAsync(a.Id, new RescheduleRequest(a.ProviderId, a.OperatoryId, At(11, 0).AddDays(1), null, current.RowVersion), S.Actor, default), JobClock);
        var (_, after) = await DeskBellAsync();
        Assert.Equal(("09:30", LateNoticeStates.Rescheduled), (Assert.Single(after).AppointmentTime, after[0].ReminderState));
        await using (var db = Fixture.CreateContext())
        {
            Assert.Equal(day, (await Bell(db).BoardLinkAsync(S.DeskUser, notice.Id, default)).Date);
            var other = await Assert.ThrowsAsync<NotificationException>(() => Bell(db).BoardLinkAsync(S.Actor, notice.Id, default));     // someone else's notice
            var missing = await Assert.ThrowsAsync<NotificationException>(() => Bell(db).BoardLinkAsync(S.DeskUser, Guid.NewGuid(), default));
            Assert.Equal((404, 404, "notification_not_found"), (other.StatusCode, missing.StatusCode, other.Code));
            var stored = await db.Notifications.AsNoTracking().SingleAsync(n => n.Id == notice.Id);
            Assert.Null(stored.RelatedPatientId);                                                     // still no patient detail on the notice
        }
    }

    // ---------- T-12, AC-9: a notice belongs to its start ----------

    [Fact]
    public async Task A_rescheduled_appointments_old_notice_is_resolved_and_only_the_new_one_is_counted_in_the_list_count_and_banner()
    {
        var a = await BookAsync(9, 0);
        JobClock.Now = Local(9, 10);
        await PassAsync();                                                                            // notice A (start 09:00)
        var (open, list) = await DeskBellAsync();
        Assert.Equal((1, LateNoticeStates.Open, NotificationPriorities.Important), (open.UnreadImportant, Assert.Single(list).ReminderState, list[0].DisplayPriority));

        var current = await S.ReloadAsync(a.Id);
        await S.ManageAsync(m => m.RescheduleAsync(a.Id, new RescheduleRequest(a.ProviderId, a.OperatoryId, At(11, 0), null, current.RowVersion), S.Actor, default), JobClock);
        var (afterMove, moved) = await DeskBellAsync();
        Assert.Equal((0, LateNoticeStates.Rescheduled, NotificationPriorities.Normal), (afterMove.UnreadImportant, Assert.Single(moved).ReminderState, moved[0].DisplayPriority));

        JobClock.Now = Local(11, 10);
        await PassAsync();                                                                            // notice B (start 11:00)
        var (summary, both) = await DeskBellAsync();
        Assert.Equal(2, both.Count);
        var b = both.Single(n => n.ReminderState == LateNoticeStates.Open);
        Assert.Single(both, n => n.ReminderState == LateNoticeStates.Rescheduled);                      // A stays resolved while the new slot is late
        Assert.Equal((1, b.CreatedAtUtc), (summary.UnreadImportant, summary.NewestBannerAtUtc));    // list, count and banner agree: only B
        Assert.Equal(b.Id, both[0].Id);                                                                // the Open one sorts first

        await using var db = Fixture.CreateContext();
        Assert.All(await db.Notifications.AsNoTracking().Where(n => n.Kind == NotificationKinds.AppointmentLate).ToListAsync(),
            n => Assert.Equal(NotificationPriorities.Important, n.Priority));                          // stored rows unchanged
    }

    [Fact]
    public async Task A_notice_is_resolved_once_the_patient_arrives_or_the_appointment_is_cancelled_or_marked_a_no_show()
    {
        var arrive = await BookAsync(9, 0);
        var cancel = await BookAsync(9, 0, Bo, S.ProviderB, S.Op2);
        JobClock.Now = Local(9, 12);
        await PassAsync();
        Assert.Equal(2, (await DeskBellAsync()).Summary.UnreadImportant);
        await S.WalkAsync(arrive, VisitStates.CheckedIn, JobClock);
        await S.ManageAsync(m => m.CancelAsync(cancel.Id, "patient", "Called", cancel.RowVersion, S.Actor, default), JobClock);
        var (summary, list) = await DeskBellAsync();
        Assert.Equal(0, summary.UnreadImportant);
        Assert.All(list, n => Assert.Equal((LateNoticeStates.Resolved, NotificationPriorities.Normal), (n.ReminderState, n.DisplayPriority)));
    }

    [Fact]
    public async Task Moving_back_to_the_original_start_is_refused_once_it_has_passed_and_the_rule_would_reopen_the_same_notice()
    {
        // T-12b: a late notice exists only after the start has passed, and the product refuses a start in the past, so "rescheduled back to 09:00" cannot happen
        // through the product; the state rule is pinned directly: same start again -> Open (same key, so never a second notice).
        var a = await BookAsync(9, 0);
        JobClock.Now = Local(9, 10);
        await PassAsync();
        var current = await S.ReloadAsync(a.Id);
        var moved = await S.ManageAsync(m => m.RescheduleAsync(a.Id, new RescheduleRequest(a.ProviderId, a.OperatoryId, At(11, 0), null, current.RowVersion), S.Actor, default), JobClock);
        var back = await Assert.ThrowsAsync<SchedulingException>(() =>
            S.ManageAsync(m => m.RescheduleAsync(a.Id, new RescheduleRequest(a.ProviderId, a.OperatoryId, At(9, 0), null, moved.RowVersion), S.Actor, default), JobClock));
        Assert.Equal("start_in_past", back.Code);

        await using var db = Fixture.CreateContext();
        var notice = await db.Notifications.AsNoTracking().FirstAsync(n => n.Kind == NotificationKinds.AppointmentLate);
        var row = await db.Appointments.AsNoTracking().SingleAsync(x => x.Id == a.Id);
        Assert.Equal(LateNoticeStates.Rescheduled, LateNoticeState.Of(row, notice));
        row.StartUtc = notice.RelatedAppointmentStartUtc!.Value;
        Assert.Equal(LateNoticeStates.Open, LateNoticeState.Of(row, notice));
        Assert.Equal(LateArrival.NoticeKey(a.Id, row.StartUtc, notice.RecipientUserId), notice.SourceKey);       // the same start makes the same key: a second insert is skipped
    }

    // ---------- history label (section 7, D-3) ----------

    [Fact]
    public async Task The_history_names_an_automatic_no_show_with_actor_System_and_a_manual_one_with_the_person()
    {
        var auto = await BookAsync(9, 0);
        var manual = await BookAsync(9, 0, Bo, S.ProviderB, S.Op2);
        JobClock.Now = Local(9, 20);
        await S.ManageAsync(m => m.MarkNoShowAsync(manual.Id, manual.RowVersion, S.Actor, default), JobClock);
        JobClock.Now = Local(9, 31);
        await PassAsync();

        var a = (await S.HistoryAsync(auto.Id)).Single(e => e.EventType == AppointmentEventTypes.NoShow);
        Assert.Equal((true, AppointmentHistoryLabels.AutomaticNoShow, AppointmentHistoryLabels.System, (Guid?)null), (a.Automatic, a.Label, a.ActorName, a.ActorUserId));
        var m = (await S.HistoryAsync(manual.Id)).Single(e => e.EventType == AppointmentEventTypes.NoShow);
        Assert.Equal((false, (string?)null, "Dr. Okafor"), (m.Automatic, m.Label, m.ActorName));
    }
}
