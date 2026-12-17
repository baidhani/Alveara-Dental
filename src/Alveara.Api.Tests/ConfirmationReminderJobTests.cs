using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.ConfirmationReminders;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Data;
using Xunit;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N031 S2 (OD-34; brief rev2 sections 5 and 10; owner OD-N031-4): the reminder pass, driven directly on a frozen America/Chicago clock (the hosted loop is off).
/// The safeguard first: upgrade defaults send nothing over a business week (T-1); a stale confirmation leaves reminders paused (T-20); a valid confirmation enables sending
/// from the next business day's opening, not the same day (T-2). Then: reruns, the overlap lock, overlap without the lock, a failure mid-pass, a late pass, a missed day,
/// recipients, the empty summary, confirmed and cancelled appointments, and the switches. Calendar: upgrade defaults, Monday to Friday 08:00 (14:00 UTC in February).
/// </summary>
public class ConfirmationReminderJobTests : IAsyncLifetime
{
    private readonly TestDatabaseFixture _fixture = new();
    private readonly FrozenPracticeClock _clock = new(new DateTimeOffset(2030, 2, 1, 12, 0, 0, TimeSpan.Zero));
    private SchedulingTestSupport _s = null!;
    private Guid _secondDesk;

    public Task InitializeAsync() => _fixture.InitializeOwnerAsync(async () =>
    {
        _s = new SchedulingTestSupport(_fixture);
        await _s.ArrangeAsync();
        await using var db = _fixture.CreateContext();
        await new PracticeConfigurationService(db, _s.VisitDayClock).SavePracticeAsync("Alveara Dental", null, null, null, _s.Actor, default);
        _secondDesk = Guid.NewGuid();
        db.UserAccounts.Add(new UserAccount { Id = _secondDesk, Username = $"desk2-{Guid.NewGuid():N}", Role = Role.FrontDesk, CreatedAtUtc = DateTimeOffset.UtcNow });
        db.UserAccounts.Add(new UserAccount { Id = Guid.NewGuid(), Username = $"desk-off-{Guid.NewGuid():N}", Role = Role.FrontDesk, IsDisabled = true, CreatedAtUtc = DateTimeOffset.UtcNow });
        db.UserAccounts.Add(new UserAccount { Id = Guid.NewGuid(), Username = $"om-{Guid.NewGuid():N}", Role = Role.OfficeManager, CreatedAtUtc = DateTimeOffset.UtcNow });
        await db.SaveChangesAsync();
    });
    public Task DisposeAsync() => _fixture.DisposeAsync();

    private DateTimeOffset At(int month, int day, int hour, int minute = 0) => _clock.FromPracticeLocal(new DateTime(2030, month, day, hour, minute, 0));

    private async Task<ConfirmationPassResult> PassAsync(DateTimeOffset at, bool overlapLock = true, Func<Guid, Task>? afterRecipient = null)
    {
        _clock.Now = at;
        await using var db = _fixture.CreateContext();
        return await new ConfirmationReminderService(db, _clock) { UseOverlapLock = overlapLock, AfterRecipientForTests = afterRecipient }.RunPassAsync(default);
    }

    private async Task<PracticeCalendarView> CalendarAsync(Func<PracticeCalendarService, Task<PracticeCalendarView>> action, DateTimeOffset at)
    {
        _clock.Now = at;
        await using var db = _fixture.CreateContext();
        return await action(new PracticeCalendarService(db, _clock));
    }

    private Task ConfirmAsync(DateTimeOffset at, int version = 1) => CalendarAsync(c => c.ConfirmAsync(version, _s.DeskUser, default), at);

    private async Task SettingsAsync(bool on, bool individual, int n, bool summary, int m)
    {
        await using var db = _fixture.CreateContext();
        var service = new ConfirmationReminderSettingsService(db, _s.VisitDayClock);
        await service.SaveAsync(on, individual, n, summary, m, (await service.GetAsync(default)).RowVersion, _s.DeskUser, default);
    }

