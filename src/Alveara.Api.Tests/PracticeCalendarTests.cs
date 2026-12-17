using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Configuration;
using Xunit;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N031 S1 (OD-34; brief rev2 section 3, D-9; review R02 IO-1): the practice calendar through its service. Upgrade defaults (Monday to Friday 08:00, no closures,
/// version 1, unconfirmed); each change adds one to the version and is audited; a stale version is 409 calendar_changed and changes nothing; asking for what is already
/// there writes nothing; at least one weekday stays open; closures are added and removed; confirming needs the reviewed version (a stale confirmation is refused and
/// leaves the calendar unconfirmed - T-20, including a competing edit that holds the settings row while the confirmation waits); a confirmation is set once and kept
/// through later edits; and a read returns a version that always belongs to the days and closures beside it (IO-1).
/// </summary>
public class PracticeCalendarTests : IAsyncLifetime
{
    private readonly TestDatabaseFixture _fixture = new();
    private SchedulingTestSupport _s = null!;

    public Task InitializeAsync() => _fixture.InitializeOwnerAsync(async () =>
    {
        _s = new SchedulingTestSupport(_fixture);
        await _s.ArrangeAsync();
        await using var db = _fixture.CreateContext();
        await new PracticeConfigurationService(db, _s.VisitDayClock).SavePracticeAsync("Alveara Dental", null, null, null, _s.Actor, default);
    });
    public Task DisposeAsync() => _fixture.DisposeAsync();

    private async Task<T> WithAsync<T>(Func<PracticeCalendarService, Task<T>> action)
    {
        await using var db = _fixture.CreateContext();
        return await action(new PracticeCalendarService(db, _s.VisitDayClock));
    }

    private Task<PracticeCalendarView> ReadAsync() => WithAsync(c => c.GetAsync(default));

    private static List<OpeningDayInput> Week(params (int Day, string? Opens)[] open) =>
        Enumerable.Range(0, 7).Select(d => open.FirstOrDefault(o => o.Day == d) is { Opens: not null } o ? new OpeningDayInput(d, true, o.Opens) : new OpeningDayInput(d, false, null)).ToList();

    private async Task<List<string>> AuditsAsync(string eventType)
    {
        await using var db = _fixture.CreateContext();
        return await db.AuditLogEntries.Where(e => e.EventType == eventType).OrderBy(e => e.TimestampUtc).Select(e => e.Details!).ToListAsync();
    }

    private static async Task<ConfigurationException> RefusedAsync(Func<Task> action) => await Assert.ThrowsAsync<ConfigurationException>(action);

    [Fact]
    public async Task The_upgrade_defaults_are_Monday_to_Friday_at_eight_with_no_closures_at_version_one_and_unconfirmed()
    {
        var view = await ReadAsync();
        Assert.True(view.Configured);
        Assert.Equal(1, view.Version);
        Assert.False(view.Confirmed);
        Assert.Null(view.ConfirmedAtUtc);
        Assert.Equal([false, true, true, true, true, true, false], view.Days.Select(d => d.IsOpen));
        Assert.Equal([null, "08:00", "08:00", "08:00", "08:00", "08:00", null], view.Days.Select(d => d.OpensAt));
        Assert.Empty(view.Closures);
    }

    [Fact]
    public async Task A_week_change_adds_one_to_the_version_and_is_audited_and_the_same_week_again_writes_nothing_even_with_a_stale_version()
    {
        var changed = await WithAsync(c => c.SaveWeekAsync(Week((1, "07:30"), (2, "08:00"), (3, "08:00"), (4, "08:00"), (6, "09:00")), 1, _s.DeskUser, default));
        Assert.Equal(2, changed.Version);
        Assert.Equal([false, true, true, true, true, false, true], changed.Days.Select(d => d.IsOpen));
        Assert.Equal("07:30", changed.Days[1].OpensAt);
        var audit = Assert.Single(await AuditsAsync(ConfigurationAuditEvents.PracticeCalendarChanged));
        Assert.Equal("Opening days changed: Monday open 08:00 -> open 07:30; Friday open 08:00 -> closed; Saturday closed -> open 09:00. Calendar version 1 -> 2.", audit);

        var again = await WithAsync(c => c.SaveWeekAsync(Week((1, "07:30"), (2, "08:00"), (3, "08:00"), (4, "08:00"), (6, "09:00")), 1, _s.DeskUser, default));
        Assert.Equal(2, again.Version);
        Assert.Single(await AuditsAsync(ConfigurationAuditEvents.PracticeCalendarChanged));
    }

    [Fact]
    public async Task Invalid_weeks_are_refused_with_their_codes_and_change_nothing()
    {
        Assert.Equal("no_open_day", (await RefusedAsync(() => WithAsync(c => c.SaveWeekAsync(Week(), 1, _s.DeskUser, default)))).Code);
        Assert.Equal("opening_days_invalid", (await RefusedAsync(() => WithAsync(c => c.SaveWeekAsync(Week((1, "08:00")).Take(6).ToList(), 1, _s.DeskUser, default)))).Code);
        Assert.Equal("opening_days_invalid", (await RefusedAsync(() => WithAsync(c => c.SaveWeekAsync(
            [.. Week((1, "08:00")).Take(6), new OpeningDayInput(1, true, "08:00")], 1, _s.DeskUser, default)))).Code);   // a weekday twice
        Assert.Equal("opening_time_invalid", (await RefusedAsync(() => WithAsync(c => c.SaveWeekAsync(Week((1, "8am")), 1, _s.DeskUser, default)))).Code);
        Assert.Equal("opening_time_invalid", (await RefusedAsync(() => WithAsync(c => c.SaveWeekAsync(Week((1, "08:00:30")), 1, _s.DeskUser, default)))).Code);
        Assert.Equal("opening_time_invalid", (await RefusedAsync(() => WithAsync(c => c.SaveWeekAsync(
            [.. Week((1, "08:00")).Where(d => d.DayOfWeek != 0), new OpeningDayInput(0, false, "08:00")], 1, _s.DeskUser, default)))).Code);   // closed with a time
        Assert.Equal("calendar_version_required", (await RefusedAsync(() => WithAsync(c => c.SaveWeekAsync(Week((1, "08:00")), null, _s.DeskUser, default)))).Code);
        Assert.Equal(1, (await ReadAsync()).Version);
        Assert.Empty(await AuditsAsync(ConfigurationAuditEvents.PracticeCalendarChanged));
    }

    [Fact]
    public async Task Closures_are_added_and_removed_with_audits_and_a_repeat_is_a_no_op_while_a_relabel_is_refused()
    {
        var added = await WithAsync(c => c.AddClosureAsync("2031-12-25", "  Christmas Day ", 1, _s.DeskUser, default));
        Assert.Equal(2, added.Version);
        Assert.Equal([new PracticeClosureView("2031-12-25", "Christmas Day")], added.Closures);
        Assert.Equal(2, (await WithAsync(c => c.AddClosureAsync("2031-12-25", "Christmas Day", 1, _s.DeskUser, default))).Version);   // a retry
        Assert.Equal("closure_exists", (await RefusedAsync(() => WithAsync(c => c.AddClosureAsync("2031-12-25", "Xmas", 2, _s.DeskUser, default)))).Code);
        Assert.Equal("closure_date_invalid", (await RefusedAsync(() => WithAsync(c => c.AddClosureAsync("25/12/2031", null, 2, _s.DeskUser, default)))).Code);
        Assert.Equal("closure_label_invalid", (await RefusedAsync(() => WithAsync(c => c.AddClosureAsync("2031-12-26", "Boxing\nDay", 2, _s.DeskUser, default)))).Code);
        Assert.Equal("text_too_long", (await RefusedAsync(() => WithAsync(c => c.AddClosureAsync("2031-12-26", new string('x', 81), 2, _s.DeskUser, default)))).Code);

        var removed = await WithAsync(c => c.RemoveClosureAsync("2031-12-25", 2, _s.DeskUser, default));
        Assert.Equal(3, removed.Version);
        Assert.Empty(removed.Closures);
        Assert.Equal(3, (await WithAsync(c => c.RemoveClosureAsync("2031-12-25", 2, _s.DeskUser, default))).Version);                // nothing to remove: no-op
        Assert.Equal(["Closure added: 2031-12-25 (Christmas Day). Calendar version 1 -> 2."], await AuditsAsync(ConfigurationAuditEvents.PracticeClosureAdded));
        Assert.Equal(["Closure removed: 2031-12-25. Calendar version 2 -> 3."], await AuditsAsync(ConfigurationAuditEvents.PracticeClosureRemoved));
    }

    [Fact]
    public async Task A_stale_edit_is_refused_and_changes_nothing()
    {
        await WithAsync(c => c.AddClosureAsync("2031-01-01", null, 1, _s.DeskUser, default));
        var e = await RefusedAsync(() => WithAsync(c => c.SaveWeekAsync(Week((1, "09:00")), 1, _s.DeskUser, default)));
        Assert.Equal(("calendar_changed", 409), (e.Code, e.StatusCode));
        var view = await ReadAsync();
        Assert.Equal(2, view.Version);
        Assert.Equal("08:00", view.Days[1].OpensAt);
    }

    [Fact]
    public async Task T20_a_stale_confirmation_is_refused_and_the_calendar_stays_unconfirmed_until_the_current_version_is_confirmed()
    {
        var reviewedByA = await ReadAsync();                                                                       // administrator A reviews version 1
        await WithAsync(c => c.AddClosureAsync("2031-07-04", "Holiday", reviewedByA.Version, _s.DeskUser, default));  // administrator B's edit wins first

        var stale = await RefusedAsync(() => WithAsync(c => c.ConfirmAsync(reviewedByA.Version, _s.DeskUser, default)));
        Assert.Equal(("calendar_changed", 409), (stale.Code, stale.StatusCode));
        Assert.False((await ReadAsync()).Confirmed);
        Assert.Empty(await AuditsAsync(ConfigurationAuditEvents.PracticeCalendarConfirmed));
        await using (var db = _fixture.CreateContext())
            Assert.True((await new ConfirmationReminderSettingsService(db, _s.VisitDayClock).GetAsync(default)).Paused);

        var reviewedAgain = await ReadAsync();
        var before = _s.VisitDayClock.UtcNow;                                                                          // the test clock moves with real time
        var confirmed = await WithAsync(c => c.ConfirmAsync(reviewedAgain.Version, _s.DeskUser, default));
        Assert.True(confirmed.Confirmed);
        Assert.Equal(2, confirmed.ConfirmedVersion);
        Assert.InRange(confirmed.ConfirmedAtUtc!.Value, before, _s.VisitDayClock.UtcNow);
        Assert.Equal(["Practice calendar confirmed at version 2; confirmation reminders may start from the next business day's opening time."],
            await AuditsAsync(ConfigurationAuditEvents.PracticeCalendarConfirmed));
    }

    [Fact]
    public async Task T20_a_confirmation_that_waits_on_a_competing_edit_holding_the_settings_row_is_refused_after_that_edit_commits()
    {
        await using var competitor = _fixture.CreateContext();
        await using var held = await PracticeCalendarService.HoldSettingsAsync(competitor, default);                 // B holds the row, its edit not yet committed
        await competitor.Database.ExecuteSqlRawAsync("UPDATE [PracticeSettings] SET [PracticeCalendarVersion] = [PracticeCalendarVersion] + 1");

        var confirm = WithAsync(c => c.ConfirmAsync(1, _s.DeskUser, default));                                          // A confirms the version it reviewed
        Assert.True(await ReplacementRaceSupport.WaitUntilBlockedAsync(_fixture, confirm), "the confirmation never waited on the held settings row");
        await held.CommitAsync();

        var e = await RefusedAsync(() => confirm);
        Assert.Equal("calendar_changed", e.Code);
        Assert.False((await ReadAsync()).Confirmed);
    }

    [Fact]
    public async Task A_confirmation_is_set_once_kept_through_later_edits_and_a_second_confirm_answers_with_the_first()
    {
        var first = await WithAsync(c => c.ConfirmAsync(1, _s.DeskUser, default));
        var edited = await WithAsync(c => c.SaveWeekAsync(Week((1, "09:00"), (2, "09:00")), 1, _s.DeskUser, default));
        Assert.True(edited.Confirmed);
        Assert.Equal(2, edited.Version);
        Assert.Equal(1, edited.ConfirmedVersion);

        var again = await WithAsync(c => c.ConfirmAsync(2, _s.DeskUser, default));
        Assert.Equal((first.ConfirmedAtUtc, 1), (again.ConfirmedAtUtc, again.ConfirmedVersion));
        Assert.Single(await AuditsAsync(ConfigurationAuditEvents.PracticeCalendarConfirmed));
        Assert.Equal("calendar_version_required", (await RefusedAsync(() => WithAsync(c => c.ConfirmAsync(null, _s.DeskUser, default)))).Code);
    }

    [Fact]
    public async Task Without_a_practice_row_the_calendar_reads_unconfigured_and_writes_are_refused()
    {
        await using (var db = _fixture.CreateContext()) await db.Database.ExecuteSqlRawAsync("DELETE FROM [PracticeSettings]");
        var view = await ReadAsync();
        Assert.False(view.Configured);
        Assert.Equal(7, view.Days.Count);
        var e = await RefusedAsync(() => WithAsync(c => c.ConfirmAsync(1, _s.DeskUser, default)));
        Assert.Equal(("practice_not_configured", 409), (e.Code, e.StatusCode));
        Assert.Equal("practice_not_configured", (await RefusedAsync(() => WithAsync(c => c.AddClosureAsync("2031-01-01", null, 1, _s.DeskUser, default)))).Code);
    }

    [Fact]
    public async Task IO1_every_read_returns_a_version_that_belongs_to_the_closures_beside_it_while_edits_run()
    {
        using var stop = new CancellationTokenSource();
        var writer = Task.Run(async () =>
        {
            for (var i = 0; i < 40 && !stop.IsCancellationRequested; i++)
            {
                var version = (await ReadAsync()).Version;
                await WithAsync(c => c.AddClosureAsync($"2032-01-{i % 28 + 1:00}", null, version, _s.DeskUser, default));
                await WithAsync(c => c.RemoveClosureAsync($"2032-01-{i % 28 + 1:00}", version + 1, _s.DeskUser, default));
            }
        });
        var reads = 0;
        while (!writer.IsCompleted)
        {
            var view = await ReadAsync();
            reads++;
            // each add takes the version from odd to even and each remove from even to odd: a consistent snapshot has a closure exactly when the version is even
            Assert.Equal(view.Version % 2 == 0, view.Closures.Count == 1);
        }
        await writer;
        Assert.True(reads > 10, $"only {reads} reads overlapped the edits");
    }
}
