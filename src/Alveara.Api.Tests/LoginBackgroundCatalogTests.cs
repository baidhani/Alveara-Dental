using System.Text.RegularExpressions;
using Alveara.Api.Architecture.LoginPresentation;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N020-C01: the server's bundled catalog and the client's asset map list the same keys in the same order (the first is the deployment default), and every
/// bundled asset file exists, carries no metadata (no JPEG APP1/APP13, no PNG text or eXIf chunk) and stays within its size target.
/// </summary>
public class LoginBackgroundCatalogTests
{
    private static string Root()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "CLAUDE.md"))) dir = dir.Parent;
        return dir?.FullName ?? throw new InvalidOperationException("The repository root (the folder with CLAUDE.md) was not found above the test output.");
    }

    private static string ClientLogin => Path.Combine(Root(), "src", "alveara-client", "src", "pages", "login", "loginBackgrounds.ts");
    private static string Assets => Path.Combine(Root(), "src", "alveara-client", "src", "assets", "login");

    [Fact]
    public void The_client_asset_map_lists_exactly_the_server_catalog_keys_in_order()
    {
        var source = File.ReadAllText(ClientLogin);
        var block = source[source.IndexOf("BUNDLED_BACKGROUNDS", StringComparison.Ordinal)..];
        var clientKeys = Regex.Matches(block, "\\{ key: \"([a-z0-9-]+)\"").Select(m => m.Groups[1].Value).ToList();
        Assert.Equal(LoginBackgroundCatalog.Bundled.Select(b => b.Key), clientKeys);
        Assert.Equal(LoginBackgroundCatalog.DefaultKey, clientKeys[0]);
    }

    [Fact]
    public void Every_bundled_tile_exists_carries_no_metadata_and_is_within_its_size_target()
    {
        foreach (var bundled in LoginBackgroundCatalog.Bundled)
        {
            var path = Path.Combine(Assets, $"tile-{bundled.Key}.jpg");
            Assert.True(File.Exists(path), $"{bundled.Key}: missing asset");
            var bytes = File.ReadAllBytes(path);
            Assert.True(bytes.Length <= 250_000, $"{bundled.Key}: {bytes.Length} bytes is over the 250 KB target");
            var markers = LoginTestImages.JpegHeaderMarkers(bytes);
            Assert.DoesNotContain((byte)0xE1, markers);                                                     // EXIF / XMP
            Assert.DoesNotContain((byte)0xED, markers);                                                     // IPTC
        }
    }

    /// <summary>
    /// U-106 (ALV-N028 Step 0): the logo is the owner-supplied SVG since ALV-N020-C02 (its bytes are hash-pinned by the client test loginLogo.test.ts).
    /// The no-metadata intent of the former PNG chunk check, for SVG: no metadata element, no script, no foreignObject, no event-handler attribute and no
    /// external reference (only same-document "#id" links), within a size ceiling.
    /// </summary>
    [Fact]
    public void The_bundled_logo_carries_no_metadata_chunks() => AssertCleanSvg(File.ReadAllText(Path.Combine(Assets, "dentalkeep-logo.svg")));

    internal static void AssertCleanSvg(string svg)
    {
        Assert.True(svg.Length <= 60_000, $"logo is {svg.Length} characters");
        Assert.Contains("<svg", svg);
        foreach (var element in new[] { "metadata", "script", "foreignObject" })
            Assert.False(Regex.IsMatch(svg, $@"<\s*(\w+:)?{element}\b", RegexOptions.IgnoreCase), $"the logo contains a <{element}> element");
        Assert.False(Regex.IsMatch(svg, @"\son[a-z]+\s*=", RegexOptions.IgnoreCase), "the logo contains an event-handler attribute");
        foreach (Match link in Regex.Matches(svg, @"(?:xlink:)?href\s*=\s*[""']([^""']*)[""']", RegexOptions.IgnoreCase))
            Assert.True(link.Groups[1].Value.StartsWith('#'), $"the logo links outside itself: {link.Groups[1].Value}");
    }
}
