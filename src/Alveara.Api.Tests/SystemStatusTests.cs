using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace Alveara.Api.Tests;

public class SystemStatusTests : IClassFixture<TestDatabaseFixture>
{
    private readonly TestDatabaseFixture _fixture;

    public SystemStatusTests(TestDatabaseFixture fixture)
    {
        _fixture = fixture;
    }

    private WebApplicationFactory<Program> FactoryWithConnectionString(string connectionString) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            // UseSetting applies before the minimal-hosting Program.cs top-level code reads
            // builder.Configuration, unlike ConfigureAppConfiguration, whose ordering relative to
            // top-level statements is not guaranteed for the minimal hosting model.
            builder.UseSetting("ConnectionStrings:Alveara", connectionString);
        });

    [Fact]
    public async Task Reports_database_reachable_true_against_the_real_migrated_test_database()
    {
        await using var factory = FactoryWithConnectionString(_fixture.ConnectionString);
        var client = factory.CreateClient();

        var response = await client.GetFromJsonAsync<SystemStatusResponse>("/api/systemstatus");

        Assert.NotNull(response);
        Assert.True(response.localServerReachable);
        Assert.True(response.database.reachable);
    }

    [Fact]
    public async Task An_unreachable_database_starts_the_server_not_installed_status_refused_health_alive_setup_status_says_so()
    {
        // A syntactically valid but non-existent SQL Server instance — proves the endpoint
        // degrades gracefully (per the "Database unavailable" required failure path) rather than
        // throwing a 500.
        const string unreachableConnectionString =
            "Server=tcp:nonexistent-host-for-test,1433;Database=DoesNotExist;Trusted_Connection=True;" +
            "TrustServerCertificate=True;Connect Timeout=2";

        await using var factory = FactoryWithConnectionString(unreachableConnectionString);
        var client = factory.CreateClient();

        // ALV-N028 G5 (U-118): since ALV-N030 a server that cannot reach its database starts in the NotInstalled mode (StartupModeProbe), and
        // StartupModeMiddleware answers every /api route but the setup status and liveness check with 503 and only { error } - never a 500, never "healthy".
        var status = await client.GetAsync("/api/systemstatus");
        Assert.Equal(HttpStatusCode.ServiceUnavailable, status.StatusCode);
        Assert.Equal("installation_incomplete", (await status.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("error").GetString());
        Assert.DoesNotContain("reachable", await status.Content.ReadAsStringAsync());              // no status body that could read as healthy

        var health = await client.GetAsync("/api/health");                                       // process liveness, no database access (U-043)
        Assert.Equal(HttpStatusCode.OK, health.StatusCode);

        var setup = await client.GetAsync("/api/setup/status");                                  // the screen the client shows: the database is not available
        Assert.Equal(HttpStatusCode.ServiceUnavailable, setup.StatusCode);
        var mode = await setup.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("installation_incomplete", mode.GetProperty("mode").GetString());
        Assert.Single(mode.EnumerateObject());
    }

    private sealed record SystemStatusResponse(bool localServerReachable, DatabaseStatus database, object backgroundRunner);
    private sealed record DatabaseStatus(bool reachable);
}