    private async Task<Guid> BookAsync(int month, int day, int hour)
    {
        var patient = await _s.PatientAsync($"Pat{(char)('a' + month)}{(char)('a' + day)}{(char)('a' + hour)}", "Lee");
        return (await _s.ScheduleAsync(_s.Request(patient, new DateTime(2030, month, day, hour, 0, 0), type: _s.Short30))).Appointment.Id;
    }

    private sealed record Row(Guid Recipient, string Kind, string Priority, string SourceKey, Guid? Appointment, DateOnly? From, DateOnly? To);

    private async Task<List<Row>> RowsAsync()
    {
        await using var db = _fixture.CreateContext();
        return (await db.Notifications.AsNoTracking()
            .Where(n => n.Kind == NotificationKinds.AppointmentConfirmReminder || n.Kind == NotificationKinds.AppointmentConfirmSummary)
            .OrderBy(n => n.SourceKey).ToListAsync())
            .Select(n => new Row(n.RecipientUserId, n.Kind, n.Priority, n.SourceKey!, n.RelatedAppointmentId, n.RelatedRangeFromDate, n.RelatedRangeToDate)).ToList();
    }

    private List<Guid> Desks => [.. new[] { _s.DeskUser, _secondDesk }.OrderBy(g => g)];

    // ---------- the safeguard (OD-N031-4) ----------

    [Fact]
    public async Task T1_upgrade_defaults_send_nothing_over_a_business_week_and_a_valid_confirmation_starts_reminders_at_the_next_business_days_opening()
    {
        foreach (var day in new[] { 5, 6, 7, 8, 11, 12, 13, 14, 15 }) await BookAsync(2, day, 9);         // unconfirmed appointments due every business day

        foreach (var day in new[] { 4, 5, 6, 7, 8 })
            foreach (var hour in new[] { 8, 12, 17 })
                Assert.Equal(ConfirmationPassOutcome.Paused, (await PassAsync(At(2, day, hour))).Outcome);
        Assert.Empty(await RowsAsync());                                                                    // reminders on, appointments due: still nothing

        await ConfirmAsync(At(2, 8, 10));                                                                   // Friday 10:00
        Assert.Equal(ConfirmationPassOutcome.BeforeFirstSendDay, (await PassAsync(At(2, 8, 11))).Outcome);   // not the same day (D-5)
        Assert.Equal(ConfirmationPassOutcome.NotBusinessDay, (await PassAsync(At(2, 9, 9))).Outcome);         // Saturday
        Assert.Equal(ConfirmationPassOutcome.BeforeOpening, (await PassAsync(At(2, 11, 7, 59))).Outcome);    // Monday 07:59
        Assert.Empty(await RowsAsync());

        var first = await PassAsync(At(2, 11, 8));                                                          // Monday 08:00: the first send
        Assert.Equal((ConfirmationPassOutcome.Ran, 2, 2), (first.Outcome, first.RemindersCreated, first.SummariesCreated));
        var rows = await RowsAsync();
        Assert.Equal(4, rows.Count);
        Assert.All(rows.Where(r => r.Kind == NotificationKinds.AppointmentConfirmReminder), r => Assert.Equal(NotificationPriorities.Important, r.Priority));
        Assert.All(rows.Where(r => r.Kind == NotificationKinds.AppointmentConfirmSummary), r =>
        {
            Assert.Equal(NotificationPriorities.Normal, r.Priority);
            Assert.Equal((new DateOnly(2030, 2, 13), new DateOnly(2030, 2, 13)), (r.From!.Value, r.To!.Value));   // Wednesday, N + M = 2
        });
        Assert.Equal(Desks, rows.Select(r => r.Recipient).Distinct().OrderBy(g => g));
    }

