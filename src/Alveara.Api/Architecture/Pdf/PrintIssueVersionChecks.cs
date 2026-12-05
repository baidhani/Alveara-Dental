namespace Alveara.Api.Architecture.Pdf;

/// <summary>
/// ALV-N027 slice 8 step 4a (brief amendment 02 A2): the LIVE MODEL's CHECK expressions for the three issue tables' recorded template version. Each keeps
/// the original predicate verbatim (so every value the old constraint accepted - with the database's case-insensitive collation and trailing-space padding -
/// is still accepted; the tables are append-only, so a legacy value can never be normalised) OR the exact new version (binary comparison, exact byte length).
/// The migration <c>PrintIssueVersions</c> keeps its OWN frozen copies; a test requires these to equal them exactly.
/// </summary>
public static class PrintIssueVersionChecks
{
    public const string PrescriptionName = "CK_PrescriptionIssues_Template";
    public const string TreatmentPlanCopyName = "CK_TreatmentPlanCopyIssues_Template";
    public const string ClinicalRecordCopyName = "CK_ClinicalRecordCopyIssues_Template";

    /// <summary>p2 (as before) or exactly p3.</summary>
    public const string Prescription = "[TemplateVersion] = 'p2' OR ([TemplateVersion] COLLATE Latin1_General_BIN2 = N'p3' AND DATALENGTH([TemplateVersion]) = 4)";

    /// <summary>v2 (as before) or exactly v3.</summary>
    public const string TreatmentPlanCopy = "[TemplateVersion] = 'v2' OR ([TemplateVersion] COLLATE Latin1_General_BIN2 = N'v3' AND DATALENGTH([TemplateVersion]) = 4)";

    /// <summary>v1 (as before) or exactly v2.</summary>
    public const string ClinicalRecordCopy = "[TemplateVersion] = 'v1' OR ([TemplateVersion] COLLATE Latin1_General_BIN2 = N'v2' AND DATALENGTH([TemplateVersion]) = 4)";
}
