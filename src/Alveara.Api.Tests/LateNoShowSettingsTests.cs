using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.LateNoShow;
using Alveara.Api.Controllers;
using Xunit;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N032 S1 (OD-35; brief rev2 section 2; owner decision D-1; T-15, T-16 settings part): the late and no-show settings through the service and the routes. After the
/// upgrade automatic no-show and the fee are off and there is no cutoff; turning automatic no-show on records the practice-clock instant and the administrator as the cutoff;
/// turning it off keeps that instant; turning it on again moves the cutoff forward; a fee switched off keeps its amount. Thresholds and the fee are validated with field
/// errors; a change is audited with old and new values; a no-op writes nothing even with a stale version; a change needs the current version. Routes: read and write need
/// ManagePracticeConfiguration, a write also the CSRF token.
/// </summary>
public class LateNoShowSettingsTests : IAsyncLifetime
{
    private readonly TestDatabaseFixture _fixture = new();
    private readonly FrozenPracticeClock _clock = new(new DateTimeOffset(2030, 1, 14, 15, 5, 0, TimeSpan.Zero));
    private SchedulingTestSupport _s = null!;

    public Task InitializeAsync() => _fixture.InitializeOwnerAsync(async () =>
    {
        _s = new SchedulingTestSupport(_fixture);
        await _s.ArrangeAsync();
        await using var db = _fixture.CreateContext();
        await new PracticeConfigurationService(db, _s.VisitDayClock).SavePracticeAsync("Alveara Dental", null, null, null, _s.Actor, default);
    });
    public Task DisposeAsync() => _fixture.DisposeAsync();

    private async Task<LateNoShowSettingsView> ReadAsync()
    {
        await using var db = _fixture.CreateContext();
        return await new LateNoShowSettingsService(db, _clock).GetAsync(default);
    }

    private async Task<LateNoShowSettingsView> SaveAsync(int? late, int? noShow, bool auto, bool fee, decimal? amount, string? rowVersion)
    {
        await using var db = _fixture.CreateContext();
        return await new LateNoShowSettingsService(db, _clock).SaveAsync(late, noShow, auto, fee, amount, rowVersion, _s.DeskUser, default);
    }

    private async Task<List<string>> AuditsAsync()
    {
        await using var db = _fixture.CreateContext();
        return await db.AuditLogEntries.Where(e => e.EventType == ConfigurationAuditEvents.LateNoShowSettingsChanged).OrderBy(e => e.TimestampUtc).Select(e => e.Details!).ToListAsync();
    }

    private async Task<(DateTimeOffset? At, Guid? By)> CutoffAsync()
    {
        await using var db = _fixture.CreateContext();
        var s = await db.PracticeSettings.AsNoTracking().SingleAsync();
        return (s.AutoNoShowEnabledAtUtc, s.AutoNoShowEnabledByUserId);
    }

    [Fact]
    public async Task After_the_upgrade_automatic_no_show_and_the_fee_are_off_with_no_cutoff()
    {
        var view = await ReadAsync();
        Assert.Equal((true, 10, 30, false, (DateTimeOffset?)null, false, (decimal?)null),
            (view.Configured, view.LateMinutes, view.NoShowMinutes, view.AutoNoShowEnabled, view.AutoNoShowEnabledAtUtc, view.FeeEnabled, view.FeeAmount));
        Assert.Equal((null, null), await CutoffAsync());
    }

    [Fact]
    public async Task Enabling_records_the_cutoff_disabling_keeps_it_and_enabling_again_moves_it_forward()
    {
        var first = _clock.Now;
        var on = await SaveAsync(10, 30, true, false, null, (await ReadAsync()).RowVersion);
        Assert.Equal((true, first), (on.AutoNoShowEnabled, on.AutoNoShowEnabledAtUtc));
        Assert.Equal((first, _s.DeskUser), await CutoffAsync());

        _clock.Now = first.AddMinutes(20);
        var thresholds = await SaveAsync(15, 45, true, false, null, on.RowVersion);                 // still on: a threshold change does not move the cutoff
        Assert.Equal(first, thresholds.AutoNoShowEnabledAtUtc);

        _clock.Now = first.AddHours(1);
        var off = await SaveAsync(15, 45, false, false, null, thresholds.RowVersion);
        Assert.Equal((false, first), (off.AutoNoShowEnabled, off.AutoNoShowEnabledAtUtc));        // kept as history

        var second = first.AddHours(3);
        _clock.Now = second;
        var again = await SaveAsync(15, 45, true, false, null, off.RowVersion);
        Assert.Equal((true, second), (again.AutoNoShowEnabled, again.AutoNoShowEnabledAtUtc));
        Assert.True(again.AutoNoShowEnabledAtUtc > first);
        Assert.Equal((second, _s.DeskUser), await CutoffAsync());

        var audits = await AuditsAsync();
        Assert.Equal(4, audits.Count);
        Assert.Equal("Late and no-show settings changed: late after 10 min, no-show after 30 min, automatic no-show off, fee off -> "
            + "late after 10 min, no-show after 30 min, automatic no-show on, fee off. Automatic no-show applies to appointments starting from 2030-01-14 15:05:00 UTC.", audits[0]);
        Assert.EndsWith("Automatic no-show applies to appointments starting from 2030-01-14 18:05:00 UTC.", audits[3]);
        Assert.DoesNotContain("starting from", audits[1] + audits[2]);
    }

