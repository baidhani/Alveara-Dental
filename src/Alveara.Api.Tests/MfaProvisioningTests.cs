using Alveara.Api.Architecture.Identity;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N030-C02 Stage 1 (brief 19.3, 19.4): the provisioning link (S41), the encoded matrix (S42a), the SVG picture of it (S42b), the inert SVG
/// (S44, picture part) and the dependency boundary in source (S53, the System.Drawing scan of 19.1c). Pure: no database, no server.
/// </summary>
public class MfaProvisioningTests
{
    private const string Secret = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

    // ---------- S41: the link ----------

    [Fact]
    public void S41_the_link_for_a_plain_username_has_the_exact_documented_shape()
    {
        Assert.Equal(
            "otpauth://totp/DentalKeep:mowner?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=DentalKeep&algorithm=SHA1&digits=6&period=30",
            MfaProvisioning.BuildUri("mowner", Secret));
    }

    [Theory]
    [InlineData("dr smith", "dr%20smith")]
    [InlineData("a:b", "a%3Ab")]
    [InlineData("me@clinic", "me%40clinic")]
    [InlineData("a&secret=EVIL", "a%26secret%3DEVIL")]
    [InlineData("a#frag", "a%23frag")]
    [InlineData("a+b", "a%2Bb")]
    [InlineData("zoë", "zo%C3%AB")]
    [InlineData("a/b?c", "a%2Fb%3Fc")]
    public void S41_the_label_is_percent_encoded_so_no_username_changes_the_link_s_meaning(string username, string encoded)
    {
        var link = MfaProvisioning.BuildUri(username, Secret);
        Assert.StartsWith($"otpauth://totp/DentalKeep:{encoded}?secret=", link);

        var uri = new Uri(link);
        Assert.Equal("totp", uri.Host);
        var query = System.Web.HttpUtility.ParseQueryString(uri.Query);
        Assert.Equal(["secret", "issuer", "algorithm", "digits", "period"], query.AllKeys);
        Assert.Equal(Secret, query["secret"]);
        Assert.Equal("DentalKeep", query["issuer"]);
        Assert.Equal("DentalKeep:" + username, Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/')));
    }

    [Fact]
    public void S41_padding_and_case_are_normalised_and_digits_and_period_follow_the_verifier()
    {
        var link = MfaProvisioning.BuildUri("u", "jbswy3dpehpk3pxp====");
        Assert.Contains("secret=JBSWY3DPEHPK3PXP&", link);
        Assert.EndsWith($"&digits={Totp.CodeDigits}&period={Totp.CodeStepSeconds}", link);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void S41_an_empty_username_or_secret_is_refused(string? value)
    {
        Assert.Throws<ArgumentException>(() => MfaProvisioning.BuildUri(value!, Secret));
        Assert.Throws<ArgumentException>(() => MfaProvisioning.BuildUri("u", value!));
        Assert.Throws<ArgumentException>(() => MfaProvisioning.BuildQrSvg(value!));
    }

    // ---------- S42a: URI and matrix (independent of the SVG) ----------

    [Theory]
    [InlineData("mowner")]
    [InlineData("zoë & co:clinic@site")]
    [InlineData("a-very-long-username-of-sixty-four-characters-0123456789abcdefg")]
    public void S42a_QRCoder_s_matrix_for_the_link_decodes_to_exactly_the_link(string username)
    {
        var link = MfaProvisioning.BuildUri(username, Secret);
        Assert.Equal(link, QrSvgTestReader.Decode(MfaProvisioning.BuildMatrixForTests(link)));
    }

    // ---------- S42b: the SVG ----------

    [Theory]
    [InlineData("mowner")]
    [InlineData("zoë & co:clinic@site")]
    public void S42b_the_SVG_is_read_back_to_the_same_matrix_and_decodes_to_exactly_the_link(string username)
    {
        var link = MfaProvisioning.BuildUri(username, Secret);
        var svg = MfaProvisioning.BuildQrSvg(link);

        var fromSvg = QrSvgTestReader.ReadModules(svg);
        var matrix = MfaProvisioning.BuildMatrixForTests(link);
        Assert.Equal(matrix.GetLength(0), fromSvg.GetLength(0));
        for (var y = 0; y < matrix.GetLength(0); y++)
            for (var x = 0; x < matrix.GetLength(1); x++)
                Assert.True(matrix[y, x] == fromSvg[y, x], $"module ({x},{y}) differs");

        Assert.Equal(link, QrSvgTestReader.Decode(fromSvg));
    }

    [Theory]
    [InlineData("<circle r=\"1\"/>")]
    [InlineData("<script>alert(1)</script>")]
    public void S42b_the_reader_fails_loudly_on_an_unexpected_element(string extra)
    {
        var svg = MfaProvisioning.BuildQrSvg(MfaProvisioning.BuildUri("u", Secret)).Replace("</svg>", extra + "</svg>");
        Assert.Throws<UnexpectedSvgContentException>(() => QrSvgTestReader.ReadModules(svg));
    }

    [Fact]
    public void S42b_the_reader_fails_loudly_on_an_unexpected_path_command()
    {
        var svg = MfaProvisioning.BuildQrSvg(MfaProvisioning.BuildUri("u", Secret));
        var curved = svg.Replace("d=\"M", "d=\"C1 1 2 2 3 3M");
        Assert.Throws<UnexpectedSvgContentException>(() => QrSvgTestReader.ReadModules(curved));
    }

    // ---------- S44 (picture part): the SVG is inert ----------

    [Fact]
    public void S44_the_SVG_holds_shapes_only()
    {
        var svg = MfaProvisioning.BuildQrSvg(MfaProvisioning.BuildUri("u", Secret));
        foreach (var banned in new[] { "<script", "href", "xlink:", "url(", "<foreignObject", "<image", "<use", "on" + "load", "javascript:" })
            Assert.DoesNotContain(banned, svg, StringComparison.OrdinalIgnoreCase);
    }

    // ---------- S53 (source part, 19.1c): no System.Drawing in the product ----------

    [Fact]
    public void S53_the_product_source_never_uses_System_Drawing()
    {
        var root = FindRepoDirectory("src", "Alveara.Api");
        var offenders = Directory.EnumerateFiles(root, "*.cs", SearchOption.AllDirectories)
            .Where(f => !f.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}") && !f.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}"))
            .Where(f => File.ReadAllText(f).Contains("System.Drawing", StringComparison.Ordinal))
            .Select(f => Path.GetRelativePath(root, f))
            .ToList();
        Assert.Empty(offenders);
    }

    private static string FindRepoDirectory(params string[] parts)
    {
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
        {
            var candidate = Path.Combine([dir.FullName, .. parts]);
            if (Directory.Exists(candidate)) return candidate;
        }
        throw new DirectoryNotFoundException(string.Join('/', parts));
    }
}
