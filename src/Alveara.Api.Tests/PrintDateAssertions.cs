using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 8 step 4b: what a printed document's dates must read as, checked on the RENDERED text (PdfPig), never on bytes. A new document version (p3, v3, v2, financial 5) prints every
/// date as "d MMM yyyy" (e.g. "4 Mar 1985", "14 Jan 2030 09:30") and no ISO date at all; an old version prints its ISO dates and no print-form date. The practice's screen date format (MDY, YMD,
/// DMY) must not change a printed date, so each check runs under all three.
/// </summary>
public static class PrintDateAssertions
{
    public static readonly string[] PracticeDateFormats = ["MDY", "YMD", "DMY"];

    /// <summary>An ISO calendar date anywhere in the text ("2030-01-14").</summary>
    public static readonly Regex IsoDate = new(@"\b\d{4}-\d{2}-\d{2}\b", RegexOptions.CultureInvariant);

    /// <summary>A print-form date ("4 Mar 1985", "14 Jan 2030"): a one- or two-digit day without a leading zero, an English month abbreviation and a four-digit year.</summary>
    public static readonly Regex PrintDate = new(@"\b(?:[1-9]|[12]\d|3[01]) (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}\b", RegexOptions.CultureInvariant);

    /// <summary>A print-form date as a regular-expression fragment, for label-anchored field checks ("Date prescribed: 14 Jan 2030").</summary>
    public const string PrintDayPattern = @"(?:[1-9]|[12]\d|3[01]) (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}";

    /// <summary>A print-form date and 24-hour minute ("14 Jan 2030 09:30") as a regular-expression fragment.</summary>
    public const string PrintMinutePattern = PrintDayPattern + @" \d{2}:\d{2}";

    private static readonly System.Globalization.CultureInfo Inv = System.Globalization.CultureInfo.InvariantCulture;

    /// <summary>The expected text of one date field, worked out here independently of the product's writer: the practice-local day of an instant (the host's own practice clock), in either style.</summary>
    public static string Day(Alveara.Api.Architecture.Time.IPracticeClock clock, DateTimeOffset utc, bool print) =>
        clock.ToPracticeLocal(utc).ToString(print ? "d MMM yyyy" : "yyyy-MM-dd", Inv);

    /// <summary>The practice-local day and minute of an instant, in either style.</summary>
    public static string Minute(Alveara.Api.Architecture.Time.IPracticeClock clock, DateTimeOffset utc, bool print) =>
        clock.ToPracticeLocal(utc).ToString(print ? "d MMM yyyy HH:mm" : "yyyy-MM-dd HH:mm", Inv);

    /// <summary>The same for an instant held as the issued content's UTC text.</summary>
    public static string Day(Alveara.Api.Architecture.Time.IPracticeClock clock, string isoUtc, bool print) => Day(clock, DateTimeOffset.Parse(isoUtc, Inv), print);

    /// <summary>
    /// Appendix B for a statement or receipt, field by field: the header's issued and produced times, then every line's recorded date and every open charge's service date (each as its
    /// table row "{number} {date}"), the as-of date and a receipt's received date - all read from the document's own issued content, so a missing or mis-styled field fails by name.
    /// </summary>
    public static void FinancialDates(string text, System.Text.Json.JsonElement detail, Alveara.Api.Architecture.Time.IPracticeClock clock, bool print)
    {
        var issued = DateTimeOffset.Parse(detail.GetProperty("document").GetProperty("issuedAtUtc").GetString()!, Inv);
        Assert.Matches($@"issued {Regex.Escape(Minute(clock, issued, print))} · produced {(print ? PrintMinutePattern : @"\d{4}-\d{2}-\d{2} \d{2}:\d{2}")}", text);
        var fields = 0;
        if (detail.TryGetProperty("statement", out var s) && s.ValueKind == System.Text.Json.JsonValueKind.Object)
        {
            foreach (var l in s.GetProperty("lines").EnumerateArray())
            {
                Assert.Contains($"{l.GetProperty("number").GetInt32()} {Day(clock, l.GetProperty("recordedAtUtc").GetString()!, print)}", text);
                fields++;
            }
            foreach (var c in s.GetProperty("openCharges").EnumerateArray())
            {
                Assert.Contains($"{c.GetProperty("number").GetInt32()} {Day(clock, c.GetProperty("serviceDateUtc").GetString()!, print)}", text);
                fields++;
            }
            Assert.Contains($"As of {Day(clock, s.GetProperty("asOfUtc").GetString()!, print)}", text);
        }
        if (detail.TryGetProperty("receipt", out var r) && r.ValueKind == System.Text.Json.JsonValueKind.Object)
        {
            Assert.Contains($"Received {Day(clock, r.GetProperty("receivedAtUtc").GetString()!, print)}", text);
            Assert.Contains($"As of {Day(clock, r.GetProperty("asOfUtc").GetString()!, print)}", text);
            fields++;
        }
        Assert.True(fields > 0, "the document has dated lines, open charges or a received payment to check");
    }

    /// <summary>A new version: at least <paramref name="atLeast"/> print-form dates, and no ISO date anywhere.</summary>
    public static void PrintFormOnly(string text, int atLeast = 1)
    {
        var iso = IsoDate.Matches(text).Select(m => m.Value).ToList();
        Assert.True(iso.Count == 0, $"ISO date(s) {string.Join(", ", iso)} in a new-version document: {text}");
        Assert.True(PrintDate.Matches(text).Count >= atLeast, $"fewer than {atLeast} print-form dates in a new-version document: {text}");
    }

    /// <summary>An old version: at least <paramref name="atLeast"/> ISO dates, and no print-form date anywhere.</summary>
    public static void IsoOnly(string text, int atLeast = 1)
    {
        var print = PrintDate.Matches(text).Select(m => m.Value).ToList();
        Assert.True(print.Count == 0, $"print-form date(s) {string.Join(", ", print)} in an old-version document: {text}");
        Assert.True(IsoDate.Matches(text).Count >= atLeast, $"fewer than {atLeast} ISO dates in an old-version document: {text}");
    }

    /// <summary>Sets the practice's screen date format (step 1's column) on the test clone, by parameterised SQL; the singleton row is made first if the clone has none (as step 1's migration test does).</summary>
    public static async Task SetPracticeDateFormatAsync(TestDatabaseFixture fixture, string format)
    {
        await using var db = fixture.CreateContext();
        await db.Database.ExecuteSqlRawAsync(
            "IF NOT EXISTS (SELECT 1 FROM [PracticeSettings]) INSERT INTO [PracticeSettings] ([Id], [Name], [UpdatedAtUtc]) VALUES ({0}, N'Alveara Dental', SYSDATETIMEOFFSET())",
            Alveara.Api.Architecture.Configuration.PracticeSettings.SingletonId);
        Assert.Equal(1, await db.Database.ExecuteSqlRawAsync("UPDATE [PracticeSettings] SET [DateFormat] = {0}", format));
        Assert.Equal(format, (await db.Database.SqlQueryRaw<string>("SELECT [DateFormat] AS [Value] FROM [PracticeSettings]").ToListAsync()).Single());
    }
}
