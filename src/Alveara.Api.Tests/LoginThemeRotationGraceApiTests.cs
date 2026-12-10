using System.Net;
using Alveara.Api.Architecture.LoginPresentation;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N029 (AC-4, AC-5, AC-7) against the real host and database with a frozen practice clock: the public read and the image route use the same resolver
/// (current and previous period, Manual, the first rotation period); "Shuffle again" waits for the next boundary on both sides, after restarts; the outgoing
/// image link survives a second shuffle for the whole grace period (Daily and Weekly) and is 404 afterwards only when neither the current nor the previous
/// period selects it (three distinct backgrounds); the two-background A -> B -> A case keeps A's link valid throughout; a restarted host agrees.
/// </summary>
public class LoginThemeRotationGraceApiTests : LoginThemeRotationTestBase
{
    private static int Len(string period) => LoginThemeSchedule.PeriodLengthDays(period);

    /// <summary>The URL the sign-in page should show on <paramref name="date"/>, computed by the pure resolver from the stored state.</summary>
    private async Task<string> ExpectedAsync(DateOnly date, IReadOnlyDictionary<Guid, string> urls)
    {
        var theme = LoginThemeSchedule.ResolveDate(await StoredStateAsync(), date, _ => true).Theme;
        return theme.Kind == LoginBackgroundKinds.Added ? urls[theme.AddedImageId!.Value] : $"bundled:{theme.BundledKey}";
    }

    [Fact]
    public async Task The_image_route_serves_exactly_the_current_and_previous_periods_images_including_the_fixed_background_on_the_first_day()
    {
        var f = await AddImageAsync(10);
        var a = await AddImageAsync(60);
        var b = await AddImageAsync(110);
        var c = await AddImageAsync(160);
        await SaveOkAsync(new Dictionary<string, object?> { ["backgroundKind"] = "Added", ["bundledKey"] = null, ["addedImageId"] = f.Id, ["displayMode"] = "Fill" });
        Assert.Equal(f.Url, await PublicAsync());
        Assert.Equal(HttpStatusCode.OK, await LinkAsync(f.Url));                                            // Manual: current = previous = the fixed background
        Assert.Equal(HttpStatusCode.NotFound, await LinkAsync(a.Url));

        var start = Today.AddDays(1);
        await SaveOkAsync(Schedule("Daily", "Sequential", start, [Added(a.Id), Added(b.Id), Added(c.Id)]));
        Assert.Equal(f.Url, await PublicAsync());                                                          // before the start date: the fixed background

        var expected = new Dictionary<int, (string Current, string Previous)>
        {
            [0] = (a.Url, f.Url), [1] = (b.Url, a.Url), [2] = (c.Url, b.Url), [3] = (a.Url, c.Url),
        };
        foreach (var (day, (current, previous)) in expected)
        {
            await MoveToAsync(StartOf(start.AddDays(day)).AddHours(9));
            Assert.Equal(current, await PublicAsync());
            foreach (var url in new[] { f.Url, a.Url, b.Url, c.Url })
                Assert.Equal(url == current || url == previous ? HttpStatusCode.OK : HttpStatusCode.NotFound, await LinkAsync(url));
            await MoveToAsync(StartOf(start.AddDays(day)).AddTicks(-1));
            Assert.Equal(previous, await PublicAsync());                                                   // the previous period's link is the previous public result
        }
        Assert.Equal(HttpStatusCode.NotFound, await LinkAsync("/api/public/login-background/" + new string('0', 64) + ".png"));
    }

    [Fact]
    public async Task No_request_attribute_influences_the_public_result()
    {
        await SaveOkAsync(Schedule("Daily", "Random", Today, [Bundled("teal-doodle", "Tile"), Bundled("blue-doodle"), Bundled("violet-operatory")]));
        var anonymous = await PublicAsync();
        var varied = Host.CreateClient();
        varied.DefaultRequestHeaders.Add("Cookie", "alv-theme=neon-doodle; x=1");
        varied.DefaultRequestHeaders.Add("User-Agent", "Mozilla/5.0 (Macintosh) Other");
        varied.DefaultRequestHeaders.Add("X-Forwarded-For", "203.0.113.9");
        varied.DefaultRequestHeaders.Add("Accept-Language", "fr-FR");
        Assert.Equal(anonymous, await PublicAsync(varied));
        Assert.Equal(anonymous, await PublicAsync(Admin));                                                  // signed in
        var response = await Host.CreateClient().GetAsync("/api/public/login-presentation");
        Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
    }

