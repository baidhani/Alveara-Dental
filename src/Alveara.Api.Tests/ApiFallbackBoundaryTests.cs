using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.Routing.Constraints;
using Alveara.Api.Architecture.Hosting;
using Alveara.Api.Controllers;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 S3-11 (A4 R03 F6, Addendum 02 Revision 4, approved R04 2026-11-30; U-075): the client page never answers the API space. A host WITH a temporary
/// client build (index.html carrying a marker, and assets/marker.js) and a host WITHOUT one (an empty folder) must give every API-space request the same
/// status - the no-build host is the routing baseline - and never the client page; the exact nonfile rule and the client-page GET/HEAD contract hold.
/// </summary>
[Collection(ParallelismCollections.SerialServer)]
public class ApiFallbackBoundaryTests : IAsyncLifetime
{
    private const string Marker = "alveara-fallback-boundary-marker";
    private const string AssetBody = "/* alveara-boundary-asset */";
    private const string Password = "boundary-password";
    private readonly TestDatabaseFixture _fixture = new();
    private readonly string _root = Path.Combine(Path.GetTempPath(), $"alveara-fallback-boundary-{Guid.NewGuid():N}");
    private string BuildDir => Path.Combine(_root, "with-build");
    private string EmptyDir => Path.Combine(_root, "no-build");
    private string IndexHtml => $"<!doctype html><title>DentalKeep</title><div id=\"root\">{Marker}</div>";

    public async Task InitializeAsync()
    {
        // ALV-N028 U-142: setup after the fixture runs inside the owner wrapper, so a failing setup removes the clone.
        await _fixture.InitializeOwnerAsync(async () =>
        {
            Directory.CreateDirectory(Path.Combine(BuildDir, "assets"));
            Directory.CreateDirectory(EmptyDir);
            await File.WriteAllTextAsync(Path.Combine(BuildDir, "index.html"), IndexHtml);
            await File.WriteAllTextAsync(Path.Combine(BuildDir, "assets", "marker.js"), AssetBody);
        });
    }

    public async Task DisposeAsync()
    {
        await _fixture.DisposeAsync();
        try { if (Directory.Exists(_root)) Directory.Delete(_root, true); } catch (IOException) { /* temp folder */ }
    }

