using System.Globalization;
using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using SkiaSharp;
using Alveara.Api.Architecture.LoginPresentation;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Controllers;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>ALV-N029 tests: a frozen practice clock (America/Chicago) that a test moves to exact instants; every host of one test shares it, so a "restart" sees the same time.</summary>
public sealed class FrozenPracticeClock(DateTimeOffset now) : IPracticeClock
{
    private readonly PracticeClock _zone = new(TimeZoneInfo.FindSystemTimeZoneById("America/Chicago"));
    public DateTimeOffset Now { get; set; } = now;
    public TimeZoneInfo PracticeTimeZone => _zone.PracticeTimeZone;
    public DateTimeOffset UtcNow => Now;
    public DateTimeOffset ToPracticeLocal(DateTimeOffset utcInstant) => _zone.ToPracticeLocal(utcInstant);
    public DateTimeOffset FromPracticeLocal(DateTime localTime, LocalTimeAmbiguityPolicy ambiguityPolicy = LocalTimeAmbiguityPolicy.Reject) => _zone.FromPracticeLocal(localTime, ambiguityPolicy);
}

/// <summary>Collects every log line of a host, so a test can scan them (the seed must never be logged).</summary>
public sealed class RotationLogCapture : ILoggerProvider
{
    public ConcurrentQueue<string> Lines { get; } = new();
    public ILogger CreateLogger(string categoryName) => new Logger(this);
    public void Dispose() { }

    private sealed class Logger(RotationLogCapture owner) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            owner.Lines.Enqueue(formatter(state, exception) + (exception is null ? "" : " " + exception));
    }
}

/// <summary>
/// ALV-N029 shared host and helpers: a real database per test class instance, a storage folder owned by the test, the frozen clock, hosts that can be
/// "restarted" (a new host on the same database, storage and clock), the bootstrapped presentation administrator (signed in again after each clock move,
/// because sessions read the same clock), and the save body built from the current settings plus the scheduling fields under test.
/// </summary>
public abstract class LoginThemeRotationTestBase : IAsyncLifetime
{
    protected readonly TestDatabaseFixture Db = new();
    protected readonly FrozenPracticeClock Clock = new(DateTimeOffset.UtcNow);
    protected readonly RotationLogCapture Logs = new();
    private readonly string _storage = Path.Combine(Path.GetTempPath(), $"alv-n029-{Guid.NewGuid():N}");
    private readonly List<WebApplicationFactory<Program>> _hosts = [];
    private string _adminUsername = "";

    protected WebApplicationFactory<Program> Host { get; private set; } = null!;
    protected HttpClient Admin { get; private set; } = null!;
    protected string Csrf { get; private set; } = "";
    protected TimeZoneInfo Zone => Clock.PracticeTimeZone;
    protected DateOnly Today => LoginThemeSchedule.PracticeDate(Zone, Clock.Now);

    public async Task InitializeAsync()
    {
        await Db.InitializeAsync();
        Host = NewHost();
        var client = Host.CreateClient();
        _adminUsername = $"owner-{Guid.NewGuid():N}";
        Assert.Equal(HttpStatusCode.Created, (await TestAccounts.SeedFirstAdminResponseAsync(Host, _adminUsername, "admin-password")).StatusCode);
        await SignInAsync();
    }

    public async Task DisposeAsync()
    {
        foreach (var host in _hosts) await host.DisposeAsync();
        await Db.DisposeAsync();
        if (Directory.Exists(_storage)) Directory.Delete(_storage, recursive: true);
    }