    /// <summary>
    /// ALV-N029 R01 follow-up (AC-7): both anonymous routes answer <c>no-store</c> and are rate-limited (fixed window of 120 per minute per address, Program.cs).
    /// Each route is counted on a fresh host, so its limiter starts empty and the other route's requests cannot use up its budget.
    /// </summary>
    [Fact]
    public async Task Both_public_routes_are_no_store_and_rate_limited()
    {
        var f = await AddImageAsync(30);
        var other = await AddImageAsync(90);                                                               // active, but neither the current nor the previous selection
        await SaveOkAsync(new Dictionary<string, object?> { ["backgroundKind"] = "Added", ["bundledKey"] = null, ["addedImageId"] = f.Id, ["displayMode"] = "Fill" });
        foreach (var (url, status) in new[] { ("/api/public/login-presentation", HttpStatusCode.OK), (f.Url, HttpStatusCode.OK), (other.Url, HttpStatusCode.NotFound) })
        {
            var response = await Host.CreateClient().GetAsync(url);
            Assert.Equal(status, response.StatusCode);
            Assert.Equal("no-store", response.Headers.CacheControl?.ToString());                            // the image 404 carries it too
        }

        foreach (var url in new[] { "/api/public/login-presentation", f.Url })
        {
            await RestartAsync();                                                                          // a fresh limiter
            var anonymous = Host.CreateClient();
            var statuses = new List<HttpStatusCode>();
            for (var i = 0; i < 121; i++) statuses.Add((await anonymous.GetAsync(url)).StatusCode);
            Assert.All(statuses.Take(120), s => Assert.Equal(HttpStatusCode.OK, s));
            Assert.Equal(HttpStatusCode.TooManyRequests, statuses[120]);
        }
    }

    [Theory]
    [InlineData("Sequential")]
    [InlineData("Random")]
    public async Task A_restarted_host_gives_the_same_theme_for_every_instant_tested(string order)
    {
        await SaveOkAsync(Schedule("Daily", order, Today, [Bundled("teal-doodle", "Tile"), Bundled("blue-doodle"), Bundled("violet-operatory"), Bundled("neon-doodle")]));
        var today = Today;
        var instants = Enumerable.Range(0, 8).SelectMany(d => new[] { StartOf(today.AddDays(d)), StartOf(today.AddDays(d + 1)).AddTicks(-1) }).ToList();
        var before = new List<string>();
        foreach (var i in instants) { Clock.Now = i; before.Add(await PublicAsync()); }
        await RestartAsync();
        var after = new List<string>();
        foreach (var i in instants) { Clock.Now = i; after.Add(await PublicAsync()); }
        Assert.Equal(before, after);
        for (var d = 0; d < 8; d++) Assert.Equal(before[2 * d], before[2 * d + 1]);                        // one theme for the whole period
        for (var d = 1; d < 8; d++) Assert.NotEqual(before[2 * d - 1], before[2 * d]);                     // no consecutive repeat (M = 4, usable set steady)
    }

    [Fact]
    public async Task A_shuffle_before_the_rotation_starts_re_seeds_the_first_order_and_applies_from_the_first_period()
    {
        var start = Today.AddDays(2);
        await SaveOkAsync(Schedule("Daily", "Random", start, [Bundled("teal-doodle", "Tile"), Bundled("blue-doodle"), Bundled("violet-operatory")]));
        var original = Assert.Single(await EpochsAsync());
        await SaveOkAsync(Schedule("Daily", "Random", null, [Bundled("teal-doodle", "Tile"), Bundled("blue-doodle"), Bundled("violet-operatory")], shuffle: true));
        var renewed = Assert.Single(await EpochsAsync());
        Assert.Equal((start, start), (original.StartDate, renewed.StartDate));
        Assert.NotEqual(original.Seed, renewed.Seed);
        Assert.Equal("bundled:teal-doodle", await PublicAsync());                                         // the fixed background (the seeded default) until the start
        await MoveToAsync(StartOf(start));
        Assert.Equal(await ExpectedAsync(start, new Dictionary<Guid, string>()), await PublicAsync());
        Assert.NotEqual("bundled:teal-doodle", await PublicAsync());                                      // k = the fixed background: the first period never repeats it
    }

