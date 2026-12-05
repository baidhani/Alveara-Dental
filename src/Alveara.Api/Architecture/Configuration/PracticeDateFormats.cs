namespace Alveara.Api.Architecture.Configuration;

/// <summary>
/// ALV-N027 slice 8 (PD-37; brief section 8 as amended by Amendment 01): the practice's screen date format. Exactly three codes, compared ordinally
/// (upper case, no trimming): MDY (MM/DD/YYYY, the default), YMD (YYYY-MM-DD) and DMY (DD/MM/YYYY). Print never follows it (S8-D5).
/// </summary>
public static class PracticeDateFormats
{
    public const string Mdy = "MDY";
    public const string Ymd = "YMD";
    public const string Dmy = "DMY";
    public static readonly IReadOnlyList<string> All = [Mdy, Ymd, Dmy];

    /// <summary>The constraint's name, shared by the model and every migration that touches it.</summary>
    public const string CheckName = "CK_PracticeSettings_DateFormat";

    /// <summary>The live model's CHECK expression (R01 finding 3). Case-sensitive on any database collation (binary comparison), and exactly three
    /// characters (SQL Server ignores trailing spaces in comparisons, so the byte length is checked too). The migration that installs it keeps its OWN
    /// frozen copy (PracticeDateFormat.CheckSql); a test requires the two to be equal exactly, and pins the installed definition separately.</summary>
    public const string CheckSql = "[DateFormat] COLLATE Latin1_General_BIN2 IN (N'MDY', N'YMD', N'DMY') AND DATALENGTH([DateFormat]) = 6";

    public static bool IsValid(string? code) => code is not null && All.Contains(code, StringComparer.Ordinal);

    /// <summary>What a reader shows for a stored value: the value itself when valid, otherwise MDY (a missing row or an unknown value).</summary>
    public static string OrDefault(string? code) => IsValid(code) ? code! : Mdy;
}
