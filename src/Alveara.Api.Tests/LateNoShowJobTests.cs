using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.LateNoShow;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Data;
using Xunit;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N032 S2 (OD-35; brief rev2 sections 4-6; review R02 condition): the late-arrival and automatic no-show job. The test day is Monday 2030-01-14 (CST, UTC-6); the
/// appointment starts at 09:00 practice time, automatic no-show is switched on at 07:00 (the cutoff), the front desk signed in at 07:30. Covers the thresholds (T-1), DST
/// elapsed time (T-2), reruns (T-3), overlapping passes (T-4), a restart mid-pass (T-5), check-in racing the job in both orders (T-6), retries, an undone check-in (T-7),
/// a manual no-show racing the job (T-8), a server down past both thresholds (T-9), earlier days (T-10), recipients (T-11), excluded appointments (T-13), the switch and
/// its cutoff (T-16), the disable-wins case (R02), and that notices carry no patient details (T-19).
/// </summary>
public class LateNoShowJobTests : SafetyTestBase
{
    private readonly FrozenPracticeClock _clock = new(Local(7, 0));

    private static DateTimeOffset Local(int hour, int minute = 0, int second = 0, int day = 14) => new(2030, 1, day, hour, minute, second, TimeSpan.FromHours(-6));

    public override async Task InitializeAsync()
    {
        await base.InitializeAsync();
        await using var db = Fixture.CreateContext();
        await new PracticeConfigurationService(db, S.VisitDayClock).SavePracticeAsync("Alveara Dental", null, null, null, S.Actor, default);
        await SetAutoAsync(true);                                                                     // cutoff 07:00, before every appointment
        await SignInAsync(S.DeskUser, Local(7, 30));
    }

    // ---------- helpers ----------

    private async Task SetAutoAsync(bool on)
    {
        await using var db = Fixture.CreateContext();
        var settings = new LateNoShowSettingsService(db, _clock);
        var view = await settings.GetAsync(default);
        await settings.SaveAsync(view.LateMinutes, view.NoShowMinutes, on, false, null, view.RowVersion, S.DeskUser, default);
    }

    private async Task SignInAsync(Guid user, DateTimeOffset at)
    {
        await using var db = Fixture.CreateContext();
        db.AuditSessions.Add(new AuditSession { SessionId = Guid.NewGuid(), UserId = user, IssuedAtUtc = at, ExpiresAtUtc = at.AddHours(8) });
        await db.SaveChangesAsync();
    }

    private async Task<AppointmentView> BookAsync(int hour = 9, int minute = 0, Guid? patient = null, Guid? provider = null, Guid? operatory = null) =>
        (await S.ScheduleAsync(S.Request(patient ?? Ann, At(hour, minute), provider, operatory))).Appointment;

    private LateNoShowService Job(AlveraDbContext db) => new(db, _clock) { RetryDelay = _ => Task.CompletedTask };

    private async Task<LateNoShowPassResult> PassAsync(Func<AlveraDbContext, LateNoShowService>? make = null, AlveraDbContext? context = null)
    {
        await using var db = context ?? Fixture.CreateContext();
        return await (make ?? Job)(db).RunPassAsync(default);
    }

    private AlveraDbContext Intercepted(IInterceptor hook) =>
        new(new DbContextOptionsBuilder<AlveraDbContext>().UseSqlServer(Fixture.ConnectionString).AddInterceptors(hook).Options);

    private async Task<AppointmentView> CheckInAsync(AppointmentView a)
    {
        var confirmed = a.FlowState == VisitStates.Confirmed ? a : await S.MoveAsync(a, VisitStates.Confirmed, _clock);
        return await S.MoveAsync(confirmed, VisitStates.CheckedIn, _clock);
    }

    private async Task<(string Status, string Flow, List<AppointmentEvent> NoShows, int Audits, int Notices)> StateAsync(Guid id)
    {
        await using var db = Fixture.CreateContext();
        var a = await db.Appointments.AsNoTracking().SingleAsync(x => x.Id == id);
        var noShows = await db.AppointmentEvents.AsNoTracking().Where(e => e.AppointmentId == id && e.EventType == AppointmentEventTypes.NoShow).ToListAsync();
        var audits = await db.AuditLogEntries.CountAsync(e => e.EventType == SchedulingAuditEvents.NoShowAutomatic && e.TargetUserAccountId == id);
        var notices = await db.Notifications.CountAsync(n => n.RelatedAppointmentId == id && n.Kind == NotificationKinds.AppointmentLate);
        return (a.Status, a.FlowState, noShows, audits, notices);
    }

