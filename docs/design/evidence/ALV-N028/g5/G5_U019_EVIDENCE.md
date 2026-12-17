# ALV-N028 preflight G5 - U-019 (readable export: document names and PD-24)

Session CC-20261123-q4vn, 2026-12-12. Decision OD-2: apply the existing PD-24 clinical read rule to document names in the readable export; prove
authorized and unauthorized output, including any other existing document visibility restriction.

## Change
- `ReadableRecordLoader.LoadAsync(..., DocumentReadScope? documents = null)`: with a scope, the "Documents" section lists only documents in categories
  the scope reads; the others are left out as if absent (the library's PD-24 rule). Null keeps the earlier behaviour (every document) for the two
  other callers: the complete export package and the issued clinical-record copy. OD-2 does not cover them, and their tests pass unchanged.
- `PatientReadableRecordService.ExportAsync` takes the scope as a **required** parameter, so no caller can forget it. `PatientExportsController`
  passes `DocumentAccess.ScopeAsync(User)`: `ViewDocuments` for NonClinical, plus `ViewClinicalDocumentation` for Clinical. These are the same
  effective-policy rules as the library, overrides included.
- With a scope, the section note reads "Documents you may read are listed here." It is the same text whether or not anything was left out, so it does
  not disclose that a hidden document exists.

## Tests (`PatientExportsApiTests`)
- `The_readable_record_lists_clinical_documents_only_for_an_exporter_who_may_read_them`:
  - categories are classified explicitly (Radiograph Clinical, Insurance card NonClinical);
  - the Administrator and a Dentist granted the export see both documents;
  - Front desk granted the export (ViewDocuments, no ViewClinicalDocumentation) sees the non-clinical one only; the clinical file name and description
    appear nowhere on the page, and the shared SHA-256 appears once (twice for a full reader), so there is no stray row;
  - each export is still recorded.
- `An_exporter_without_ViewDocuments_sees_no_document_and_a_category_cannot_hold_an_unrecognized_class`:
  - Billing granted the export with ViewDocuments revoked sees no document at all;
  - PD-24's conservative rule for an unrecognized class is backed by the database: `CK_DocumentCategories_Classification` refuses one.
- Export group (`PatientExportsApiTests`, `PatientReadableRecordServiceTests`, `ClinicalRecordCopyApiTests`, `PatientDataPackageDocumentTests`):
  42/42, 3 min 45 s.
- Negative control (controller passes `DocumentReadScope.Everything`): both new tests fail; restored (`git diff` shows only the intended change).

## Other document visibility restrictions (OD-2) - finding U-116, owner decision needed
- The library's other restrictions are signed forms (`ViewSignedForms`) and referral/lab-case links (`ViewExternalCases`). The readable export's
  "Patient forms" and "Referrals and lab cases" sections list form titles and case details without checking either permission.
- More significantly, the export's clinical sections (medical history, safety alerts, clearances, dental chart, diagnoses, treatment plans, completed
  procedures, visits and clinical notes, prescriptions) are included for any holder of `ExportPatientReadableRecord`, without checking
  `ViewClinicalDocumentation`.
- By default only the Administrator holds the export permission, and the Administrator holds every permission, so nothing is exposed with default
  roles. The gap opens only if the export is granted to a role without clinical access.
- Not changed here: it goes beyond OD-2, which is limited to document names. Logged as U-116 on the preflight investigation list for an owner decision.
