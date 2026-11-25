using System.Globalization;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using ZXing;
using ZXing.Common;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N030-C02 (brief 19.1b): a test-only reader that turns the exact SVG QRCoder 1.9.0's <c>SvgQRCode</c> emits into pixels and decodes them with
/// ZXing.Net's raw-luminance input. No renderer or binding package is involved.
/// The accepted grammar is deliberately narrow: an <c>svg</c> root with a <c>viewBox</c> of "0 0 W H" in modules, one background <c>rect</c> covering it,
/// and one <c>path</c> whose data uses only absolute <c>M x y</c>, relative <c>h n</c>, <c>v n</c> and <c>z</c>. Anything else throws
/// <see cref="UnexpectedSvgContentException"/>, so a future QRCoder change cannot pass silently.
/// </summary>
internal static class QrSvgTestReader
{
    private const int PixelsPerModule = 4;
    private static readonly XNamespace Svg = "http://www.w3.org/2000/svg";
    private static readonly HashSet<string> RootAttributes = ["viewBox", "shape-rendering"];
    private static readonly Regex PathToken = new(@"\G\s*(?:(?<cmd>[MhvzZ])|(?<num>-?\d+(?:\.\d+)?))", RegexOptions.CultureInvariant);

    /// <summary>The module grid the SVG draws: true is dark.</summary>
    public static bool[,] ReadModules(string svg)
    {
        var root = XElement.Parse(svg);
        if (root.Name != Svg + "svg") throw new UnexpectedSvgContentException($"root element {root.Name.LocalName}");
        foreach (var a in root.Attributes())
            if (!a.IsNamespaceDeclaration && !RootAttributes.Contains(a.Name.LocalName)) throw new UnexpectedSvgContentException($"root attribute {a.Name.LocalName}");

        var vb = ((string?)root.Attribute("viewBox") ?? throw new UnexpectedSvgContentException("no viewBox")).Split(' ');
        if (vb.Length != 4 || vb[0] != "0" || vb[1] != "0") throw new UnexpectedSvgContentException("viewBox shape");
        int width = int.Parse(vb[2], CultureInfo.InvariantCulture), height = int.Parse(vb[3], CultureInfo.InvariantCulture);
        if (width != height || width <= 0) throw new UnexpectedSvgContentException("viewBox size");

        var children = root.Elements().ToList();
        if (children.Count != 2 || children[0].Name != Svg + "rect" || children[1].Name != Svg + "path")
            throw new UnexpectedSvgContentException("children are not exactly rect, path");
        var rect = children[0];
        if ((string?)rect.Attribute("x") != "0" || (string?)rect.Attribute("y") != "0" || (string?)rect.Attribute("width") != vb[2]
            || (string?)rect.Attribute("height") != vb[3] || (string?)rect.Attribute("fill") != "#ffffff" || rect.Attributes().Count() != 5)
            throw new UnexpectedSvgContentException("background rect");
        var path = children[1];
        if ((string?)path.Attribute("fill") != "#000000" || path.Attributes().Count() != 2) throw new UnexpectedSvgContentException("path attributes");

        var modules = new bool[height, width];
        var d = (string?)path.Attribute("d") ?? throw new UnexpectedSvgContentException("no path data");
        var tokens = new List<string>();
        var pos = 0;
        while (pos < d.Length)
        {
            var m = PathToken.Match(d, pos);
            if (!m.Success || m.Length == 0)
            {
                if (string.IsNullOrWhiteSpace(d[pos..])) break;
                throw new UnexpectedSvgContentException($"path data at {pos}");
            }
            tokens.Add(m.Groups["cmd"].Success ? m.Groups["cmd"].Value : m.Groups["num"].Value);
            pos += m.Length;
        }

        // Each run is exactly "M x y h n v 1 h -n z": a one-module-high horizontal run of n dark modules starting at (x, y).
        for (var i = 0; i < tokens.Count;)
        {
            Expect(tokens, i, "M"); var x = Int(tokens, i + 1); var y = Int(tokens, i + 2);
            Expect(tokens, i + 3, "h"); var n = Int(tokens, i + 4);
            Expect(tokens, i + 5, "v"); if (Int(tokens, i + 6) != 1) throw new UnexpectedSvgContentException("run height");
            Expect(tokens, i + 7, "h"); if (Int(tokens, i + 8) != -n) throw new UnexpectedSvgContentException("run close");
            if (tokens.Count <= i + 9 || (tokens[i + 9] != "z" && tokens[i + 9] != "Z")) throw new UnexpectedSvgContentException("run end");
            if (n <= 0 || x < 0 || y < 0 || x + n > width || y >= height) throw new UnexpectedSvgContentException("run bounds");
            for (var k = 0; k < n; k++) modules[y, x + k] = true;
            i += 10;
        }
        return modules;
    }

    /// <summary>Paints the module grid and decodes it as a QR code; null when ZXing finds none.</summary>
    public static string? Decode(bool[,] modules)
    {
        int size = modules.GetLength(0), px = size * PixelsPerModule;
        var luminance = new byte[px * px];
        for (var y = 0; y < px; y++)
            for (var x = 0; x < px; x++)
                luminance[y * px + x] = modules[y / PixelsPerModule, x / PixelsPerModule] ? (byte)0 : (byte)255;
        var source = new RGBLuminanceSource(luminance, px, px, RGBLuminanceSource.BitmapFormat.Gray8);
        var reader = new BarcodeReaderGeneric { Options = new DecodingOptions { PossibleFormats = [BarcodeFormat.QR_CODE], TryHarder = true } };
        return reader.Decode(source)?.Text;
    }

    public static string? DecodeSvg(string svg) => Decode(ReadModules(svg));

    private static void Expect(List<string> t, int i, string cmd)
    {
        if (t.Count <= i || t[i] != cmd) throw new UnexpectedSvgContentException($"expected {cmd} at token {i}");
    }

    private static int Int(List<string> t, int i)
    {
        if (t.Count <= i || !int.TryParse(t[i], NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var v))
            throw new UnexpectedSvgContentException($"expected an integer at token {i}");
        return v;
    }
}

internal sealed class UnexpectedSvgContentException(string what) : Exception("Unexpected SVG content: " + what);
