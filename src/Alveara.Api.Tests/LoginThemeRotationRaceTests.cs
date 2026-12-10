using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;
using Alveara.Api.Architecture.LoginPresentation;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N029 races against the real database, each operation on its own context and service. (1) A runtime read paused between its settings query and its list and
/// epoch queries, while a save of a distinguishable configuration is started: the save waits for the read (the catalog lock, shared for reads), the read returns
/// the complete OLD configuration (admin view and public theme), never old settings with the new list, and the next read returns the complete NEW one.
/// (2) A rotation save against making a list-only image unavailable, in both orders and released together: inactivation first = the save is refused
/// <c>rotation_entry_unavailable</c> and the stored schedule is unchanged; save first = both succeed and the resolver skips the now-unavailable image.
/// </summary>
public class LoginThemeRotationRaceTests : SafetyTestBase
{
    private static readonly PracticeClock Utc = new(TimeZoneInfo.Utc);
    private readonly string _root = Path.Combine(Path.GetTempPath(), $"alv-n029-race-{Guid.NewGuid():N}");
    private static DateOnly Today => DateOnly.FromDateTime(DateTime.UtcNow);

    public override async Task DisposeAsync()
    {
        await base.DisposeAsync();
        if (Directory.Exists(_root)) Directory.Delete(_root, recursive: true);
    }

    private LoginPresentationService Service(AlveraDbContext db) =>
        new(db, new LoginBackgroundStore(_root), new ConfigurationBuilder().Build(), NullLogger<LoginPresentationService>.Instance, Utc);

    private static LoginRotationEntryRequest B(string key) => new(LoginBackgroundKinds.Bundled, key, null, LoginDisplayModes.Fill);

    private async Task<SaveLoginPresentation> RequestAsync(string period, string order, IReadOnlyList<LoginRotationEntryRequest> rotation, string? weekStart = null)
    {
        await using var db = Fixture.CreateContext();
        var rowVersion = Convert.ToBase64String((await db.LoginPresentationSettings.AsNoTracking().SingleAsync()).RowVersion);
        return new(LoginBackgroundKinds.Bundled, "neon-doodle", null, LoginDisplayModes.Fill, null, true, true, rowVersion,
            LoginThemeModes.Scheduled, period, order, rotation, weekStart, Today.ToString("yyyy-MM-dd"));
    }

    private async Task SaveAsync(SaveLoginPresentation request)
    {
        await using var db = Fixture.CreateContext();
        await Service(db).SaveAsync(request, S.Actor, default);
    }

    private async Task<(string? Mode, int Entries, string RowVersion)> StoredAsync()
    {
        await using var db = Fixture.CreateContext();
        var s = await db.LoginPresentationSettings.AsNoTracking().SingleAsync();
        return (s.ThemeMode, await db.LoginThemeRotationEntries.CountAsync(), Convert.ToBase64String(s.RowVersion));
    }

    [Theory]
    [InlineData("admin")]
    [InlineData("public")]
    public async Task A_read_racing_a_save_sees_one_complete_configuration_never_a_mixture(string route)
    {
        await SaveAsync(await RequestAsync(LoginRotationPeriods.Daily, LoginRotationOrders.Sequential, [B("teal-doodle"), B("blue-doodle")]));   // OLD: shows teal
        var newRequest = await RequestAsync(LoginRotationPeriods.Weekly, LoginRotationOrders.Random,
            [B("violet-operatory"), B("neon-doodle"), B("blue-operatory")], Today.DayOfWeek.ToString());                                              // NEW
        string[] newThemes = ["violet-operatory", "neon-doodle", "blue-operatory"];

        var settingsRead = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        await using var readerDb = Fixture.CreateContext();
        var reader = Service(readerDb);
        reader.AfterSettingsReadForTests = async ct => { settingsRead.TrySetResult(); await release.Task.WaitAsync(TimeSpan.FromSeconds(20), ct); };
        Task<string> Read(LoginPresentationService service) => route == "admin"
            ? service.GetAdminAsync(default).ContinueWith(t => $"{t.Result.Schedule.Period}|{string.Join(",", t.Result.Schedule.Rotation.Select(e => e.BundledKey))}")
            : service.GetPublicAsync(default).ContinueWith(t => t.Result.BundledKey!);
        var readTask = Task.Run(() => Read(reader));
        await settingsRead.Task.WaitAsync(TimeSpan.FromSeconds(20));

        var saveTask = Task.Run(() => SaveAsync(newRequest));                                               // would commit between the reader's queries without the lock
        Assert.NotSame(saveTask, await Task.WhenAny(saveTask, Task.Delay(1500)));                            // it waits for the read
        release.SetResult();
        var seen = await readTask;
        await saveTask;

        Assert.Equal(route == "admin" ? "Daily|teal-doodle,blue-doodle" : "teal-doodle", seen);             // the complete old configuration
        reader.AfterSettingsReadForTests = null;
        await using var afterDb = Fixture.CreateContext();
        var after = await Read(Service(afterDb));
        if (route == "admin") Assert.Equal("Weekly|violet-operatory,neon-doodle,blue-operatory", after);
        else Assert.Contains(after, newThemes);
    }

