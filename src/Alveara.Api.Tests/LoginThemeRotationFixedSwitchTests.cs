using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N029 R02 (review R01, AC-4; brief 3.4.1 "First Random save"): before a saved Random rotation starts, a save that changes only the fixed background
/// (no scheduling field sent, as the editor does) re-points the first order's predecessor at the new fixed background in the same save. With A and B in the
/// rotation, A fixed, then only the fixed background switched to B: B shows just before the start boundary and A at it, never B on both sides. The seed,
/// list and start date are kept; the seed is compared as bytes and never printed. Also when a list entry has been made unavailable since the save.
/// </summary>
public class LoginThemeRotationFixedSwitchTests : LoginThemeRotationTestBase
{
    private const string A = "teal-doodle";
    private const string B = "blue-doodle";

    private static Dictionary<string, object?> Fixed(string key) => new() { ["backgroundKind"] = "Bundled", ["bundledKey"] = key, ["addedImageId"] = null, ["displayMode"] = "Fill" };

    private DateOnly StartFor(string period) => period == "Daily"
        ? Today.AddDays(2)
        : Today.AddDays(((int)DayOfWeek.Monday - (int)Today.DayOfWeek + 7) % 7 + 7);              // a Monday at least a week ahead

    private async Task<(List<(DateOnly Start, byte[] Seed, string? Preceding)> Epochs, List<string> List, DateOnly? Start)> StoredAsync()
    {
        await using var db = Db.CreateContext();
        var epochs = (await db.LoginThemeRotationEpochs.AsNoTracking().OrderBy(e => e.StartDate).ToListAsync())
            .Select(e => (e.StartDate, e.Seed, e.PrecedingBundledKey ?? e.PrecedingAddedImageId?.ToString())).ToList();
        var list = (await db.LoginThemeRotationEntries.AsNoTracking().OrderBy(e => e.Position).ToListAsync())
            .Select(e => e.BundledKey ?? e.AddedImageId!.Value.ToString()).ToList();
        return (epochs, list, (await db.LoginPresentationSettings.AsNoTracking().SingleAsync()).RotationStartDate);
    }

    private async Task SwitchAndCheckAsync(string period, DateOnly start, object[] rotation)
    {
        await SaveOkAsync(Fixed(A));
        await SaveOkAsync(Schedule(period, "Random", start, rotation, period == "Weekly" ? "Monday" : null));
        var saved = await StoredAsync();
        Assert.Equal(A, Assert.Single(saved.Epochs).Preceding);

        await SaveOkAsync(Fixed(B));                                                                        // fixed-only: no scheduling field is sent
        var after = await StoredAsync();
        var epoch = Assert.Single(after.Epochs);
        Assert.Equal((start, B), (epoch.Start, epoch.Preceding));
        Assert.True(saved.Epochs[0].Seed.SequenceEqual(epoch.Seed), "the stored seed changed");           // compared as bytes, never printed
        Assert.Equal(saved.List, after.List);
        Assert.Equal(start, after.Start);

        await MoveToAsync(StartOf(start).AddTicks(-1));
        Assert.Equal($"bundled:{B}", await PublicAsync());
        await MoveToAsync(StartOf(start));
        Assert.Equal($"bundled:{A}", await PublicAsync());
    }

    [Theory]
    [InlineData("Daily")]
    [InlineData("Weekly")]
    public async Task A_fixed_only_switch_before_the_start_re_points_the_first_random_order(string period) =>
        await SwitchAndCheckAsync(period, StartFor(period), [Bundled(A), Bundled(B)]);

    [Fact]
    public async Task A_fixed_only_switch_still_re_points_the_first_order_when_a_list_entry_has_become_unavailable()
    {
        var c = await AddImageAsync(200);
        var start = StartFor("Daily");
        await SaveOkAsync(Fixed(A));
        await SaveOkAsync(Schedule("Daily", "Random", start, [Bundled(A), Bundled(B), Added(c.Id)]));
        Assert.True((await SetActiveAsync(c.Id, false)).IsSuccessStatusCode, "a list-only image can be made unavailable (D-9)");
        var saved = await StoredAsync();

        await SaveOkAsync(Fixed(B));
        var after = await StoredAsync();
        var epoch = Assert.Single(after.Epochs);
        Assert.Equal((start, B), (epoch.Start, epoch.Preceding));
        Assert.True(saved.Epochs[0].Seed.SequenceEqual(epoch.Seed), "the stored seed changed");
        Assert.Equal(saved.List, after.List);                                                               // the unavailable entry stays in the list

        await MoveToAsync(StartOf(start).AddTicks(-1));
        Assert.Equal($"bundled:{B}", await PublicAsync());
        await MoveToAsync(StartOf(start));
        Assert.Equal($"bundled:{A}", await PublicAsync());                                                  // C is unusable, B is the predecessor
    }
}
