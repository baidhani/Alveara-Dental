using Alveara.Api.Architecture.LoginPresentation;
using Alveara.Api.Architecture.Time;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N029 (brief 3.2 to 3.5, 3.4.1; AC-2 to AC-5), the pure resolver without a database: practice-date periods in a DST zone (Chicago), a zone without DST
/// (Tokyo) and a synthetic zone whose clocks change AT midnight; Daily and Weekly boundaries (two week-start days, DST weeks, a year boundary); the fixed
/// background before the start date; sequential and random order; both repeat cases (cycle boundary with a searched colliding seed; unusable entries held
/// steady); epochs (latest start on or before, predecessor at an epoch start, pruning); the second-shuffle grace; and fixed-seed golden values computed
/// independently (a Python re-implementation of HMAC-SHA256 Fisher-Yates), so a later change to the algorithm is caught. The resolver never reads the host's
/// own zone, so the host zone cannot influence any result here.
/// </summary>
public class LoginThemeScheduleTests
{
    private static readonly TimeZoneInfo Chicago = TimeZoneInfo.FindSystemTimeZoneById("America/Chicago");
    private static readonly TimeZoneInfo Tokyo = TimeZoneInfo.FindSystemTimeZoneById("Asia/Tokyo");
    private static readonly TimeZoneInfo Midnight = PracticeDayBoundaryTests.MidnightZone;
    private static readonly byte[] GoldenSeed = Enumerable.Range(0, 16).Select(i => (byte)i).ToArray();

    private static readonly LoginTheme Fixed = new(LoginBackgroundKinds.Bundled, "neon-doodle", null, LoginDisplayModes.Fill);
    private static LoginTheme T(int i) => new(LoginBackgroundKinds.Added, null, new Guid(i, 0, 0, new byte[8]), LoginDisplayModes.Fill);
    private static List<LoginTheme> Themes(int m) => Enumerable.Range(1, m).Select(T).ToList();
    private static bool All(LoginTheme _) => true;

    private static LoginThemeScheduleState State(string period, string order, DateOnly start, IReadOnlyList<LoginTheme> entries, DayOfWeek? week = null,
        params LoginRotationEpochState[] epochs) =>
        new(LoginThemeModes.Scheduled, period, order, period == LoginRotationPeriods.Weekly ? week ?? DayOfWeek.Monday : null, start, Fixed, entries, epochs);

    private static LoginTheme At(LoginThemeScheduleState s, TimeZoneInfo zone, DateTimeOffset instant, Func<LoginTheme, bool>? usable = null) =>
        LoginThemeSchedule.Resolve(s, zone, instant, usable ?? All).Theme;

    private static DateTimeOffset Start(TimeZoneInfo zone, DateOnly d) => PracticeDayBoundary.StartUtc(zone, d);

    private static List<LoginTheme> Sequence(LoginThemeScheduleState s, DateOnly from, int periods, Func<LoginTheme, bool>? usable = null) =>
        Enumerable.Range(0, periods).Select(p => LoginThemeSchedule.ResolveDate(s, from.AddDays(p * LoginThemeSchedule.PeriodLengthDays(s.Period)), usable ?? All).Theme).ToList();

    private static void AssertNoConsecutiveRepeat(IReadOnlyList<LoginTheme> seq, string because)
    {
        for (var i = 1; i < seq.Count; i++) Assert.False(seq[i].SameBackground(seq[i - 1]), $"{because}: repeat at period {i} ({seq[i]})");
    }

    // ---- AC-2: Daily boundaries ----

