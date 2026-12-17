using Alveara.Api.Architecture.Documents;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Permissions;

namespace Alveara.Api.Architecture.Patients.Portability.Package;

/// <summary>
/// ALV-N028 preflight G5 (U-116, owner decision 2026-12-12, option 2): what the person making a stand-alone readable record may see, section by section, from the SAME effective permissions the
/// record's own screens and routes require. A section the reader may not see is left out entirely (no rows, no count, no name of anything in it), and the page says it is permission-filtered.
/// The complete export package and the issued clinical-record copy use <see cref="Full"/> (their behaviour is unchanged; see the U-116 evidence for the review of their permissions).
/// </summary>
public sealed record ReadableRecordAccess(bool Clinical, bool Prescriptions, bool Schedule, bool Billing, bool FollowUps, bool SignedForms, bool ExternalCases, DocumentReadScope Documents)
{
    public static readonly ReadableRecordAccess Full = new(true, true, true, true, true, true, true, DocumentReadScope.Everything);

    /// <summary>
    /// Section key -> whether this reader may see it. The permission behind each is the one its screens require: clinical record routes ViewClinicalDocumentation, prescriptions ViewPrescriptions,
    /// appointments ViewSchedule, billing ViewBilling, follow-ups and a patient's recall ViewFollowUps, forms ViewSignedForms, referral and lab cases ViewExternalCases, documents the PD-24 scope.
    /// A key not listed here is NOT shown in a filtered record (fail closed); a test keeps every key the loader makes listed.
    /// </summary>
    public static readonly IReadOnlyDictionary<string, Func<ReadableRecordAccess, bool>> Gates = new Dictionary<string, Func<ReadableRecordAccess, bool>>
    {
        ["medical_history"] = a => a.Clinical, ["safety_alerts"] = a => a.Clinical, ["clearances"] = a => a.Clinical, ["dental_chart"] = a => a.Clinical,
        ["diagnoses"] = a => a.Clinical, ["treatment_plans"] = a => a.Clinical, ["completed_procedures"] = a => a.Clinical, ["visits"] = a => a.Clinical,
        ["periodontal"] = a => a.Clinical, ["prescriptions"] = a => a.Prescriptions, ["appointments"] = a => a.Schedule, ["billing"] = a => a.Billing,
        ["documents"] = a => a.Documents.NonClinical || a.Documents.Clinical, ["forms"] = a => a.SignedForms, ["follow_ups"] = a => a.FollowUps,
        ["recall"] = a => a.FollowUps, ["referrals_and_labs"] = a => a.ExternalCases,
    };

    public bool IsFull => this == Full || (Clinical && Prescriptions && Schedule && Billing && FollowUps && SignedForms && ExternalCases && Documents.Clinical && Documents.NonClinical);

    public bool Shows(string sectionKey) => IsFull || (Gates.TryGetValue(sectionKey, out var gate) && gate(this));
}

/// <summary>ALV-N028 preflight G5 (U-116): resolves a reader's <see cref="ReadableRecordAccess"/> from the effective permission policy (overrides included).</summary>
public class ReadableRecordAccessResolver(IEffectivePermissions permissions)
{
    /// <summary>
    /// The reader's access, or a <see cref="PatientException"/>: 403 <c>patient_record_access_required</c> without ViewPatientRecords (the page names the patient and shows their details, so there
    /// is nothing that could be shown), 503 <c>permission_policy_unavailable</c> when the policy cannot be read (never a silently thinner record).
    /// </summary>
    public async Task<ReadableRecordAccess> ForAsync(Role role, CancellationToken ct)
    {
        async Task<bool> Has(Permission p) => await permissions.CheckAsync(role, p, ct) switch
        {
            PermissionOutcome.Allowed => true,
            PermissionOutcome.Unavailable => throw new PatientException("permission_policy_unavailable", "The record could not be made because the permission policy cannot be read just now. Try again in a moment.", 503),
            _ => false,
        };
        if (!await Has(Permission.ViewPatientRecords))
            throw new PatientException("patient_record_access_required", "You need access to patient records to make a readable record.", 403);
        var documents = await Has(Permission.ViewDocuments);
        var clinical = await Has(Permission.ViewClinicalDocumentation);
        return new ReadableRecordAccess(clinical, await Has(Permission.ViewPrescriptions), await Has(Permission.ViewSchedule), await Has(Permission.ViewBilling),
            await Has(Permission.ViewFollowUps), await Has(Permission.ViewSignedForms), await Has(Permission.ViewExternalCases), new DocumentReadScope(documents, documents && clinical));
    }
}
