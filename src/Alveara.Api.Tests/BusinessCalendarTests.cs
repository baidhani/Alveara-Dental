using Alveara.Api.Architecture.ConfirmationReminders;
using Alveara.Api.Architecture.Configuration;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N031 S2 (brief rev2 section 4; T-9, T-10): the pure business-day arithmetic. Weekends and closures are skipped; the target window covers every date up to the
/// k-th business day once (a closed day falls in the window of the next business day); N + M = 10 reaches over two weekends; a year boundary is crossed; an opening
/// time inside the spring-forward gap moves to the first minute that exists, and one in the fall-back hour takes the earlier instant; a calendar with no business
/// day refuses with its own error. No database.
/// </summary>
public class BusinessCalendarTests
{
    private static readonly TimeZoneInfo Chicago = TimeZoneInfo.FindSystemTimeZoneById("America/Chicago");

    private static BusinessCalendar Calendar(IEnumerable<DateOnly>? closures = null, Action<List<PracticeOpeningDay>>? change = null)
    {
        var days = PracticeCalendarRules.Defaults().ToList();
        change?.Invoke(days);
        return new BusinessCalendar(days, closures ?? [], Chicago);
    }

    private static DateOnly D(int y, int m, int d) => new(y, m, d);

    [Fact]
    public void Weekends_and_closures_are_not_business_days_and_adding_days_skips_them()
    {
        var c = Calendar([D(2030, 2, 11)]);                                                                      // Monday 11 closed
        Assert.True(c.IsBusinessDay(D(2030, 2, 8)));
        Assert.False(c.IsBusinessDay(D(2030, 2, 9)));
        Assert.False(c.IsBusinessDay(D(2030, 2, 11)));
        Assert.Equal(D(2030, 2, 8), c.AddBusinessDays(D(2030, 2, 8), 0));
        Assert.Equal(D(2030, 2, 12), c.AddBusinessDays(D(2030, 2, 8), 1));                                       // Friday + 1 = Tuesday
        Assert.Equal(D(2030, 2, 22), c.AddBusinessDays(D(2030, 2, 8), 9));
        Assert.Equal(D(2030, 2, 25), c.AddBusinessDays(D(2030, 2, 8), 10));                                      // N + M = 10 over two weekends and a closure
    }

    [Fact]
    public void The_target_window_covers_each_date_once_including_closed_days_and_crosses_a_year_boundary()
    {
        var c = Calendar([D(2030, 2, 11)]);
        Assert.Equal((D(2030, 2, 9), D(2030, 2, 12)), c.Target(D(2030, 2, 7), 2));                              // Thursday +2: Sat, Sun, closed Mon, Tue
        Assert.Equal((D(2030, 2, 13), D(2030, 2, 13)), c.Target(D(2030, 2, 8), 2));
        var covered = Enumerable.Range(0, 40).Select(i => D(2030, 2, 1).AddDays(i)).Where(c.IsBusinessDay)
            .SelectMany(day => { var (from, to) = c.Target(day, 1); return Enumerable.Range(0, to.DayNumber - from.DayNumber + 1).Select(from.AddDays); }).ToList();
        Assert.Equal(covered.Count, covered.Distinct().Count());                                                 // no date twice
        Assert.Equal(Enumerable.Range(0, covered.Count).Select(i => covered[0].AddDays(i)), covered);            // and no gap
        Assert.Equal((D(2030, 12, 28), D(2030, 12, 30)), Calendar().Target(D(2030, 12, 27), 1));                 // Friday 27 Dec -> Mon 30
        Assert.Equal(D(2031, 1, 2), Calendar([D(2031, 1, 1)]).AddBusinessDays(D(2030, 12, 31), 1));
    }

    [Fact]
    public void Opening_times_resolve_across_daylight_saving_changes()
    {
        static void OpenSundayAt(List<PracticeOpeningDay> days, TimeOnly at) { days[0].IsOpen = true; days[0].OpensAt = at; }
        var spring = Calendar(change: d => OpenSundayAt(d, new TimeOnly(2, 30)));                                // 2030-03-10: 02:00 -> 03:00
        Assert.Equal(new DateTimeOffset(2030, 3, 10, 8, 0, 0, TimeSpan.Zero), spring.OpeningUtc(D(2030, 3, 10))); // 03:00 CDT
        var fall = Calendar(change: d => OpenSundayAt(d, new TimeOnly(1, 30)));                                  // 2030-11-03: 01:00-02:00 twice
        Assert.Equal(new DateTimeOffset(2030, 11, 3, 6, 30, 0, TimeSpan.Zero), fall.OpeningUtc(D(2030, 11, 3)));  // the earlier 01:30 (CDT)
        Assert.Equal(new DateTimeOffset(2030, 2, 4, 14, 0, 0, TimeSpan.Zero), Calendar().OpeningUtc(D(2030, 2, 4)));
        Assert.Equal(new DateTimeOffset(2030, 7, 1, 13, 0, 0, TimeSpan.Zero), Calendar().OpeningUtc(D(2030, 7, 1)));
    }

    [Fact]
    public void A_calendar_with_no_business_day_refuses_with_its_own_error()
    {
        var closed = Calendar(change: days => days.ForEach(d => { d.IsOpen = false; d.OpensAt = null; }));
        Assert.Throws<NoBusinessDayException>(() => closed.AddBusinessDays(D(2030, 2, 4), 1));
    }
}