    private async Task<Guid> SeedListOnlyImageAsync()
    {
        Directory.CreateDirectory(_root);
        var storageName = $"{Guid.NewGuid():N}.png";
        await File.WriteAllBytesAsync(Path.Combine(_root, storageName), LoginTestImages.Png(64, 64, new SkiaSharp.SKColor(10, 200, 90)));
        await using var db = Fixture.CreateContext();
        var image = new LoginBackgroundImage
        {
            Id = Guid.NewGuid(), DisplayName = "List only", Sha256 = Guid.NewGuid().ToString("N") + Guid.NewGuid().ToString("N"), ContentType = "image/png", Extension = "png",
            Width = 64, Height = 64, SizeBytes = 100, StorageName = storageName, SuggestedDisplayMode = LoginDisplayModes.Fill, IsActive = true,
            AddedByUserAccountId = S.Actor, AddedAtUtc = DateTimeOffset.UtcNow,
        };
        db.LoginBackgroundImages.Add(image);
        await db.SaveChangesAsync();
        return image.Id;
    }

    private async Task InactivateAsync(Guid id)
    {
        await using var db = Fixture.CreateContext();
        var rowVersion = Convert.ToBase64String((await db.LoginBackgroundImages.AsNoTracking().SingleAsync(i => i.Id == id)).RowVersion);
        await Service(db).SetImageActiveAsync(id, false, rowVersion, S.Actor, default);
    }

    [Fact]
    public async Task Inactivation_first_the_rotation_save_is_refused_and_the_stored_schedule_is_unchanged()
    {
        var x = await SeedListOnlyImageAsync();
        var request = await RequestAsync(LoginRotationPeriods.Daily, LoginRotationOrders.Sequential,
            [new(LoginBackgroundKinds.Added, null, x, LoginDisplayModes.Fill), B("blue-doodle")]);
        var before = await StoredAsync();

        await InactivateAsync(x);
        var refused = await Assert.ThrowsAsync<LoginPresentationException>(() => SaveAsync(request));

        Assert.Equal(("rotation_entry_unavailable", 400), (refused.Code, refused.StatusCode));
        Assert.Equal(before, await StoredAsync());
    }

    [Fact]
    public async Task Save_first_both_succeed_and_the_resolver_skips_the_now_unavailable_image()
    {
        var x = await SeedListOnlyImageAsync();
        await SaveAsync(await RequestAsync(LoginRotationPeriods.Daily, LoginRotationOrders.Sequential,
            [new(LoginBackgroundKinds.Added, null, x, LoginDisplayModes.Fill), B("blue-doodle")]));
        await using (var db = Fixture.CreateContext())
            Assert.Equal(LoginBackgroundKinds.Added, (await Service(db).GetPublicAsync(default)).BackgroundKind);   // X is today's theme

        await InactivateAsync(x);                                                                           // list-only: allowed

        await using var readDb = Fixture.CreateContext();
        var service = Service(readDb);
        Assert.Equal("blue-doodle", (await service.GetPublicAsync(default)).BundledKey);
        Assert.False((await service.GetAdminAsync(default)).Schedule.Rotation.Single(e => e.AddedImageId == x).Usable);
        Assert.Equal((LoginThemeModes.Scheduled, 2), ((await StoredAsync()).Mode, (await StoredAsync()).Entries));
    }

    [Fact]
    public async Task Released_together_the_two_end_in_one_of_the_two_orders_and_never_in_between()
    {
        var x = await SeedListOnlyImageAsync();
        var request = await RequestAsync(LoginRotationPeriods.Daily, LoginRotationOrders.Sequential,
            [new(LoginBackgroundKinds.Added, null, x, LoginDisplayModes.Fill), B("blue-doodle")]);
        using var barrier = new Barrier(2);
        async Task<Exception?> Run(Func<Task> work)
        {
            barrier.SignalAndWait(TimeSpan.FromSeconds(20));
            try { await work(); return null; } catch (Exception ex) { return ex; }
        }
        var results = await Task.WhenAll(Task.Run(() => Run(() => SaveAsync(request))), Task.Run(() => Run(() => InactivateAsync(x))));

        Assert.Null(results[1]);                                                                            // inactivation of a list-only image always succeeds
        var (mode, entries, _) = await StoredAsync();
        if (results[0] is null) Assert.Equal((LoginThemeModes.Scheduled, 2), (mode, entries));             // save won
        else
        {
            Assert.Equal("rotation_entry_unavailable", Assert.IsType<LoginPresentationException>(results[0]).Code);   // inactivation won
            Assert.Equal((LoginThemeModes.Manual, 0), (mode, entries));
        }
        await using var db = Fixture.CreateContext();
        Assert.NotEqual(LoginBackgroundKinds.Added, (await Service(db).GetPublicAsync(default)).BackgroundKind);   // never shows the unavailable image
    }
}