    private WebApplicationFactory<Program> NewHost()
    {
        var host = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("ConnectionStrings:Alveara", Db.ConnectionString);
            builder.UseSetting("StorageRoot", _storage);
            builder.ConfigureLogging(l => l.AddProvider(Logs));
            builder.ConfigureTestServices(s => s.AddSingleton<IPracticeClock>(Clock));
        });
        _hosts.Add(host);
        return host;
    }

    /// <summary>A second host on the same database, storage and clock: nothing in memory survives, so what it resolves comes from stored state only.</summary>
    protected async Task RestartAsync()
    {
        Host = NewHost();
        await SignInAsync();
    }

    /// <summary>Moves the frozen clock and signs the administrator in again (sessions read the same clock).</summary>
    protected async Task MoveToAsync(DateTimeOffset instant)
    {
        Clock.Now = instant;
        await SignInAsync();
    }

    protected DateTimeOffset StartOf(DateOnly date) => PracticeDayBoundary.StartUtc(Zone, date);

    private async Task SignInAsync()
    {
        Admin = Host.CreateClient();
        var login = await Admin.PostAsJsonAsync("/api/auth/login", new LoginRequest(_adminUsername, "admin-password"));
        Assert.True(login.IsSuccessStatusCode, $"sign-in at {Clock.Now:O}: {(int)login.StatusCode} {await login.Content.ReadAsStringAsync()}");
        Csrf = (await (await Admin.GetAsync("/api/auth/csrf-token")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;
    }

    protected HttpRequestMessage Req(HttpMethod method, string url, object? body = null, string? csrf = null)
    {
        var request = new HttpRequestMessage(method, url);
        request.Headers.Add("X-CSRF-Token", csrf ?? Csrf);
        if (body is not null) request.Content = JsonContent.Create(body);
        return request;
    }

    protected static async Task<JsonElement> Json(HttpResponseMessage response)
    {
        Assert.True(response.IsSuccessStatusCode, $"{(int)response.StatusCode}: {await response.Content.ReadAsStringAsync()}");
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    protected static async Task<string> ErrorCode(HttpResponseMessage response) => (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("error").GetString()!;

    protected async Task<JsonElement> ConfigAsync() => await Json(await Admin.GetAsync("/api/config/login-presentation"));

    protected static object Bundled(string key, string mode = "Fill") => new { kind = "Bundled", bundledKey = key, displayMode = mode };
    protected static object Added(Guid id, string mode = "Fill") => new { kind = "Added", addedImageId = id, displayMode = mode };

    /// <summary>The save body: the current fixed background and notice, the current row version, then <paramref name="fields"/> (null values are sent as null).</summary>
    protected async Task<Dictionary<string, object?>> BodyAsync(IReadOnlyDictionary<string, object?> fields)
    {
        var c = await ConfigAsync();
        var body = new Dictionary<string, object?>
        {
            ["backgroundKind"] = c.GetProperty("backgroundKind").GetString(), ["bundledKey"] = c.GetProperty("bundledKey").GetString(),
            ["addedImageId"] = c.GetProperty("addedImageId").ValueKind == JsonValueKind.Null ? null : c.GetProperty("addedImageId").GetGuid(),
            ["displayMode"] = c.GetProperty("displayMode").GetString(), ["footerNoticeText"] = null, ["useDefaultNotice"] = true,
            ["showFooterNotice"] = c.GetProperty("showFooterNotice").GetBoolean(), ["rowVersion"] = c.GetProperty("rowVersion").GetString(),
        };
        foreach (var (k, v) in fields) body[k] = v;
        return body;
    }

    protected async Task<HttpResponseMessage> SaveAsync(IReadOnlyDictionary<string, object?> fields) => await Admin.SendAsync(Req(HttpMethod.Put, "/api/config/login-presentation", await BodyAsync(fields)));

    protected async Task<JsonElement> SaveOkAsync(IReadOnlyDictionary<string, object?> fields) => await Json(await SaveAsync(fields));

    protected static Dictionary<string, object?> Schedule(string period, string order, DateOnly? start, object[] rotation, string? weekStart = null, bool? shuffle = null) => new()
    {
        ["mode"] = "Scheduled", ["period"] = period, ["order"] = order, ["rotation"] = rotation, ["weekStartDay"] = weekStart,
        ["startDate"] = start?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), ["newRandomOrder"] = shuffle,
    };

    /// <summary>What the sign-in page shows: "bundled:key" or the added image URL.</summary>
    protected async Task<string> PublicAsync(HttpClient? client = null)
    {
        var p = await Json(await (client ?? Host.CreateClient()).GetAsync("/api/public/login-presentation"));
        var bg = p.GetProperty("background");
        return bg.GetProperty("kind").GetString() == "bundled" ? $"bundled:{bg.GetProperty("key").GetString()}" : bg.GetProperty("url").GetString()!;
    }

    protected async Task<HttpStatusCode> LinkAsync(string url) => (await Host.CreateClient().GetAsync(url)).StatusCode;

    /// <summary>Adds a background (a solid-colour image, distinct per call) and returns its id and public URL.</summary>
    protected async Task<(Guid Id, string Url)> AddImageAsync(byte shade)
    {
        var form = new MultipartFormDataContent();
        var file = new ByteArrayContent(LoginTestImages.Png(320, 256, new SKColor(shade, (byte)(255 - shade), 90)));
        file.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        form.Add(file, "file", $"bg-{shade}.png");
        form.Add(new StringContent($"Background {shade}"), "displayName");
        form.Add(new StringContent("Fill"), "suggestedDisplayMode");
        form.Add(new StringContent("true"), "publicAcknowledged");
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/config/login-presentation/backgrounds") { Content = form };
        request.Headers.Add("X-CSRF-Token", Csrf);
        var id = (await Json(await Admin.SendAsync(request))).GetProperty("id").GetGuid();
        await using var db = Db.CreateContext();
        var image = await db.LoginBackgroundImages.AsNoTracking().SingleAsync(i => i.Id == id);
        return (id, $"/api/public/login-background/{image.Sha256}.{image.Extension}");
    }

    protected async Task<HttpResponseMessage> SetActiveAsync(Guid id, bool active)
    {
        var rowVersion = (await ConfigAsync()).GetProperty("added").EnumerateArray().Single(a => a.GetProperty("id").GetGuid() == id).GetProperty("rowVersion").GetString();
        return await Admin.SendAsync(Req(HttpMethod.Put, $"/api/config/login-presentation/backgrounds/{id}/active", new { isActive = active, rowVersion }));
    }

    protected async Task<List<LoginThemeRotationEpoch>> EpochsAsync()
    {
        await using var db = Db.CreateContext();
        return await db.LoginThemeRotationEpochs.AsNoTracking().OrderBy(e => e.StartDate).ToListAsync();
    }

    /// <summary>The stored state as the server reads it, for computing an expected period with the pure resolver (every image usable).</summary>
    protected async Task<LoginThemeScheduleState> StoredStateAsync()
    {
        await using var db = Db.CreateContext();
        var s = await db.LoginPresentationSettings.AsNoTracking().SingleAsync();
        return await LoginThemeState.LoadAsync(db, s, default);
    }

    protected async Task<List<string>> AuditAsync(string eventType)
    {
        await using var db = Db.CreateContext();
        return await db.AuditLogEntries.AsNoTracking().Where(a => a.EventType == eventType).OrderBy(a => a.TimestampUtc).Select(a => a.Details).ToListAsync();
    }
}
