using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging;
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
/// ALV-N032 S2b: the brief rev2 section 10 cases S2 covered only partly (cold-start audit, 2026-12-11) - DST days through the job (T-2), the check-in held mid-transaction
/// in both orders (T-6), the brief's T-7 timing and the minutes-late detail (AC-3), the job-wins order of the manual race (T-8), the remaining recipients and the two
/// recipient logs (T-11, brief section 6), replaced appointments (T-13), several days with the switch off (T-16), a distinctive name scanned across notice, history and
/// audit text (T-19, fee part in S3), and how skipped attempts are counted. Same arrangement as <see cref="LateNoShowJobTests"/>: Monday 2030-01-14 (CST, UTC-6),
/// appointments at 09:00, automatic no-show on from 07:00 (the cutoff), the front desk signed in at 07:30.
/// </summary>
public class LateNoShowJobCoverageTests : SafetyTestBase
{
    private readonly FrozenPracticeClock _clock = new(Local(7, 0));
    private readonly LogCapture _log = new();

    private static DateTimeOffset Local(int hour, int minute = 0, int day = 14) => new(2030, 1, day, hour, minute, 0, TimeSpan.FromHours(-6));
    private static DateTimeOffset Utc(int month, int day, int hour, int minute) => new(2030, month, day, hour, minute, 0, TimeSpan.Zero);