    [Theory]
    [InlineData("America/Chicago")]
    [InlineData("Asia/Tokyo")]
    public void Daily_changes_exactly_at_practice_local_midnight(string zoneId)
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById(zoneId);
        var start = new DateOnly(2030, 1, 14);
        var s = State(LoginRotationPeriods.Daily, LoginRotationOrders.Sequential, start, Themes(3));
        for (var d = 0; d < 10; d++)
        {
            var midnight = Start(zone, start.AddDays(d + 1));
            Assert.Equal(T(d % 3 + 1), At(s, zone, midnight.AddTicks(-1)));
            Assert.Equal(T((d + 1) % 3 + 1), At(s, zone, midnight));
        }
    }

    [Theory]
    [InlineData(2030, 3, 10, 23)]   // spring forward: a 23-hour day
    [InlineData(2030, 11, 3, 25)]   // fall back: a 25-hour day
    public void A_dst_day_in_chicago_is_one_daily_period(int y, int m, int d, int hours)
    {
        var day = new DateOnly(y, m, d);
        var s = State(LoginRotationPeriods.Daily, LoginRotationOrders.Sequential, day.AddDays(-1), Themes(3));
        Assert.Equal(TimeSpan.FromHours(hours), Start(Chicago, day.AddDays(1)) - Start(Chicago, day));
        var theme = At(s, Chicago, Start(Chicago, day));
        for (var h = 0; h < hours; h++) Assert.Equal(theme, At(s, Chicago, Start(Chicago, day).AddHours(h)));
        Assert.Equal(theme, At(s, Chicago, Start(Chicago, day.AddDays(1)).AddTicks(-1)));
        Assert.NotEqual(theme, At(s, Chicago, Start(Chicago, day.AddDays(1))));
    }

    [Fact]
    public void A_zone_whose_clocks_change_at_midnight_still_changes_the_period_at_the_start_of_the_practice_day()
    {
        var s = State(LoginRotationPeriods.Daily, LoginRotationOrders.Sequential, new DateOnly(2030, 1, 10), Themes(3));
        foreach (var day in new[] { new DateOnly(2030, 1, 14), new DateOnly(2030, 1, 15), new DateOnly(2030, 7, 1), new DateOnly(2030, 7, 2) })   // skipped and doubled midnights
        {
            Assert.Equal(day, LoginThemeSchedule.PracticeDate(Midnight, Start(Midnight, day)));
            Assert.Equal(day.AddDays(-1), LoginThemeSchedule.PracticeDate(Midnight, Start(Midnight, day).AddTicks(-1)));
            Assert.NotEqual(At(s, Midnight, Start(Midnight, day).AddTicks(-1)), At(s, Midnight, Start(Midnight, day)));
        }
    }

    // ---- AC-3: Weekly boundaries ----

    [Theory]
    [InlineData("America/Chicago", DayOfWeek.Monday, 2030, 3, 4)]     // the week of the spring change
    [InlineData("America/Chicago", DayOfWeek.Sunday, 2030, 10, 27)]   // the week of the autumn change (3 Nov is a Sunday)
    [InlineData("Asia/Tokyo", DayOfWeek.Monday, 2030, 12, 16)]        // crosses the year boundary
    [InlineData("Asia/Tokyo", DayOfWeek.Sunday, 2030, 12, 15)]
    public void Weekly_changes_only_at_midnight_of_the_week_start_day(string zoneId, DayOfWeek weekStart, int y, int m, int d)
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById(zoneId);
        var start = new DateOnly(y, m, d);
        Assert.Equal(weekStart, start.DayOfWeek);
        var s = State(LoginRotationPeriods.Weekly, LoginRotationOrders.Sequential, start, Themes(3), weekStart);
        for (var day = 1; day < 28; day++)
        {
            var date = start.AddDays(day);
            var changes = !At(s, zone, Start(zone, date).AddTicks(-1)).Equals(At(s, zone, Start(zone, date)));
            Assert.Equal(date.DayOfWeek == weekStart, changes);
            Assert.Equal(T(day / 7 % 3 + 1), At(s, zone, Start(zone, date)));
        }
    }

    // ---- Mode and start date ----

    [Fact]
    public void Manual_and_the_days_before_the_start_date_show_the_fixed_background_and_the_start_date_shows_the_first_rotation_theme()
    {
        var start = new DateOnly(2030, 1, 14);
        var s = State(LoginRotationPeriods.Daily, LoginRotationOrders.Sequential, start, Themes(3));
        Assert.Equal(Fixed, At(s, Chicago, Start(Chicago, start).AddTicks(-1)));
        Assert.Equal(T(1), At(s, Chicago, Start(Chicago, start)));
        Assert.Equal(Fixed, At(s with { Mode = LoginThemeModes.Manual }, Chicago, Start(Chicago, start.AddDays(5))));
        var previous = LoginThemeSchedule.PreviousPeriodInstant(s, Chicago, Start(Chicago, start).AddHours(5));   // the first day's previous period is the fixed background
        Assert.Equal(Fixed, At(s, Chicago, previous));
    }

    // ---- AC-4: random order ----

    [Theory]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    [InlineData(12)]
    public void Random_never_repeats_consecutively_over_1000_periods_and_shows_each_background_once_per_cycle(int m)
    {
        foreach (var period in LoginRotationPeriods.All)
            foreach (var seedByte in new byte[] { 0, 7, 200 })
            {
                var start = new DateOnly(2030, 1, 14);   // a Monday
                var seed = Enumerable.Repeat(seedByte, 16).ToArray();
                var s = State(period, LoginRotationOrders.Random, start, Themes(m), DayOfWeek.Monday, new LoginRotationEpochState(start, seed, Fixed));
                var seq = Sequence(s, start, 1000);
                AssertNoConsecutiveRepeat(seq, $"{period} M={m} seed {seedByte}");
                if (m == 2) Assert.All(Enumerable.Range(2, 998), i => Assert.Equal(seq[i - 2], seq[i]));
                else for (var c = 0; c + m <= seq.Count; c += m) Assert.Equal(m, seq.Skip(c).Take(m).Distinct().Count());
                Assert.Equal(seq, Sequence(s with { Epochs = [new(start, seed.ToArray(), Fixed)] }, start, 1000));   // a fresh read (restart) agrees
            }
    }

    [Fact]
    public void A_searched_seed_whose_raw_permutations_collide_at_a_cycle_boundary_gets_the_swap()
    {
        const int m = 3;
        var found = Enumerable.Range(1, 5000).Select(n => BitConverter.GetBytes((long)n).Concat(new byte[8]).ToArray())
            .First(seed => LoginThemeSchedule.Permutation(seed, m, 1)[0] == LoginThemeSchedule.Permutation(seed, m, 0)[m - 1]);
        Assert.Equal(4, found[0]);                                                                           // golden: seed n = 4 is the first collision (Python check)
        Assert.Equal([1, 2, 0], LoginThemeSchedule.Permutation(found, m, 0));
        Assert.Equal([0, 2, 1], LoginThemeSchedule.Permutation(found, m, 1));
        Assert.Equal([2, 0, 1], LoginThemeSchedule.CycleOrder(found, m, 1, -1));                            // positions 0 and 1 swapped
        var start = new DateOnly(2030, 1, 14);
        var s = State(LoginRotationPeriods.Daily, LoginRotationOrders.Random, start, Themes(m), null, new LoginRotationEpochState(start, found, null));
        AssertNoConsecutiveRepeat(Sequence(s, start, 1000), "colliding seed");
    }

    [Fact]
    public void Fixed_seed_golden_values()
    {
        Assert.Equal(0, LoginThemeSchedule.StartBit(GoldenSeed));
        int[] Picks(int m, int n) => Enumerable.Range(0, n).Select(q => LoginThemeSchedule.Pick(new(default, GoldenSeed, null), Themes(m), q)).ToArray();
        Assert.Equal([0, 1, 0, 1, 0, 1], Picks(2, 6));
        Assert.Equal([2, 1, 0, 2, 1, 0], Picks(3, 6));
        Assert.Equal([1, 0, 3, 2, 1, 3, 2, 0], Picks(4, 8));
        Assert.Equal([8, 6, 1, 10, 0, 2, 7, 11, 5, 4, 3, 9, 3, 7, 11, 9, 8, 4, 2, 5, 0, 1, 6, 10], Picks(12, 24));
        Assert.Equal([3, 1, 2, 0], LoginThemeSchedule.Permutation(GoldenSeed, 4, 2));
    }

    [Theory]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    public void An_epoch_never_opens_with_its_preceding_background(int m)
    {
        var themes = Themes(m);
        for (var n = 0; n < 200; n++)
        {
            var seed = BitConverter.GetBytes((long)n).Concat(new byte[8]).ToArray();
            foreach (var k in themes)
                Assert.False(themes[LoginThemeSchedule.Pick(new(default, seed, k), themes, 0)].SameBackground(k), $"M={m} seed {n} opened with its predecessor");
        }
    }

    // ---- AC-5: sequential order, unusable entries held steady, empty ----

    [Fact]
    public void Sequential_skips_unusable_entries_so_the_revision_2_counter_example_alternates()
    {
        var start = new DateOnly(2030, 1, 14);
        bool NotB(LoginTheme t) => !t.SameBackground(T(2));
        var s = State(LoginRotationPeriods.Daily, LoginRotationOrders.Sequential, start, Themes(3));
        Assert.Equal([T(1), T(3), T(1), T(3)], Sequence(s, start, 4, NotB));
        Assert.Equal([T(2)], LoginThemeSchedule.ResolveDate(s, start, NotB).Unusable);
    }

    [Theory]
    [InlineData(LoginRotationOrders.Sequential, LoginRotationPeriods.Daily)]
    [InlineData(LoginRotationOrders.Sequential, LoginRotationPeriods.Weekly)]
    [InlineData(LoginRotationOrders.Random, LoginRotationPeriods.Daily)]
    [InlineData(LoginRotationOrders.Random, LoginRotationPeriods.Weekly)]
    public void With_unusable_entries_held_steady_no_two_consecutive_periods_repeat(string order, string period)
    {
        var start = new DateOnly(2030, 1, 14);
        foreach (var unusable in new[] { new[] { 2 }, new[] { 1, 3 }, new[] { 2, 4, 5 } })
        {
            bool Usable(LoginTheme t) => !unusable.Any(u => t.SameBackground(T(u)));
            var s = State(period, order, start, Themes(6), DayOfWeek.Monday, new LoginRotationEpochState(start, GoldenSeed, Fixed));
            var seq = Sequence(s, start, 1000, Usable);
            AssertNoConsecutiveRepeat(seq, $"{order} {period} unusable {string.Join(",", unusable)}");
            Assert.DoesNotContain(seq, t => !Usable(t));
        }
    }

    [Fact]
    public void An_empty_list_or_no_usable_entry_gives_the_teal_tile_default()
    {
        var start = new DateOnly(2030, 1, 14);
        var empty = State(LoginRotationPeriods.Daily, LoginRotationOrders.Sequential, start, []);
        Assert.Equal((LoginTheme.Default, LoginThemeSource.RotationEmpty), (LoginThemeSchedule.ResolveDate(empty, start, All).Theme, LoginThemeSchedule.ResolveDate(empty, start, All).Source));
        var none = State(LoginRotationPeriods.Daily, LoginRotationOrders.Random, start, Themes(3), null, new LoginRotationEpochState(start, GoldenSeed, null));
        var r = LoginThemeSchedule.ResolveDate(none, start, _ => false);
        Assert.Equal((LoginTheme.Default, LoginThemeSource.RotationEmpty, 3), (r.Theme, r.Source, r.Unusable.Count));
    }

    // ---- Epochs, pruning, the second-shuffle grace ----

    [Fact]
    public void The_latest_epoch_on_or_before_a_period_governs_it()
    {
        var a = new LoginRotationEpochState(new DateOnly(2030, 1, 14), GoldenSeed, null);
        var b = new LoginRotationEpochState(new DateOnly(2030, 1, 20), GoldenSeed, null);
        Assert.Same(a, LoginThemeSchedule.Governor([a, b], new DateOnly(2030, 1, 19)));
        Assert.Same(b, LoginThemeSchedule.Governor([a, b], new DateOnly(2030, 1, 20)));
        Assert.Same(b, LoginThemeSchedule.Governor([a, b], new DateOnly(2031, 1, 1)));
        Assert.Same(a, LoginThemeSchedule.Governor([a, b], new DateOnly(2030, 1, 1)));   // before every epoch: the earliest
    }

    [Theory]
    [InlineData(LoginRotationPeriods.Daily)]
    [InlineData(LoginRotationPeriods.Weekly)]
    public void A_second_shuffle_keeps_the_outgoing_order_for_the_whole_grace_period_and_pruning_never_changes_a_kept_period(string period)
    {
        var len = LoginThemeSchedule.PeriodLengthDays(period);
        var start = new DateOnly(2030, 1, 14);                                                              // a Monday
        var d = start.AddDays(5 * len);                                                                     // period D under order A
        var s = State(period, LoginRotationOrders.Random, start, Themes(4), DayOfWeek.Monday, new LoginRotationEpochState(start, GoldenSeed, Fixed));
        var outgoing = LoginThemeSchedule.ResolveDate(s, d, All).Theme;

        // on D: "Shuffle again" schedules order B from D+1, with k = the background shown on D
        var seedB = Enumerable.Repeat((byte)0xB0, 16).ToArray();
        s = s with { Epochs = [.. s.Epochs, new(d.AddDays(len), seedB, outgoing)] };
        s = s with { Epochs = LoginThemeSchedule.Prune(s, d) };
        Assert.Equal(outgoing, LoginThemeSchedule.ResolveDate(s, d, All).Theme);                            // the current period is unchanged by the shuffle

        // during D+1 (the grace period): a second shuffle schedules order C from D+2
        var firstNew = LoginThemeSchedule.ResolveDate(s, d.AddDays(len), All).Theme;
        Assert.False(firstNew.SameBackground(outgoing));
        var seedC = Enumerable.Repeat((byte)0xC0, 16).ToArray();
        s = s with { Epochs = [.. s.Epochs, new(d.AddDays(2 * len), seedC, firstNew)] };
        var before = Sequence(s, d, 30);
        s = s with { Epochs = LoginThemeSchedule.Prune(s, d.AddDays(len)) };
        Assert.Equal(3, s.Epochs.Count);                                                                    // A (governs D, the previous period), B, C
        Assert.Equal(before, Sequence(s, d, 30));                                                          // pruning changes none of the kept periods

        foreach (var instant in new[] { Start(Chicago, d.AddDays(len)), Start(Chicago, d.AddDays(len)).AddHours(len * 12), Start(Chicago, d.AddDays(2 * len)).AddTicks(-1) })
            Assert.Equal(outgoing, At(s, Chicago, LoginThemeSchedule.PreviousPeriodInstant(s, Chicago, instant)));   // the outgoing link's theme, through the grace period

        // on D+2 the next save prunes A: it governs neither D+1, D+2 nor any later period
        s = s with { Epochs = LoginThemeSchedule.Prune(s, d.AddDays(2 * len)) };
        Assert.Equal([d.AddDays(len), d.AddDays(2 * len)], s.Epochs.Select(e => e.StartDate));
        Assert.False(LoginThemeSchedule.ResolveDate(s, d.AddDays(2 * len), All).Theme.SameBackground(firstNew));
    }
}