    private WebApplicationFactory<Program> Host(bool withBuild) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
        {
            b.UseSetting("ConnectionStrings:Alveara", _fixture.ConnectionString);
            b.UseSetting("ClientBuildPath", withBuild ? BuildDir : EmptyDir);
            b.UseSetting("StorageRoot", Path.Combine(_root, "blobs"));
            b.UseSetting("DataProtectionKeysPath", Path.Combine(_root, "keys"));
            b.UseSetting("Backup:Root", Path.Combine(_root, "backup"));
        });

    private static async Task<HttpClient> AdminAsync(WebApplicationFactory<Program> host)
    {
        var client = host.CreateClient();
        var username = $"admin-{Guid.NewGuid():N}";
        await TestAccounts.SeedFirstAdminResponseAsync(host, username, Password);
        await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(username, Password));
        return client;
    }

    private static HttpRequestMessage Request(HttpMethod method, string path, params (string Name, string Value)[] headers)
    {
        var request = new HttpRequestMessage(method, path);
        foreach (var (name, value) in headers) request.Headers.Add(name, value);
        return request;
    }

    /// <summary>Sends the same request to both hosts: the statuses must be equal (the no-build host is the baseline) and neither body is the client page.</summary>
    private static async Task<(HttpResponseMessage WithBuild, HttpResponseMessage Baseline)> BothAsync(HttpClient withBuild, HttpClient baseline, Func<HttpRequestMessage> make)
    {
        var a = await withBuild.SendAsync(make());
        var b = await baseline.SendAsync(make());
        var probe = make();
        Assert.True(a.StatusCode == b.StatusCode, $"{probe.Method} {probe.RequestUri}: {(int)a.StatusCode} with a build, {(int)b.StatusCode} without");
        Assert.DoesNotContain(Marker, await a.Content.ReadAsStringAsync());
        Assert.DoesNotContain(Marker, await b.Content.ReadAsStringAsync());
        return (a, b);
    }

    [Fact]
    public async Task Api_space_answers_are_the_same_with_and_without_a_client_build_and_never_the_client_page()
    {
        await using var built = Host(withBuild: true);
        await using var bare = Host(withBuild: false);
        HttpClient withBuild = built.CreateClient(), baseline = bare.CreateClient();

        foreach (var method in new[] { HttpMethod.Get, HttpMethod.Head })                                   // shapes no route owns: 404
            foreach (var path in new[] { "/api/nothing", "/api", "/api/", "/api/no/such/path/at/all/here/x", "/API/no/such/path/at/all/here/x", "/Api/" })
                Assert.Equal(HttpStatusCode.NotFound, (await BothAsync(withBuild, baseline, () => Request(method, path))).Baseline.StatusCode);

        Assert.Equal(HttpStatusCode.MethodNotAllowed, (await BothAsync(withBuild, baseline, () => Request(HttpMethod.Get, "/api/backup/backups"))).Baseline.StatusCode);
        await BothAsync(withBuild, baseline, () => Request(HttpMethod.Head, "/API/nothing/here"));         // the observed route-shape case: the baseline's status, whatever it is

        var health = await BothAsync(withBuild, baseline, () => Request(HttpMethod.Get, "/api/health"));
        Assert.Equal((HttpStatusCode.OK, "{\"status\":\"ok\"}"), (health.WithBuild.StatusCode, await health.WithBuild.Content.ReadAsStringAsync()));
        Assert.Equal(HttpStatusCode.Unauthorized, (await BothAsync(withBuild, baseline, () => Request(HttpMethod.Get, "/api/backup/status"))).Baseline.StatusCode);

        var preflight = await BothAsync(withBuild, baseline, () => Request(HttpMethod.Options, "/api/backup/status", ("Origin", "http://localhost:5173"), ("Access-Control-Request-Method", "GET")));
        foreach (var answer in new[] { preflight.WithBuild, preflight.Baseline })
        {
            Assert.True(answer.IsSuccessStatusCode, $"preflight answered {(int)answer.StatusCode}");
            Assert.Equal("http://localhost:5173", answer.Headers.GetValues("Access-Control-Allow-Origin").Single());
            Assert.Contains("GET", string.Join(",", answer.Headers.GetValues("Access-Control-Allow-Methods")));
        }
    }

    [Fact]
    public async Task The_row_82_non_guid_path_is_a_strict_404_on_both_hosts_and_never_reaches_the_action()
    {
        await using var built = Host(withBuild: true);
        await using var bare = Host(withBuild: false);
        HttpClient withBuild = await AdminAsync(built), baseline = await AdminAsync(bare);
        foreach (var path in new[] { "/api/backup/backups/not-a-guid", "/Api/Backup/Backups/not-a-guid" })
        {
            var (a, b) = await BothAsync(withBuild, baseline, () => Request(HttpMethod.Get, path));
            foreach (var response in new[] { a, b })
            {
                Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
                Assert.Null(response.Headers.CacheControl);                                                  // the action sets no-store; it did not run
                Assert.DoesNotContain("backup_not_found", await response.Content.ReadAsStringAsync());
            }
        }
    }

    [Fact]
    public async Task A_front_desk_caller_is_refused_by_permission_on_both_hosts()
    {
        foreach (var withBuild in new[] { true, false })
        {
            await using var host = Host(withBuild);
            var admin = await AdminAsync(host);
            var csrf = (await (await admin.GetAsync("/api/auth/csrf-token")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;
            var deskName = $"desk-{Guid.NewGuid():N}";
            var id = (await (await TestAccounts.SeedRegisteredResponseAsync(host, deskName, Password)).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
            foreach (var (url, body) in new (string, object)[] { ($"/api/auth/{id}/role", new ChangeRoleRequest("FrontDesk")), ($"/api/auth/{id}/enabled", new SetEnabledRequest(true)) })
            {
                using var put = new HttpRequestMessage(HttpMethod.Put, url) { Content = JsonContent.Create(body) };
                put.Headers.Add("X-CSRF-Token", csrf);
                await admin.SendAsync(put);
            }
            var desk = host.CreateClient();
            await desk.PostAsJsonAsync("/api/auth/login", new LoginRequest(deskName, Password));
            var refused = await desk.GetAsync("/api/backup/status");
            Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
            Assert.DoesNotContain(Marker, await refused.Content.ReadAsStringAsync());
        }
    }

    [Theory]
    [InlineData("/route", false)]
    [InlineData("/folder.name/route", false)]
    [InlineData("/route.", false)]
    [InlineData("/route.name.", true)]
    [InlineData("/.well-known", true)]
    [InlineData("/assets/missing.js", true)]
    [InlineData("/calendar", false)]
    [InlineData("/a/b.c.d", true)]
    [InlineData("/..", false)]
    public void The_file_like_helper_agrees_with_the_framework_nonfile_constraint(string path, bool fileLike)
    {
        var framework = new FileNameRouteConstraint().Match(null, null, "path", new RouteValueDictionary { ["path"] = path.TrimStart('/') }, RouteDirection.IncomingRequest);
        Assert.Equal(framework, ClientShellPaths.IsFileLike(new PathString(path)));
        Assert.Equal(fileLike, ClientShellPaths.IsFileLike(new PathString(path)));
    }

    [Fact]
    public async Task With_a_build_the_nonfile_boundary_and_the_client_page_get_and_head_contract_hold()
    {
        await using var host = Host(withBuild: true);
        var client = host.CreateClient();
        foreach (var path in new[] { "/route", "/folder.name/route", "/route.", "/calendar", $"/admin/backup/restore?backupId={Guid.NewGuid()}" })
        {
            var page = await client.GetAsync(path);
            Assert.Equal(HttpStatusCode.OK, page.StatusCode);
            Assert.Equal("text/html", page.Content.Headers.ContentType?.MediaType);
            Assert.Contains(Marker, await page.Content.ReadAsStringAsync());
        }
        foreach (var path in new[] { "/route.name.", "/.well-known", "/assets/missing.js" })
        {
            var refused = await client.GetAsync(path);
            Assert.True(refused.StatusCode == HttpStatusCode.NotFound, $"{path} answered {(int)refused.StatusCode}");
            Assert.DoesNotContain(Marker, await refused.Content.ReadAsStringAsync());
        }
        var asset = await client.GetAsync("/assets/marker.js");
        Assert.Equal((HttpStatusCode.OK, AssetBody), (asset.StatusCode, await asset.Content.ReadAsStringAsync()));

        var head = await client.SendAsync(new HttpRequestMessage(HttpMethod.Head, "/calendar"));
        Assert.Equal(HttpStatusCode.OK, head.StatusCode);
        Assert.Equal("text/html", head.Content.Headers.ContentType?.MediaType);
        Assert.Equal(new FileInfo(Path.Combine(BuildDir, "index.html")).Length, head.Content.Headers.ContentLength);
        Assert.Empty(await head.Content.ReadAsByteArrayAsync());

        File.Delete(Path.Combine(BuildDir, "index.html"));                                                 // gone after start-up: the ordinary 404, not 500
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/calendar")).StatusCode);
    }

    [Fact]
    public async Task Without_a_build_client_routes_and_missing_assets_are_404()
    {
        await using var host = Host(withBuild: false);
        var client = host.CreateClient();
        foreach (var path in new[] { "/calendar", "/assets/missing.js" })
            Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync(path)).StatusCode);
    }
}
