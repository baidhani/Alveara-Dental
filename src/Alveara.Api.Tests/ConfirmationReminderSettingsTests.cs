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
/// ALV-N031 S1 (OD-34; brief rev2 section 2; T-16, T-17 routes): the confirmation reminder settings through the service and both routes. Defaults On / 1 / 1 and paused
/// while the calendar is unconfirmed; N >= 1, M >= 1, N + M &lt;= 10 with field errors; a change is audited with old and new values; switching a kind off keeps its days;
/// a no-op writes nothing even with a stale version; a change needs the current version. Routes: writes need ManagePracticeConfiguration and the CSRF token; FrontDesk
/// may read the calendar but not change or confirm it, nor read or change the reminder settings; a stale confirmation over HTTP is 409 calendar_changed.
/// </summary>
public class ConfirmationReminderSettingsTests : IAsyncLifetime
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

    private async Task<ConfirmationReminderSettingsView> ReadAsync()
    {
        await using var db = _fixture.CreateContext();
        return await new ConfirmationReminderSettingsService(db, _s.VisitDayClock).GetAsync(default);
    }

    private async Task<ConfirmationReminderSettingsView> SaveAsync(bool on, bool individual, int? n, bool summary, int? m, string? rowVersion)
    {
        await using var db = _fixture.CreateContext();
        return await new ConfirmationReminderSettingsService(db, _s.VisitDayClock).SaveAsync(on, individual, n, summary, m, rowVersion, _s.DeskUser, default);
    }

    private async Task<List<string>> AuditsAsync()
    {
        await using var db = _fixture.CreateContext();
        return await db.AuditLogEntries.Where(e => e.EventType == ConfigurationAuditEvents.ConfirmationReminderSettingsChanged).OrderBy(e => e.TimestampUtc).Select(e => e.Details!).ToListAsync();
    }

    [Fact]
    public async Task The_defaults_are_on_one_and_one_and_paused_until_the_calendar_is_confirmed()
    {
        var view = await ReadAsync();
        Assert.Equal((true, true, true, 1, true, 1), (view.Configured, view.Enabled, view.IndividualEnabled, view.IndividualDays, view.SummaryEnabled, view.SummaryDays));
        Assert.Equal((false, true), (view.CalendarConfirmed, view.Paused));
        await using (var db = _fixture.CreateContext()) await new PracticeCalendarService(db, _s.VisitDayClock).ConfirmAsync(1, _s.DeskUser, default);
        Assert.Equal((true, false), ((await ReadAsync()).CalendarConfirmed, (await ReadAsync()).Paused));
    }

    [Theory]
    [InlineData(0, 1, "individualDays")]
    [InlineData(1, 0, "summaryDays")]
    [InlineData(6, 5, "summaryDays")]
    [InlineData(null, 1, "individualDays")]
    public async Task Day_counts_outside_the_rules_are_refused_with_a_field_error_and_change_nothing(int? n, int? m, string field)
    {
        var before = await ReadAsync();
        var e = await Assert.ThrowsAsync<ConfigurationException>(() => SaveAsync(true, true, n, true, m, before.RowVersion));
        Assert.Equal(("confirm_reminder_days_invalid", 400), (e.Code, e.StatusCode));
        Assert.True(e.FieldErrors!.ContainsKey(field));
        Assert.Equal(before, await ReadAsync());
        Assert.Empty(await AuditsAsync());
    }

    [Fact]
    public async Task A_change_is_audited_switching_off_keeps_the_days_the_limit_of_ten_is_allowed_and_a_no_op_with_a_stale_version_writes_nothing()
    {
        var before = await ReadAsync();
        var ten = await SaveAsync(true, true, 3, true, 7, before.RowVersion);
        Assert.Equal((3, 7), (ten.IndividualDays, ten.SummaryDays));
        var off = await SaveAsync(true, false, 3, false, 7, ten.RowVersion);
        Assert.Equal((false, 3, false, 7), (off.IndividualEnabled, off.IndividualDays, off.SummaryEnabled, off.SummaryDays));
        var retry = await SaveAsync(true, false, 3, false, 7, before.RowVersion);                 // the same request again with a stale version
        Assert.Equal(off.RowVersion, retry.RowVersion);

        Assert.Equal([
            "Confirmation reminder settings changed: reminders on, individual on 1 business day(s) before, summary on 1 business day(s) before the reminder -> "
                + "reminders on, individual on 3 business day(s) before, summary on 7 business day(s) before the reminder.",
            "Confirmation reminder settings changed: reminders on, individual on 3 business day(s) before, summary on 7 business day(s) before the reminder -> "
                + "reminders on, individual off 3 business day(s) before, summary off 7 business day(s) before the reminder.",
        ], await AuditsAsync());
        await Assert.ThrowsAsync<ConcurrencyConflictException>(() => SaveAsync(false, false, 3, false, 7, before.RowVersion));
        Assert.True((await ReadAsync()).Enabled);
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

    private static async Task<string?> ErrorAsync(HttpResponseMessage r) => (await r.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("error").GetString();

    [Fact]
    public async Task The_routes_need_the_permission_and_the_csrf_token_FrontDesk_only_reads_the_calendar_and_a_stale_confirmation_is_409()
    {
        await using var factory = CreateFactory();
        var (admin, csrf) = await AdminAsync(factory);
        var frontDesk = await UserWithRoleAsync(factory, admin, csrf, "FrontDesk");
        var assistant = await UserWithRoleAsync(factory, admin, csrf, "Assistant");
        var fdCsrf = await CsrfAsync(frontDesk);

        var read = await frontDesk.GetAsync("/api/config/practice/calendar");
        Assert.Equal(HttpStatusCode.OK, read.StatusCode);
        var reviewed = (await read.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("version").GetInt32();
        Assert.Equal(HttpStatusCode.Forbidden, (await assistant.GetAsync("/api/config/practice/calendar")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await frontDesk.SendAsync(Req(HttpMethod.Post, "/api/config/practice/calendar/confirm", fdCsrf, new CalendarVersionRequest(reviewed)))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await frontDesk.SendAsync(Req(HttpMethod.Post, "/api/config/practice/calendar/closures", fdCsrf, new AddClosureRequest("2031-01-01", null, reviewed)))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await frontDesk.GetAsync("/api/config/practice/confirmation-reminders")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await frontDesk.SendAsync(Req(HttpMethod.Put, "/api/config/practice/confirmation-reminders", fdCsrf,
            new SaveConfirmationRemindersRequest(false, true, 1, true, 1, null)))).StatusCode);
        Assert.False((await admin.SendAsync(Req(HttpMethod.Post, "/api/config/practice/calendar/confirm", null, new CalendarVersionRequest(reviewed)))).IsSuccessStatusCode);   // no CSRF token

        var added = await admin.SendAsync(Req(HttpMethod.Post, "/api/config/practice/calendar/closures", csrf, new AddClosureRequest("2031-01-01", "New Year", reviewed)));
        Assert.Equal(HttpStatusCode.OK, added.StatusCode);
        var stale = await admin.SendAsync(Req(HttpMethod.Post, "/api/config/practice/calendar/confirm", csrf, new CalendarVersionRequest(reviewed)));
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        Assert.Equal("calendar_changed", await ErrorAsync(stale));
        var settings = await (await admin.GetAsync("/api/config/practice/confirmation-reminders")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(settings.GetProperty("paused").GetBoolean());

        var current = (await (await admin.GetAsync("/api/config/practice/calendar")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("version").GetInt32();
        var confirmed = await admin.SendAsync(Req(HttpMethod.Post, "/api/config/practice/calendar/confirm", csrf, new CalendarVersionRequest(current)));
        Assert.Equal(HttpStatusCode.OK, confirmed.StatusCode);
        Assert.True((await confirmed.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("confirmed").GetBoolean());

        var bad = await admin.SendAsync(Req(HttpMethod.Put, "/api/config/practice/confirmation-reminders", csrf,
            new SaveConfirmationRemindersRequest(true, true, 5, true, 6, settings.GetProperty("rowVersion").GetString())));
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        Assert.Equal("confirm_reminder_days_invalid", await ErrorAsync(bad));
        var removed = await admin.SendAsync(Req(HttpMethod.Delete, $"/api/config/practice/calendar/closures/2031-01-01?calendarVersion={current}", csrf));
        Assert.Equal(HttpStatusCode.OK, removed.StatusCode);
        Assert.True((await removed.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("confirmed").GetBoolean());   // edits keep it confirmed
    }
}
