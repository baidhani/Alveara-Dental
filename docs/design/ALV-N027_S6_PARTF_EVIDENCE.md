# ALV-N027 slice 6, Part F: "Deactivate" wording, identifiers unchanged (N27-S6-08, PD-34) - evidence

- **Session:** CC-20261123-q4vn
- **Owner decisions (2026-12-03):**
  1. Stored audit-detail sentences, event names and past entries stay unchanged.
  2. "Deactivated" is used in new screen messages and as the display label for the stored history value `Inactivated`.
  3. Existing tests get wording and locator updates only; their business assertions, API paths and audit checks are kept.
- **Safeguards (owner):**
  - The wording guard is scoped to the changed interface copy.
  - Identifiers are pinned to their literal pre-change values.
- **No migration, no endpoint change, no API shape change.**

## 1. Changes

### Client copy

| # | File | What changed |
|---|---|---|
| C1-C2 | `ConfigEntityPanel.tsx` | button and aria-label "Deactivate"; notice "Deactivated the {noun}." |
| C3 | `PeopleTabs.tsx` | "Deactivating a staff member also disables their login…" |
| C4 | `StaffLoginDialogs.tsx` | "Deactivate {name}?", "Deactivating {name} also disables…", "Deactivate and disable login" |
| C5 | `ConfigurationHubPage.tsx` | "…only deactivated." |
| C6 | `DocumentEntries.tsx` | button "Deactivate" and aria-label "Deactivate {title}" |
| C7 | `DocumentInactivateForm.tsx` | form name "Deactivate document" |
| C8 | `TemplateEditor.tsx` | "Template deactivated. …" and "Deactivate template" |
| C9 | `NotificationsPage.tsx` | the label "Deactivating a staff member failed; the login was not disabled"; its key `staff.inactivation_failed` is unchanged |
| C10 | `PatientInactivateDialog.tsx` | "Deactivate {name}?" and "Deactivate patient" |
| C11 | `PatientStatusSection.tsx` | "Deactivating hides them…", "Deactivate patient", "Patient deactivated." |
| C12 | `ProcedureRow.tsx` | every inactivate sentence, label, dialog title and notice now uses deactivate |
| C13 | `ProcedureRow.tsx` and `procedureText.ts` (`changeTypeText`) | the history shows "Deactivated" for the stored `Inactivated` |

### Server messages shown on screen

| # | File | What changed |
|---|---|---|
| S1-S2 | `PracticeConfigurationService.cs` | "Deactivate the current location first.", "Deactivate this location's operatories first." |
| S3 | `StaffProviderService.cs` | "Deactivate this staff member's provider profile first." |
| S4 | `StaffInactivationService.cs` | "…so the profile was not deactivated." |
| S5 | `PracticeOwnerGuard.InactivateMessage` | "…before deactivating this staff member."; the constant keeps its name |
| S6 | `PatientEditService.cs` | "…before deactivating." |
| S7 | `ProcedureCatalogService.cs` | "Deactivate it and add…", "being deactivated", "Deactivating it keeps…" |

### Unchanged

- **API routes:** `api/documents/{documentId:guid}/inactivate` and `api/procedures/{id:guid}/inactivate`.
- **Error codes.**
- **Audit event names:** `ConfigurationInactivated`, `StaffLoginDisabledOnInactivation`, `StaffInactivationFailed`, `DocumentInactivated`, `ProcedureInactivated`, `LoginBackgroundInactivated`.
- **Audit-detail sentences and history values:** for example "Patient inactivated." and the patient history value `Inactivated`.
- **Stored values:** document and procedure `Inactivated`, `DocumentStatuses.Inactive`.
- **Notification kind and key:** `staff.inactivation_failed` and the `StaffInactivationFailed:` key.
- **Database columns, response fields, log event names and code names.**

## 2. Tests

**Adapted (wording and locators only):**
- 12 component test files and 6 walkthroughs, one line for one line: 101 lines in all, none removed.
- A diff audit found no API path, audit name or stored value changed in any test.
- The chain only calls the API and was not changed.

**New tests:**
- **`InactivateIdentifierPinTests` (4, pure):**
  - audit event names, stored values, the notification kind and the key prefix, all compared with literal pre-change strings;
  - both `HttpPost` route templates, read by reflection.
