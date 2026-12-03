namespace Alveara.Api.Architecture.Configuration;

/// <summary>One catalogue-v1 entry. <see cref="RequiresText"/> is true only for CUSTOM; no entry is retired in v1.</summary>
public sealed record SpecialtyEntry(string Code, string Label, bool RequiresText, bool Retired, IReadOnlyList<string> Aliases);

/// <summary>A refusal of a specialty request: the stable code, the request field it belongs to, and the message shown beside that field.</summary>
public sealed record SpecialtyFieldError(string Code, string Field, string Message);

/// <summary>The outcome of resolving a specialty request: either a code (with custom text only for CUSTOM) or one or more field errors.</summary>
public sealed record SpecialtyResolution(string? Code, string? CustomText, IReadOnlyList<SpecialtyFieldError> Errors)
{
    public bool Succeeded => Errors.Count == 0;
    internal static SpecialtyResolution Ok(string code, string? text) => new(code, text, []);
    internal static SpecialtyResolution Fail(params SpecialtyFieldError[] errors) => new(null, null, errors);
}

/// <summary>
/// ALV-N027 slice 6 Part B (N27-S6-01, F-023/F-024): provider specialty catalogue version 1 and its C# rules, as frozen by Addendum 05
/// revision 4 (section 2 and section 4.1). This helper serves every current API path (the coded request, the legacy adapter and the reclassification of
/// custom text). The migration carries its OWN frozen SQL copy of these rules and never calls this class; parity tests prove the two agree.
/// Any change to the table, the aliases or the rules is a new catalogue version through a reviewed brief, never an edit here.
/// </summary>
public static class SpecialtyCatalogueV1
{
    public const string Custom = "CUSTOM";
    public const int CustomMinLength = 2;
    public const int CustomMaxLength = 100;

    public const string FieldCode = "specialtyCode";
    public const string FieldCustomText = "specialtyCustomText";
    public const string FieldLegacy = "specialty";

    /// <summary>W: the frozen, ordered 25 code points used for trimming and collapsing (Addendum 05 section 2). Not derived from any runtime's Unicode tables.</summary>
    public static readonly char[] Whitespace = { '\u0009', '\u000A', '\u000B', '\u000C', '\u000D', '\u0020', '\u0085', '\u00A0', '\u1680', '\u2000', '\u2001', '\u2002', '\u2003', '\u2004', '\u2005', '\u2006', '\u2007', '\u2008', '\u2009', '\u200A', '\u2028', '\u2029', '\u202F', '\u205F', '\u3000' };

    /// <summary>The catalogue in table order. CUSTOM is last.</summary>
    public static readonly IReadOnlyList<SpecialtyEntry> Entries =
    [
        new("GEN", "General Dentistry", false, false, ["General dentist", "General"]),
        new("HYG", "Dental Hygiene", false, false, ["Hygiene", "Hygienist"]),
        new("ANES", "Dental Anesthesiology", false, false, []),
        new("DPH", "Dental Public Health", false, false, []),
        new("ENDO", "Endodontics", false, false, ["Endodontist"]),
        new("OMFP", "Oral and Maxillofacial Pathology", false, false, []),
        new("OMFR", "Oral and Maxillofacial Radiology", false, false, []),
        new("OMFS", "Oral and Maxillofacial Surgery", false, false, ["Oral surgery", "Oral surgeon"]),
        new("OMED", "Oral Medicine", false, false, []),
        new("OFP", "Orofacial Pain", false, false, []),
        new("ORTH", "Orthodontics and Dentofacial Orthopedics", false, false, ["Orthodontics"]),
        new("PED", "Pediatric Dentistry", false, false, ["Pediatric", "Paediatric dentistry", "Pedodontics"]),
        new("PERIO", "Periodontics", false, false, ["Periodontist"]),
        new("PROS", "Prosthodontics", false, false, ["Prosthodontist"]),
        new(Custom, "Other / custom specialty", true, false, []),
    ];

    /// <summary>The entries a request may choose (not retired), in table order.</summary>
    public static IEnumerable<SpecialtyEntry> Selectable => Entries.Where(e => !e.Retired);

    public static SpecialtyEntry? Find(string code) => Entries.FirstOrDefault(e => e.Code == code);

    /// <summary>Step 1 of section 2: removes W characters at both ends. This is the stored form of custom text.</summary>
    public static string Trim(string value) => value.Trim(Whitespace);

    public static bool IsBlank(string value) => Trim(value).Length == 0;

    /// <summary>Step 2 of section 2 (matching only, never stored): trimmed, every W character replaced by a space, each run of spaces collapsed to one.</summary>
    public static string MatchKey(string value)
    {
        var chars = Trim(value).Select(c => Array.IndexOf(Whitespace, c) >= 0 ? ' ' : c);
        var sb = new System.Text.StringBuilder();
        foreach (var c in chars)
        {
            if (c == ' ' && sb.Length > 0 && sb[^1] == ' ') continue;
            sb.Append(c);
        }
        return sb.ToString();
    }