    [Fact]
    public async Task T20_a_stale_confirmation_leaves_reminders_paused_and_the_current_version_confirmed_later_starts_them_the_next_business_day()
    {
        await BookAsync(2, 6, 9);
        await BookAsync(2, 8, 9);                                                                             // Thursday's pass reminds Friday 8
        var reviewed = await CalendarAsync(c => c.GetAsync(default), At(2, 4, 9));                           // version 1 reviewed
        await CalendarAsync(c => c.AddClosureAsync("2030-03-01", "Training", reviewed.Version, _s.DeskUser, default), At(2, 4, 9, 5));   // another edit wins
        await Assert.ThrowsAsync<ConfigurationException>(() => ConfirmAsync(At(2, 4, 9, 10), reviewed.Version));

        foreach (var day in new[] { 5, 6 }) Assert.Equal(ConfirmationPassOutcome.Paused, (await PassAsync(At(2, day, 9))).Outcome);
        Assert.Empty(await RowsAsync());

        await ConfirmAsync(At(2, 6, 10), version: 2);                                                         // Wednesday 10:00, current version
        Assert.Equal(ConfirmationPassOutcome.BeforeFirstSendDay, (await PassAsync(At(2, 6, 11))).Outcome);
        var thursday = await PassAsync(At(2, 7, 8));
        Assert.Equal(ConfirmationPassOutcome.Ran, thursday.Outcome);
        Assert.NotEmpty(await RowsAsync());
    }

    // ---------- idempotency and overlap (5.1, 5.2) ----------

    [Fact]
    public async Task T3_T7_a_late_pass_sends_the_days_reminders_once_and_reruns_send_nothing_more()
    {
        await ConfirmAsync(At(2, 1, 10));
        await BookAsync(2, 5, 9);
        await BookAsync(2, 6, 10);
        var late = await PassAsync(At(2, 4, 11, 30));                                                         // the server was down from 07:00 to 11:30
        Assert.Equal((2, 2), (late.RemindersCreated, late.SummariesCreated));
        var before = await RowsAsync();
        foreach (var minute in new[] { 31, 45, 59 })
            Assert.Equal((0, 0), ((await PassAsync(At(2, 4, 11, minute))).RemindersCreated, (await PassAsync(At(2, 4, 17, minute))).SummariesCreated));
        Assert.Equal(before, await RowsAsync());
    }

    [Fact]
    public async Task T8_a_missed_business_day_is_never_backfilled()
    {
        await ConfirmAsync(At(2, 1, 10));
        var tuesdays = await BookAsync(2, 6, 9);                                                              // reminded on Tuesday 5 (N = 1)
        var thursdays = await BookAsync(2, 7, 9);                                                             // reminded on Wednesday 6
        await PassAsync(At(2, 6, 9));                                                                         // no pass ran on Tuesday
        var rows = await RowsAsync();
        Assert.DoesNotContain(rows, r => r.Appointment == tuesdays);
        Assert.Equal(2, rows.Count(r => r.Appointment == thursdays));
        Assert.All(rows, r => Assert.Contains(":20300206:", r.SourceKey));
    }

    [Fact]
    public async Task T4_a_pass_that_finds_another_pass_running_skips_and_sends_nothing()
    {
        await ConfirmAsync(At(2, 1, 10));
        await BookAsync(2, 5, 9);
        await using var holder = _fixture.CreateContext();
        await holder.Database.OpenConnectionAsync();
        await holder.Database.ExecuteSqlRawAsync("EXEC sp_getapplock @Resource = {0}, @LockMode = 'Exclusive', @LockOwner = 'Session'", ConfirmationReminderService.AppLockResource);
        Assert.Equal(ConfirmationPassOutcome.SkippedOverlap, (await PassAsync(At(2, 4, 9))).Outcome);
        Assert.Empty(await RowsAsync());
        await holder.Database.ExecuteSqlRawAsync("EXEC sp_releaseapplock @Resource = {0}, @LockOwner = 'Session'", ConfirmationReminderService.AppLockResource);
        Assert.Equal(ConfirmationPassOutcome.Ran, (await PassAsync(At(2, 4, 9, 1))).Outcome);
    }

