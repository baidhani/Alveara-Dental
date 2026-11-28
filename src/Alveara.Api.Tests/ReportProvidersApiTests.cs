using System.Net;
using System.Text.Json;
using Alveara.Api.Architecture.Identity;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 (N27-S3-08, F-158): GET /api/reports/providers. Every default role that holds any report permission gets 200; a role without one gets 403; each item
/// carries exactly id, displayName and isActive. The expected set per role comes from the default permission matrix, not from a hand-written list.
/// </summary>
public class ReportProvidersApiTests : IAsyncLifetime
{
    private readonly TestDatabaseFixture _fixture = new();
    private SchedulingTestSupport _s = null!;
    private SchedulingApiHarness _api = null!;

    public Task InitializeAsync() => _fixture.InitializeOwnerAsync(async () =>
    {
        _s = new SchedulingTestSupport(_fixture);
        _api = new SchedulingApiHarness(_fixture);
        await _s.ArrangeAsync();
    });

    public Task DisposeAsync() { _api.Dispose(); return _fixture.DisposeAsync(); }

    private static readonly Permission[] ReportPermissions = [Permission.ViewOperationalReports, Permission.ViewClinicalReports, Permission.ViewFinancialReports];

    [Fact]
    public async Task A_holder_of_any_report_permission_reads_the_providers_and_anyone_else_is_refused()
    {
        var defaults = PolicyTestSupport.Defaults();
        var allowed = 0;
        var refused = 0;
        foreach (var role in new[] { "Admin", "Dentist", "Hygienist", "Assistant", "FrontDesk", "Billing", "OfficeManager" })
        {
            var held = await defaults.PermissionsForAsync(Enum.Parse<Role>(role), default);
            var expected = ReportPermissions.Any(held.Contains) ? HttpStatusCode.OK : HttpStatusCode.Forbidden;
            var session = await _api.SessionAsync(role);
            var response = await session.Client.GetAsync("/api/reports/providers");
            Assert.True(expected == response.StatusCode, $"{role}: expected {expected}, got {response.StatusCode}");
            if (expected == HttpStatusCode.OK) allowed++; else refused++;
            if (response.StatusCode != HttpStatusCode.OK) continue;

            var items = JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.EnumerateArray().ToList();
            Assert.NotEmpty(items);
            Assert.All(items, i => Assert.Equal(new[] { "displayName", "id", "isActive" }, i.EnumerateObject().Select(p => p.Name).OrderBy(n => n, StringComparer.Ordinal).ToArray()));
            Assert.Contains("no-store", response.Headers.CacheControl!.ToString());
        }
        Assert.True(allowed > 0 && refused > 0, "the default matrix must give both outcomes, or this test proves nothing");
    }

    [Fact]
    public async Task Signed_out_callers_are_refused()
    {
        using var anonymous = _api.Factory.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync("/api/reports/providers")).StatusCode);
    }
}
