using System.Net;
using System.Text.Json;
using Alveara.Api.Architecture.Scheduling;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 (N27-S3-12, F-083): GET /api/patients/{id}/appointments. Only this patient's appointments, upcoming soonest first, paged, each with the same fields as
/// the schedule list; a role without ViewSchedule gets 403; an unknown patient 404.
/// </summary>
public class PatientAppointmentsApiTests : IAsyncLifetime
{
    private readonly TestDatabaseFixture _fixture = new();
    private SchedulingTestSupport _s = null!;
    private SchedulingApiHarness _api = null!;
    private Guid _ann, _bo;

    public Task InitializeAsync() => _fixture.InitializeOwnerAsync(async () =>
    {
        _s = new SchedulingTestSupport(_fixture);
        _api = new SchedulingApiHarness(_fixture);
        await _s.ArrangeAsync();
        _ann = await _s.PatientAsync("Ann", "Appleby");
        _bo = await _s.PatientAsync("Bo", "Birch");
    });

    public Task DisposeAsync() { _api.Dispose(); return _fixture.DisposeAsync(); }

    private Task<ScheduleResult> BookAsync(Guid patient, int dayOffset, int hour) =>
        _s.ScheduleAsync(new ScheduleAppointmentRequest(patient, _s.ProviderA, _s.Op1, _s.Short30, SchedulingTestSupport.At(hour, 0, dayOffset), null, null, null));

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage r) => JsonDocument.Parse(await r.Content.ReadAsStringAsync()).RootElement;

    [Fact]
    public async Task Lists_only_this_patients_appointments_soonest_first_paged_with_the_schedule_list_fields()
    {
        var later = (await BookAsync(_ann, 2, 9)).Appointment;
        var sooner = (await BookAsync(_ann, 0, 10)).Appointment;
        var middle = (await BookAsync(_ann, 1, 11)).Appointment;
        await BookAsync(_bo, 0, 14);
        var desk = await _api.SessionAsync("FrontDesk");

        var all = await JsonAsync(await desk.Client.GetAsync($"/api/patients/{_ann}/appointments"));
        Assert.Equal(3, all.GetProperty("total").GetInt32());
        var ids = all.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("id").GetGuid()).ToList();
        Assert.Equal(new[] { sooner.Id, middle.Id, later.Id }, ids);

        // the same fields as the schedule list returns for the same appointment
        var day = SchedulingTestSupport.Monday.ToString("yyyy-MM-dd");
        var fromList = (await JsonAsync(await desk.Client.GetAsync($"/api/appointments?from={day}&to={day}"))).EnumerateArray().Single(a => a.GetProperty("id").GetGuid() == sooner.Id);
        var fromPatient = all.GetProperty("items").EnumerateArray().First();
        Assert.Equal(fromList.EnumerateObject().Select(p => p.Name).OrderBy(n => n), fromPatient.EnumerateObject().Select(p => p.Name).OrderBy(n => n));

        var page2 = await JsonAsync(await desk.Client.GetAsync($"/api/patients/{_ann}/appointments?page=2&pageSize=2"));
        Assert.Equal((2, 2, 3), (page2.GetProperty("page").GetInt32(), page2.GetProperty("pageSize").GetInt32(), page2.GetProperty("total").GetInt32()));
        Assert.Equal(later.Id, page2.GetProperty("items").EnumerateArray().Single().GetProperty("id").GetGuid());
    }

    [Fact]
    public async Task A_role_without_ViewSchedule_is_refused_and_an_unknown_patient_is_not_found()
    {
        var billing = await _api.SessionAsync("Billing");
        var defaults = PolicyTestSupport.Defaults();
        var billingHolds = (await defaults.PermissionsForAsync(Architecture.Identity.Role.Billing, default)).Contains(Architecture.Identity.Permission.ViewSchedule);
        Assert.False(billingHolds, "this test needs a default role without ViewSchedule");
        Assert.Equal(HttpStatusCode.Forbidden, (await billing.Client.GetAsync($"/api/patients/{_ann}/appointments")).StatusCode);

        var desk = await _api.SessionAsync("FrontDesk");
        var missing = await desk.Client.GetAsync($"/api/patients/{Guid.NewGuid()}/appointments");
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
        Assert.Equal("patient_not_found", (await JsonAsync(missing)).GetProperty("error").GetString());
    }
}
