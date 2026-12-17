using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Scheduling;
using Xunit;
using static Alveara.Api.Tests.SchedulingTestSupport;
using Session = Alveara.Api.Tests.SchedulingApiHarness.Session;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N036 (brief rev3 sections 3 and 11) at the HTTP boundary, real API and SQL Server: 201 with both views on the first request and 200 with created false on a replay; the Front Desk (no
/// ReassignAppointmentProvider) is refused 403 replace_not_permitted with exactly one AppointmentReplaceRefused audit row and nothing else; CSRF and Idempotency-Key are required; an invalid
/// start is a 400; /cancel still refuses the system category; /actions offers replace to the office manager only.
/// </summary>
public class AppointmentReplacementApiTests : IAsyncLifetime
{
    private readonly TestDatabaseFixture _fixture = new();
    private SchedulingTestSupport _s = null!;
    private SchedulingApiHarness _api = null!;
    private Guid _ann;

    public Task InitializeAsync() => _fixture.InitializeOwnerAsync(async () =>
    {
        _s = new SchedulingTestSupport(_fixture);
        _api = new SchedulingApiHarness(_fixture);
        await _s.ArrangeAsync();
        _ann = await _s.PatientAsync();
    });
    public Task DisposeAsync() { _api.Dispose(); return _fixture.DisposeAsync(); }

    private async Task<JsonElement> BookAsync(Session by)
    {
        var body = new { patientId = _ann, providerId = _s.ProviderA, operatoryId = _s.Op1, appointmentTypeId = _s.Long60, startLocal = At(9).ToString("yyyy-MM-ddTHH:mm"), durationMinutes = (int?)null };
        var r = await by.SendAsync(HttpMethod.Post, "/api/appointments", body, $"book-{Guid.NewGuid():N}");
        Assert.Equal(HttpStatusCode.Created, r.Status);
        return r.Body;
    }

    private object Body(JsonElement a, string reason = "Exam became a quick check", string? startLocal = null) =>
        new { rowVersion = a.GetProperty("rowVersion").GetString(), appointmentTypeId = _s.Short30, providerId = _s.ProviderA, reason, startLocal };

    private static string Url(JsonElement a) => $"/api/appointments/{a.GetProperty("id").GetString()}/replace";

    private static string Codes(JsonElement list) =>
        string.Join(' ', list.GetProperty("actions").EnumerateArray().Select(x => x.GetProperty("code").GetString()).Order(StringComparer.Ordinal));

    [Fact]
    public async Task The_first_request_is_201_with_both_views_and_a_replay_is_200_with_created_false()
    {
        var manager = await _api.SessionAsync("OfficeManager");
        var a = await BookAsync(manager);
        var first = await manager.SendAsync(HttpMethod.Post, Url(a), Body(a), "replace-api-1");
        Assert.Equal(HttpStatusCode.Created, first.Status);
        Assert.True(first.Body.GetProperty("created").GetBoolean());
        var replacementId = first.Body.GetProperty("replacement").GetProperty("id").GetString();
        Assert.Equal(("Cancelled", "replaced", replacementId), (first.Body.GetProperty("original").GetProperty("status").GetString(),
            first.Body.GetProperty("original").GetProperty("cancelCategory").GetString(), first.Body.GetProperty("original").GetProperty("replacedByAppointmentId").GetString()));
        Assert.Equal(a.GetProperty("id").GetString(), first.Body.GetProperty("replacement").GetProperty("replacesAppointmentId").GetString());

        var again = await manager.SendAsync(HttpMethod.Post, Url(a), Body(a), "replace-api-1");
        Assert.Equal((HttpStatusCode.OK, false, replacementId), (again.Status, again.Body.GetProperty("created").GetBoolean(), again.Body.GetProperty("replacement").GetProperty("id").GetString()));
        var reused = await manager.SendAsync(HttpMethod.Post, Url(a), Body(a, reason: "Another reason"), "replace-api-1");
        Assert.Equal((HttpStatusCode.Conflict, "idempotency_key_reused"), (reused.Status, reused.Body.GetProperty("error").GetString()));
    }

    [Fact]
    public async Task The_front_desk_is_refused_403_with_one_audit_row_and_nothing_else()
    {
        var desk = await _api.SessionAsync("FrontDesk");
        var a = await BookAsync(desk);
        var count = await _s.CountAsync();
        var r = await desk.SendAsync(HttpMethod.Post, Url(a), Body(a), "replace-api-desk");
        Assert.Equal((HttpStatusCode.Forbidden, "replace_not_permitted"), (r.Status, r.Body.GetProperty("error").GetString()));
        Assert.Equal(count, await _s.CountAsync());
        await using var db = _fixture.CreateContext();
        Assert.Equal(1, await db.AuditLogEntries.CountAsync(e => e.EventType == SchedulingAuditEvents.ReplaceRefused));
        Assert.Equal(AppointmentStatuses.Scheduled, (await db.Appointments.AsNoTracking().SingleAsync()).Status);
    }

    [Fact]
    public async Task CSRF_an_idempotency_key_and_a_valid_start_are_required()
    {
        var manager = await _api.SessionAsync("OfficeManager");
        var a = await BookAsync(manager);
        // Antiforgery refuses a missing token with 400 across the API (see AppointmentLifecycleApiTests).
        Assert.Equal(HttpStatusCode.BadRequest, (await manager.SendAsync(HttpMethod.Post, Url(a), Body(a), "replace-api-csrf", csrf: false)).Status);
        var noKey = await manager.SendAsync(HttpMethod.Post, Url(a), Body(a));
        Assert.Equal((HttpStatusCode.BadRequest, "idempotency_key_required"), (noKey.Status, noKey.Body.GetProperty("error").GetString()));
        var badStart = await manager.SendAsync(HttpMethod.Post, Url(a), Body(a, startLocal: "14/01/2030 09:00"), "replace-api-bad");
        Assert.Equal((HttpStatusCode.BadRequest, "invalid_local_time"), (badStart.Status, badStart.Body.GetProperty("error").GetString()));
        Assert.Equal(1, await _s.CountAsync());
    }

    [Fact]
    public async Task Cancel_still_refuses_the_system_category_and_actions_offer_replace_to_the_office_manager_only()
    {
        var manager = await _api.SessionAsync("OfficeManager");
        var desk = await _api.SessionAsync("FrontDesk");
        var a = await BookAsync(manager);
        var cancel = await desk.SendAsync(HttpMethod.Post, $"/api/appointments/{a.GetProperty("id").GetString()}/cancel", new { category = "replaced", rowVersion = a.GetProperty("rowVersion").GetString() });
        Assert.Equal((HttpStatusCode.BadRequest, "invalid_category"), (cancel.Status, cancel.Body.GetProperty("error").GetString()));
        var url = $"/api/appointments/{a.GetProperty("id").GetString()}/actions";
        Assert.Contains("replace", Codes((await manager.SendAsync(HttpMethod.Get, url)).Body).Split(' '));
        Assert.DoesNotContain("replace", Codes((await desk.SendAsync(HttpMethod.Get, url)).Body).Split(' '));
    }
}
