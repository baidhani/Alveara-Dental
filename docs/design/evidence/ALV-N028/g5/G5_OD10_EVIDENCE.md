# ALV-N028 preflight G5: OD-10, complete outputs need full access

Session CC-20261123-q4vn, 2026-12-12. Follows OD-9 / U-116 (`G5_U116_EVIDENCE.md`), which reported two policy decisions. OD-10 settles both.

## Owner decision (as given)

> "Go with the clinical-record copy recommendation and apply the same full-access requirement to both complete-package export types. Preserve the completeness of these outputs. Refuse unauthorized requests rather than silently producing incomplete copies. Verify the permissions against every exported data domain, including individually revoked permissions. Recheck authorization before delivering the file and preserve existing audit and export-history safeguards. Record the owner decision, focused tests, negative controls and ALV-N028 regression obligations. Resolve these privacy gaps before the regression freeze, then continue the remaining G5 work."

## What changed

| Area | Change |
|---|---|
| `CompleteRecordAccess.cs` (new) | `PackageDomains`: every one of the 19 export-catalog domains mapped to the permission(s) its screens and routes require. `ForPackage(exportPermission)` = the export permission + every domain's permissions. It throws if a catalog domain has no mapping, so no package can be made (fail closed). `ForRecordCopy` = ExportPatientReadableRecord, ViewPatientRecords, and the permission behind every readable-record section gate. |
| `ExportAuthorization` | New `EnsureFullAccessAsync(actor, required)`: opens a fresh scope; the account must exist and be enabled, and every permission is checked against the current policy. An unreadable policy gives 503 `permission_policy_unavailable`. Anything else gives 403 `complete_record_access_required`, with a message that names no patient and points to the permission-filtered readable record. |
| One-patient and all-patients packages | Checked before the history row is written or anything is read: a refusal records nothing. Checked again after the build, just before the file is handed back. A refusal at that point goes through the existing failure path: the history row is set to Failed, `DataExportFailed` is audited, the temporary file is deleted and nothing is delivered. The existing mid-build `ExportAllPatientData` recheck is unchanged. |
| Clinical-record copy service | Checked after the key is validated and before the patient lookup, so a replay of an earlier key is also refused. |
| Copy controller | Checked again after the PDF is rendered and before it is returned. A refusal audits `ClinicalRecordCopyWithheld` and returns 403. No `ClinicalRecordCopyPdfProduced` entry or print access is recorded. |

Administrators keep full access (the code rule: Admin holds every permission). For any other role, a complete output is now possible only when that role holds every required permission. The export permission alone is no longer enough.

## Tests (all run 2026-12-12, each command under 10 minutes)

| Run | Result |
|---|---|
| `CompleteRecordAccessTests` (new): every domain mapped; for the one-patient package, the all-patients package and the copy, an Office Manager granted everything with ONE permission revoked is refused, **for each required permission in turn**, with no history or issue row, and succeeds (Complete) when granted all; unknown account refused; unreadable policy gives 503; a permission lost during the build, for both package types, means no delivery, the row is Failed, `DataExportFailed` is audited, there is no export audit and no zip is left behind | 7/7 |
| `ClinicalRecordCopy*` (including the new `A_permission_lost_before_delivery_withholds_the_pdf_and_audits_it`) | 21/21 |
| `PatientDataPackage*`, `AllPatientsPackage*`, `DataExport*`, `PolicySnapshot*` | 88/88 |
| `PatientAccessTrailTests`, `PatientExportsApiTests`, `PrintDatesTests` | first run 47/49; after the two updated tests, `PatientExportsApiTests` 21/21 |

### Tests changed and why

- `PatientExportsApiTests.The_three_permissions_are_separate...` and `...The_history_shows_a_person_only_their_own_exports...` used to assert that a Dentist granted only ExportPatientData gets a package. Under OD-10 that is exactly the request that must be refused. The first test now asserts the refusal (403 `complete_record_access_required`, no history row), then grants the Dentist the missing domain permissions and keeps every original assertion. The second test grants full access first. This is a rule change ordered by the owner, not a loosened test.
- `PatientDataPackageServiceTests` and `PatientDataPackageDocumentTests` used the real authorization with the fixture actor, which is a Dentist account. That is now refused, correctly. These tests are about what the package holds, so they now use `PolicyTestSupport.GrantingEverything()`: every role granted every permission it can legally hold. Diagnosed first: granting protected permissions puts a role into repair-required, so only grantable permissions are used.
- `AllPatientsPackageTests.ScriptedAuthorization` and `ClinicalRecordCopyOwnershipTests` doubles implement the new method as "allowed". Their subject is unchanged, and the real check is proven in `CompleteRecordAccessTests`.

## Negative controls (each mutation applied, run, then restored; `git status` confirmed the restore)

| Id | Mutation | Result |
|---|---|---|
| NC1 | remove the pre-build check (one-patient package) | red (history row written) |
| NC2 | remove the before-delivery recheck (both package types) | red 2/2 |
| NC3 | remove the copy service check | red |
| NC4 | remove the copy controller's before-delivery recheck | red |
| NC5 | rename one mapped domain (catalog domain unmapped) | red |

## Disclosures

- A copy refused at the controller's before-delivery recheck still has its append-only `ClinicalRecordCopyIssue` row and its `ClinicalRecordCopyIssued` entry. Both are written before rendering, as before, and the issue row cannot be deleted by design. The withheld outcome is recorded next to them (`ClinicalRecordCopyWithheld`). No PDF leaves.
- The client shows the server's refusal message through its existing error handling. No client change was made. The wording in a browser is not verified here; that is a G10/walkthrough check.
- The domain-to-permission mapping is the agent's reading of which permission each domain's screens require (for example, messages: ViewMessageAuditContent + ViewNotificationAuditHistory; record lineage: MergePatients). The reviewer should confirm it.

## Regression obligations (final ALV-N028 manifest)

`CompleteRecordAccessTests`; `ClinicalRecordCopyApiTests` (including the withheld test); `ClinicalRecordCopyOwnershipTests`; `PatientExportsApiTests` (the two updated tests); `PatientDataPackageServiceTests`; `PatientDataPackageDocumentTests`; `AllPatientsPackageTests`.
