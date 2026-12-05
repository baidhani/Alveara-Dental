using System.Globalization;

namespace Alveara.Api.Architecture.Pdf;

/// <summary>Which date text a printed document version uses (ALV-N027 slice 8 step 4; Amendment 01 A3, S8-D3 and S8-D5).</summary>
public enum PrintDateStyle
{
    /// <summary>The ISO text every document version before slice 8 printed ("2030-01-14", "2030-01-14 09:30"); kept for those versions' reprints.</summary>
    Iso,
    /// <summary>The unambiguous print form of the versions added in slice 8 ("4 Mar 1985", "14 Jan 2030 09:30"; 24-hour time), whatever the practice's screen setting.</summary>
    Print,
}

/// <summary>
/// ALV-N027 slice 8 step 4: the one place a printed document writes a date. Each PDF input builder chooses the style from the document's RECORDED version
/// (old versions keep their ISO text exactly; new versions print "d MMM yyyy"), so a reprint never changes how an issued document's dates read. Invariant
/// culture: English month abbreviations and Latin digits on every machine. The screen date format never reaches print.
/// </summary>
public static class PrintDates
{
    private static readonly CultureInfo Inv = CultureInfo.InvariantCulture;

    /// <summary>A calendar day: "2030-01-14" (Iso) or "14 Jan 2030" (Print; no leading zero on a one-digit day).</summary>
    public static string Day(DateOnly day, PrintDateStyle style) => style == PrintDateStyle.Print ? day.ToString("d MMM yyyy", Inv) : day.ToString("yyyy-MM-dd", Inv);

    /// <summary>The calendar day of a practice-local date-time.</summary>
    public static string Day(DateTime local, PrintDateStyle style) => Day(DateOnly.FromDateTime(local), style);

    /// <summary>A practice-local date and 24-hour minute: "2030-01-14 09:30" (Iso) or "14 Jan 2030 09:30" (Print).</summary>
    public static string Minute(DateTime local, PrintDateStyle style) => $"{Day(local, style)} {local.ToString("HH:mm", Inv)}";

    /// <summary>The calendar day of a practice-local instant (as <c>IPracticeClock.ToPracticeLocal</c> returns it; its offset is not printed).</summary>
    public static string Day(DateTimeOffset local, PrintDateStyle style) => Day(local.DateTime, style);

    /// <summary>The date and 24-hour minute of a practice-local instant.</summary>
    public static string Minute(DateTimeOffset local, PrintDateStyle style) => Minute(local.DateTime, style);
}
