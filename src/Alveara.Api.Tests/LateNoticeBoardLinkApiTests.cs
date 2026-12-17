using System.Net;
using Microsoft.EntityFrameworkCore;
using Xunit;
using Alveara.Api.Architecture.LateNoShow;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Data;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N032 R02 (review R01, AC-4, brief 5.1): GET /api/notifications/{id}/board-link is permission-checked (ViewSchedule) and answers only for the caller's own late
/// notice, with the Visit board path for the practice day of the notice's stored start - and nothing about the patient.
/// </summary>
public class LateNoticeBoardLinkApiTests : IAsyncLifetime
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

    private async Task<(Guid Id, DateTimeOffset Start)> LateNoticeAsync(Guid recipient, int hour)
    {
        var a = (await _s.ScheduleAsync(_s.Request(_ann, SchedulingTestSupport.At(hour), _s.ProviderA, _s.Op1))).Appointment;
        await using var db = _fixture.CreateContext();
        var n = new Notification
        {
            Id = Guid.NewGuid(), RecipientUserId = recipient, Kind = NotificationKinds.AppointmentLate, Priority = NotificationPriorities.Important,
            SourceKey = LateArrival.NoticeKey(a.Id, a.StartUtc, recipient), RelatedAppointmentId = a.Id, RelatedAppointmentStartUtc = a.StartUtc, CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.Notifications.Add(n);
        await db.SaveChangesAsync();
        return (n.Id, a.StartUtc);
    }

    [Fact]
    public async Task The_owner_with_ViewSchedule_gets_the_board_day_others_get_404_and_Billing_gets_403()
    {
        var desk = await _api.SessionAsync("FrontDesk");
        var (id, start) = await LateNoticeAsync(desk.UserId, 9);
        var day = DateOnly.FromDateTime(SchedulingTestSupport.Clock.ToPracticeLocal(start).DateTime).ToString("yyyy-MM-dd");

        var ok = await desk.SendAsync(HttpMethod.Get, $"/api/notifications/{id}/board-link");
        Assert.Equal(HttpStatusCode.OK, ok.Status);
        Assert.Equal(($"/flow?date={day}", day), (ok.Body.GetProperty("path").GetString(), ok.Body.GetProperty("date").GetString()));
        Assert.Equal(new[] { "date", "path" }, ok.Body.EnumerateObject().Select(p => p.Name).Order());      // no patient detail in the answer
        Assert.Equal(HttpStatusCode.NotFound, (await desk.SendAsync(HttpMethod.Get, $"/api/notifications/{Guid.NewGuid()}/board-link")).Status);

        var dentist = await _api.SessionAsync("Dentist");                                                  // has ViewSchedule, but not the owner
        Assert.Equal(HttpStatusCode.NotFound, (await dentist.SendAsync(HttpMethod.Get, $"/api/notifications/{id}/board-link")).Status);

        var billing = await _api.SessionAsync("Billing");                                                  // no ViewSchedule: refused even for its own notice
        var (own, _) = await LateNoticeAsync(billing.UserId, 10);
        Assert.Equal(HttpStatusCode.Forbidden, (await billing.SendAsync(HttpMethod.Get, $"/api/notifications/{own}/board-link")).Status);
    }
}