    [Fact]
    public async Task The_fee_has_its_own_switch_and_keeps_its_amount_when_switched_off()
    {
        var feeOn = await SaveAsync(10, 30, false, true, 25.00m, (await ReadAsync()).RowVersion);
        Assert.Equal((false, true, 25.00m), (feeOn.AutoNoShowEnabled, feeOn.FeeEnabled, feeOn.FeeAmount));
        Assert.Null(feeOn.AutoNoShowEnabledAtUtc);                                                  // the fee alone never turns automatic no-show on
        var feeOff = await SaveAsync(10, 30, false, false, null, feeOn.RowVersion);
        Assert.Equal((false, 25.00m), (feeOff.FeeEnabled, feeOff.FeeAmount));
    }

    [Theory]
    [InlineData(0, 30, false, null, "lateMinutes")]
    [InlineData(121, 240, false, null, "lateMinutes")]
    [InlineData(null, 30, false, null, "lateMinutes")]
    [InlineData(10, 10, false, null, "noShowMinutes")]
    [InlineData(10, 241, false, null, "noShowMinutes")]
    [InlineData(10, null, false, null, "noShowMinutes")]
    [InlineData(10, 30, true, null, "feeAmount")]
    [InlineData(10, 30, true, "0", "feeAmount")]
    [InlineData(10, 30, false, "-5", "feeAmount")]
    [InlineData(10, 30, true, "1000000.01", "feeAmount")]
    [InlineData(10, 30, true, "12.345", "feeAmount")]
    public async Task Values_outside_the_rules_are_refused_with_a_field_error_and_change_nothing(int? late, int? noShow, bool fee, string? amount, string field)
    {
        var before = await ReadAsync();
        var e = await Assert.ThrowsAsync<ConfigurationException>(() => SaveAsync(late, noShow, true, fee, amount is null ? null : decimal.Parse(amount, System.Globalization.CultureInfo.InvariantCulture), before.RowVersion));
        Assert.Equal(("late_no_show_invalid", 400), (e.Code, e.StatusCode));
        Assert.True(e.FieldErrors!.ContainsKey(field));
        Assert.Equal(before, await ReadAsync());
        Assert.Empty(await AuditsAsync());
        Assert.Equal((null, null), await CutoffAsync());
    }

    [Fact]
    public async Task A_no_op_with_a_stale_version_writes_nothing_and_a_change_needs_the_current_version()
    {
        var before = await ReadAsync();
        var on = await SaveAsync(10, 30, true, false, null, before.RowVersion);
        _clock.Now = _clock.Now.AddHours(1);
        var retry = await SaveAsync(10, 30, true, false, null, before.RowVersion);                 // the same request again with a stale version: no new cutoff
        Assert.Equal((on.RowVersion, on.AutoNoShowEnabledAtUtc), (retry.RowVersion, retry.AutoNoShowEnabledAtUtc));
        await Assert.ThrowsAsync<ConcurrencyConflictException>(() => SaveAsync(10, 30, false, false, null, before.RowVersion));
        Assert.True((await ReadAsync()).AutoNoShowEnabled);
        Assert.Single(await AuditsAsync());
    }

    // ---------- the routes ----------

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

    private const string Url = "/api/config/practice/late-and-no-show";

    [Fact]
    public async Task The_routes_need_the_permission_and_the_csrf_token_and_return_field_errors()
    {
        await using var factory = CreateFactory();
        var (admin, csrf) = await AdminAsync(factory);
        var frontDesk = await UserWithRoleAsync(factory, admin, csrf, "FrontDesk");
        var billing = await UserWithRoleAsync(factory, admin, csrf, "Billing");
        var fdCsrf = await CsrfAsync(frontDesk);

        Assert.Equal(HttpStatusCode.Forbidden, (await frontDesk.GetAsync(Url)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await billing.GetAsync(Url)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await frontDesk.SendAsync(Req(HttpMethod.Put, Url, fdCsrf, new SaveLateNoShowRequest(10, 30, true, false, null, null)))).StatusCode);

        var read = await (await admin.GetAsync(Url)).Content.ReadFromJsonAsync<JsonElement>();
        Assert.False(read.GetProperty("autoNoShowEnabled").GetBoolean());
        Assert.False(read.GetProperty("feeEnabled").GetBoolean());
        var version = read.GetProperty("rowVersion").GetString();

        Assert.False((await admin.SendAsync(Req(HttpMethod.Put, Url, null, new SaveLateNoShowRequest(10, 30, true, false, null, version)))).IsSuccessStatusCode);   // no CSRF token
        Assert.False((await admin.GetAsync(Url).Result.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("autoNoShowEnabled").GetBoolean());

        var bad = await admin.SendAsync(Req(HttpMethod.Put, Url, csrf, new SaveLateNoShowRequest(30, 30, false, false, null, version)));
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        var problem = await bad.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("late_no_show_invalid", problem.GetProperty("error").GetString());
        Assert.True(problem.GetProperty("fieldErrors").TryGetProperty("noShowMinutes", out _));

        var saved = await admin.SendAsync(Req(HttpMethod.Put, Url, csrf, new SaveLateNoShowRequest(10, 30, true, true, 25.00m, version)));
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        var body = await saved.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(body.GetProperty("autoNoShowEnabled").GetBoolean());
        Assert.Equal(JsonValueKind.String, body.GetProperty("autoNoShowEnabledAtUtc").ValueKind);
        Assert.Equal(25.00m, body.GetProperty("feeAmount").GetDecimal());
    }
}
