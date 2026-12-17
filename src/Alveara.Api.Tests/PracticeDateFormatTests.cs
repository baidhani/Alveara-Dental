using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Controllers;
using Xunit;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 8 step 1 (PD-37; Amendment 01 A1; implementation plan revision 3): the practice's screen date format through the service and the HTTP route.
/// Exactly MDY, YMD or DMY (ordinal); a change is audited as PracticeDateFormatChanged with the old and new codes only; a no-op writes and audits nothing, even
/// with a stale version (an idempotent retry); a change needs the current version; no practice row is 409; the route needs ManagePracticeConfiguration and the
/// CSRF token; and GET /api/auth/permissions carries practiceDateFormat for every signed-in user (MDY without a practice row).
/// </summary>
public class PracticeDateFormatTests : IAsyncLifetime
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

    private async Task<PracticeSettingsView> SaveAsync(string? format, string? rowVersion)
    {
        await using var db = _fixture.CreateContext();
        return await new PracticeConfigurationService(db, _s.VisitDayClock).SaveDateFormatAsync(format, rowVersion, _s.Actor, default);
    }

    private async Task<PracticeSettingsView> ReadAsync()
    {
        await using var db = _fixture.CreateContext();
        return await new PracticeConfigurationService(db, _s.VisitDayClock).GetPracticeAsync(default);
    }

    private async Task<List<(string EventType, string? Details, Guid? By)>> DateFormatAuditsAsync()
    {
        await using var db = _fixture.CreateContext();
        return (await db.AuditLogEntries.Where(e => e.TargetUserAccountId == PracticeSettings.SingletonId && e.EventType == ConfigurationAuditEvents.PracticeDateFormatChanged)
            .OrderBy(e => e.TimestampUtc).Select(e => new { e.EventType, e.Details, e.PerformedByUserAccountId }).ToListAsync())
            .Select(e => (e.EventType, e.Details, e.PerformedByUserAccountId)).ToList();
    }

    // ---------- the service ----------

    [Fact]
    public async Task The_format_reads_as_MDY_by_default_and_each_change_is_saved_and_audited_with_the_old_and_new_codes_only()
    {
        var before = await ReadAsync();
        Assert.Equal("MDY", before.DateFormat);
        Assert.Empty(await DateFormatAuditsAsync());

        var dmy = await SaveAsync("DMY", before.RowVersion);
        Assert.Equal("DMY", dmy.DateFormat);
        var ymd = await SaveAsync("YMD", dmy.RowVersion);
        Assert.Equal("YMD", ymd.DateFormat);
        var mdy = await SaveAsync("MDY", ymd.RowVersion);
        Assert.Equal("MDY", (await ReadAsync()).DateFormat);
        Assert.NotEqual(before.RowVersion, mdy.RowVersion);

        var audits = await DateFormatAuditsAsync();
        Assert.Equal(["Date format changed: MDY -> DMY.", "Date format changed: DMY -> YMD.", "Date format changed: YMD -> MDY."], audits.Select(a => a.Details));
        Assert.All(audits, a => Assert.Equal((Guid?)_s.Actor, a.By));
    }

    [Fact]
    public async Task Saving_the_format_already_set_writes_and_audits_nothing_even_when_its_version_is_stale_so_a_retry_is_safe()
    {
        var before = await ReadAsync();
        var same = await SaveAsync("MDY", before.RowVersion);
        Assert.Equal(before.RowVersion, same.RowVersion);                                       // nothing written

        var changed = await SaveAsync("DMY", before.RowVersion);
        var retry = await SaveAsync("DMY", before.RowVersion);                                  // the same request again, its version now stale
        Assert.Equal((changed.RowVersion, "DMY"), (retry.RowVersion, retry.DateFormat));
        var noVersion = await SaveAsync("DMY", null);                                           // a no-op needs no version
        Assert.Equal(changed.RowVersion, noVersion.RowVersion);
        Assert.Single(await DateFormatAuditsAsync());
    }

    [Theory]
    [InlineData("mdy")]
    [InlineData("Dmy")]
    [InlineData("MDY ")]
    [InlineData(" MDY")]
    [InlineData("MD")]
    [InlineData("MDYX")]
    [InlineData("ISO")]
    [InlineData("")]
    [InlineData(null)]
    public async Task Anything_but_the_three_exact_codes_is_refused_with_date_format_invalid_and_nothing_changes(string? format)
    {
        var before = await ReadAsync();
        var e = await Assert.ThrowsAsync<ConfigurationException>(() => SaveAsync(format, before.RowVersion));
        Assert.Equal(("date_format_invalid", 400), (e.Code, e.StatusCode));
        var after = await ReadAsync();
        Assert.Equal((before.RowVersion, "MDY"), (after.RowVersion, after.DateFormat));
        Assert.Empty(await DateFormatAuditsAsync());
    }

    [Fact]
    public async Task A_change_with_a_stale_or_missing_version_is_refused_and_nothing_changes()
    {
        var before = await ReadAsync();
        var changed = await SaveAsync("YMD", before.RowVersion);
        await Assert.ThrowsAsync<ConcurrencyConflictException>(() => SaveAsync("DMY", before.RowVersion));   // stale
        Assert.Equal("row_version_required", (await Assert.ThrowsAsync<ConfigurationException>(() => SaveAsync("DMY", null))).Code);
        var after = await ReadAsync();
        Assert.Equal((changed.RowVersion, "YMD"), (after.RowVersion, after.DateFormat));
        Assert.Single(await DateFormatAuditsAsync());
    }

    [Fact]
    public async Task Before_the_practice_exists_the_format_cannot_be_saved()
    {
        await using (var db = _fixture.CreateContext()) await db.Database.ExecuteSqlRawAsync("DELETE FROM [PracticeSettings]");
        var e = await Assert.ThrowsAsync<ConfigurationException>(() => SaveAsync("DMY", "AAAAAAAAAAA="));
        Assert.Equal(("practice_not_configured", 409), (e.Code, e.StatusCode));
        Assert.Equal("MDY", (await ReadAsync()).DateFormat);                                   // the view without a row
    }

    // ---------- the route and the identity call ----------

    private WebApplicationFactory<Program> CreateFactory() =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("ConnectionStrings:Alveara", _fixture.ConnectionString);
            builder.UseSetting("AuthAttemptRateLimit:PermitLimit", "100");
        });

    private static HttpRequestMessage Req(HttpMethod method, string url, string? csrf, object? body = null)
    {
        var request = new HttpRequestMessage(method, url);
        if (csrf is not null) request.Headers.Add("X-CSRF-Token", csrf);
        if (body is not null) request.Content = JsonContent.Create(body);
        return request;
    }

    private static async Task<string> CsrfAsync(HttpClient client) =>
        (await (await client.GetAsync("/api/auth/csrf-token")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;

    private static async Task<(HttpClient Client, string Csrf)> AdminAsync(WebApplicationFactory<Program> factory)
    {
        var client = factory.CreateClient();
        var username = $"admin-{Guid.NewGuid():N}";
        await TestAccounts.SeedFirstAdminResponseAsync(factory, username, "admin-password");
        await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(username, "admin-password"));
        return (client, await CsrfAsync(client));
    }

    private static async Task<HttpClient> UserWithRoleAsync(WebApplicationFactory<Program> factory, HttpClient admin, string csrf, string role)
    {
        var username = $"user-{Guid.NewGuid():N}";
        var registered = await (await TestAccounts.SeedRegisteredResponseAsync(factory, username, "password")).Content.ReadFromJsonAsync<JsonElement>();
        var id = registered.GetProperty("id").GetGuid();
        await admin.SendAsync(Req(HttpMethod.Put, $"/api/auth/{id}/role", csrf, new ChangeRoleRequest(role)));
        await admin.SendAsync(Req(HttpMethod.Put, $"/api/auth/{id}/enabled", csrf, new SetEnabledRequest(true)));
        var client = factory.CreateClient();
        var login = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(username, "password"));
        Assert.True(login.IsSuccessStatusCode, $"{role} sign-in: {(int)login.StatusCode}");
        return client;
    }

    private static async Task<string?> IdentityFormatAsync(HttpClient client) =>
        (await (await client.GetAsync("/api/auth/permissions")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("practiceDateFormat").GetString();

    [Fact]
    public async Task The_route_needs_the_permission_and_the_csrf_token_refuses_a_bad_code_and_the_identity_call_carries_the_format_for_every_user()
    {
        await using var factory = CreateFactory();
        var (admin, csrf) = await AdminAsync(factory);
        var frontDesk = await UserWithRoleAsync(factory, admin, csrf, "FrontDesk");
        Assert.Equal("MDY", await IdentityFormatAsync(frontDesk));
        var version = (await (await admin.GetAsync("/api/config/practice")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("rowVersion").GetString();

        var denied = await frontDesk.SendAsync(Req(HttpMethod.Put, "/api/config/practice/date-format", await CsrfAsync(frontDesk), new SaveDateFormatRequest("DMY", version)));
        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);
        Assert.Equal("ManagePracticeConfiguration", (await denied.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("required").GetString());
        Assert.False((await admin.SendAsync(Req(HttpMethod.Put, "/api/config/practice/date-format", null, new SaveDateFormatRequest("DMY", version)))).IsSuccessStatusCode);   // no CSRF token

        var bad = await admin.SendAsync(Req(HttpMethod.Put, "/api/config/practice/date-format", csrf, new SaveDateFormatRequest("dmy", version)));
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        Assert.Equal("date_format_invalid", (await bad.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("error").GetString());
        Assert.Equal("MDY", await IdentityFormatAsync(frontDesk));

        var changed = await admin.SendAsync(Req(HttpMethod.Put, "/api/config/practice/date-format", csrf, new SaveDateFormatRequest("DMY", version)));
        Assert.True(changed.IsSuccessStatusCode, await changed.Content.ReadAsStringAsync());
        Assert.Equal("DMY", (await changed.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("dateFormat").GetString());
        Assert.Equal("DMY", await IdentityFormatAsync(frontDesk));                              // another user's next identity call carries it
        Assert.Equal("DMY", await IdentityFormatAsync(admin));

        var stale = await admin.SendAsync(Req(HttpMethod.Put, "/api/config/practice/date-format", csrf, new SaveDateFormatRequest("YMD", version)));
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        Assert.Equal("DMY", await IdentityFormatAsync(admin));
    }

    [Fact]
    public async Task Without_a_practice_row_the_identity_call_says_MDY()
    {
        await using (var db = _fixture.CreateContext()) await db.Database.ExecuteSqlRawAsync("DELETE FROM [PracticeSettings]");
        await using var factory = CreateFactory();
        var (admin, _) = await AdminAsync(factory);
        Assert.Equal("MDY", await IdentityFormatAsync(admin));
    }
}
