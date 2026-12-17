using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Patients;
using Alveara.Api.Controllers;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// U-124 (ALV-N028 preflight, owner ruling 2026-12-13): patient search sends the term in the body of POST /api/patients/search, never in the URL.
/// Same results, filters and limit as the old GET; the same permission (ViewPatientRecords); a term in the address is refused before anything is read;
/// the term is never written to the logs, even with request logging turned up - while the old address form demonstrably was (negative control).
/// </summary>
public class PatientSearchPrivacyTests : IAsyncLifetime
{
    private const string Rare = "Zyqwerton";   // a surname nothing else in the logs could contain
    private readonly TestDatabaseFixture _fixture = new();

    public Task InitializeAsync() => _fixture.InitializeAsync();
    public Task DisposeAsync() => _fixture.DisposeAsync();

    private WebApplicationFactory<Program> CreateFactory(ILoggerProvider? capture = null) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("ConnectionStrings:Alveara", _fixture.ConnectionString);
            builder.UseSetting("AuthAttemptRateLimit:PermitLimit", "500");
            if (capture is not null)
                builder.ConfigureServices(services => services.AddLogging(logging =>
                {
                    logging.AddProvider(capture);
                    // request logging turned UP (the shipped level is Warning): what a verbose production log or a proxy access log would hold
                    logging.AddFilter("Microsoft.AspNetCore.Hosting", LogLevel.Information);
                    logging.AddFilter("Microsoft.AspNetCore.Routing", LogLevel.Debug);
                    logging.AddFilter("Microsoft.AspNetCore.Mvc", LogLevel.Debug);
                }));
        });

    private static async Task<string> CsrfAsync(HttpClient client) =>
        (await (await client.GetAsync("/api/auth/csrf-token")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;

    private static async Task<(HttpClient Client, string Csrf)> AdminAsync(WebApplicationFactory<Program> factory)
    {
        var admin = factory.CreateClient();
        var name = $"admin-{Guid.NewGuid():N}";
        await TestAccounts.SeedFirstAdminResponseAsync(factory, name, "admin-password");
        await admin.PostAsJsonAsync("/api/auth/login", new LoginRequest(name, "admin-password"));
        return (admin, await CsrfAsync(admin));
    }

    private static HttpRequestMessage Req(HttpMethod method, string url, string csrf, object body, string? key = null)
    {
        var r = new HttpRequestMessage(method, url) { Content = JsonContent.Create(body) };
        r.Headers.Add("X-CSRF-Token", csrf);
        if (key is not null) r.Headers.Add("Idempotency-Key", key);
        return r;
    }

    private static async Task<HttpClient> UserAsync(WebApplicationFactory<Program> factory, HttpClient admin, string csrf, string? role)
    {
        var username = $"user-{Guid.NewGuid():N}";
        var id = (await (await TestAccounts.SeedRegisteredResponseAsync(factory, username, "password")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        if (role is not null) await admin.SendAsync(Req(HttpMethod.Put, $"/api/auth/{id}/role", csrf, new ChangeRoleRequest(role)));
        await admin.SendAsync(Req(HttpMethod.Put, $"/api/auth/{id}/enabled", csrf, new SetEnabledRequest(true)));
        var client = factory.CreateClient();
        await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(username, "password"));
        return client;
    }

    private static RegisterPatientRequest Person(string first, string last, string phone, string dob = "1985-03-09") => new(first, null, last, dob, "Female", phone, null, "1 Main St", null, "Austin", "TX", "78701");

    private static async Task<JsonElement> RegisterAsync(HttpClient desk, RegisterPatientRequest person)
    {
        var r = await desk.SendAsync(Req(HttpMethod.Post, "/api/patients", await CsrfAsync(desk), person, $"k-{Guid.NewGuid():N}"));
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return await r.Content.ReadFromJsonAsync<JsonElement>();
    }

    private static async Task<List<Guid>> IdsAsync(HttpResponseMessage r)
    {
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        return (await r.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().Select(p => p.GetProperty("id").GetGuid()).ToList();
    }

    [Fact]
    public async Task The_body_search_returns_what_the_directory_returns_with_the_same_filters_limit_and_MRN_lookup()
    {
        await using var factory = CreateFactory();
        var (admin, csrf) = await AdminAsync(factory);
        var desk = await UserAsync(factory, admin, csrf, "FrontDesk");
        var active = await RegisterAsync(desk, Person("Ann", Rare, "555-010-0101"));
        var other = await RegisterAsync(desk, Person("Bea", Rare, "555-010-0102", "1972-11-30"));
        var inactiveId = other.GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.OK, (await desk.SendAsync(Req(HttpMethod.Put, $"/api/patients/{inactiveId}/active", await CsrfAsync(desk), new SetPatientActiveRequest(false, other.GetProperty("rowVersion").GetString()!)))).StatusCode);

        async Task<List<Guid>> Directory(string? q, bool inactive, int take)
        {
            await using var db = _fixture.CreateContext();
            return (await new PatientTestSupport(_fixture).Directory(db).SearchAsync(q, inactive, take, default)).Select(p => p.Id).ToList();
        }
        foreach (var (q, inactive, take) in new (string?, bool, int)[] { (Rare, false, 25), (Rare, true, 25), (Rare, true, 1), (Rare.ToLowerInvariant(), true, 25), ("", true, 25), (null, false, 25), (active.GetProperty("mrn").GetInt64().ToString(), false, 25) })
            Assert.Equal(await Directory(q, inactive, take), await IdsAsync(await desk.PostAsJsonAsync("/api/patients/search", new { q, includeInactive = inactive, take })));

        Assert.Equal([active.GetProperty("id").GetGuid()], await IdsAsync(await desk.PostAsJsonAsync("/api/patients/search", new { q = Rare })));   // defaults: active only, 25
        var response = await desk.PostAsJsonAsync("/api/patients/search", new { q = Rare });
        Assert.Contains("no-store", response.Headers.CacheControl?.ToString() ?? "");
        Assert.Equal(await Directory(null, true, 25), await IdsAsync(await desk.GetAsync("/api/patients?includeInactive=true&take=25")));   // the list without a term is unchanged
    }

    [Fact]
    public async Task Only_a_signed_in_holder_of_ViewPatientRecords_may_search_and_the_answer_names_nobody_otherwise()
    {
        await using var factory = CreateFactory();
        var (admin, csrf) = await AdminAsync(factory);
        var desk = await UserAsync(factory, admin, csrf, "FrontDesk");
        await RegisterAsync(desk, Person("Ann", Rare, "555-010-0103"));
        Assert.False(PermissionMatrix.RoleHas(Role.Unassigned, Permission.ViewPatientRecords), "this test needs a role without ViewPatientRecords");

        var anonymous = factory.CreateClient();
        var unassigned = await UserAsync(factory, admin, csrf, null);
        foreach (var (client, want) in new[] { (anonymous, HttpStatusCode.Unauthorized), (unassigned, HttpStatusCode.Forbidden) })
        {
            var r = await client.PostAsJsonAsync("/api/patients/search", new { q = Rare });
            Assert.Equal(want, r.StatusCode);
            Assert.DoesNotContain(Rare, await r.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
        }
        foreach (var role in new[] { "Dentist", "Hygienist", "Assistant", "Billing", "OfficeManager", "FrontDesk" })
            Assert.Single(await IdsAsync(await (await UserAsync(factory, admin, csrf, role)).PostAsJsonAsync("/api/patients/search", new { q = Rare })));
    }

    [Fact]
    public async Task A_term_in_the_address_is_refused_before_anything_is_read_and_only_JSON_bodies_are_accepted()
    {
        await using var factory = CreateFactory();
        var (admin, csrf) = await AdminAsync(factory);
        var desk = await UserAsync(factory, admin, csrf, "FrontDesk");
        await RegisterAsync(desk, Person("Ann", Rare, "555-010-0104"));
        foreach (var url in new[] { $"/api/patients?q={Rare}", $"/api/patients?q={Rare}&includeInactive=true&take=25", "/api/patients?q=" })
        {
            var r = await desk.GetAsync(url);
            Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
            var body = await r.Content.ReadAsStringAsync();
            Assert.Equal("search_term_in_url", JsonDocument.Parse(body).RootElement.GetProperty("error").GetString());
            Assert.DoesNotContain(Rare, body, StringComparison.OrdinalIgnoreCase);
        }
        var form = await desk.PostAsync("/api/patients/search", new FormUrlEncodedContent([new("q", Rare)]));      // a plain cross-site form cannot reach it
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, form.StatusCode);
        var empty = await desk.PostAsync("/api/patients/search", new StringContent("null", Encoding.UTF8, "application/json"));
        Assert.Equal(HttpStatusCode.BadRequest, empty.StatusCode);
    }

    [Fact]
    public async Task The_search_term_never_reaches_the_logs_even_with_request_logging_up_while_the_old_address_form_put_it_there()
    {
        var capture = new CapturingLoggerProvider();
        await using var factory = CreateFactory(capture);
        var (admin, csrf) = await AdminAsync(factory);
        var desk = await UserAsync(factory, admin, csrf, "FrontDesk");
        await RegisterAsync(desk, Person("Ann", Rare, "555-010-0105"));
        capture.Clear();

        Assert.Single(await IdsAsync(await desk.PostAsJsonAsync("/api/patients/search", new { q = Rare })));
        var body = capture.Snapshot();
        Assert.Contains(body, m => m.Contains("/api/patients/search", StringComparison.Ordinal));   // the capture sees the request ...
        Assert.DoesNotContain(body, m => m.Contains(Rare, StringComparison.OrdinalIgnoreCase));     // ... but never the term

        // negative control: the original exposure - the same term in the address is written to the request log at once (and refused)
        capture.Clear();
        Assert.Equal(HttpStatusCode.BadRequest, (await desk.GetAsync($"/api/patients?q={Rare}")).StatusCode);
        Assert.Contains(capture.Snapshot(), m => m.Contains(Rare, StringComparison.OrdinalIgnoreCase));
    }

    private sealed class CapturingLoggerProvider : ILoggerProvider
    {
        private readonly List<string> _messages = [];
        private readonly object _lock = new();
        public ILogger CreateLogger(string categoryName) => new Logger(categoryName, this);
        public void Dispose() { }
        public void Clear() { lock (_lock) _messages.Clear(); }
        public List<string> Snapshot() { lock (_lock) return [.. _messages]; }

        private sealed class Logger(string category, CapturingLoggerProvider owner) : ILogger
        {
            public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
            public bool IsEnabled(LogLevel logLevel) => true;
            public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
            {
                var message = $"[{category}] {formatter(state, exception)}{(exception is null ? "" : $" | {exception}")}";
                lock (owner._lock) owner._messages.Add(message);
            }
        }
    }
}
