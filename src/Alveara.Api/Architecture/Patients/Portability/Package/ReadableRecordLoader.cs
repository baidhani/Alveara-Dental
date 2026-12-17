using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Pdf;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.Patients.Portability.Package;

/// <summary>
/// ALV-018-C01: reads one patient's record from the database and turns it into the text of a <see cref="ReadableRecord"/>: dates formatted, staff and lookup names spelled out (a provider's display name, a procedure's
/// code and description, a document category's name) and every status as the system stores it. This is deliberately a SEPARATE function from the package's data files: the data files are the system's own rows for a
/// machine to read; this is the same record for a person. It is what the package calls for the readable record inside it, and what the stand-alone "readable record" download calls on its own. It reads, never writes,
/// and carries no secret; times are written in the practice's own time zone (see <see cref="PracticeTimeText"/>); a staff member appears by display name only, never by account. Failure modes: an unknown patient is a <see cref="PatientException"/> (404); a failing read is the database's exception to the caller.
/// A merged-away patient is not refused here (the caller decides); the record is read as it stands.
/// </summary>
public sealed partial class ReadableRecordLoader(AlveraDbContext db, IPracticeClock clock)
{
    private static readonly CultureInfo Inv = CultureInfo.InvariantCulture;

    /// <summary>One patient's record. <paramref name="providers"/> is the display names of the providers (<see cref="ProviderNamesAsync"/>); a caller making many records reads them once and passes them in.
    /// <paramref name="style"/> (ALV-N027 slice 8 step 4b): ISO, as before, for the data-export package, the stand-alone readable record and clinical-record copy v1; the print form for copy v2.
    /// <paramref name="access"/> (ALV-N028 preflight G5: U-019 OD-2, U-116 option 2): what the reader may see. Sections they may not see are left out entirely and named in
    /// <see cref="ReadableRecord.LeftOut"/>; documents follow the PD-24 scope (a document in a category it may not read is left out as if absent). Null is the complete record, as the complete export
    /// package and the issued clinical-record copy did before and still do.</summary>
    public async Task<ReadableRecord> LoadAsync(Guid patientId, CancellationToken ct, Dictionary<Guid, string>? providers = null, PrintDateStyle style = PrintDateStyle.Iso,
        ReadableRecordAccess? access = null)
    {
        var patient = await db.Patients.AsNoTracking().SingleOrDefaultAsync(p => p.Id == patientId, ct)
            ?? throw new PatientException("patient_not_found", "That patient was not found.", 404);
        var name = string.Join(" ", new[] { patient.FirstName, patient.MiddleName, patient.LastName }.Where(s => !string.IsNullOrWhiteSpace(s)));

        var summary = new List<ReadableFact>
        {
            new("Name", name),
            new("Patient number (MRN)", patient.Mrn.ToString(Inv)),
            new("Date of birth", PrintDates.Day(patient.DateOfBirth, style)),
            new("Sex", Or(patient.Sex)),
            new("Phone", patient.Phone),
            new("Email", Or(patient.Email)),
            new("Address", string.Join(", ", new[] { patient.AddressLine1, patient.AddressLine2, patient.City, $"{patient.State} {patient.PostalCode}".Trim() }.Where(s => !string.IsNullOrWhiteSpace(s)))),
            new("Country", Demographics.Countries.FirstOrDefault(c => c.Code == patient.Country)?.Name is { } countryName ? $"{countryName} ({patient.Country})" : patient.Country),
            new("Record status", patient.MergedAtUtc is not null ? $"Merged into another record on {Day(patient.MergedAtUtc.Value, style)}" : patient.IsActive ? "Active" : "Inactive"),
            new("Household relationship", Or(patient.HouseholdRelationship)),
            new("Registered", Day(patient.CreatedAtUtc, style)),
        };

        providers ??= await ProviderNamesAsync(ct);
        var sections = new List<ReadableSection>();
        sections.AddRange(await ClinicalSectionsAsync(patientId, style, ct));
        sections.AddRange(await PlanAndWorkSectionsAsync(patientId, providers, style, ct));
        var documents = access is null || access.IsFull ? null : access.Documents;
        sections.AddRange(await AdministrativeSectionsAsync(patientId, providers, style, documents, ct));
        if (access is null || access.IsFull) return new ReadableRecord(patientId, name, summary, sections);

        // U-116: filtered on the server, section by section; nothing of a left-out section reaches the page (no rows, no count, no note)
        var shown = sections.Where(s => access.Shows(s.Key)).ToList();
        var leftOut = sections.Where(s => !access.Shows(s.Key)).Select(s => s.Title).ToList();
        if (documents is { Clinical: false, NonClinical: true }) leftOut.Add("Clinical documents");
        return new ReadableRecord(patientId, name, summary, shown, leftOut);
    }

    public async Task<Dictionary<Guid, string>> ProviderNamesAsync(CancellationToken ct) =>
        await db.ProviderProfiles.AsNoTracking().Select(p => new { p.Id, p.StaffProfile!.DisplayName }).ToDictionaryAsync(p => p.Id, p => p.DisplayName, ct);

    private static string Provider(Dictionary<Guid, string> names, Guid? id) => id is not null && names.TryGetValue(id.Value, out var n) ? n : "";

    private static string Or(string? value) => string.IsNullOrWhiteSpace(value) ? "" : value;

    private string Day(DateTimeOffset t, PrintDateStyle style) => PracticeTimeText.Day(clock, t, style);

    private string Day(DateTimeOffset? t, PrintDateStyle style) => t is null ? "" : Day(t.Value, style);

    private string Moment(DateTimeOffset t, PrintDateStyle style) => PracticeTimeText.Moment(clock, t, style);

    private static string Day(DateOnly? d, PrintDateStyle style) => d is { } day ? PrintDates.Day(day, style) : "";

    private static string Money(decimal amount) => amount.ToString("0.00", Inv);

    /// <summary>The non-empty parts, in order, separated for reading ("Hives; Severe; 10 mg").</summary>
    private static string Parts(params string?[] parts) => string.Join("; ", parts.Where(p => !string.IsNullOrWhiteSpace(p)));

    private static string Tooth(string? tooth, string? surface) => string.IsNullOrWhiteSpace(tooth) ? "" : string.IsNullOrWhiteSpace(surface) ? tooth : $"{tooth} {surface}";

    private static IReadOnlyList<string> Row(params string?[] cells) => cells.Select(c => c ?? "").ToList();
}