    private async Task<List<Guid>> NoticeRecipientsAsync(Guid id)
    {
        await using var db = Fixture.CreateContext();
        return (await db.Notifications.Where(n => n.RelatedAppointmentId == id).Select(n => n.RecipientUserId).ToListAsync()).Order().ToList();   // sorted in .NET (SQL Server orders GUIDs differently)
    }

    private async Task AssertUnchangedAsync(Guid id)
    {
        var st = await StateAsync(id);
        Assert.Equal(AppointmentStatuses.Scheduled, st.Status);
        Assert.Empty(st.NoShows);
        Assert.Equal(0, st.Audits);
    }

    private async Task AssertAutoNoShowAsync(Guid id)
    {
        var st = await StateAsync(id);
        Assert.Equal(AppointmentStatuses.NoShow, st.Status);
        var e = Assert.Single(st.NoShows);
        Assert.True(e.Automatic);
        Assert.Null(e.ActorUserId);
        await using var db = Fixture.CreateContext();
        Assert.Null((await db.Appointments.AsNoTracking().SingleAsync(x => x.Id == id)).StatusChangedByUserId);
        var audit = Assert.Single(await db.AuditLogEntries.AsNoTracking().Where(x => x.EventType == SchedulingAuditEvents.NoShowAutomatic && x.TargetUserAccountId == id).ToListAsync());
        Assert.Null(audit.PerformedByUserAccountId);
        Assert.Contains("automatically", audit.Details);
    }

