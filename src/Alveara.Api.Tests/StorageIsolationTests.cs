using System.Net;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Architecture.Storage;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// N002-R02-01: static file serving was added so the API can serve the production shell for LAN
/// clients. This must not accidentally make the blob storage root web-servable too — an ordinary
/// HTTP client must never be able to fetch a stored blob directly; it may only go through the API
/// (which does not yet expose a blob-download endpoint at all, since the document module doesn't
/// exist yet).
/// </summary>
[Collection(ParallelismCollections.SerialServer)]
public class StorageIsolationTests : IClassFixture<TestDatabaseFixture>
{
    private readonly TestDatabaseFixture _fixture;

    public StorageIsolationTests(TestDatabaseFixture fixture)
    {
        _fixture = fixture;
    }

    [Fact]
    public async Task A_stored_blob_is_not_reachable_over_HTTP_even_with_static_file_serving_active()
    {
        var storageRoot = Path.Combine(AlveraTestEnvironment.StorageFolder, $"alveara-storage-isolation-test-{Guid.NewGuid():N}");
        Directory.CreateDirectory(storageRoot);
        // ALV-N027 F6 Addendum 02 (CR-5): a known client build, so the result never depends on whether src/alveara-client/dist exists
        const string clientMarker = "alveara-storage-isolation-client-marker";
        var clientBuild = Path.Combine(Path.GetTempPath(), $"alveara-storage-isolation-client-{Guid.NewGuid():N}");
        Directory.CreateDirectory(clientBuild);
        await File.WriteAllTextAsync(Path.Combine(clientBuild, "index.html"), $"<!doctype html><div id=\"root\">{clientMarker}</div>");

        try
        {
            await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            {
                builder.UseSetting("ConnectionStrings:Alveara", _fixture.ConnectionString);
                builder.UseSetting("StorageRoot", storageRoot);
                builder.UseSetting("ClientBuildPath", clientBuild);
                builder.ConfigureServices(services =>
                {
                    // Ensure the blob storage points at our isolated temp root regardless of
                    // service-registration ordering.
                    services.AddSingleton<IBlobStorage>(new LocalDiskBlobStorage(storageRoot));
                });
            });

            var scopeFactory = factory.Services.GetRequiredService<IServiceScopeFactory>();
            Guid blobId;
            using (var scope = scopeFactory.CreateScope())
            {
                var storage = scope.ServiceProvider.GetRequiredService<IBlobStorage>();
                using var content = new MemoryStream("blob content that must never be web-reachable"u8.ToArray());
                var stored = await storage.StoreAsync(content);
                blobId = stored.Id;
            }

            var client = factory.CreateClient();

            // The blob file on disk is literally named by its Guid — try every plausible naive
            // path an attacker or a misconfiguration might expose it at. The client page
            // (ClientShellMiddleware) is served only for eligible NON-API, NON-FILE paths
            // (ALV-N027 F6 Addendum 02): a guess under /api is 404, the other guesses get the client
            // page. Either way the body must never be the blob's actual bytes.
            const string blobMarker = "blob content that must never be web-reachable";
            string[] guessedPaths =
            [
                $"/{blobId:N}",
                $"/blobs/{blobId:N}",
                $"/App_Data/blobs/{blobId:N}",
                $"/api/blobs/{blobId:N}",
            ];

            foreach (var path in guessedPaths)
            {
                var response = await client.GetAsync(path);
                var body = await response.Content.ReadAsStringAsync();
                Assert.DoesNotContain(blobMarker, body);
                if (path.StartsWith("/api/", StringComparison.Ordinal))
                {
                    Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
                    Assert.DoesNotContain(clientMarker, body);
                }
                else
                {
                    Assert.Equal(HttpStatusCode.OK, response.StatusCode);
                    Assert.Contains(clientMarker, body);
                }
            }
        }
        finally
        {
            if (Directory.Exists(storageRoot)) Directory.Delete(storageRoot, recursive: true);
            if (Directory.Exists(clientBuild)) Directory.Delete(clientBuild, recursive: true);
        }
    }

    [Fact]
    public void The_default_storage_root_and_the_default_client_build_path_are_disjoint_directories()
    {
        // Structural check: even without running the host, the two default paths configured in
        // Program.cs must not be the same directory or nested inside one another, so static file
        // serving (scoped to the client build path) can never accidentally reach the storage root.
        var apiContentRoot = Path.GetDirectoryName(typeof(Program).Assembly.Location)!;
        // Walk up from bin/Debug/net10.0 to the Alveara.Api project directory.
        var projectDir = apiContentRoot;
        for (var i = 0; i < 3 && Directory.Exists(Path.Combine(projectDir, "..")); i++)
        {
            projectDir = Path.GetFullPath(Path.Combine(projectDir, ".."));
        }

        var defaultStorageRoot = Path.GetFullPath(Path.Combine(projectDir, "App_Data", "blobs"));
        // Matches Program.cs's primary default (the publish-output layout): wwwroot under the
        // content root, populated by Alveara.Api.csproj's CopyClientBuildToPublishOutput target.
        var defaultClientBuildPath = Path.GetFullPath(Path.Combine(projectDir, "wwwroot"));

        Assert.NotEqual(defaultStorageRoot, defaultClientBuildPath, StringComparer.OrdinalIgnoreCase);
        Assert.False(
            defaultStorageRoot.StartsWith(defaultClientBuildPath, StringComparison.OrdinalIgnoreCase),
            "The storage root must not be nested inside the web-served client build path.");
        Assert.False(
            defaultClientBuildPath.StartsWith(defaultStorageRoot, StringComparison.OrdinalIgnoreCase),
            "The web-served client build path must not be nested inside the storage root.");
    }
}
