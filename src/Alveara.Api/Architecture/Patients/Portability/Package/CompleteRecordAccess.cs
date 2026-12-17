using Alveara.Api.Architecture.Identity;

namespace Alveara.Api.Architecture.Patients.Portability.Package;

/// <summary>
/// ALV-N028 preflight G5 (owner decision OD-10, 2026-12-12): the complete outputs - the one-patient and all-patients data packages and the clinical-record copy - stay complete, so only someone who may see
/// EVERY data domain they carry may make them; anyone else is refused (403 <c>complete_record_access_required</c>), never handed a thinner copy. The permission behind each domain is the one its screens and
/// routes require. Checked before anything is recorded or read, and again just before the file leaves (<see cref="IExportAuthorization.EnsureFullAccessAsync"/>).
/// </summary>
public static class CompleteRecordAccess
{
    /// <summary>Package domain (<see cref="ExportDomainCatalog.Domains"/>) -> the permissions needed to see it. A test keeps every catalog domain listed; an unlisted domain refuses every export (fail closed).</summary>
    public static readonly IReadOnlyDictionary<string, Permission[]> PackageDomains = new Dictionary<string, Permission[]>
    {
        ["registration"] = [Permission.ViewPatientRecords],
        ["appointments"] = [Permission.ViewSchedule],
        ["forms"] = [Permission.ViewSignedForms],
        ["encounters"] = [Permission.ViewClinicalDocumentation],
        ["medical_history"] = [Permission.ViewClinicalDocumentation],
        ["safety_alerts"] = [Permission.ViewClinicalDocumentation],
        ["dental_chart"] = [Permission.ViewClinicalDocumentation],
        ["diagnoses"] = [Permission.ViewClinicalDocumentation],
        ["periodontal"] = [Permission.ViewClinicalDocumentation],
        ["treatment_plans"] = [Permission.ViewClinicalDocumentation],
        ["completed_procedures"] = [Permission.ViewClinicalDocumentation],
        ["billing"] = [Permission.ViewBilling],
        ["prescriptions"] = [Permission.ViewPrescriptions],
        ["documents"] = [Permission.ViewDocuments, Permission.ViewClinicalDocumentation],                 // every PD-24 class
        ["messages"] = [Permission.ViewMessageAuditContent, Permission.ViewNotificationAuditHistory],     // other people's messages and notifications about the patient
        ["follow_ups"] = [Permission.ViewFollowUps],
        ["recall"] = [Permission.ViewFollowUps],
        ["external_cases"] = [Permission.ViewExternalCases],
        ["record_lineage"] = [Permission.MergePatients],                                                  // the merge history screens
    };

    /// <summary>Everything a package needs: its own export permission and every domain's. An unmapped catalog domain makes the set unsatisfiable (fail closed).</summary>
    public static IReadOnlyCollection<Permission> ForPackage(Permission exportPermission)
    {
        if (ExportDomainCatalog.Domains.Any(d => !PackageDomains.ContainsKey(d.Key)))
            throw new InvalidOperationException("An export domain has no permission mapping; no complete package can be made until it has one.");
        return ExportDomainCatalog.Domains.SelectMany(d => PackageDomains[d.Key]).Append(exportPermission).Distinct().ToList();
    }

    /// <summary>The clinical-record copy carries the readable record's every section (<see cref="ReadableRecordAccess.Gates"/>): its export permission, patient records and each section's permission.</summary>
    public static readonly IReadOnlyCollection<Permission> ForRecordCopy =
    [
        Permission.ExportPatientReadableRecord, Permission.ViewPatientRecords, Permission.ViewClinicalDocumentation, Permission.ViewPrescriptions, Permission.ViewSchedule,
        Permission.ViewBilling, Permission.ViewFollowUps, Permission.ViewSignedForms, Permission.ViewExternalCases, Permission.ViewDocuments,
    ];
}
