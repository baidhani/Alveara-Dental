using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 (N27-S3-10, brief 5.4): the workspace tab layout preference. A missing row reads as Grouped; PUT sets only the caller's own row (the id comes from the
/// session), is allow-listed (400), needs the CSRF token, is idempotent and last-write-wins; GET /api/auth/permissions carries it. The migration rolls back cleanly.
/// </summary>
public class UserPreferencesApiTests : IAsyncLifetime
{
    private const string Before = "20261128042904_AddTemporaryPasswordExpiry";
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

    private static async Task<string?> LayoutAsync(SchedulingApiHarness.Session who) =>
        (await (await who.Client.GetAsync("/api/auth/permissions")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("workspaceTabLayout").GetString();

    private static Task<HttpResponseMessage> PutAsync(SchedulingApiHarness.Session who, object body, bool csrf = true)
    {
        var request = new HttpRequestMessage(HttpMethod.Put, "/api/auth/preferences/workspace-tab-layout") { Content = JsonContent.Create(body) };
        if (csrf) request.Headers.Add("X-CSRF-Token", who.Csrf);
        return who.Client.SendAsync(request);
    }

    [Fact]
    public async Task Grouped_by_default_then_each_account_sets_only_its_own_layout()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");
        Assert.Equal("Grouped", await LayoutAsync(dentist));

        Assert.Equal(HttpStatusCode.OK, (await PutAsync(dentist, new { layout = "AllTabs", userAccountId = desk.UserId })).StatusCode);   // a body id is ignored
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(dentist, new { layout = "AllTabs" })).StatusCode);                                // idempotent
        Assert.Equal("AllTabs", await LayoutAsync(dentist));
        Assert.Equal("Grouped", await LayoutAsync(desk));
        await using (var db = _fixture.CreateContext())
            Assert.Equal(1, await db.UserPreferences.CountAsync(p => p.UserAccountId == dentist.UserId));

        Assert.Equal(HttpStatusCode.OK, (await PutAsync(dentist, new { layout = "Grouped" })).StatusCode);                                // last write wins
        Assert.Equal("Grouped", await LayoutAsync(dentist));
    }

    [Fact]
    public async Task An_unknown_layout_is_refused_and_the_CSRF_token_is_required()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var bad = await PutAsync(dentist, new { layout = "Columns" });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        Assert.Equal("invalid_layout", (await bad.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("error").GetString());
        Assert.Equal(HttpStatusCode.BadRequest, (await PutAsync(dentist, new { layout = (string?)null })).StatusCode);
        Assert.NotEqual(HttpStatusCode.OK, (await PutAsync(dentist, new { layout = "AllTabs" }, csrf: false)).StatusCode);
        Assert.Equal("Grouped", await LayoutAsync(dentist));
        using var anonymous = _api.Factory.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.PutAsJsonAsync("/api/auth/preferences/workspace-tab-layout", new { layout = "AllTabs" })).StatusCode);
    }

    [Fact]
    public async Task The_migration_rolls_back_and_forward_and_the_database_refuses_a_value_outside_the_list()
    {
        await using (var db = _fixture.CreateContext())
        {
            var any = await db.UserAccounts.AsNoTracking().Select(u => u.Id).FirstAsync();
            var ex = await Assert.ThrowsAnyAsync<Exception>(() => db.Database.ExecuteSqlInterpolatedAsync(
                $"INSERT INTO [UserPreferences] ([UserAccountId], [WorkspaceTabLayout], [UpdatedAtUtc]) VALUES ({any}, N'Columns', SYSDATETIMEOFFSET())"));
            Assert.Contains("CK_UserPreferences_WorkspaceTabLayout", ex.Message);
        }
        async Task<int> TableCountAsync()
        {
            await using var db = _fixture.CreateContext();
            return await db.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS [Value] FROM sys.tables WHERE name = 'UserPreferences'").SingleAsync();
        }
        await using (var db = _fixture.CreateContext()) await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(Before);
        Assert.Equal(0, await TableCountAsync());
        await using (var db = _fixture.CreateContext()) await db.Database.MigrateAsync();
        Assert.Equal(1, await TableCountAsync());
    }
}