    public override async Task InitializeAsync()
    {
        await base.InitializeAsync();
        await using var db = Fixture.CreateContext();
        await new PracticeConfigurationService(db, S.VisitDayClock).SavePracticeAsync("Alveara Dental", null, null, null, S.Actor, default);
        await SetAutoAsync(true);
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

    private async Task SignInAsync(Guid user, DateTimeOffset at, bool signOut = false)
    {
        await using var db = Fixture.CreateContext();
        db.AuditSessions.Add(new AuditSession
        {
            SessionId = Guid.NewGuid(), UserId = user, IssuedAtUtc = at, ExpiresAtUtc = at.AddHours(8),
            EndedAtUtc = signOut ? at.AddMinutes(20) : null, EndKind = signOut ? AuditSessionEndKinds.SignedOut : null,
        });
        await db.SaveChangesAsync();
    }

    private async Task<Guid> UserAsync(Role role)
    {
        var id = Guid.NewGuid();
        await using var db = Fixture.CreateContext();
        db.UserAccounts.Add(new UserAccount { Id = id, Username = $"{role}-{id:N}", Role = role, CreatedAtUtc = DateTimeOffset.UtcNow });
        await db.SaveChangesAsync();
        return id;
    }

    private async Task<AppointmentView> BookAsync(int hour = 9, int minute = 0, Guid? patient = null, Guid? provider = null, Guid? operatory = null, int dayOffset = 0) =>
        (await S.ScheduleAsync(S.Request(patient ?? Ann, At(hour, minute, dayOffset), provider, operatory))).Appointment;

    /// <summary>
    /// A booking written straight to the table, for the DST days (a Sunday at 01:45 or 00:50, outside every working-hours window the scheduler would accept). The job reads
    /// only the appointment row, so how it was booked does not matter to it.
    /// </summary>
    private async Task<Guid> RawBookingAsync(DateTimeOffset startUtc, int minutes)
    {
        var id = Guid.NewGuid();
        await using var db = Fixture.CreateContext();
        db.Appointments.Add(new Appointment
        {
            Id = id, PatientId = Ann, ProviderProfileId = S.ProviderA, OperatoryId = S.Op1, AppointmentTypeId = S.Long60, StartUtc = startUtc, EndUtc = startUtc.AddMinutes(minutes),
            DurationMinutes = minutes, Status = AppointmentStatuses.Scheduled, CreatedAtUtc = startUtc.AddDays(-7), CreatedByUserId = S.Actor,
        });
        await db.SaveChangesAsync();
        return id;
    }

    private LateNoShowService Job(AlveraDbContext db) => new(db, _clock, _log) { RetryDelay = _ => Task.CompletedTask };

    private async Task<LateNoShowPassResult> PassAsync(Func<AlveraDbContext, LateNoShowService>? make = null)
    {
        await using var db = Fixture.CreateContext();
        return await (make ?? Job)(db).RunPassAsync(default);
    }

    private AlveraDbContext Intercepted(IInterceptor hook) =>
        new(new DbContextOptionsBuilder<AlveraDbContext>().UseSqlServer(Fixture.ConnectionString).AddInterceptors(hook).Options);

    private Task<AppointmentView> CheckInWith(AlveraDbContext db, AppointmentView confirmed) =>
        S.Flow(db, clock: _clock).TransitionAsync(confirmed.Id, VisitStates.CheckedIn, confirmed.RowVersion, S.Desk, default);

    private async Task<AppointmentView> CheckInAsync(AppointmentView a)
    {
        var confirmed = a.FlowState == VisitStates.Confirmed ? a : await S.MoveAsync(a, VisitStates.Confirmed, _clock);
        return await S.MoveAsync(confirmed, VisitStates.CheckedIn, _clock);
    }

    private async Task<(Appointment Row, List<AppointmentEvent> Events, int Notices)> StateAsync(Guid id)
    {
        await using var db = Fixture.CreateContext();
        var row = await db.Appointments.AsNoTracking().SingleAsync(x => x.Id == id);
        var events = await db.AppointmentEvents.AsNoTracking().Where(e => e.AppointmentId == id).ToListAsync();
        var notices = await db.Notifications.CountAsync(n => n.RelatedAppointmentId == id && n.Kind == NotificationKinds.AppointmentLate);
        return (row, events, notices);
    }

    private static List<AppointmentEvent> NoShows(List<AppointmentEvent> events) => events.Where(e => e.EventType == AppointmentEventTypes.NoShow).ToList();

    private async Task<List<Guid>> RecipientsAsync(Guid id)
    {
        await using var db = Fixture.CreateContext();
        return (await db.Notifications.Where(n => n.RelatedAppointmentId == id).Select(n => n.RecipientUserId).ToListAsync()).Order().ToList();   // sorted in .NET
    }

    private async Task AssertOneAutomaticNoShowAsync(Guid id)
    {
        var st = await StateAsync(id);
        Assert.Equal(AppointmentStatuses.NoShow, st.Row.Status);
        var e = Assert.Single(NoShows(st.Events));
        Assert.True(e.Automatic);
        Assert.Null(e.ActorUserId);
    }

    /// <summary>Runs an action inside a save: before its SQL (after the caller's reads) or after its SQL (its row locks held, before the caller commits).</summary>
    private sealed class Hold(Func<Task>? beforeSql = null, Func<Task>? afterSql = null) : SaveChangesInterceptor
    {
        private int _before, _after;
        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData, InterceptionResult<int> result, CancellationToken ct = default)
        {
            if (beforeSql is not null && Interlocked.Increment(ref _before) == 1) await beforeSql();
            return result;
        }
        public override async ValueTask<int> SavedChangesAsync(SaveChangesCompletedEventData eventData, int result, CancellationToken ct = default)
        {
            if (afterSql is not null && Interlocked.Increment(ref _after) == 1) await afterSql();
            return result;
        }
    }

