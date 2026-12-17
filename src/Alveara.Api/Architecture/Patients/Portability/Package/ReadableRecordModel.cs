namespace Alveara.Api.Architecture.Patients.Portability.Package;

/// <summary>One part of the readable record: a title, the column headings and the rows, already turned into plain text a person reads (dates formatted, names looked up, codes spelled out). A section with no rows is shown as "None recorded".</summary>
public sealed record ReadableSection(string Key, string Title, IReadOnlyList<string> Headers, IReadOnlyList<IReadOnlyList<string>> Rows, string? Note = null);

/// <summary>A label and its value in the summary at the top of the record.</summary>
public sealed record ReadableFact(string Label, string Value);

/// <summary>
/// ALV-018-C01: one patient's whole record as a person reads it: who the patient is, then the sections of <see cref="ReadableRecordLoader"/>. It holds only text, so how it is shown (HTML today) is decided in one place
/// (<see cref="ReadableRecordHtml"/>) and the loader can be tested without any markup.
/// </summary>
/// <remarks>ALV-N028 preflight G5 (U-116): <see cref="LeftOut"/> names the parts left out because the reader may not see them (empty for a complete record); a record with any is permission-filtered.</remarks>
public sealed record ReadableRecord(Guid PatientId, string PatientName, IReadOnlyList<ReadableFact> Summary, IReadOnlyList<ReadableSection> Sections, IReadOnlyList<string>? LeftOut = null)
{
    public bool IsFiltered => LeftOut is { Count: > 0 };
}

/// <summary>What the page says about itself: when it was made (already written in the practice's time zone, which is named) and by which export, whether it sits inside a package, and, inside one, whether that package carries the document files (false for a manifest-only export). These words are what stop a readable record from looking more complete than it is.</summary>
public sealed record ReadableRecordContext(Guid ExportId, string GeneratedAt, string TimeZoneId, bool InsidePackage, bool DocumentFilesIncluded = true);