    /// <summary>Runs the given action on the job's first save (or every save), before any SQL is sent.</summary>
    private sealed class OnSave(Func<int, Task> action) : SaveChangesInterceptor
    {
        private int _n;
        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData, InterceptionResult<int> result, CancellationToken ct = default)
        {
            await action(Interlocked.Increment(ref _n));
            return result;
        }
    }

    // ---------- T-1 thresholds, T-3 reruns, T-9 server down ----------

    [Fact]
    public async Task The_late_notice_starts_at_ten_minutes_and_the_no_show_at_thirty_inclusive()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 9, 59);
        Assert.Equal(0, (await PassAsync()).LateNotices);
        _clock.Now = Local(9, 10);
        Assert.Equal(2, (await PassAsync()).LateNotices);                                             // the signed-in desk and the booked provider
        Assert.Equal(new[] { S.DeskUser, S.ProviderAUser }.OrderBy(g => g), await NoticeRecipientsAsync(a.Id));
        _clock.Now = Local(9, 29, 59);
        var before = await PassAsync();
        Assert.Equal((0, 0), (before.LateNotices, before.AutoNoShows));
        await AssertUnchangedAsync(a.Id);
        _clock.Now = Local(9, 30);
        Assert.Equal(1, (await PassAsync()).AutoNoShows);
        await AssertAutoNoShowAsync(a.Id);
        Assert.Equal(VisitStates.Scheduled, (await StateAsync(a.Id)).Flow);
    }

    [Fact]
    public async Task Rerunning_a_pass_never_duplicates_a_notice_or_a_no_show()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 15);
        for (var i = 0; i < 3; i++) await PassAsync();
        Assert.Equal(2, (await StateAsync(a.Id)).Notices);
        _clock.Now = Local(9, 31);
        Assert.Equal(1, (await PassAsync()).AutoNoShows);
        var again = await PassAsync();
        Assert.Equal((0, 0, 0), (again.AutoNoShows, again.LateNotices, again.Skipped));
        await AssertAutoNoShowAsync(a.Id);
        Assert.Equal(2, (await StateAsync(a.Id)).Notices);
    }

    [Fact]
    public async Task A_server_down_past_both_thresholds_marks_one_no_show_and_sends_no_late_notice()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 45);
        var r = await PassAsync();
        Assert.Equal((0, 1), (r.LateNotices, r.AutoNoShows));
        await AssertAutoNoShowAsync(a.Id);
        Assert.Equal(0, (await StateAsync(a.Id)).Notices);
    }

    // ---------- T-2 DST ----------

    [Fact]
    public void Elapsed_time_is_measured_in_UTC_across_the_autumn_clock_change()
    {
        // 2030-11-03: 01:45 CDT (06:45Z) start; 30 real minutes later the wall clock reads 01:15 CST, earlier than the start
        var start = new DateTimeOffset(2030, 11, 3, 6, 45, 0, TimeSpan.Zero);
        var now = new DateTimeOffset(2030, 11, 3, 1, 15, 0, TimeSpan.FromHours(-6));
        Assert.True(LateArrival.IsDueForNoShow(start, 30, now));
        Assert.True(LateArrival.IsLate(start, 10, now));
        Assert.False(LateArrival.IsDueForNoShow(start, 30, now.AddSeconds(-1)));
    }

    // ---------- T-4 overlap ----------

    [Fact]
    public async Task A_pass_is_skipped_while_another_holds_the_overlap_lock()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 31);
        await using var holder = new SqlConnection(Fixture.ConnectionString);
        await holder.OpenAsync();
        await using (var cmd = new SqlCommand("EXEC sp_getapplock @Resource = 'alveara:late-no-show', @LockMode = 'Exclusive', @LockOwner = 'Session'", holder)) await cmd.ExecuteNonQueryAsync();
        Assert.Equal(LateNoShowPassOutcome.SkippedOverlap, (await PassAsync()).Outcome);
        await AssertUnchangedAsync(a.Id);
        await using (var cmd = new SqlCommand("EXEC sp_releaseapplock @Resource = 'alveara:late-no-show', @LockOwner = 'Session'", holder)) await cmd.ExecuteNonQueryAsync();
        Assert.Equal(1, (await PassAsync()).AutoNoShows);
    }

    [Fact]
    public async Task Two_passes_running_together_without_the_lock_still_create_one_of_each()
    {
        var late = await BookAsync(9, 0);
        var due = await BookAsync(8, 0, Bo, S.ProviderB, S.Op2);
        _clock.Now = Local(9, 15);                                                                    // 9:00 late, 8:00 due
        LateNoShowService NoLock(AlveraDbContext db) => new(db, _clock) { UseOverlapLock = false, RetryDelay = _ => Task.CompletedTask };
        var results = await Task.WhenAll(PassAsync(NoLock), PassAsync(NoLock));
        Assert.Equal(1, results.Sum(r => r.AutoNoShows));
        Assert.Equal(2, (await StateAsync(late.Id)).Notices);
        await AssertAutoNoShowAsync(due.Id);
    }

    // ---------- T-5 restart ----------

    [Fact]
    public async Task A_pass_stopped_after_one_appointment_is_finished_by_the_next_pass()
    {
        var first = await BookAsync(9, 0);
        var second = await BookAsync(9, 0, Bo, S.ProviderB, S.Op2);
        _clock.Now = Local(9, 40);
        LateNoShowService Crashing(AlveraDbContext db) => new(db, _clock) { AfterAppointmentForTests = _ => throw new OperationCanceledException("host stopping") };
        await Assert.ThrowsAsync<OperationCanceledException>(() => PassAsync(Crashing));
        var states = new[] { (await StateAsync(first.Id)).Status, (await StateAsync(second.Id)).Status };
        Assert.Equal(1, states.Count(s => s == AppointmentStatuses.NoShow));                          // committed per appointment: one done, one not
        Assert.Equal(1, (await PassAsync()).AutoNoShows);
        foreach (var id in new[] { first.Id, second.Id })
        {
            var st = await StateAsync(id);
            Assert.Equal(AppointmentStatuses.NoShow, st.Status);
            Assert.Single(st.NoShows);
        }
    }

    // ---------- T-6 check-in racing the job, both orders ----------

    [Fact]
    public async Task A_check_in_that_commits_before_the_attempt_reads_wins_and_the_job_skips()
    {
        var a = await S.MoveAsync(await BookAsync(), VisitStates.Confirmed, _clock);
        _clock.Now = Local(9, 31);
        var r = await PassAsync(db => new(db, _clock) { BeforeAttemptForTests = async (_, n) => { if (n == 1) await CheckInAsync(a); } });
        Assert.Equal((0, 1), (r.AutoNoShows, r.Skipped));
        await AssertUnchangedAsync(a.Id);
        Assert.Equal(VisitStates.CheckedIn, (await StateAsync(a.Id)).Flow);
    }

    [Fact]
    public async Task A_check_in_that_commits_between_the_attempts_read_and_save_fails_the_save_and_the_retry_skips()
    {
        var a = await S.MoveAsync(await BookAsync(), VisitStates.Confirmed, _clock);
        _clock.Now = Local(9, 31);
        var hook = new OnSave(async n => { if (n == 1) await CheckInAsync(a); });
        var r = await PassAsync(context: Intercepted(hook));
        Assert.Equal((0, 1, 1), (r.AutoNoShows, r.Skipped, r.Retries));                               // row version conflict, rolled back, re-read: checked in
        await AssertUnchangedAsync(a.Id);
        Assert.Equal(VisitStates.CheckedIn, (await StateAsync(a.Id)).Flow);
    }

    [Fact]
    public async Task A_check_in_against_an_uncommitted_no_show_waits_and_then_fails_with_a_conflict()
    {
        var a = await S.MoveAsync(await BookAsync(), VisitStates.Confirmed, _clock);
        _clock.Now = Local(9, 31);
        Task<AppointmentView>? checkIn = null;
        var r = await PassAsync(db => new(db, _clock)
        {
            BeforeCommitForTests = async (_, _) =>
            {
                checkIn = Task.Run(() => S.MoveAsync(a, VisitStates.CheckedIn, _clock));
                await Task.Delay(1500);
                Assert.False(checkIn.IsCompleted);                                                    // held behind the job's uncommitted row
            },
        });
        Assert.Equal(1, r.AutoNoShows);
        var ex = await Record.ExceptionAsync(() => checkIn!);
        Assert.True(ex is ConcurrencyConflictException or SchedulingException { StatusCode: 409 }, $"check-in failed with {ex?.GetType().Name}");
        await AssertAutoNoShowAsync(a.Id);
        await using var db = Fixture.CreateContext();
        Assert.False(await db.AppointmentEvents.AnyAsync(e => e.AppointmentId == a.Id && e.EventType == AppointmentEventTypes.CheckedIn));
    }

    // ---------- retries ----------

    [Fact]
    public async Task A_conflict_on_the_first_attempt_is_retried_after_a_re_read()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 31);
        var hook = new OnSave(n => n == 1 ? throw new DbUpdateConcurrencyException("injected") : Task.CompletedTask);
        var r = await PassAsync(context: Intercepted(hook));
        Assert.Equal((1, 1), (r.AutoNoShows, r.Retries));
        await AssertAutoNoShowAsync(a.Id);
    }

    [Fact]
    public async Task Exhausted_retries_leave_the_appointment_unchanged_for_the_next_pass()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 31);
        var delays = new List<int>();
        var hook = new OnSave(_ => throw new DbUpdateConcurrencyException("injected"));
        await using (var db = Intercepted(hook))
        {
            var r = await new LateNoShowService(db, _clock) { RetryDelay = n => { delays.Add(n); return Task.CompletedTask; } }.RunPassAsync(default);
            Assert.Equal((0, 1, 2), (r.AutoNoShows, r.RetriesExhausted, r.Retries));
        }
        Assert.Equal(new[] { 1, 2 }, delays);                                                         // 3 attempts, 2 waits
        await AssertUnchangedAsync(a.Id);
        Assert.Equal(1, (await PassAsync()).AutoNoShows);
        await AssertAutoNoShowAsync(a.Id);
    }

    [Fact]
    public async Task Any_other_failure_is_not_retried_and_leaves_the_appointment_unchanged()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 31);
        var hook = new OnSave(_ => throw new InvalidOperationException("storage down"));
        await Assert.ThrowsAsync<InvalidOperationException>(() => PassAsync(context: Intercepted(hook)));
        await AssertUnchangedAsync(a.Id);
    }

    [Fact]
    public async Task Retryable_errors_are_conflicts_deadlocks_and_duplicate_keys_only()
    {
        Assert.True(LateNoShowService.IsRetryable(new DbUpdateConcurrencyException("x")));
        Assert.False(LateNoShowService.IsRetryable(new InvalidOperationException()));
        Assert.False(LateNoShowService.IsRetryable(new DbUpdateException("x")));
        await Task.CompletedTask;
    }

    // ---------- R02 condition: every attempt re-reads the switch and cutoff; disabling wins ----------

    [Fact]
    public async Task Disabling_while_a_job_attempt_is_held_wins_and_the_appointment_stays_unchanged()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 31);
        var entered = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var job = PassAsync(db => new(db, _clock) { BeforeAttemptForTests = async (_, _) => { entered.TrySetResult(); await release.Task; } });
        await entered.Task;                                                                           // the job chose the appointment and holds its attempt
        await SetAutoAsync(false);                                                                    // the settings change commits
        release.SetResult();
        var r = await job;
        Assert.Equal((0, 1), (r.AutoNoShows, r.Skipped));
        await AssertUnchangedAsync(a.Id);
        Assert.Equal(VisitStates.Scheduled, (await StateAsync(a.Id)).Flow);
    }

    [Fact]
    public async Task A_disable_committed_between_attempts_is_seen_by_the_retry()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 31);
        var hook = new OnSave(n => n == 1 ? throw new DbUpdateConcurrencyException("injected") : Task.CompletedTask);
        await using var db = Intercepted(hook);
        var r = await new LateNoShowService(db, _clock)
        {
            RetryDelay = _ => Task.CompletedTask,
            BeforeAttemptForTests = async (_, n) => { if (n == 2) await SetAutoAsync(false); },
        }.RunPassAsync(default);
        Assert.Equal((0, 1, 1), (r.AutoNoShows, r.Skipped, r.Retries));
        await AssertUnchangedAsync(a.Id);
    }

    [Fact]
    public async Task Re_enabling_during_an_attempt_moves_the_cutoff_past_the_start_and_the_attempt_skips()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 31);
        var r = await PassAsync(db => new(db, _clock) { BeforeAttemptForTests = async (_, _) => { await SetAutoAsync(false); await SetAutoAsync(true); } });
        Assert.Equal((0, 1), (r.AutoNoShows, r.Skipped));                                             // new cutoff 09:31 is after the 09:00 start
        await AssertUnchangedAsync(a.Id);
    }

    [Fact]
    public async Task A_disable_saved_while_an_attempt_holds_the_settings_waits_for_it()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 31);
        Task? disable = null;
        var r = await PassAsync(db => new(db, _clock)
        {
            BeforeCommitForTests = async (_, _) =>
            {
                disable = Task.Run(() => SetAutoAsync(false));
                await Task.Delay(1500);
                Assert.False(disable.IsCompleted);                                                    // the settings row is held until the attempt commits
            },
        });
        await disable!;
        Assert.Equal(1, r.AutoNoShows);                                                               // the attempt read "on" first, so it finishes; later ones see "off"
        await AssertAutoNoShowAsync(a.Id);
        await using var db = Fixture.CreateContext();
        Assert.False((await db.PracticeSettings.AsNoTracking().SingleAsync()).AutoNoShowEnabled);
    }

    // ---------- T-7, T-8, T-10, T-13, T-16 ----------

    [Fact]
    public async Task An_undone_check_in_is_left_for_staff()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 5);
        var checkedIn = await CheckInAsync(a);
        await S.FlowAsync(f => f.UndoCheckInAsync(a.Id, "Wrong patient", checkedIn.RowVersion, S.Desk, default), _clock);
        _clock.Now = Local(9, 31);
        var r = await PassAsync();
        Assert.Equal((0, 0), (r.AutoNoShows, r.LateNotices));
        await AssertUnchangedAsync(a.Id);
    }

    [Fact]
    public async Task A_manual_no_show_that_commits_first_keeps_the_staff_member_as_its_actor()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 31);
        var r = await PassAsync(db => new(db, _clock)
        {
            BeforeAttemptForTests = async (_, n) => { if (n == 1) await S.ManageAsync(m => m.MarkNoShowAsync(a.Id, a.RowVersion, S.Actor, default), _clock); },
        });
        Assert.Equal((0, 1), (r.AutoNoShows, r.Skipped));
        var st = await StateAsync(a.Id);
        Assert.Equal(AppointmentStatuses.NoShow, st.Status);
        var e = Assert.Single(st.NoShows);
        Assert.False(e.Automatic);
        Assert.Equal(S.Actor, e.ActorUserId);
        Assert.Equal(0, st.Audits);
    }

    [Fact]
    public async Task Earlier_days_are_never_touched()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 45, day: 15);
        var r = await PassAsync();
        Assert.Equal((0, 0), (r.AutoNoShows, r.LateNotices));
        await AssertUnchangedAsync(a.Id);
    }

    [Fact]
    public async Task Cancelled_and_arrived_appointments_are_excluded()
    {
        var cancelled = await BookAsync(9, 0);
        await S.ManageAsync(m => m.CancelAsync(cancelled.Id, "patient", "Patient called", cancelled.RowVersion, S.Actor, default));
        var arrived = await BookAsync(9, 0, Bo, S.ProviderB, S.Op2);
        _clock.Now = Local(9, 2);
        await CheckInAsync(arrived);
        foreach (var t in new[] { Local(9, 15), Local(9, 40) })
        {
            _clock.Now = t;
            var r = await PassAsync();
            Assert.Equal((0, 0), (r.AutoNoShows, r.LateNotices));
        }
        Assert.Equal(AppointmentStatuses.Cancelled, (await StateAsync(cancelled.Id)).Status);
        Assert.Equal(VisitStates.CheckedIn, (await StateAsync(arrived.Id)).Flow);
    }

    [Fact]
    public async Task With_the_switch_off_the_job_only_sends_late_notices()
    {
        await SetAutoAsync(false);
        var a = await BookAsync();
        _clock.Now = Local(9, 12);
        Assert.Equal(2, (await PassAsync()).LateNotices);
        _clock.Now = Local(9, 45);
        var r = await PassAsync();
        Assert.Equal((0, 0, 0), (r.AutoNoShows, r.LateNotices, r.Skipped));
        await AssertUnchangedAsync(a.Id);
    }

    [Fact]
    public async Task An_appointment_starting_before_the_cutoff_is_not_marked()
    {
        await SetAutoAsync(false);
        var early = await BookAsync(9, 0);
        var later = await BookAsync(10, 0, Bo, S.ProviderB, S.Op2);
        _clock.Now = Local(9, 20);
        await SetAutoAsync(true);                                                                     // cutoff 09:20: after the 09:00 start, before the 10:00 one
        _clock.Now = Local(10, 30);
        Assert.Equal(1, (await PassAsync()).AutoNoShows);
        await AssertUnchangedAsync(early.Id);
        Assert.Equal(AppointmentStatuses.NoShow, (await StateAsync(later.Id)).Status);
    }

    // ---------- T-11 recipients, T-19 privacy ----------

    [Fact]
    public async Task Late_notices_go_to_enabled_desk_staff_signed_in_today_and_the_booked_provider_only()
    {
        var manager = Guid.NewGuid(); var yesterdayDesk = Guid.NewGuid(); var disabledDesk = Guid.NewGuid(); var assistant = Guid.NewGuid();
        await using (var db = Fixture.CreateContext())
        {
            db.UserAccounts.AddRange(
                new UserAccount { Id = manager, Username = $"om-{manager:N}", Role = Role.OfficeManager, CreatedAtUtc = DateTimeOffset.UtcNow },
                new UserAccount { Id = yesterdayDesk, Username = $"fd-{yesterdayDesk:N}", Role = Role.FrontDesk, CreatedAtUtc = DateTimeOffset.UtcNow },
                new UserAccount { Id = disabledDesk, Username = $"fx-{disabledDesk:N}", Role = Role.FrontDesk, IsDisabled = true, CreatedAtUtc = DateTimeOffset.UtcNow },
                new UserAccount { Id = assistant, Username = $"as-{assistant:N}", Role = Role.Assistant, CreatedAtUtc = DateTimeOffset.UtcNow });
            await db.SaveChangesAsync();
        }
        await SignInAsync(manager, Local(8, 0));
        await SignInAsync(yesterdayDesk, Local(16, 0, day: 13));
        await SignInAsync(disabledDesk, Local(8, 0));
        await SignInAsync(assistant, Local(8, 0));
        var a = await BookAsync();
        _clock.Now = Local(9, 11);
        await PassAsync();
        Assert.Equal(new[] { S.DeskUser, manager, S.ProviderAUser }.OrderBy(g => g), await NoticeRecipientsAsync(a.Id));

        await using var check = Fixture.CreateContext();
        var notices = await check.Notifications.AsNoTracking().Where(n => n.RelatedAppointmentId == a.Id).ToListAsync();
        Assert.All(notices, n =>
        {
            Assert.Equal(NotificationPriorities.Important, n.Priority);
            Assert.Equal(a.StartUtc, n.RelatedAppointmentStartUtc);
            Assert.Null(n.RelatedPatientId);                                                          // PHI-free: the appointment link only
            Assert.DoesNotContain("Ann", n.SourceKey!);
            Assert.DoesNotContain("Lee", n.SourceKey!);
        });
    }
}
