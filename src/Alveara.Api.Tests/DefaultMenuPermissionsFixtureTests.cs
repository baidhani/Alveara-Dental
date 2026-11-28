using System.Text.Json;
using Alveara.Api.Architecture.Identity;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>ALV-N027 S3-06 (F-031): the client's copy of the default menu permissions (src/alveara-client/src/test/defaultMenuPermissions.json) equals the server's default
/// matrix for those permissions, so the client's per-role menu table is tested against the real defaults.</summary>
public class DefaultMenuPermissionsFixtureTests
{
    [Fact]
    public async Task The_client_fixture_matches_the_server_default_matrix()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "alveara-client", "src", "test", "defaultMenuPermissions.json"))) dir = dir.Parent;
        Assert.NotNull(dir);
        var fixture = JsonDocument.Parse(await File.ReadAllTextAsync(Path.Combine(dir!.FullName, "alveara-client", "src", "test", "defaultMenuPermissions.json"))).RootElement;
        var watched = fixture.GetProperty("permissions").EnumerateArray().Select(p => Enum.Parse<Permission>(p.GetString()!)).ToList();
        var defaults = PolicyTestSupport.Defaults();
        foreach (var role in fixture.GetProperty("roles").EnumerateObject())
        {
            var held = await defaults.PermissionsForAsync(Enum.Parse<Role>(role.Name), default);
            var expected = watched.Where(held.Contains).Select(p => p.ToString()).OrderBy(p => p).ToArray();
            var copied = role.Value.EnumerateArray().Select(p => p.GetString()!).OrderBy(p => p).ToArray();
            Assert.True(expected.SequenceEqual(copied), $"{role.Name}: server [{string.Join(", ", expected)}], fixture [{string.Join(", ", copied)}]");
        }
    }
}