    private sealed class LogCapture : ILogger<LateNoShowService>
    {
        public readonly List<string> Lines = [];
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            lock (Lines) Lines.Add(formatter(state, exception));
        }
    }

    // ---------- T-2 DST days through the job ----------

    [Fact]
    public async Task On_the_spring_forward_day_the_thresholds_count_elapsed_minutes_across_the_change()
    {
        // 2030-03-10: 02:00 CST jumps to 03:00 CDT (08:00Z). 01:45 CST = 07:45Z; the 60-minute visit ends 03:45 CDT.
        await SignInAsync(S.DeskUser, Utc(3, 10, 6, 30));
        var id = await RawBookingAsync(Utc(3, 10, 7, 45), 60);
        var expected = new (DateTimeOffset At, int Notices, string Status)[]
        {
            (Utc(3, 10, 7, 54), 0, AppointmentStatuses.Scheduled),
            (Utc(3, 10, 7, 55), 2, AppointmentStatuses.Scheduled),        // +10
            (Utc(3, 10, 8, 14), 2, AppointmentStatuses.Scheduled),        // 03:14 CDT: 89 wall-clock minutes, 29 elapsed - not yet
            (Utc(3, 10, 8, 15), 2, AppointmentStatuses.NoShow),           // +30 elapsed
            (Utc(3, 10, 8, 20), 2, AppointmentStatuses.NoShow),
        };
        foreach (var (at, notices, status) in expected)
        {
            _clock.Now = at;
            await PassAsync();
            var st = await StateAsync(id);
            Assert.Equal((notices, status), (st.Notices, st.Row.Status));
        }
        await AssertOneAutomaticNoShowAsync(id);
    }

    [Fact]
    public async Task On_the_fall_back_day_the_thresholds_count_elapsed_minutes_across_the_change()
    {
        // 2030-11-03: 02:00 CDT falls back to 01:00 CST (07:00Z). 00:50 CDT = 05:50Z; the 90-minute visit ends 01:20 CST.
        await SignInAsync(S.DeskUser, Utc(11, 3, 5, 30));
        var id = await RawBookingAsync(Utc(11, 3, 5, 50), 90);
        var expected = new (DateTimeOffset At, int Notices, string Status)[]
        {
            (Utc(11, 3, 5, 59), 0, AppointmentStatuses.Scheduled),
            (Utc(11, 3, 6, 0), 2, AppointmentStatuses.Scheduled),         // +10
            (Utc(11, 3, 6, 19), 2, AppointmentStatuses.Scheduled),        // +29
            (Utc(11, 3, 7, 5), 2, AppointmentStatuses.NoShow),            // 01:05 CST: 15 wall-clock minutes, 75 elapsed - due
            (Utc(11, 3, 7, 30), 2, AppointmentStatuses.NoShow),
        };
        foreach (var (at, notices, status) in expected)
        {
            _clock.Now = at;
            await PassAsync();
            var st = await StateAsync(id);
            Assert.Equal((notices, status), (st.Notices, st.Row.Status));
        }
        await AssertOneAutomaticNoShowAsync(id);
    }

    // ---------- T-6 the check-in held mid-transaction, both orders ----------

    [Fact]
    public async Task A_check_in_held_after_its_read_while_the_job_commits_fails_with_a_conflict_and_a_retry_gets_terminal_state()
    {
        var a = await S.MoveAsync(await BookAsync(), VisitStates.Confirmed, _clock);
        _clock.Now = Local(9, 31);
        LateNoShowPassResult? job = null;
        await using var held = Intercepted(new Hold(beforeSql: async () => job = await PassAsync()));
        var ex = await Record.ExceptionAsync(() => CheckInWith(held, a));
        Assert.True(ex is ConcurrencyConflictException or SchedulingException { StatusCode: 409 }, $"check-in failed with {ex?.GetType().Name}");
        Assert.Equal(1, job!.AutoNoShows);
        await AssertOneAutomaticNoShowAsync(a.Id);
        Assert.DoesNotContain((await StateAsync(a.Id)).Events, e => e.EventType == AppointmentEventTypes.CheckedIn);

        var current = await S.ReloadAsync(a.Id);                                                      // the desk reloads and tries again
        var again = await Assert.ThrowsAsync<SchedulingException>(() => S.MoveAsync(current, VisitStates.CheckedIn, _clock));
        Assert.Equal(("terminal_state", 409), (again.Code, again.StatusCode));
    }

    [Fact]
    public async Task A_check_in_held_after_its_write_makes_the_job_wait_then_the_job_skips_as_a_conflict()
    {
        var a = await S.MoveAsync(await BookAsync(), VisitStates.Confirmed, _clock);
        _clock.Now = Local(9, 31);
        Task<LateNoShowPassResult>? job = null;
        await using var held = Intercepted(new Hold(afterSql: async () =>
        {
            job = Task.Run(() => PassAsync());
            await Task.Delay(1500);
            Assert.False(job.IsCompleted);                                                            // the job waits behind the check-in's uncommitted row
        }));
        var checkedIn = await CheckInWith(held, a);
        var r = await job!;
        Assert.Equal(VisitStates.CheckedIn, checkedIn.FlowState);
        Assert.Equal((0, 1, 1), (r.AutoNoShows, r.ConflictsSkipped, r.Retries));                       // save failed on the row version, re-read: checked in
        var st = await StateAsync(a.Id);
        Assert.Equal(AppointmentStatuses.Scheduled, st.Row.Status);
        Assert.Empty(NoShows(st.Events));
        Assert.Contains("(31 minutes late)", Assert.Single(st.Events, e => e.EventType == AppointmentEventTypes.CheckedIn).Detail);
    }

    // ---------- T-7 brief timing, AC-3 minutes late ----------

    [Fact]
    public async Task A_check_in_at_twelve_undone_at_twenty_is_never_no_showed_and_records_its_minutes_late()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 12);
        var checkedIn = await CheckInAsync(a);
        _clock.Now = Local(9, 20);
        await S.FlowAsync(f => f.UndoCheckInAsync(a.Id, "Wrong patient", checkedIn.RowVersion, S.Desk, default), _clock);
        foreach (var t in new[] { Local(9, 21), Local(9, 31), Local(9, 50) })
        {
            _clock.Now = t;
            var r = await PassAsync();
            Assert.Equal((0, 0), (r.AutoNoShows, r.LateNotices));
        }
        var st = await StateAsync(a.Id);
        Assert.Equal(AppointmentStatuses.Scheduled, st.Row.Status);
        Assert.Empty(NoShows(st.Events));
        Assert.Contains("(12 minutes late)", Assert.Single(st.Events, e => e.EventType == AppointmentEventTypes.CheckedIn).Detail);
    }

    // ---------- T-8 the job wins the manual race ----------

    [Fact]
    public async Task When_the_job_wins_the_manual_request_conflicts_and_its_retry_adds_no_second_event()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 31);
        Task<AppointmentView>? manual = null;
        var r = await PassAsync(db => new(db, _clock, _log)
        {
            BeforeCommitForTests = async (_, _) =>
            {
                manual = Task.Run(() => S.ManageAsync(m => m.MarkNoShowAsync(a.Id, a.RowVersion, S.Actor, default), _clock));
                await Task.Delay(1500);
                Assert.False(manual.IsCompleted);                                                     // held behind the job's uncommitted no-show
            },
        });
        Assert.Equal(1, r.AutoNoShows);
        var ex = await Record.ExceptionAsync(() => manual!);
        Assert.True(ex is null or ConcurrencyConflictException, $"manual no-show failed with {ex?.GetType().Name}");

        var view = await S.ManageAsync(m => m.MarkNoShowAsync(a.Id, a.RowVersion, S.Actor, default), _clock);   // the user tries again: already a no-show
        Assert.Equal(AppointmentStatuses.NoShow, view.Status);
        await AssertOneAutomaticNoShowAsync(a.Id);
        await using var db = Fixture.CreateContext();
        Assert.Equal(0, await db.AuditLogEntries.CountAsync(e => e.EventType == SchedulingAuditEvents.NoShow && e.TargetUserAccountId == a.Id));
    }

    // ---------- T-11 the remaining recipients, brief section 6 logs ----------

    [Fact]
    public async Task Recipients_cover_signed_out_managers_unsigned_providers_other_roles_and_a_late_signer()
    {
        var manager = await UserAsync(Role.OfficeManager);
        var billing = await UserAsync(Role.Billing);
        var lateDesk = await UserAsync(Role.FrontDesk);
        await SignInAsync(manager, Local(7, 45), signOut: true);                                      // signed in and out again today: still counts
        await SignInAsync(billing, Local(7, 45));
        await SignInAsync(S.ProviderBUser, Local(7, 45));                                             // a dentist signed in but not booked: nothing
        var noLogin = await ProviderWithoutLoginAsync();
        var a = await BookAsync();                                                                    // provider A: never signed in, still gets it
        var b = await BookAsync(9, 0, Bo, noLogin, S.Op2);
        var resolved = await BookAsync(8, 0, await S.PatientAsync("Cy", "Ng"), S.ProviderB);
        _clock.Now = Local(8, 5);
        await CheckInAsync(resolved);

        _clock.Now = Local(9, 11);
        await PassAsync();
        Assert.Equal(new[] { S.DeskUser, manager, S.ProviderAUser }.Order(), await RecipientsAsync(a.Id));
        Assert.Equal(new[] { S.DeskUser, manager }.Order(), await RecipientsAsync(b.Id));
        Assert.Contains(_log.Lines, l => l.Contains("provider_no_account") && l.Contains(b.Id.ToString()));

        await SignInAsync(lateDesk, Local(9, 15));                                                    // +15: gets the still-late ones at the next pass
        _clock.Now = Local(9, 16);
        await PassAsync();
        Assert.Equal(new[] { S.DeskUser, manager, S.ProviderAUser, lateDesk }.Order(), await RecipientsAsync(a.Id));
        Assert.Equal(new[] { S.DeskUser, manager, lateDesk }.Order(), await RecipientsAsync(b.Id));
        Assert.Empty(await RecipientsAsync(resolved.Id));
    }

    [Fact]
    public async Task An_appointment_with_nobody_to_tell_is_logged_no_recipients_and_is_not_an_error()
    {
        var noLogin = await ProviderWithoutLoginAsync();
        var b = await BookAsync(9, 0, Bo, noLogin, S.Op2, dayOffset: 1);                              // Tuesday: nobody at the desk has signed in
        _clock.Now = Local(9, 11, day: 15);
        var r = await PassAsync();
        Assert.Equal((LateNoShowPassOutcome.Ran, 0), (r.Outcome, r.LateNotices));
        Assert.Empty(await RecipientsAsync(b.Id));
        Assert.Contains(_log.Lines, l => l.Contains("no_recipients") && l.Contains(b.Id.ToString()));
    }

    /// <summary>A booked provider whose own account is switched off (brief section 6 "provider without login").</summary>
    private async Task<Guid> ProviderWithoutLoginAsync()
    {
        // a provider must be created with a Dentist or Hygienist account (StaffProviderService), so "no login" is reached the way it happens in a practice: the account is
        // switched off afterwards. The job then finds no enabled account for the booked provider.
        var user = await UserAsync(Role.Dentist);
        await using var db = Fixture.CreateContext();
        var people = TestStaff.Service(db, Clock);
        var staff = await people.CreateStaffAsync("Dr. Nolan", "Dentist", user, S.Actor, default);
        var provider = await people.CreateProviderAsync(staff.Id, "General dentistry", S.Actor, default);
        await people.ReplaceCurrentAsync(provider.Id,
            [.. new[] { DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday, DayOfWeek.Friday }.Select(d => new AvailabilityWindow(d, "08:00", "17:00"))], S.Actor);
        (await db.UserAccounts.SingleAsync(u => u.Id == user)).IsDisabled = true;
        await db.SaveChangesAsync();
        return provider.Id;
    }

    // ---------- T-13 replaced appointments ----------

    [Fact]
    public async Task A_replaced_original_is_never_late_or_no_showed_and_its_replacement_is_handled_on_its_own()
    {
        var original = await BookAsync();
        await using (var db = Fixture.CreateContext())
        {
            var o = await S.ReloadAsync(original.Id);
            await AppointmentReplacementTests.Service(db).ReplaceAsync(o.Id,
                new ReplaceAppointmentRequest(o.RowVersion, S.Short30, null, o.ProviderId, null, null, "Shorter visit needed", null), "replace-late-1", S.OfficeManager, default);
        }
        await using var check = Fixture.CreateContext();
        var replacement = await check.Appointments.AsNoTracking().SingleAsync(x => x.Id != original.Id && x.PatientId == Ann);

        foreach (var t in new[] { Local(9, 15), Local(9, 40) })
        {
            _clock.Now = t;
            await PassAsync();
        }
        var st = await StateAsync(original.Id);
        Assert.Equal((AppointmentStatuses.Cancelled, 0), (st.Row.Status, st.Notices));
        Assert.Empty(NoShows(st.Events));
        Assert.Equal(2, (await StateAsync(replacement.Id)).Notices);
        await AssertOneAutomaticNoShowAsync(replacement.Id);
    }

    // ---------- T-16 several days with the switch off ----------

    [Fact]
    public async Task With_the_switch_off_appointments_past_thirty_minutes_on_several_days_get_notices_and_are_never_marked()
    {
        await SetAutoAsync(false);
        for (var day = 0; day < 3; day++)
        {
            var a = await BookAsync(9, 0, dayOffset: day);
            await SignInAsync(S.DeskUser, Local(7, 30, 14 + day));
            _clock.Now = Local(9, 12, 14 + day);
            Assert.Equal(2, (await PassAsync()).LateNotices);
            foreach (var t in new[] { Local(9, 31, 14 + day), Local(11, 0, 14 + day) })
            {
                _clock.Now = t;
                var r = await PassAsync();
                Assert.Equal((0, 0), (r.AutoNoShows, r.Skipped));
            }
            var st = await StateAsync(a.Id);
            Assert.Equal((AppointmentStatuses.Scheduled, 2), (st.Row.Status, st.Notices));
            Assert.Empty(NoShows(st.Events));
        }
    }

    // ---------- T-19 a distinctive name in no text (fee part in S3) ----------

    [Fact]
    public async Task A_distinctive_patient_name_appears_in_no_notice_history_audit_or_log_text()
    {
        var patient = await S.PatientAsync("Zebulon", "Quixotte");
        var a = await BookAsync(9, 0, patient);
        foreach (var t in new[] { Local(9, 11), Local(9, 31) })
        {
            _clock.Now = t;
            await PassAsync();
        }
        await AssertOneAutomaticNoShowAsync(a.Id);
        await using var db = Fixture.CreateContext();
        var json = new JsonSerializerOptions { ReferenceHandler = ReferenceHandler.IgnoreCycles };
        var notices = await db.Notifications.AsNoTracking().Where(n => n.RelatedAppointmentId == a.Id).ToListAsync();
        Assert.Equal(2, notices.Count);
        Assert.All(notices, n => Assert.Null(n.RelatedPatientId));
        var texts = new List<string>
        {
            JsonSerializer.Serialize(notices, json),
            JsonSerializer.Serialize(await db.AppointmentEvents.AsNoTracking().Where(e => e.AppointmentId == a.Id && e.EventType == AppointmentEventTypes.NoShow).ToListAsync(), json),
            JsonSerializer.Serialize(await db.AuditLogEntries.AsNoTracking().Where(e => e.EventType == SchedulingAuditEvents.NoShowAutomatic && e.TargetUserAccountId == a.Id).ToListAsync(), json),
            string.Join("\n", _log.Lines),
        };
        Assert.All(texts, t => { Assert.DoesNotContain("Zebulon", t); Assert.DoesNotContain("Quixotte", t); });
    }

    // ---------- the skipped counts (S2b log split) ----------

    [Fact]
    public async Task Skipped_attempts_are_counted_by_why_switched_off_not_eligible_or_conflict()
    {
        var a = await BookAsync();
        _clock.Now = Local(9, 31);
        var off = await PassAsync(db => new(db, _clock, _log) { BeforeAttemptForTests = async (_, n) => { if (n == 1) await SetAutoAsync(false); } });
        Assert.Equal((0, 0, 1), (off.ConflictsSkipped, off.NotEligibleSkipped, off.SwitchedOffSkipped));
        await SetAutoAsync(true);                                                                     // the cutoff moves to 09:31: past the 09:00 start

        var b = await BookAsync(10, 0, Bo, S.ProviderB, S.Op2);
        _clock.Now = Local(10, 31);
        var current = await S.MoveAsync(b, VisitStates.Confirmed, _clock);
        var first = await PassAsync(db => new(db, _clock, _log) { BeforeAttemptForTests = async (_, n) => { if (n == 1) await S.MoveAsync(current, VisitStates.CheckedIn, _clock); } });
        Assert.Equal((0, 1, 0), (first.ConflictsSkipped, first.NotEligibleSkipped, first.SwitchedOffSkipped));   // a (09:00) is before the new cutoff: never attempted
        Assert.Equal(AppointmentStatuses.Scheduled, (await StateAsync(a.Id)).Row.Status);
    }
}