    [Fact]
    public async Task T5_passes_running_together_without_the_lock_still_create_each_notification_once()
    {
        await ConfirmAsync(At(2, 1, 10));
        foreach (var hour in new[] { 9, 10, 11, 13, 14 }) { await BookAsync(2, 5, hour); await BookAsync(2, 6, hour); }
        _clock.Now = At(2, 4, 9);
        var passes = Enumerable.Range(0, 4).Select(async _ =>
        {
            await using var db = _fixture.CreateContext();
            return await new ConfirmationReminderService(db, _clock) { UseOverlapLock = false }.RunPassAsync(default);
        }).ToList();
        var results = await Task.WhenAll(passes);
        Assert.Equal(10, results.Sum(r => r.RemindersCreated));                                                // 5 appointments x 2 desks, once in total
        Assert.Equal(2, results.Sum(r => r.SummariesCreated));
        var rows = await RowsAsync();
        Assert.Equal(12, rows.Count);
        Assert.Equal(rows.Count, rows.Select(r => (r.Recipient, r.SourceKey)).Distinct().Count());
    }

    /// <summary>
    /// T-5b (S5, NC-5): the fallback behind the existence check. With the check bypassed (test-only hook) a repeat pass's inserts reach the unique index and SQL Server
    /// raises a real duplicate-key error for each; the pass treats each as already sent, finishes as Ran without an error, and no duplicate row exists.
    /// </summary>
    [Fact]
    public async Task T5b_a_duplicate_key_from_the_unique_index_is_treated_as_already_sent_and_the_pass_finishes_without_an_error()
    {
        await ConfirmAsync(At(2, 1, 10));
        foreach (var hour in new[] { 9, 10, 11 }) await BookAsync(2, 5, hour);
        _clock.Now = At(2, 4, 9);
        ConfirmationReminderService Bypassed(AlveraDbContext db) => new(db, _clock) { SkipExistenceCheckForTests = true };

        await using (var db1 = _fixture.CreateContext())
        {
            var first = Bypassed(db1);
            var r1 = await first.RunPassAsync(default);
            Assert.Equal((ConfirmationPassOutcome.Ran, 6, 0), (r1.Outcome, r1.RemindersCreated, first.DuplicateKeysTreatedAsSent));   // 3 appointments x 2 desks
        }
        var before = await RowsAsync();

        await using var db2 = _fixture.CreateContext();
        var second = Bypassed(db2);
        var r2 = await second.RunPassAsync(default);
        Assert.Equal(ConfirmationPassOutcome.Ran, r2.Outcome);                                                  // no job error
        Assert.Equal((0, 0), (r2.RemindersCreated, r2.SummariesCreated));
        Assert.Equal(before.Count, second.DuplicateKeysTreatedAsSent);                                          // every repeat insert reached the index and was treated as sent
        var after = await RowsAsync();
        Assert.Equal(before.Count, after.Count);
        Assert.Equal(after.Count, after.Select(r => (r.Recipient, r.SourceKey)).Distinct().Count());
    }

