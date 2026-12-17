using System.Globalization;
using System.Text.Json;
using Alveara.Api.Architecture.Pdf;
using Alveara.Api.Architecture.Time;

namespace Alveara.Api.Architecture.Billing;

/// <summary>
/// ALV-N026 S5: what a statement or receipt PDF is made from. The template receives the document's own issued content exactly as the hash check rebuilt it (never current data), plus display values
/// worked out here: practice-local dates for every instant in it, the issue and production times, and - for a document issued before PDFs (template versions 1-3) - the owner's legacy reprint label.
/// Version 4 renders with <c>statement/v4</c> or <c>receipt/v4</c>; versions 1-3 with <c>financial-legacy/v1</c>. ALV-N027 slice 8: version 5 renders with <c>statement/v5</c> or <c>receipt/v5</c>
/// and prints its dates as "14 Jan 2030"; versions 1-4 keep their ISO dates exactly.
/// </summary>
public static class FinancialDocumentPdf
{
    public const string LegacyLabelFormat = "Reprint generated {0} from the verified record. This is not the original browser printout.";

    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase, WriteIndented = false };

    public sealed record Request(string TemplateId, string TemplateVersion, string InputJson, string FileName);

    public static Request For(IssuedDocumentDetail detail, IPracticeClock clock, DateTimeOffset producedAtUtc)
    {
        var d = detail.Document;
        var isStatement = detail.Statement is not null;
        if (isStatement == (detail.Receipt is not null)) throw new InvalidOperationException("A financial document is either a statement or a receipt.");
        var legacy = d.TemplateVersion < 4;
        var style = StyleFor(d.TemplateVersion);                                                                    // the RECORDED version's date text
        string Day(string isoUtc) => LocalDay(DateTimeOffset.Parse(isoUtc, CultureInfo.InvariantCulture), clock, style);

        var dates = new Dictionary<string, string>();
        if (detail.Statement is { } s)
        {
            foreach (var l in s.Lines) dates[$"line{l.Number}"] = Day(l.RecordedAtUtc);
            foreach (var c in s.OpenCharges) dates[$"service{c.Number}"] = Day(c.ServiceDateUtc);
            dates["asOf"] = Day(s.AsOfUtc);
        }
        if (detail.Receipt is { } r)
        {
            dates["received"] = Day(r.ReceivedAtUtc);
            dates["asOf"] = Day(r.AsOfUtc);
        }
        var produced = LocalMinute(producedAtUtc, clock, style);
        var input = new
        {
            kind = isStatement ? "Statement" : "Receipt",
            documentNumber = d.DocumentNumber,
            templateVersion = d.TemplateVersion,
            issued = LocalMinute(d.IssuedAtUtc, clock, style),
            produced,
            legacyLabel = legacy ? string.Format(CultureInfo.InvariantCulture, LegacyLabelFormat, produced) : null,
            replacesNumber = d.ReplacesNumber,
            dates,
            statement = detail.Statement is { } st ? PrintLabels(st) : null,
            receipt = detail.Receipt is { } rc ? PrintLabels(rc) : null,
        };
        var (id, version) = legacy ? ("financial-legacy", "v1") : (isStatement ? "statement" : "receipt", $"v{d.TemplateVersion}");
        return new Request(id, version, JsonSerializer.Serialize(input, Json), $"{(isStatement ? "Statement" : "Receipt")}-{d.DocumentNumber}.pdf");
    }

    /// <summary>
    /// ALV-N032 S4, print only (the stored content keeps the kind code): the frozen templates print a line's kind as stored and an item only when it has a procedure code, so a no-show fee is given its
    /// words here - "No-show fee" for the line, and its item text moved into the code slot. Content without a fee (every document issued before ALV-N032) is passed through unchanged.
    /// </summary>
    internal static StatementContent PrintLabels(StatementContent s) => s with
    {
        Lines = s.Lines.Select(l => l.Kind == BillingKinds.NoShowFee ? l with { Kind = FinancialDocumentBuilder.NoShowFeeItem } : l).ToList(),
        OpenCharges = s.OpenCharges.Select(c => c.ProcedureCode is null && c.ProcedureDescription == FinancialDocumentBuilder.NoShowFeeItem ? c with { ProcedureCode = FinancialDocumentBuilder.NoShowFeeItem, ProcedureDescription = "" } : c).ToList(),
    };

    internal static ReceiptContent PrintLabels(ReceiptContent r) => r with
    {
        Applications = r.Applications.Select(a => a.ProcedureCode is null && a.ProcedureDescription == FinancialDocumentBuilder.NoShowFeeItem ? a with { ProcedureCode = FinancialDocumentBuilder.NoShowFeeItem, ProcedureDescription = "" } : a).ToList(),
    };

    /// <summary>ALV-N027 slice 8: version 5 and later print "14 Jan 2030"; versions 1-4 keep ISO.</summary>
    public static PrintDateStyle StyleFor(int templateVersion) => templateVersion >= 5 ? PrintDateStyle.Print : PrintDateStyle.Iso;

    private static string LocalDay(DateTimeOffset utc, IPracticeClock clock, PrintDateStyle style) => PrintDates.Day(clock.ToPracticeLocal(utc), style);
    private static string LocalMinute(DateTimeOffset utc, IPracticeClock clock, PrintDateStyle style) => PrintDates.Minute(clock.ToPracticeLocal(utc), style);
}