    /// <summary>
    /// AC-4: a shuffle in period D takes effect at D+1; during D+1 a second shuffle is requested (re-requested while the computed D+2 would select the outgoing
    /// background again, which also proves that two shuffles in one period leave one scheduled order); hosts restart; the outgoing link loads at the start, middle
    /// and last instant of D+1, and from D+2, where it is neither the current nor the previous selection (three distinct backgrounds), it is 404.
    /// </summary>
    [Theory]
    [InlineData("Daily")]
    [InlineData("Weekly")]
    public async Task The_outgoing_link_survives_a_second_shuffle_for_the_whole_grace_period_and_is_404_once_neither_period_selects_it(string period)
    {
        var len = Len(period);
        var images = new[] { await AddImageAsync(20), await AddImageAsync(120), await AddImageAsync(220) };
        var urls = images.ToDictionary(i => i.Id, i => i.Url);
        var rotation = images.Select(i => Added(i.Id)).ToArray();
        var weekStart = period == "Weekly" ? Today.DayOfWeek.ToString() : null;
        var d = Today;
        await SaveOkAsync(Schedule(period, "Random", d, rotation, weekStart));
        var outgoing = await PublicAsync();
        Assert.Equal(await ExpectedAsync(d, urls), outgoing);

        await SaveOkAsync(Schedule(period, "Random", null, rotation, weekStart, shuffle: true));            // first shuffle, in D
        Assert.Equal(outgoing, await PublicAsync());
        await RestartAsync();
        Assert.Equal(outgoing, await PublicAsync());
        var boundary1 = StartOf(d.AddDays(len));
        await MoveToAsync(boundary1.AddTicks(-1));
        Assert.Equal(outgoing, await PublicAsync());                                                       // unchanged up to one instant before the boundary

        await MoveToAsync(boundary1);
        await RestartAsync();
        var firstNew = await PublicAsync();
        Assert.Equal(await ExpectedAsync(d.AddDays(len), urls), firstNew);                                 // the new seed's sequence
        Assert.NotEqual(outgoing, firstNew);
        Assert.Equal(HttpStatusCode.OK, await LinkAsync(outgoing));                                        // the old order's outgoing background, not the new predecessor

        await MoveToAsync(boundary1.AddHours(len * 12));
        var d2 = d.AddDays(2 * len);
        for (var attempt = 0; ; attempt++)
        {
            await SaveOkAsync(Schedule(period, "Random", null, rotation, weekStart, shuffle: true));        // second shuffle, in the grace period
            var epochs = await EpochsAsync();
            Assert.Single(epochs, e => e.StartDate > d.AddDays(len));                                       // one scheduled order
            Assert.True(epochs.Count <= 3, $"{epochs.Count} epochs kept");
            if (await ExpectedAsync(d2, urls) != outgoing) break;
            Assert.True(attempt < 30, "no seed avoided the outgoing background in 30 shuffles");
        }
        Assert.Equal(firstNew, await PublicAsync());
        await RestartAsync();
        foreach (var instant in new[] { boundary1, boundary1.AddHours(len * 12), StartOf(d2).AddTicks(-1) })
        {
            await MoveToAsync(instant);
            Assert.Equal(HttpStatusCode.OK, await LinkAsync(outgoing));
            Assert.Equal(firstNew, await PublicAsync());
        }

        await MoveToAsync(StartOf(d2));
        await RestartAsync();
        var current = await PublicAsync();
        Assert.Equal(await ExpectedAsync(d2, urls), current);
        Assert.Equal(3, new[] { outgoing, firstNew, current }.Distinct().Count());
        Assert.Equal(HttpStatusCode.NotFound, await LinkAsync(outgoing));
        Assert.Equal(HttpStatusCode.OK, await LinkAsync(firstNew));
        Assert.Equal(HttpStatusCode.OK, await LinkAsync(current));
    }

    /// <summary>AC-4, the separate two-background case: A outgoing, B through the grace period, A current again at the next boundary; A's link never fails.</summary>
    [Fact]
    public async Task With_two_backgrounds_A_then_B_then_A_keeps_As_link_valid_throughout()
    {
        var x = await AddImageAsync(40);
        var y = await AddImageAsync(200);
        var rotation = new[] { Added(x.Id), Added(y.Id) };
        var d = Today;
        await SaveOkAsync(Schedule("Daily", "Random", d, rotation));
        var a = await PublicAsync();
        var b = a == x.Url ? y.Url : x.Url;
        await SaveOkAsync(Schedule("Daily", "Random", null, rotation, shuffle: true));

        var boundary1 = StartOf(d.AddDays(1));
        await MoveToAsync(boundary1);
        await RestartAsync();
        Assert.Equal(b, await PublicAsync());
        await MoveToAsync(boundary1.AddHours(12));
        await SaveOkAsync(Schedule("Daily", "Random", null, rotation, shuffle: true));                     // second shuffle in the grace period
        await RestartAsync();

        var boundary2 = StartOf(d.AddDays(2));
        foreach (var (instant, shown) in new[] { (boundary1, b), (boundary1.AddHours(12), b), (boundary2.AddTicks(-1), b), (boundary2, a), (boundary2.AddHours(12), a), (StartOf(d.AddDays(3)), b) })
        {
            await MoveToAsync(instant);
            Assert.Equal(shown, await PublicAsync());
            Assert.Equal(HttpStatusCode.OK, await LinkAsync(a));                                           // current, or the previous period's selection
        }
    }
}