    /// <summary>
    /// T-19 (review R01 item 1): what the job really writes holds no PHI. A synthetic patient with a distinctive name has one appointment in the reminder window and
    /// one in the summary window; after the pass, no string field of any confirmation notification and no reminder-related audit entry (the ALV-N031 events and
    /// everything written during the pass) contains the name, and no confirmation notification carries a patient link.
    /// </summary>
    [Fact]
    public async Task T19_the_reminder_and_summary_the_job_writes_hold_no_patient_name_or_patient_link()
    {
        const string first = "Zephyrine", last = "Quixbottle";
        await ConfirmAsync(At(2, 1, 10));
        var patient = await _s.PatientAsync(first, last);
        await _s.ScheduleAsync(_s.Request(patient, new DateTime(2030, 2, 5, 9, 0, 0), type: _s.Short30));     // reminder window T(D, 1)
        await _s.ScheduleAsync(_s.Request(patient, new DateTime(2030, 2, 6, 9, 0, 0), type: _s.Short30));     // summary window T(D, 2)
        List<Guid> auditBefore;
        await using (var db = _fixture.CreateContext())
        {
            Assert.True(await db.Patients.AnyAsync(p => p.Id == patient));
            Assert.Contains(first, System.Text.Json.JsonSerializer.Serialize(await db.Patients.AsNoTracking().SingleAsync(p => p.Id == patient)));   // the needle is real
            auditBefore = await db.AuditLogEntries.Select(e => e.Id).ToListAsync();
        }

        var result = await PassAsync(At(2, 4, 9));
        Assert.Equal((ConfirmationPassOutcome.Ran, 2, 2), (result.Outcome, result.RemindersCreated, result.SummariesCreated));

        await using var check = _fixture.CreateContext();
        var notes = await check.Notifications.AsNoTracking()
            .Where(n => n.Kind == NotificationKinds.AppointmentConfirmReminder || n.Kind == NotificationKinds.AppointmentConfirmSummary).ToListAsync();
        Assert.Equal(4, notes.Count);
        Assert.All(notes, n => Assert.Null(n.RelatedPatientId));
        var noteText = notes.SelectMany(n => typeof(Notification).GetProperties().Where(p => p.PropertyType == typeof(string)).Select(p => (string?)p.GetValue(n))).ToList();
        Assert.DoesNotContain(noteText, v => v is not null && (v.Contains(first, StringComparison.OrdinalIgnoreCase) || v.Contains(last, StringComparison.OrdinalIgnoreCase)));

        string[] reminderEvents = [ConfigurationAuditEvents.PracticeCalendarChanged, ConfigurationAuditEvents.PracticeClosureAdded, ConfigurationAuditEvents.PracticeClosureRemoved,
            ConfigurationAuditEvents.PracticeCalendarConfirmed, ConfigurationAuditEvents.ConfirmationReminderSettingsChanged];
        var audits = await check.AuditLogEntries.AsNoTracking().Where(e => reminderEvents.Contains(e.EventType) || !auditBefore.Contains(e.Id)).ToListAsync();
        Assert.Contains(audits, e => e.EventType == ConfigurationAuditEvents.PracticeCalendarConfirmed);                 // the check covers real rows
        var auditText = audits.SelectMany(e => typeof(AuditLogEntry).GetProperties().Where(p => p.PropertyType == typeof(string)).Select(p => (string?)p.GetValue(e))).ToList();
        Assert.DoesNotContain(auditText, v => v is not null && (v.Contains(first, StringComparison.OrdinalIgnoreCase) || v.Contains(last, StringComparison.OrdinalIgnoreCase)));
    }

    [Fact]
    public async Task T6_a_pass_that_fails_after_the_first_recipient_is_completed_by_the_next_pass_without_duplicates()
    {
        await ConfirmAsync(At(2, 1, 10));
        await BookAsync(2, 5, 9);
        await BookAsync(2, 6, 9);
        await Assert.ThrowsAsync<InvalidOperationException>(() => PassAsync(At(2, 4, 9), afterRecipient: _ => throw new InvalidOperationException("restart")));
        var firstDesk = Assert.Single((await RowsAsync()).Select(r => r.Recipient).Distinct());               // the database's order decides which desk is first
        Assert.Contains(firstDesk, Desks);
        var next = await PassAsync(At(2, 4, 9, 2));
        Assert.Equal((1, 1), (next.RemindersCreated, next.SummariesCreated));                                  // only the second desk's
        Assert.Equal(4, (await RowsAsync()).Count);
    }

    // ---------- what is sent, and to whom ----------

