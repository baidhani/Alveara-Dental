# ALV-N028 preflight G5: message content in the data package vs the break-glass policy

Session CC-20261123-q4vn, 2026-12-12. Ordered by the owner after accepting OD-10: "investigate the conflict between the package's message-content export and the approved break-glass policy. Verify it using synthetic message data. If message subjects and bodies are exported, exclude that restricted content in accordance with the existing policy, explicitly documenting the exclusion in the package manifest. Preserve authorized notification and message metadata where appropriate. Add focused tests and regression obligations. If another approved requirement conflicts with this policy, present that conflict for an owner decision."

## The policy

- `docs/design/NOTIFICATION_CENTER_AND_MESSAGING_PROPOSAL.md` D12 (approved with change): an Admin may inspect one selected message or thread only through the reason-required, confirmation-required, audited break-glass action; "There is no default read-all mailbox, bulk export, or message content in audit/diagnostic logs."
- `NOTIFICATION_CENTER_AND_MESSAGING_REVIEW_RESPONSE.md` item 11: "Do not provide bulk access, a default read-all mailbox, content export ...".
- `docs/NOTIFICATIONS.md`: subject and body are delivered only on the participant routes and the audited break-glass route.

## Verified (synthetic data)

The package's `messages` domain wrote `SELECT *` from `Messages` (`ExportRowWriter`), so `Subject`, `Body`, `RequestHash` (a SHA-256 of the request including the content) and `IdempotencyKey` were exported. Proven with the new test and the fix switched off: two synthetic messages about the patient, with marker text in the subject and body, were exported. Both the one-patient and the all-patients package failed with "data/messages.json holds restricted message content (SYNTH-SUBJ...)". This is a confirmed conflict with D12 (a bulk, unaudited content export that bypasses break-glass).

## Fix

- `ExportDomainCatalog.ExcludedColumns`: a new column-level exclusion. The `message_content` group, with a reason, covers `Messages.Subject`, `Body`, `RequestHash` and `IdempotencyKey`. The rows themselves stay.
- `ExportRowWriter` skips those columns in every row.
- The manifest gains `excludedColumns` (key, reason, table, columns). The package README and `docs/PATIENT_PORTABILITY.md` say the same.
- **Kept:** message id, sender, priority, thread, reply link, patient link and time; message recipients; notifications (kind, priority, recipient, patient link, times, read and deleted state). Notifications never held text by design.

## Tests

| Run | Result |
|---|---|
| `MessageContentExportTests` (new, 4): one-patient and all-patients packages have no file holding the subject, body, hash or replay key; message rows have no such keys; the manifest lists the group with a break-glass reason; message, recipient and notification metadata (including read state) kept; the left-out columns are real columns of an included table | 4/4 |
| Pre-fix verification / NC1 (omission switched off) | red 2/4 (both content tests) |
| NC2 (manifest listing emptied) | red 2/4 |
| `PatientDataPackage*`, `AllPatientsPackage*`, `ExportDomainCatalog*`, `CompleteRecordAccess*`, `MessageContentExport*` | 53/54. The 1 failure was the pre-existing U-117, below; after that fix, the catalog and overview tests pass 10/10 |
| `PatientDataPackageServiceTests`, `MessageContentExportTests`, `PatientExportsApiTests` after the README change | 37/37 |

## Found on the way: U-117 (fixed)

`ExportDomainCatalogTests.Every_table_of_the_model_is_named_in_the_catalog_exactly_once` has been red since ALV-N031 (2e41954): `PracticeOpeningDays` and `PracticeClosureDates` (practice calendar, no patient id) were never placed in the catalog. Both now sit in the `practice_configuration` excluded group. Logged as U-117.

## Conflicts and questions for the owner

1. **REQ-019 / `PATIENT_PORTABILITY.md` "every part of the record ... rows exactly as the system stores them".** The package is no longer a byte-for-byte copy of the `Messages` table. I treated the owner's order as resolving this in favour of D12 and updated the document. No approved requirement found names message content as part of the export. If a patient-access or legal-hold need for staff message content exists (for example, if the practice treats messages as part of the designated record), that is a new owner decision. It is not needed for the freeze.
2. **OD-10 mapping for the `messages` domain still requires `ViewMessageAuditContent` (the break-glass permission).** The package no longer carries content, so that requirement is now stricter than needed (the metadata corresponds to `ViewNotificationAuditHistory`). Kept as accepted under OD-10. Owner choice: keep it (more restrictive, and it changes nothing for Admins) or drop it to `ViewNotificationAuditHistory` only.
3. The Export screen's "what a package leaves out" list (from `GET /api/patient-exports/overview`) shows excluded tables, not the new column exclusion. The manifest and README state it. Adding it to the screen is a small client change I have not made; the owner can assign it.

## Regression obligations (final ALV-N028 manifest)

`MessageContentExportTests`; `ExportDomainCatalogTests` (U-117); `PatientDataPackageServiceTests`; `AllPatientsPackageTests`; `PatientExportsApiTests`.

## Owner decisions (2026-12-12) and follow-up

- Exclusion and the `PATIENT_PORTABILITY.md` correction ACCEPTED. U-117 ACCEPTED.
- Question 2: OD-10 permission requirements kept UNCHANGED (`messages` domain still needs `ViewMessageAuditContent`).
- Question 1: patient-access and legal-hold needs recorded for ALV-N014 review in `docs/design/ALV-N014_REVIEW_INTAKE.md` (N014-I1); break-glass and retention policies unchanged.
- Question 3 DONE: `GET /api/patient-exports/overview` now returns `excludedColumns`, built from the same `ExportDomainCatalog.ExcludedColumns` list as the manifest, and the Export screen lists "Message content." with its reason and the left-out columns. Screen, manifest and README all come from that one catalog entry.

| Run | Result |
|---|---|
| vitest `src/pages/exports` + `patientExportsApi.test.ts` (2 new tests: column exclusion listed; absent list still shows table exclusions) | 55/55; tsc clean |
| Client negative control (column list not rendered) | red 1/30 (the new test), restored |
| `ExportHistoryServiceTests` (overview asserts `excludedColumns` equals the catalog, message_content with Subject and Body), `MessageContentExportTests`, `ExportDomainCatalogTests`, `PatientExportsApiTests` | 40/40 (2 m 56 s) |