    /// <summary>
    /// Step 3 of section 2: the standard code whose label or alias equals the value's match key, or null. Only a key made entirely of printable
    /// ASCII can match, and then only ASCII letter case is ignored, so the result is accent-sensitive and independent of culture or collation.
    /// CUSTOM is never a match target (it is not a specialty name).
    /// </summary>
    public static string? MatchStandard(string value)
    {
        var key = MatchKey(value);
        if (key.Length == 0 || !key.All(c => c >= ' ' && c <= '~')) return null;
        foreach (var e in Entries)
        {
            if (e.Code == Custom) continue;
            if (string.Equals(key, e.Label, StringComparison.OrdinalIgnoreCase) || e.Aliases.Any(a => string.Equals(key, a, StringComparison.OrdinalIgnoreCase)))
            {
                return e.Code;
            }
        }
        return null;
    }

    /// <summary>The display string: the label, "Custom: text", or "label (retired)".</summary>
    public static string Display(string code, string? customText)
    {
        if (code == Custom) return $"Custom: {customText}";
        var entry = Find(code);
        if (entry is null) return code;
        return entry.Retired ? $"{entry.Label} (retired)" : entry.Label;
    }

    /// <summary>
    /// section 4.1: resolves a provider request's three specialty fields to one code and stored text, or field errors. Each field's own errors are
    /// reported first; a conflict is reported only when both forms are individually valid. When both agree, the coded fields are authoritative.
    /// </summary>
    public static SpecialtyResolution Resolve(string? specialtyCode, string? specialtyCustomText, string? specialty)
    {
        var errors = new List<SpecialtyFieldError>();
        SpecialtyResolution? coded = null, legacy = null;

        var customText = specialtyCustomText is null || IsBlank(specialtyCustomText) ? null : Trim(specialtyCustomText);
        if (specialtyCode is not null)
        {
            coded = ResolveCoded(specialtyCode, customText);
            errors.AddRange(coded.Errors);
        }
        if (specialty is not null)
        {
            legacy = ResolveLegacy(specialty);
            errors.AddRange(legacy.Errors);
        }
        if (errors.Count > 0) return SpecialtyResolution.Fail([.. errors]);
        if (coded is null && legacy is null)
        {
            return SpecialtyResolution.Fail(new SpecialtyFieldError("specialty_required", FieldCode, "Choose the provider's specialty."));
        }
        if (coded is not null && legacy is not null && !Agree(coded, legacy))
        {
            return SpecialtyResolution.Fail(new SpecialtyFieldError("specialty_conflict", FieldLegacy,
                "The specialty was sent twice and the two do not agree. Choose the specialty again."));
        }
        return coded ?? legacy!;
    }

    private static SpecialtyResolution ResolveCoded(string code, string? customText)
    {
        var entry = Selectable.FirstOrDefault(e => e.Code == code);   // exact and case-sensitive: "gen" and " GEN" are invalid
        if (entry is null)
        {
            return SpecialtyResolution.Fail(new SpecialtyFieldError("specialty_code_invalid", FieldCode, "Choose a specialty from the list."));
        }
        if (entry.Code != Custom)
        {
            return customText is null
                ? SpecialtyResolution.Ok(entry.Code, null)
                : SpecialtyResolution.Fail(new SpecialtyFieldError("specialty_custom_not_allowed", FieldCustomText,
                    "Custom text can only be given with \"Other / custom specialty\"."));
        }
        if (customText is null)
        {
            return SpecialtyResolution.Fail(new SpecialtyFieldError("specialty_custom_required", FieldCustomText, "Type the specialty."));
        }
        return CustomOrStandard(customText, FieldCustomText);
    }

    private static SpecialtyResolution ResolveLegacy(string specialty)
    {
        if (IsBlank(specialty))
        {
            return SpecialtyResolution.Fail(new SpecialtyFieldError("specialty_required", FieldLegacy, "Choose the provider's specialty."));
        }
        return CustomOrStandard(Trim(specialty), FieldLegacy);
    }

    /// <summary>Trimmed text that matches a label or alias becomes that code with no text (brief section 6); otherwise CUSTOM, if it is 2-100 characters.</summary>
    private static SpecialtyResolution CustomOrStandard(string trimmed, string field)
    {
        var standard = MatchStandard(trimmed);
        if (standard is not null) return SpecialtyResolution.Ok(standard, null);
        if (trimmed.Length < CustomMinLength || trimmed.Length > CustomMaxLength)
        {
            return SpecialtyResolution.Fail(new SpecialtyFieldError("specialty_custom_length", field,
                $"Type a specialty of {CustomMinLength} to {CustomMaxLength} characters."));
        }
        return SpecialtyResolution.Ok(Custom, trimmed);
    }

    /// <summary>Same code and, for CUSTOM, match keys equal ignoring ASCII letter case only (non-ASCII characters compared exactly).</summary>
    private static bool Agree(SpecialtyResolution coded, SpecialtyResolution legacy) =>
        coded.Code == legacy.Code
        && (coded.Code != Custom || AsciiUpper(MatchKey(coded.CustomText!)) == AsciiUpper(MatchKey(legacy.CustomText!)));

    private static string AsciiUpper(string s) => new(s.Select(c => c is >= 'a' and <= 'z' ? (char)(c - 32) : c).ToArray());
}