    [Fact]
    public async Task T11_T12_T14_only_enabled_front_desk_accounts_get_reminders_for_unconfirmed_appointments_and_an_empty_summary_is_not_sent()
    {
        await ConfirmAsync(At(2, 1, 10));
        var open = await BookAsync(2, 5, 9);
        var confirmed = await BookAsync(2, 5, 10);
        var cancelled = await BookAsync(2, 5, 11);
        await _s.MoveAsync(await _s.ReloadAsync(confirmed), VisitStates.Confirmed);
        var c = await _s.ReloadAsync(cancelled);
        await _s.ManageAsync(m => m.CancelAsync(c.Id, "patient", "Patient called", c.RowVersion, _s.Actor, default));

        var result = await PassAsync(At(2, 4, 9));
        Assert.Equal((2, 2, 0), (result.Recipients, result.RemindersCreated, result.SummariesCreated));       // nothing on Wednesday 6: no summary
        var rows = await RowsAsync();
        Assert.All(rows, r => Assert.Equal(open, r.Appointment));
        Assert.Equal(Desks, rows.Select(r => r.Recipient).OrderBy(g => g));
    }

    [Fact]
    public async Task T15_the_switches_choose_the_kinds_and_the_summary_stays_N_plus_M_ahead_when_the_reminder_is_off()
    {
        await ConfirmAsync(At(2, 1, 10));
        var tuesday = await BookAsync(2, 5, 9);
        var friday = await BookAsync(2, 8, 9);
        await SettingsAsync(true, false, 1, true, 3);                                                         // reminder off, summary N + M = 4: Friday 8
        await PassAsync(At(2, 4, 9));
        var rows = await RowsAsync();
        Assert.Equal([NotificationKinds.AppointmentConfirmSummary], rows.Select(r => r.Kind).Distinct());
        Assert.All(rows, r => Assert.Equal((new DateOnly(2030, 2, 8), new DateOnly(2030, 2, 8)), (r.From!.Value, r.To!.Value)));

        await SettingsAsync(false, true, 1, true, 3);
        Assert.Equal(ConfirmationPassOutcome.Off, (await PassAsync(At(2, 5, 9))).Outcome);
        await SettingsAsync(true, true, 3, false, 1);                                                         // summary off, reminder 3 days: Friday 8 from Tuesday 5
        var reminders = await PassAsync(At(2, 5, 9, 1));
        Assert.Equal((2, 0), (reminders.RemindersCreated, reminders.SummariesCreated));
        Assert.DoesNotContain(await RowsAsync(), r => r.Appointment == tuesday);
        Assert.Equal(2, (await RowsAsync()).Count(r => r.Appointment == friday));
    }

    [Fact]
    public async Task T21_a_summary_on_friday_stores_the_whole_window_over_the_weekend_and_a_closure()
    {
        await CalendarAsync(c => c.AddClosureAsync("2030-02-11", "Staff training", 1, _s.DeskUser, default), At(2, 1, 9));   // Monday 11 closed
        await ConfirmAsync(At(2, 1, 10), version: 2);
        await SettingsAsync(true, false, 1, true, 1);                                                         // summary N + M = 2 business days
        await using (var db = _fixture.CreateContext())                                                       // the provider also works weekends, so Sat and Sun can be booked
            await TestStaff.Service(db, Clock).ReplaceCurrentAsync(_s.ProviderA, [.. Enum.GetValues<DayOfWeek>().Select(d => new AvailabilityWindow(d, "08:00", "17:00"))], _s.Actor);
        foreach (var day in new[] { 9, 10, 11, 12 }) await BookAsync(2, day, 9);                              // Sat, Sun, closed Mon, Tue
        await BookAsync(2, 13, 9);                                                                            // Wed: outside
        var friday = await PassAsync(At(2, 8, 9));                                                            // Friday: +1 = Tue 12, +2 = Wed 13
        Assert.Equal(2, friday.SummariesCreated);
        var thursday = await PassAsync(At(2, 7, 9));                                                          // Thursday's window: Sat 9 .. Tue 12 (+1 = Fri 8, +2 = Tue 12)
        Assert.Equal(2, thursday.SummariesCreated);
        var rows = (await RowsAsync()).Where(r => r.SourceKey.Contains(":20300207:")).ToList();
        Assert.All(rows, r => Assert.Equal((new DateOnly(2030, 2, 9), new DateOnly(2030, 2, 12)), (r.From!.Value, r.To!.Value)));
    }
}