- **`partFWordingGuard.test.ts` (11):**
  - It scans only the 11 changed copy files. It flags a standalone Inactivate, Inactivated, Inactivating or Inactivation word with a space beside it.
  - It ignores comments, developer log lines, function names, calls, quoted single values, paths and camel-case identifiers.
  - The Audit Log and stored records are not scanned.
- **Client pins:**
  - the exact procedure and document deactivate routes (`/api/…/inactivate$`);
  - the history shows "Deactivated", never "Inactivated".
- **Walkthrough `PART F` (procedures):**
  - **Hard checks:** the POST goes to `/api/procedures/{id}/inactivate`, the row is Inactive, the history API still says `Inactivated`, and the audit log contains `ProcedureInactivated`.
  - **Soft checks:** the "Deactivate" opener, the "CLEAN-1 deactivated." notice, and "Deactivated" in the history.

## 3. Runs (each separate; none over 5 minutes)

| Run | What | Result | Time |
|---|---|---|---|
| B1 | 12 client files before | 224/224 | 221 s (estimated 60 s; disclosed) |
| B2 | `PracticeOwnerInvariantTests` before | 14/14 | 73 s (not measured before; estimated 2-3 min) |
| B3 | 7 walkthroughs before, each separate | procedures 10/10 (43 s), auth 16/16 (60 s), documents 14/14 (47 s), documents-library 14/14 (57 s), patient-workspace 16/16 (74 s), treatment-plans-complete 12/12 (65 s), provider-specialty 7/7 (51 s; not measured before) = 89/89, 397 s | |
| - | `InactivateIdentifierPinTests` | 4/4 | 4 s |
| A2 | `PracticeOwnerInvariantTests` after | 14/14 | 80 s |
| A1 | 12 client files plus the guard after | 236/236 (224 + 11 + 1) | 221 s |
| A3 | 7 walkthroughs after | procedures 11/11 (43 s), auth 16/16 (62 s), documents 14/14 (47 s), documents-library 14/14 (55 s), patient-workspace 16/16 (74 s), treatment-plans-complete 12/12 (69 s), provider-specialty 7/7 (51 s) = 90/90 | |

**A3 PART F record:** `{"openerText":"Deactivate","dialogTitle":"Deactivate procedure CLEAN-1","route":"/api/procedures/{id}/inactivate","notice":"CLEAN-1 deactivated.","historyShowsDeactivated":true}`.

**How the client tests were adapted:** the first adapted run, using a phrase list, failed 20 of 224 tests on names such as "Inactivate Ann Lee?" and "Inactivate Exam". A second wording rule (a quoted or `^`-anchored "Inactivate" followed by a name; test titles left out) brought it to 224/224.

**Other checks:**
- `tsc` and `vite build` pass.
- oxlint shows the same counts as HEAD for every changed product file. The test-file warnings are pre-existing and none is on a changed line.
- Residue is 1 0 0.

## 4. Negative controls (each restored byte-identical, sha256 checked)

| NC | Mutation | Result |
|---|---|---|
| NC1 | "Inactivate patient" put back in `PatientStatusSection.tsx`, against the **first** guard (which extracted quoted text) | **Not caught.** The guard's quote pairing was thrown off by JSX text. The guard was rewritten to scan standalone words, then narrowed: the first rewrite also flagged a `console.warn` line, an end-of-line comment, the function name `inactivate` and the call `inactivate()`. |
| NC1b | the same mutation against the final guard | caught (1 failed) |
| NC1c | "…cannot be inactivated now." | caught |
| NC1d | template title "Inactivate ${name}?" | caught |
| NC1e | JSX text "Inactivate procedure" | caught |
| NC2 | the history label mapping removed | caught by the history-label test |
| NC3 | the client procedure route changed to `/deactivate` | caught by the procedure deactivate test (exact URL) |
| NC4 | server `ConfigurationAuditEvents.Inactivated` renamed to "ConfigurationDeactivated" (rebuilt) | caught by `Audit_event_names_are_unchanged`. Restored, rebuilt, 4/4 again. |

The guard was finalised after A1. It passes 11/11 on the final tree, alone and in every negative-control run, and the final guard file is the one committed.
