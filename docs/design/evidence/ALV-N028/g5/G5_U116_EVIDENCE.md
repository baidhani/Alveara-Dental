# ALV-N028 preflight G5 - U-116 (readable export follows the exporter's permissions, section by section)

Session CC-20261123-q4vn, 2026-12-12. Owner decision OD-9 (option 2), recorded in `docs/design/ALV-N028_OWNER_DECISION_RECORD.md`, Addendum 1.

## Section-to-permission map (the permissions the matching screens and routes already require)

| Readable-record section (key) | Permission |
|---|---|
| Patient summary, name, heading | `ViewPatientRecords`. Without it the export is refused (403 `patient_record_access_required`) before anything is recorded. |
| medical_history, safety_alerts, clearances, dental_chart, diagnoses, treatment_plans, completed_procedures, visits (and clinical notes), periodontal | `ViewClinicalDocumentation` |
| prescriptions | `ViewPrescriptions` |
| appointments | `ViewSchedule` |
| billing | `ViewBilling` |
| documents | PD-24 scope: `ViewDocuments` for NonClinical, plus `ViewClinicalDocumentation` for Clinical (U-019) |
| forms | `ViewSignedForms` |
| follow_ups, recall | `ViewFollowUps` (the recall routes use it too) |
| referrals_and_labs | `ViewExternalCases` |

## Change
- New `ReadableRecordAccess` (the map above, as `Gates`) and `ReadableRecordAccessResolver`. The resolver reads the effective permission policy,
  overrides included. A policy that cannot be read gives 503 `permission_policy_unavailable`, never a silently thinner record.
- `ReadableRecordLoader.LoadAsync(..., ReadableRecordAccess? access)`: filtering is done on the server, after the sections are built and before
  anything is rendered.
  - A section the reader may not see is removed entirely: no rows, no heading, no "None recorded", no navigation link and so no count. It is named
    only in `LeftOut`, by its title.
  - Documents also keep their query-level PD-24 filter. When only the non-clinical ones may be read, "Clinical documents" is named as left out.
  - **Fail closed:** a section key with no gate is never shown in a filtered record. Null or full access gives the complete record, byte for byte as before.
- `ReadableRecordHtml`: a filtered record carries a red banner, "Permission-filtered record: this is NOT the complete patient record.", followed by
  the parts left out. Its title says "(permission-filtered, not complete)".
- `PatientReadableRecordService`: a filtered record is saved as `dentalkeep-readable-record-filtered-<id>.html`, and its audit entry says
  "permission-filtered: N part(s) left out". The history row and audit stay as before, with no patient detail.
- `PatientExportsController` resolves the access from the caller's role and passes it on; the service requires it.
- No index-level summaries leak: the page's only aggregate is the navigation's per-section row counts, and they exist only for shown sections. The
  billing totals note lives inside the billing section.

## Tests
- `ReadableRecordAccessTests`: 12 tests on the real cross-domain merge chart, plus a seeded signed form.
  - Every section the loader makes has a gate, and the gate set equals the section set.
  - An unmapped key is hidden in a filtered record and shown in the complete one.
  - Full access renders exactly the complete page, with no banner.
  - For each of the 8 permissions revoked on its own: exactly its sections are removed, each is named in "Left out", there is no `id`/`href` for it,
    the banner and title are present, and no cell text of a removed section appears anywhere on the page. Excluded from that last check: values also
    visible in a shown section, and the page's own fixed wording (headings, column names).
  - Without clinical access, "Clinical documents" is named as left out and the documents section stays.
- `PatientExportsApiTests`:
  - each role given the export (Dentist, Hygienist, Assistant, FrontDesk, Billing, OfficeManager) gets exactly the sections its default
    permissions open, with banner and file name matching;
  - one revoked permission (Dentist without `ViewBilling`) removes billing only, marks the record filtered and says so in the audit entry, while the
    full-access Dentist and Administrator records are unmarked;
  - without `ViewPatientRecords` the request gets 403, no patient detail, and no history row;
  - the U-019 tests still pass, with one assertion updated: an exporter with no document access now gets no Documents section at all.
- Export and loader groups (`PatientExportsApiTests`, `PatientReadableRecordServiceTests`, `ReadableRecordLoaderTests`): 35/35, 3 min 33 s.
  `ReadableRecordAccessTests`: 11/11 before the fail-closed test was added, and 12/12 in the final run.
- Negative controls, all red and each file restored byte-identical (`cmp`):
  - NC1, unmapped section shown (fail open): the fail-closed test fails (1);
  - NC2, loader ignores the access: 15 fail;
  - NC3, banner removed: 14 fail;
  - NC4, controller passes full access: 7 fail.

## Review of the other two outputs (OD-9 condition 5): no change made; decisions needed
1. **Clinical-record copy** (`POST /api/patients/{id}/clinical-record-copies`, `ClinicalRecordCopiesController`): it is gated by the same
   `ExportPatientReadableRecord` permission, and it renders the complete record as an issued PDF copy. That is intended: an issued copy must be
   complete. After U-116, a role granted that permission without clinical access gets a filtered readable record, but can still issue a complete
   clinical-record copy. That is the same authorization gap, and now an inconsistency.
   Options:
   - (a) allow issuing a copy only to a reader whose access is full, so the copy stays complete; otherwise 403;
   - (b) a separate `IssueClinicalRecordCopy` permission;
   - (c) record it as deliberately broader.
   Recommendation: (a). It is the smallest change and keeps the copy complete.
2. **Complete export package** (one patient: `ExportPatientData`; all patients: `ExportAllPatientData`): complete by design (data portability, with
   the document files and full data). It is held by the Administrator alone by default but can be granted to any role, which would give that role the
   whole record. Filtering it would break its purpose.
   Options:
   - (a) allow it only to roles holding every view permission it covers;
   - (b) record it as a deliberately broad export privilege.
   Recommendation: (a) for the one-patient package, and (b) for the all-patients bulk export, which is an administrative migration function.
With default roles, neither gap is reachable (Administrator only).

## Regression obligations (final ALV-N028 manifest)
`ReadableRecordAccessTests` (all), the U-019 and U-116 tests in `PatientExportsApiTests`, `ReadableRecordLoaderTests`, `PatientReadableRecordServiceTests`,
`ClinicalRecordCopyApiTests` and `PatientDataPackageDocumentTests` (unchanged complete outputs).

## Run-time disclosure
The four negative controls and the final `ReadableRecordAccessTests` confirmation (12/12) were run in one command: five test runs plus their builds,
about 14 minutes wall in total. Each test run was within the 10-minute limit (the longest took 2 min 9 s), but together they went past it. Later
groups are run as separate commands.
