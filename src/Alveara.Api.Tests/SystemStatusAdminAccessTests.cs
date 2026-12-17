using System.Net;
using System.Text.Json;
using Alveara.Api.Architecture.Backup;
using Alveara.Api.Architecture.Identity;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Architecture.Permissions;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 S3-06 (F-022, F-159, O-G1b): a non-administrator cannot read the System Status administrator sections (<c>GET /api/systemstatus/admin</c>, ALV-N026 D-06), for EVERY
/// working role - including Hygienist and Assistant, which BackupAlertApiTests does not cover - and even when a role has been granted extra administrator-flavoured permissions,
/// because the rule is by role. The open health check never carries an administrator section. Real API, real SQL Server, a real session per role.
/// </summary>
public class SystemStatusAdminAccessTests : IAsyncLifetime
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

    private const string AdminSections = "/api/systemstatus/admin";

    [Theory]
    [InlineData("Dentist")] [InlineData("Hygienist")] [InlineData("Assistant")] [InlineData("FrontDesk")] [InlineData("Billing")] [InlineData("OfficeManager")]
    public async Task Every_working_role_other_than_the_administrator_gets_403(string role)
    {
        var session = await _api.SessionAsync(role);
        var response = await session.Client.GetAsync(AdminSections);
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("backup", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("storage", body, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task The_administrator_gets_200_and_an_anonymous_caller_401()
    {
        var admin = await _api.SessionAsync("Admin");
        Assert.Equal(HttpStatusCode.OK, (await admin.Client.GetAsync(AdminSections)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _api.Factory.CreateClient().GetAsync(AdminSections)).StatusCode);
    }

    [Fact]
    public async Task An_office_manager_granted_extra_administrator_flavoured_permissions_is_still_refused()
    {
        var admin = await _api.SessionAsync("Admin");
        var extra = new[] { Permission.ManageBackups, Permission.ManageAccountStatus, Permission.RevokeSessions, Permission.ViewNotificationAuditHistory, Permission.BulkImportData };
        Assert.All(extra, p => Assert.True(PermissionProtection.IsGrantableTo(p, Role.OfficeManager), $"{p} must be grantable for this test to mean anything"));
        Assert.All(extra, p => Assert.False(PermissionMatrix.RoleHas(Role.OfficeManager, p), $"{p} is already an office-manager default"));
        await using (var db = _fixture.CreateContext())
        {
            await using var tx = await db.Database.BeginTransactionAsync();
            await db.Database.ExecuteSqlAsync($"UPDATE [PermissionPolicyState] SET [Version] = [Version] + 1, [UpdatedAtUtc] = SYSDATETIMEOFFSET() WHERE [Id] = 1");
            foreach (var p in extra)
                db.RolePermissionOverrides.Add(new RolePermissionOverride
                {
                    Id = Guid.NewGuid(), Role = nameof(Role.OfficeManager), Permission = p.ToString(), Effect = "Grant", Reason = "controlled setup", ChangedByUserId = admin.UserId, ChangedAtUtc = DateTimeOffset.UtcNow,
                });
            await db.SaveChangesAsync();
            await tx.CommitAsync();
        }

        var manager = await _api.SessionAsync("OfficeManager");
        var held = await manager.Client.GetAsync("/api/auth/permissions");
        var permissions = JsonDocument.Parse(await held.Content.ReadAsStringAsync()).RootElement.GetProperty("permissions").EnumerateArray().Select(p => p.GetString()).ToHashSet();
        Assert.All(extra, p => Assert.Contains(p.ToString(), permissions));   // the grants really took effect
        Assert.Equal(HttpStatusCode.Forbidden, (await manager.Client.GetAsync(AdminSections)).StatusCode);
    }

    [Fact]
    public async Task The_open_health_check_carries_no_administrator_section_for_anyone()
    {
        var bodies = new List<JsonElement>
        {
            JsonDocument.Parse(await (await _api.Factory.CreateClient().GetAsync("/api/systemstatus")).Content.ReadAsStringAsync()).RootElement,
            JsonDocument.Parse(await (await (await _api.SessionAsync("FrontDesk")).Client.GetAsync("/api/systemstatus")).Content.ReadAsStringAsync()).RootElement,
        };
        var allowed = new[] { "appVersion", "localServerReachable", "database", "backgroundRunner", "deployment" };
        foreach (var body in bodies)
            Assert.All(body.EnumerateObject(), p => Assert.Contains(p.Name, allowed));
    }
    // ALV-N028 G5 (U-055): the open check says which deployment setting differs, but the recorded and current values go only to a signed-in administrator
    [Fact]
    public async Task A_deployment_mismatch_names_the_setting_to_everyone_but_its_values_only_to_the_administrator()
    {
        var frontDesk = (await _api.SessionAsync("FrontDesk")).Client;
        var admin = (await _api.SessionAsync("Admin")).Client;
        var anonymous = _api.Factory.CreateClient();
        var status = _api.Factory.Services.GetRequiredService<DeploymentInvariantStatus>();
        var before = status.Snapshot;
        try
        {
            async Task<JsonElement> MismatchFor(HttpClient client)
            {
                status.Set(DeploymentInvariantState.Mismatch, [new DeploymentMismatch("PracticeTimeZone", "Asia/Tokyo", "America/Chicago")]);
                var body = JsonDocument.Parse(await (await client.GetAsync("/api/systemstatus")).Content.ReadAsStringAsync()).RootElement.GetProperty("deployment");
                Assert.Equal("mismatch", body.GetProperty("state").GetString());
                return body.GetProperty("mismatches").EnumerateArray().Single();
            }
            foreach (var caller in new[] { anonymous, frontDesk })
            {
                var m = await MismatchFor(caller);
                Assert.Equal("PracticeTimeZone", m.GetProperty("setting").GetString());
                Assert.Equal(JsonValueKind.Null, m.GetProperty("recorded").ValueKind);
                Assert.Equal(JsonValueKind.Null, m.GetProperty("current").ValueKind);
                Assert.DoesNotContain("Asia/Tokyo", m.GetRawText());
                Assert.DoesNotContain("America/Chicago", m.GetRawText());
            }
            var seen = await MismatchFor(admin);
            Assert.Equal(("Asia/Tokyo", "America/Chicago"), (seen.GetProperty("recorded").GetString(), seen.GetProperty("current").GetString()));
        }
        finally { status.Set(before.State, before.Mismatches); }
    }
}

