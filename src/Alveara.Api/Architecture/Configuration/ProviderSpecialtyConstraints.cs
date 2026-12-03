namespace Alveara.Api.Architecture.Configuration;

/// <summary>
/// ALV-N027 slice 6 Part B (Addendum 05 rev 4, section 3): the model's copy of the two ProviderProfiles CHECK constraints, built from catalogue v1.
/// W is written as NCHAR(n) built from the numeric code points, never as invisible characters. The migration
/// <c>CodeProviderSpecialties</c> carries its own frozen literal text; a migration test proves the database definition and both copies agree.
/// </summary>
public static class ProviderSpecialtyConstraints
{
    /// <summary>W as the visible SQL construction <c>CONCAT(NCHAR(9), ..., NCHAR(12288))</c>, in the frozen order.</summary>
    public static string WhitespaceSql => "CONCAT(" + string.Join(", ", SpecialtyCatalogueV1.Whitespace.Select(c => $"NCHAR({(int)c})")) + ")";

    /// <summary>Exact code: compared by code point (BIN2), and the byte-length check refuses trailing spaces, which "=" and IN would otherwise ignore.</summary>
    public static string Code => "[SpecialtyCode] COLLATE Latin1_General_BIN2 IN (" + string.Join(", ", SpecialtyCatalogueV1.Entries.Select(e => $"N'{e.Code}'")) + ") AND DATALENGTH([SpecialtyCode]) = DATALENGTH(RTRIM([SpecialtyCode]))";

    public static string Custom =>
        "([SpecialtyCode] = N'CUSTOM' AND [SpecialtyCustomText] IS NOT NULL AND DATALENGTH([SpecialtyCustomText]) >= 2 AND DATALENGTH([SpecialtyCustomText]) = DATALENGTH(TRIM("
        + WhitespaceSql + " FROM [SpecialtyCustomText] COLLATE Latin1_General_BIN2))) OR ([SpecialtyCode] <> N'CUSTOM' AND [SpecialtyCustomText] IS NULL)";
}
