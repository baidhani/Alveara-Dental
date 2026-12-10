using Alveara.Api.Architecture.LoginPresentation;
using Alveara.Api.Architecture.Time;
using Xunit;
using Xunit.Abstractions;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N029 R01 follow-up (AC-2, "with the host's own zone set differently"): the daily boundary is checked in practice zones that differ from the zone this
/// test host actually runs in, one with DST and one without. The zones are chosen at run time from fixed candidate lists, skipping any zone with the host's id
/// or the host's rules, so the check holds whatever the workstation's zone is; nothing changes the machine's settings. The host zone and the chosen zones are
/// written to the test output (run with console verbosity detailed to keep them in the evidence log).
/// </summary>
public class LoginThemeHostZoneTests(ITestOutputHelper output)
{
    private static readonly string[] DstCandidates = ["Europe/London", "America/Chicago", "Australia/Sydney"];
    private static readonly string[] NoDstCandidates = ["Asia/Tokyo", "Asia/Kolkata"];
    private static readonly LoginTheme Fixed = new(LoginBackgroundKinds.Bundled, "neon-doodle", null, LoginDisplayModes.Fill);
    private static LoginTheme T(int i) => new(LoginBackgroundKinds.Added, null, new Guid(i, 0, 0, new byte[8]), LoginDisplayModes.Fill);

    private static TimeZoneInfo DifferentFromHost(IEnumerable<string> candidates) =>
        candidates.Select(TimeZoneInfo.FindSystemTimeZoneById).First(z => z.Id != TimeZoneInfo.Local.Id && !z.HasSameRules(TimeZoneInfo.Local));

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void Daily_boundaries_hold_in_practice_zones_that_differ_from_the_host_zone(bool withDst)
    {
        var host = TimeZoneInfo.Local;
        var zone = DifferentFromHost(withDst ? DstCandidates : NoDstCandidates);
        output.WriteLine($"host zone: {host.Id} (base offset {host.BaseUtcOffset}, DST {host.SupportsDaylightSavingTime}); practice zone under test: {zone.Id} (DST {zone.SupportsDaylightSavingTime})");
        Assert.NotEqual(host.Id, zone.Id);
        Assert.False(zone.HasSameRules(host));
        Assert.Equal(withDst, zone.SupportsDaylightSavingTime);

        var themes = new List<LoginTheme> { T(1), T(2), T(3) };
        var start = new DateOnly(2030, 1, 1);
        var s = new LoginThemeScheduleState(LoginThemeModes.Scheduled, LoginRotationPeriods.Daily, LoginRotationOrders.Sequential, null, start, Fixed, themes, []);
        LoginTheme At(DateTimeOffset instant) => LoginThemeSchedule.Resolve(s, zone, instant, _ => true).Theme;

        var lengths = new List<double>();
        for (var d = 0; d < 365; d++)                                                                       // every day of 2030: change exactly at practice midnight
        {
            var day = start.AddDays(d);
            var midnight = PracticeDayBoundary.StartUtc(zone, day.AddDays(1));
            Assert.Equal(themes[d % 3], At(PracticeDayBoundary.StartUtc(zone, day)));
            Assert.Equal(themes[d % 3], At(midnight.AddTicks(-1)));
            Assert.Equal(themes[(d + 1) % 3], At(midnight));
            lengths.Add((midnight - PracticeDayBoundary.StartUtc(zone, day)).TotalHours);
        }
        var odd = lengths.Where(h => h != 24).OrderBy(h => h).ToList();
        output.WriteLine($"{zone.Id}: days that are not 24 hours long in 2030: [{string.Join(", ", odd)}]");
        if (withDst) Assert.Equal([23.0, 25.0], odd);                                                       // one spring-forward and one fall-back day, each one period
        else Assert.Empty(odd);
    }
}
