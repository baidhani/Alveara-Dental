# ALV-N027 form inventory and proposed presentation (draft for owner review, 2026-11-28)

**Status:** DRAFT. This is a read-only survey; nothing has been changed. It is the input to an S3-11 amendment, which will be written only after the owner has reviewed this table.

**Session:** CC-20261123-q4vn. **Code read at:** `602953f`.

**Why:** the owner's design note D-08 (2026-11-08) said: "stop showing blank create forms all the time ... show an Add button that opens a pop-up, side panel or a new page with Cancel or Back; one pattern across the app". The approved brief kept only "Add ... buttons" (N27-S3-11). This survey lists **every** form so the opening pattern can be decided once, for the whole app.

## How the survey was done
- **Form elements:** a script listed every `<form>` element in `src/alveara-client/src` (test files excluded). It found **106**.
- **Other field groups:** it also listed every file with inputs, selects or textareas but no `<form>` tag. It found **56**. Each was read to separate real forms (for example the household and guarantor pickers, the bulk-import upload, the export center) from filters, view switches and shared field pieces. Shared field pieces include `PatientFieldsForm`, `PlacementFields`, `CaseFields`, `TreatmentPlanItemFields`, `DiagnosisStructureFields`, `DocumentContextFields`, `AllocationChooser` and `BookableTreatmentField`.
- **How each form opens:** for each form component, the places that render it were read to see what makes it appear today.
- **One row per form type:** one component used in several places (for example the shared reason form, `ReasonForm`) is one row with its uses listed.
- **Field counts:** approximate (the inputs found in the form).
- **Limits:** forms inside the developer Component Showcase are not listed. A few rows are marked *(to verify)* where the opening behaviour was inferred rather than read line by line.

## Today: how forms open (the "Today" column)
| Code | Meaning |
|---|---|
| **ALWAYS** | Shown open on the page all the time (for anyone with the permission) |
| **BTN-INLINE** | A button reveals the form on the same page, below the list or at the end of the section |
| **ROW-INLINE** | A row action ("Edit", "Withdraw", ...) opens the form inside that row of the list |
| **COLLAPSED** | Inside a closed section (`<details>`) that the user opens |
| **PAGE** | The form is its own page or route |
| **DRAWER** | A side panel sliding in from the right (the Calendar pattern; also Add Practice Owner) |
| **IN-DRAWER** | A step inside a side panel that is already open |

## Proposed patterns (the "Proposed" column)
| Code | Pattern | Use it for | Opens from | Where on screen |
|---|---|---|---|---|
| **SIDE PANEL** | A right-hand panel (the Calendar drawer pattern): title, the form, Cancel and Save at the bottom. Focus moves in; Escape and Cancel close it; focus returns to the button that opened it. Full width on a phone. | Creating or editing a record (about 2-10 fields). The list stays visible beside it. | An "Add ..." or "New ..." button at the **top** of the list (next to its heading or filters), or the row's "Edit" | Right edge, over the page |
| **DIALOG** | A small centred dialog: one question, a reason box if needed, and two buttons. The danger button is red and names the action ("Withdraw diagnosis"). | Reason, confirmation or one-value forms: withdraw, void, cancel, reverse, inactivate, remove, resolve, set one value | The row action button | Centre of the screen, page dimmed behind |
| **OWN PAGE** | A full page with Back or Cancel at the top and the main button at the bottom. | Long forms, multi-step wizards and the sign-in flow | A button or menu link | Full content area |
| **INLINE (keep)** | Stays on the page. | Search and filter bars, view switches, page-wide settings that are the page's whole purpose, and step-by-step charting | n/a | Where it is now |

**Rules proposed with the patterns:**
1. No create form is shown open by default.
2. A form a person did not ask for never appears.
3. A side panel or dialog that has unsaved input asks before closing (the existing unsaved-changes warning).
4. After a save, the panel closes, a status line says what was saved, and the new or changed row is highlighted in the list.
5. One panel at a time. Opening another one asks first if the open one has unsaved input.

## The inventory

### A. Sign-in and account (pages outside the main menu)
| # | Form | Screen | Code | Fields | Today | Proposed | Notes |
|---|---|---|---|---|---|---|---|
| 1 | Sign in | `/login` | `LoginPage.tsx` | 2 | PAGE | **OWN PAGE (keep)** | |
| 2 | Authenticator code | `/mfa-challenge` | `MfaChallengePage.tsx` | 1 | PAGE | **OWN PAGE (keep)** | |
| 3 | Reset password | `/reset-password` | `ResetPasswordPage.tsx` | 3 | PAGE | **OWN PAGE (keep)** | |
| 4 | Change password (forced or voluntary) | `/change-password` | `ChangePasswordPage.tsx` | 3 | PAGE | **OWN PAGE (keep)** | |
| 5 | First-run setup | `/setup` | `SetupPage.tsx` | 4 | PAGE | **OWN PAGE (keep)** | |
| 6 | Deployment Administrator recovery | `/recovery` | `RecoveryPage.tsx` | 4 | PAGE | **OWN PAGE (keep)** | |
| 7 | MFA set-up: enter the code (2 forms) | `/settings/mfa`, `/enroll-mfa` | `MfaSettingsPage.tsx` | 1 + 1 | PAGE | **OWN PAGE (keep)** | step flow |
| 7b | MFA recovery: enter the recovery code | `/verify-mfa-recovery` | `MfaRecoveryVerifyPage.tsx` | 1 | PAGE | **OWN PAGE (keep)** | ALV-N028 preflight G4 (U-110/U-113; owner decision 2026-12-10: classify in the preflight): ALV-N033's gated screen, an own page like rows 2 and 7; the session can open no other route until the code is verified. |

### B. Dashboard
| # | Form | Screen | Code | Fields | Today | Proposed | Notes |
|---|---|---|---|---|---|---|---|
| 8 | Add Practice Owner | Dashboard notice | `AddPracticeOwnerPanel.tsx` | 3 | DRAWER | **SIDE PANEL (done in S3-02)** | |
| 9 | Designate the Practice Owner (upgraded practices) | Dashboard notice | `PracticeOwnerNotice.tsx` | 2 | BTN-INLINE | **SIDE PANEL** | |

### C. Patients (search, registration, merge, import and export)
| # | Form | Screen | Code | Fields | Today | Proposed | Notes |
|---|---|---|---|---|---|---|---|
| 10 | Search patients | Patients | `PatientSearchPage.tsx` | 1 | ALWAYS | **INLINE (keep)** | search |
| 11 | Register patient | `/patients/register` | `PatientRegistrationPage.tsx` + `PatientFieldsForm` | ~14 | PAGE | **OWN PAGE (keep)** | long form |
| 12 | Patient details (edit demographics and contact) | Patient → Details | `PatientDetailsPanel.tsx` + `PatientFieldsForm` | ~14 | ALWAYS (an edit form is the tab) | **Read-only view + "Edit details" → OWN PAGE** (`/patients/:id/details/edit`, Back and Save) | long form; today the tab is a live edit form Done in F6 (2026-11-30); Patient status stays on the read-only view (owner Q1 (a)); Household & guarantor stay in their own tab, not on Details (owner-approved correction of A4 R03 §1.4, Q2 (a)) |
| 13 | Inactivate or reactivate patient | Patient → Details | `PatientDetailsPanel.tsx` | 0-1 | inline confirm at the end of the form | **DIALOG** | |
| 14 | Set guarantor (responsible party) | Patient → Details | `HouseholdGuarantorPanel.tsx` | 2 | ALWAYS (picker shown) | **SIDE PANEL** "Set guarantor" | Shown in the dedicated "Household & guarantor" tab, the authoritative presentation (owner-approved correction of A4 R03 §1.4, 2026-11-30) |
| 15 | Add household member, set relationship | Patient → Details | `HouseholdGuarantorPanel.tsx` | 2-3 | ALWAYS | **SIDE PANEL** "Add household member" | Shown in the dedicated "Household & guarantor" tab, the authoritative presentation (owner-approved correction of A4 R03 §1.4, 2026-11-30) |
| 16 | Duplicate patients: dismiss pair (reason) | Duplicate patients | `PatientMergePage.tsx` | 1 | ROW-INLINE (reason box in each pair) | **DIALOG** | |
| 17 | Merge review | Duplicate patients | `MergeReview.tsx` | 5 | replaces the list when a pair is chosen | **OWN PAGE (keep)** | review of two records. Slice 6: Part D (2b8069c, U-027): one table holds both records and every choice; same page, no new form. |
| 18 | Undo a merge | Duplicate patients | `UnmergeReview.tsx` | 2 | replaces the list | **OWN PAGE (keep)** | |
| 19 | Import a patient (file) | `/admin/patient-import` | `PatientImportPage.tsx` | 1 | PAGE | **OWN PAGE (keep)** | |
| 20 | Export patient data | `/admin/exports` | `ExportCenterPage.tsx` | ~7 | PAGE | **OWN PAGE (keep)** | |
| 21 | Patient file and exports (workspace section) | Patient workspace | `PatientWorkspacePage.tsx` | 1 | ALWAYS | **INLINE (keep)** | a format choice next to buttons *(to verify)* |
| 22 | Tab layout | Patient workspace | `PatientWorkspacePage.tsx` | 1 | ALWAYS | **INLINE (keep)** | view switch |

### D. Schedule
| # | Form | Screen | Code | Fields | Today | Proposed | Notes |
|---|---|---|---|---|---|---|---|
| 23 | Calendar date, provider and view | Calendar | `CalendarPage.tsx` | 3 | ALWAYS | **INLINE (keep)** | filter |
| 24 | Book an appointment | Calendar | `NewAppointmentPanel.tsx` | 4 + placement | DRAWER | **SIDE PANEL (keep)** | the reference pattern |
| 25 | Appointment: reschedule, note, cancel (`CancelForm`), assign (`AssignPanel`), undo check-in, keep despite block (`ReasonForm`), unlink treatment | Calendar → appointment | `AppointmentPanel.tsx` and the files named | 1-4 | IN-DRAWER | **SIDE PANEL steps (keep)**; the cancel, undo and keep reasons become a **DIALOG** over the panel | |
| 26 | Schedule page: book an appointment | `/schedule` | `SchedulePage.tsx` | ~7 | ALWAYS (beside the day list) | **SIDE PANEL** "Book an appointment" (the same panel as the Calendar) | today the page is a booking form plus a list |
| 27 | Visit board date | Visit board | `FlowBoardPage.tsx` | 1 | ALWAYS | **INLINE (keep)** | filter |
| 28 | Visit card: undo check-in, keep despite block | Visit board | `VisitCardView.tsx` + `ReasonForm` | 1 | ROW-INLINE (inside the card) | **DIALOG** | |
| 29 | Visit card: assign provider or room | Visit board | `VisitCardView.tsx` + `AssignPanel` | 3 | ROW-INLINE | **SIDE PANEL** | |
| 30 | Checkout: record an outcome | Visit board → checkout | `CheckoutPanel.tsx` (`OutcomeForm`) | 3 | IN-DRAWER | **SIDE PANEL steps (keep)** | |

### E. Daily work (follow-ups, work queue, referrals and labs, messages, reports)
| # | Form | Screen | Code | Fields | Today | Proposed | Notes |
|---|---|---|---|---|---|---|---|
| 31 | Work queue filters | Work queue | `WorkQueuePage.tsx` | 3 | ALWAYS | **INLINE (keep)** | filter |
| 32 | Change owner and priority | Work queue row | `QueueRowEditor.tsx` | 2 | ROW-INLINE | **SIDE PANEL** | |
| 33 | Complete or cancel a follow-up | Work queue, My follow-ups, patient Follow-ups | `FollowUpActionForm.tsx` | 1 | ROW-INLINE | **DIALOG** | |
| 34 | New or edit a follow-up | Patient → Follow-ups | `FollowUpForm.tsx` | 5 | BTN-INLINE, ROW-INLINE | **SIDE PANEL** | |
| 35 | Arrange this patient's recall | Patient → Follow-ups | `PatientRecallCard.tsx` | 3 | BTN-INLINE | **SIDE PANEL** | |
| 36 | New referral or lab case | Patient → Referrals & labs | `NewCaseForm.tsx` + `CaseFields` | ~6 | BTN-INLINE | **SIDE PANEL** | |
| 37 | Edit a case | Case detail | `CaseEditForm.tsx` | ~5 | BTN-INLINE | **SIDE PANEL** | |
| 38 | Move a case to a status (with note) | Case detail | `CaseStatusForm.tsx` | 2 | BTN-INLINE | **DIALOG** | |
| 39 | Link another document to a case | Case detail | `CaseDocumentsSection.tsx` | 1 | ALWAYS (picker shown) | **DIALOG** "Link a document" | |
| 40 | Referrals and labs filters | Referrals & labs | `ExternalCasesPage.tsx` | 2 | ALWAYS | **INLINE (keep)** | filter |
| 41 | New message | Messages | `ComposeMessage.tsx` | 5 | BTN-INLINE (the toggle button turns into "Cancel") | **SIDE PANEL** | |
| 42 | Reply to a message | Message thread | `ComposeMessage.tsx` | 2-3 | BTN-INLINE (under the thread) | **INLINE under the thread (keep)** - *owner decision*; the alternative is a side panel | email-style reply |
| 43 | Report filters | Reports | `ReportFilterBar.tsx` | 4 | ALWAYS | **INLINE (keep)** | filter |
| 44 | Set a baseline | Reports → Measurement | `BaselineSection.tsx` | 3 | ALWAYS | **SIDE PANEL** "Set a baseline" | Slice 7 step 5 (bfdc328): a second baseline with the same name and period is refused with 409 `baseline_exists`, shown in the existing panel; no new form and no presentation change. |
| 45 | Compare with a baseline | Reports → Measurement | `ComparisonSection.tsx` | 1 | ALWAYS | **INLINE (keep)** | view choice |

### F. Practice setup
| # | Form | Screen | Code | Fields | Today | Proposed | Notes |
|---|---|---|---|---|---|---|---|
| 46 | Practice information | Practice configuration → Practice | `PracticeTab.tsx` | 6 | ALWAYS (settings) | **INLINE settings (keep)**, with Save at the end | the page's purpose |
| 47 | Visit workflow | Practice configuration → Practice | `VisitWorkflowPanel.tsx` | 2 | ALWAYS (settings) | **INLINE settings (keep)** | |
| 47b | Date format | Practice configuration → Practice | `DateFormatPanel.tsx` | 3 | ALWAYS (settings) | **INLINE settings (keep)** | ALV-N027 slice 8 step 2 (PD-37; form guard review R03): added with the practice date-format setting; inline like row 47, its own save. |
| 47c | Late arrivals and no-shows | Practice configuration → Calendar and reminders | `LateNoShowSettingsPanel.tsx` | 5 | ALWAYS (settings) | **INLINE settings (keep)** | ALV-N032 S4/S5 (owner 2026-12-11: classify under the existing rule before packaging): practice settings like rows 47 and 47b; inline on its tab, its own save, conflict banner. |
| 47d | Confirmation reminders | Practice configuration → Calendar and reminders | `ReminderSettingsPanel.tsx` | 3 | ALWAYS (settings) | **INLINE settings (keep)** | ALV-N028 preflight G4 (U-110/U-113; owner decision 2026-12-10: classify in the preflight): ALV-N031 practice settings like rows 47, 47b and 47c; inline on its tab, its own save, conflict banner. |
| 47e | Practice calendar: opening days and closures | Practice configuration → Calendar and reminders | `PracticeCalendarPanel.tsx` | ~5 | ALWAYS (settings) | **INLINE settings (keep)** | ALV-N028 preflight G4 (U-110/U-113; owner decision 2026-12-10: classify in the preflight): ALV-N031 practice settings on the same tab as rows 47c and 47d; its own saves and confirmation. |
| 48 | Add or edit: location, operatory, appointment type, staff member, provider (5 tabs, one shared component) | Practice configuration | `ConfigEntityPanel.tsx` | 2-5 | BTN-INLINE, ROW-INLINE (form below the list; it scrolls to the form since slice 2, F-020) | **SIDE PANEL** (one change covers all 5 tabs) | Slice 6: Part B (a70d04d): the provider form's Specialty is a catalogue select with custom text; same side panel, no new form. |
| 49 | Inactivate or reactivate a configuration record | Practice configuration | `ConfigEntityPanel.tsx` | 0 | ROW-INLINE confirm | **DIALOG** | Slice 6: Part F (5dd675f): user-facing wording is "Deactivate". |
| 50 | Staff: confirm inactivation (the login is disabled too), unlink a login | Practice configuration → Staff | `StaffLoginDialogs.tsx` | 0-1 | ROW-INLINE | **DIALOG** | Slice 6: Part F (5dd675f): user-facing wording is "Deactivate". |
| 51 | Staff: create a login for a legacy record | Practice configuration → Staff | `StaffMemberDialogs.tsx` | 2 | ROW-INLINE | **SIDE PANEL** | |
| 52 | Temporary password, shown once | Staff, Security administration | `StaffMemberDialogs.tsx` (`TemporaryPasswordPanel`) | 0 | inline panel | **inside the SIDE PANEL that created it** | not a form |
| 53 | Add blocked time | Practice configuration → Availability | `AvailabilityTab.tsx` | 4 | ALWAYS (under the list) | **SIDE PANEL** "Add blocked time" | |
| 54 | Sign-in screen: background and display mode | Practice configuration → Sign-in screen | `SignInScreenTab.tsx` | ~5 | ALWAYS (settings) | **INLINE settings (keep)** | |
| 55 | Add a background image | Practice configuration → Sign-in screen | `AddBackgroundForm.tsx` | 4 | BTN-INLINE | **SIDE PANEL** | |
| 56 | Procedures: search and filters | Procedures & fees | `ProcedureCatalogPage.tsx` | 4 | ALWAYS | **INLINE (keep)** | filter |
| 57 | Add a procedure / change a procedure | Procedures & fees | `ProcedureForm.tsx` | 8 | BTN-INLINE (button and form at the END of the list, F-027), ROW-INLINE | **SIDE PANEL**, "Add procedure" button at the top | overlaps F-027 (slice 6) F-027 done in A4 (1a93e6a), pinned in slice 6 Part C. |
| 58 | Inactivate or reactivate a procedure (reason) | Procedures & fees | `ProcedureRow.tsx` (`InactivateForm`), `ReasonForm` | 1-2 | ROW-INLINE | **DIALOG** | Slice 6: Part F (5dd675f): user-facing wording is "Deactivate". |
| 59 | Patient registration requirements | `/admin/patient-registration` | `PatientRegistrationSettingsPage.tsx` | 2 | ALWAYS (settings) | **INLINE settings (keep)** | |
| 60 | Form template editor (new or edit) | Form templates | `TemplateEditor.tsx` | ~10 + questions | the list and the editor share the page | **OWN PAGE** for the editor (`/admin/form-templates/new`, `/:id`) | long form |
| 61 | Recall settings | `/admin/recall` | `RecallSettingsPage.tsx` | 2 | ALWAYS (settings) | **INLINE settings (keep)** | |
| 62 | Add an outside party | Outside parties | `ExternalPartiesPage.tsx` | 3 | ALWAYS (above the list) | **SIDE PANEL** "Add outside party" | edit and inactivate of a party *(to verify)* |
| 63 | Document settings: new category | Document settings | `DocumentSettingsPage.tsx` | 1 | ALWAYS (under the table) | **DIALOG** "Add category" | |
| 64 | Document settings: upload size limit | Document settings | `DocumentSettingsPage.tsx` | 1 | ALWAYS (settings) | **INLINE settings (keep)** | |
| 65 | Document settings: block a file type | Document settings | `DocumentSettingsPage.tsx` | 1 | ALWAYS | **DIALOG** "Block a file type" | |
| 66 | Billing settings: add a payment method | Billing settings page (Practice setup, `/admin/billing-settings`, ManageBilling); moved from the patient Billing tab | `PaymentMethodsSettings.tsx` (rendered by `BillingSettingsPage.tsx`) | 2 | COLLAPSED | **SIDE PANEL** (unchanged) | Slice 4 owner-approved relocation (F-193, N27-S4-02, bac16ea; owner 2026-12-01); A4 evidence section 3 stays frozen and still shows the closure-time location |
| 67 | Clinical note templates: new or edit | Clinical note templates | `TemplateForm.tsx` | 5 | BTN-INLINE, ROW-INLINE | **SIDE PANEL** | |

### G. Administration
| # | Form | Screen | Code | Fields | Today | Proposed | Notes |
|---|---|---|---|---|---|---|---|
| 68 | Transfer Practice Owner | Security administration | `TransferPracticeOwnerDialog.tsx` | 6 | BTN-INLINE (`role=dialog`, but drawn in the page) | **DIALOG** (real modal; it holds a password and a code) | |
| 69 | User details: session timeout | `/admin/users/:id` | `AdminUserDetailPage.tsx` | 1 | ALWAYS | **INLINE settings (keep)** | |
| 70 | User account actions: disable, enable, reissue temporary password, issue reset, revoke sessions | Security administration, user details | `AdminUsersPage.tsx`, `AdminUserDetailPage.tsx` | 0 | inline confirms *(to verify each)* | **DIALOG** | |
| 71 | Permission matrix: change one cell (reason, confirm) | Permission matrix | `CellEditor.tsx` | 3 | appears under the matrix when a cell is chosen | **SIDE PANEL** | |
| 72 | Delegation rules: add a rule, then save | Permission matrix | `DelegationAdminPanel.tsx` | 3 + 2 | ALWAYS | **SIDE PANEL** "Edit delegation rules" | |
| 73 | Document import permission (delegation card) | Permission matrix | `DocumentImportCard.tsx` | 2 | ALWAYS | **SIDE PANEL** | |
| 74 | Remove an invalid policy row | Permission matrix | `PolicyHealthPanel.tsx` | 1 | ROW-INLINE | **DIALOG** | |
| 75 | Audit log filters | Audit log | `AuditLogPage.tsx` | 3 | ALWAYS | **INLINE (keep)** | filter |
| 76a | Break-glass: open one message for review (reason, confirm) (split by the owner on 2026-12-01: 76a) | Notification history | `AdminNotificationsPage.tsx` (`BreakGlassPanel`) | 4 | ALWAYS | **DIALOG** "Open a message for review..." | sensitive, audited |
| 76b | Filter the notification history by status | Notification history | `AdminNotificationsPage.tsx` | 1 | ALWAYS (above the list) | **INLINE (keep)** - a view filter; it saves nothing | Owner-approved supplemental subrow (2026-12-01), outside the original 139-row count |
| 76c | Clear my notification history (confirm) | My notifications | `NotificationsPage.tsx` | 0 | on "Clear history" | **DIALOG** (shared `ConfirmDialog`) "Clear your notification history?" | ALV-N027 slice 5 Part B (Addendum 03 §4.3, review R02): added deliberately; outside the original 139-row count. Nothing is deleted; the notices move to Hidden |
| 77 | Data import: send a file | Data import | `ImportBatchesPage.tsx` | 3 | ALWAYS (above the batch list) | **SIDE PANEL** "Import a file" | |
| 78 | Data import batch: column mapping, commit, row filter | Data import batch | `MappingStep.tsx`, `CommitStep.tsx`, `ImportRowsTable.tsx` | 1-3 each | PAGE (steps) | **OWN PAGE (keep)** | wizard |
| 79 | Document storage | Document storage | `DocumentStoragePage.tsx` | 1 | ALWAYS | **INLINE (keep)** | filter *(to verify)* |
| 80 | Backup settings | Backup & recovery | `BackupSettingsForm.tsx` | 6 | ALWAYS (settings) | **INLINE settings (keep)** | |
| 81 | Set up the recovery key | Backup & recovery | `RecoveryKeyPanel.tsx` | 1 | ALWAYS (and a dialog for the key) | **DIALOG** "Set up recovery key" | password-protected |
| 82 | Restore wizard | Backup & recovery | `RestoreWizard.tsx` | 5 | ALWAYS (steps on the page) | **OWN PAGE** (`/admin/backup/restore`) | wizard |
| 83 | Remove a restore-drill target (password) | Backup & recovery | `BackupLists.tsx` | 1 | ROW-INLINE | **DIALOG** | |

### H. Patient workspace: clinical
| # | Form | Screen | Code | Fields | Today | Proposed | Notes |
|---|---|---|---|---|---|---|---|
| 84 | Add or edit a history, allergy or medication entry | Patient → Clinical (record sections) | `EntryForm.tsx` (used in `ChartSectionPanel`, `SectionPanel`, `RecordSectionCard`, `RecordItemRow`) | up to 6 | BTN-INLINE, ROW-INLINE | **SIDE PANEL** | |
| 85 | Entry status, remove as entered in error (reason) | Patient → Clinical | `ChartSectionPanel.tsx` (`StatusForm`, `RemoveForm`), `ReasonForm` in `RecordItemRow` | 1 | ROW-INLINE | **DIALOG** | |
| 86 | Start a note (choose a template) | Patient → Clinical notes | `NotesPanel.tsx` | 1 | ALWAYS | **DIALOG** "New note" (choose a template) | |
| 87 | Note editor (sections, add a section) | Patient → encounter | `NoteEditor.tsx`, `NotesPanel.tsx` | many | the note page | **OWN PAGE (keep)** | the document itself |
| 88 | Record vital signs | Encounter | `VitalsPanel.tsx` | 3 | ALWAYS while the note is editable | **SIDE PANEL** "Record vital signs" | |
| 89 | Void a vital-signs entry | Encounter | `VitalsPanel.tsx` | 1 | ROW-INLINE | **DIALOG** | |
| 90 | Add an addendum | Finalized encounter | `AddendumPanel.tsx` | 2 | ALWAYS (under the note) | **SIDE PANEL** "Add an addendum" | |
| 91 | Record a diagnosis | Patient → Diagnoses | `DiagnosisForm.tsx` + `DiagnosisStructureFields` | ~9 | ALWAYS | **SIDE PANEL** (wide) "Record a diagnosis" | |
| 92 | Correct a diagnosis | Patient → Diagnoses row | `DiagnosisForm.tsx` | ~9 | ROW-INLINE | **SIDE PANEL** | |
| 93 | Amend a diagnosis | Patient → Diagnoses row | `DiagnosisAmendForm.tsx` | 2 | ROW-INLINE | **SIDE PANEL** | |
| 94 | Link a diagnosis | Patient → Diagnoses row | `DiagnosisLinkForm.tsx` | 1 | ROW-INLINE | **DIALOG** | |
| 95 | Withdraw, resolve, reactivate a diagnosis (reason) | Patient → Diagnoses row | `DiagnosisReasonForm.tsx` | 1 | ROW-INLINE | **DIALOG** | |
| 96 | Record a tooth finding | Patient → Odontogram → tooth | `RecordFindingForm.tsx` | 3 | BTN-INLINE (in the tooth detail) | **SIDE PANEL** | |
| 97 | Withdraw a finding (reason) | Odontogram → tooth | `FindingRow.tsx` + `ReasonForm` | 1 | ROW-INLINE | **DIALOG** | |
| 98 | Add a condition type | Odontogram → catalogue | `ConditionTypesPanel.tsx` (`ConditionTypeForm`) | 2 | BTN-INLINE inside a COLLAPSED section | **SIDE PANEL** | |
| 99 | Retire or reactivate a condition type (reason) | Odontogram → catalogue | `ConditionTypesPanel.tsx` + `ReasonForm` | 1 | ROW-INLINE | **DIALOG** | |
| 100 | Perio step-by-step entry (site, tooth controls, extras) | Patient → Perio | `PerioEntryForm.tsx`, `PerioToothControls.tsx`, `PerioSessionPanel.tsx`, `PerioGrid.tsx` | 5 + 2 | ALWAYS while charting | **INLINE (keep)** | charting is the screen's purpose |
| 101 | Link a perio chart to a record | Perio history | `PerioChartExtras.tsx` (`PerioChartLinks`) | 3 | ALWAYS (under the chart) | **DIALOG** "Link this chart" | |
| 102 | Discard a chart in progress | Perio | `PerioSessionPanel.tsx` | 0 | inline `role=dialog` | **DIALOG** (real modal) | |
| 103 | Add or edit a safety alert | Patient → Safety | `SafetyForms.tsx` (`AlertForm`) | 5 | BTN-INLINE, ROW-INLINE | **SIDE PANEL** | |
| 104 | Resolve or reopen an alert (reason) | Patient → Safety | `SafetyEntryRow.tsx` + `ReasonForm` | 1 | ROW-INLINE | **DIALOG** | |
| 105 | Request a clearance | Patient → Safety | `SafetyPanel.tsx` (`ClearanceRequestForm`) | 3 | BTN-INLINE | **SIDE PANEL** | |
| 106 | Clearance: receive, attach a document, resolve, cancel | Patient → Safety | `ClearanceCard.tsx` + `ReasonForm`, `DocumentPicker` | 1-2 | ROW-INLINE | **DIALOG** | |
| 107 | Prescribe a medication (quick form) | Patient → Prescriptions | `PrescriptionForm.tsx` | 5 | ALWAYS | **SIDE PANEL** "Prescribe" - *or leave for the prescription story (D-04)* | owner decision |
| 108 | Prescription composer (draft) | Patient → Prescriptions | `DraftComposer.tsx` | ~10 | BTN-INLINE | **OWN PAGE** - *or leave for D-04* | long form |
| 109 | Finalized prescriptions filter | Patient → Prescriptions | `PrescriptionRecordList.tsx` | 1 | ALWAYS | **INLINE (keep)** | filter |

### I. Patient workspace: treatment plan
| # | Form | Screen | Code | Fields | Today | Proposed | Notes |
|---|---|---|---|---|---|---|---|
| 110 | Create a treatment plan (with phases) | Patient → Treatment plan | `TreatmentPlanForm.tsx` + `TreatmentPlanPhaseEditor`, `TreatmentPlanItemFields` | 1 + items | ALWAYS (the D-08 example) | **SIDE PANEL** (wide) "Create treatment plan" | |
| 111 | Add a procedure to a plan | Plan card | `TreatmentPlanAddItemForm.tsx` | ~4 | BTN-INLINE | **SIDE PANEL** | |
| 112 | Rename a plan | Plan card | `TreatmentPlanActions.tsx` (`RenameForm`) | 1-2 | BTN-INLINE | **DIALOG** | |
| 113 | Revise a plan | Plan card | `TreatmentPlanReviseForm.tsx` | 2 | BTN-INLINE | **SIDE PANEL** | |
| 114 | Set the reference code | Plan card | `TreatmentPlanReferenceCodeForm.tsx` | 1 | BTN-INLINE | **DIALOG** | |
| 115 | Accept or decline a plan or a procedure | Plan card, procedure row | `TreatmentPlanDecisionForm.tsx` | 2 | BTN-INLINE, ROW-INLINE | **DIALOG** | |
| 116 | Withdraw a plan or a procedure (reason) | Plan card, procedure row | `TreatmentPlanReasonForm.tsx` | 1 | BTN-INLINE, ROW-INLINE | **DIALOG** | |
| 117 | Target date of a procedure | Procedure row | `TreatmentPlanScheduleForm.tsx` | 1 | ROW-INLINE | **DIALOG** | |
| 118a | Link or unlink an appointment (treatment-plan side) | Procedure row | `TreatmentPlanAppointmentLink.tsx` | 1 | ROW-INLINE | **DIALOG** | Split from row 118 by the owner on 2026-12-01 (U-078); done in F5 (502a60d) |
| 118b | Unlink a procedure from an appointment (appointment side) | Calendar appointment drawer, "Treatment this appointment books" | `AppointmentTreatment.tsx` (list and opener), `UnlinkTreatmentStep.tsx` (the reason field), `AppointmentPanel.tsx` (hosts the step) | 1 | ROW-INLINE (reason form under the list) | **SIDE PANEL step** of the appointment drawer | Owner-approved inventory correction (U-078, 2026-12-01), completed before F7 as a corrective sub-slice; F7 itself makes no conversions |
| 119 | Review and complete procedures | Plan card | `TreatmentPlanReviewComplete.tsx` + `CompletionReviewTable` | table | BTN-INLINE | **SIDE PANEL** (wide) | |
| 120 | Adopt an earlier completion | Plan card | `TreatmentPlanAdoptCompletion.tsx` | 5 | BTN-INLINE | **SIDE PANEL** | |
| 121 | Compare two revisions | Plan card | `TreatmentPlanRevisions.tsx` | 2 | BTN-INLINE | **INLINE (keep)** | view choice |
| 122 | Choose the plan for an old diagnosis reference | Review old references | `TreatmentPlanReferences.tsx` (`ChoosePlan`) | 1 | ROW-INLINE | **DIALOG** | |

### J. Patient workspace: documents, forms and billing
| # | Form | Screen | Code | Fields | Today | Proposed | Notes |
|---|---|---|---|---|---|---|---|
| 123 | Import a document | Patient → Documents | `DocumentImportForm.tsx` + `DocumentContextFields` | 4 | ALWAYS | **SIDE PANEL** "Import a document" | |
| 124 | Document filters and view | Patient → Documents | `DocumentFilters.tsx`, `DocumentsPanel.tsx` | 8 + 1 | ALWAYS | **INLINE (keep)**; the 8 filters fold behind a "Filters" button | |
| 125 | Edit a document | Patient → Documents row | `DocumentEditForm.tsx` | 3 | ROW-INLINE (drawn at the top of the list) | **SIDE PANEL** | |
| 126 | Inactivate a document | Patient → Documents row | `DocumentInactivateForm.tsx` | 1 | ROW-INLINE | **DIALOG** | |
| 127 | Start a form or consent (choose a template) | Patient → Forms | `PatientFormsPanel.tsx` | 1 | ALWAYS | **DIALOG** "Start a form" | |
| 128 | Fill in a form | Patient → form | `PatientFormView.tsx` | template | PAGE (the form route) | **OWN PAGE (keep)** | |
| 129 | Review and sign | Patient → form | `FormSignReview.tsx` | 5 | step on the form page | **OWN PAGE step (keep)** | |
| 130 | Void a form | Patient → form | `FormVoidPanel.tsx` | 1 | BTN-INLINE | **DIALOG** | |
| 131 | Record a payment | Patient → Billing | `BillingPaymentForm.tsx` + `AllocationChooser` | 5 | ALWAYS (whenever a balance is owed) | **SIDE PANEL** "Record a payment" | |
| 132 | Record an adjustment | Patient → Billing | `BillingAdjustmentForm.tsx` | 2 | COLLAPSED | **SIDE PANEL** "Record an adjustment" | |
| 133 | Record who is responsible | Patient → Billing | `BillingResponsibilityPanel.tsx` | 2 | ALWAYS | **SIDE PANEL** "Change responsibility" | |
| 134 | Apply a payment to charges | Billing ledger row | `BillingApplyForm.tsx` | 1 + charges | ROW-INLINE | **SIDE PANEL** | |
| 135 | Refund a payment | Billing ledger row | `BillingRefundForm.tsx` | 3 | ROW-INLINE | **SIDE PANEL** | |
| 136 | Correct an entry (reverse and replace) | Billing ledger row | `BillingCorrectForm.tsx` | 4 | ROW-INLINE | **SIDE PANEL** | |
| 137 | Move what a payment pays | Billing ledger row | `BillingMoveForm.tsx` | 4 | ROW-INLINE | **SIDE PANEL** | |
| 138 | Reverse an entry (reason) | Billing ledger row | `BillingReverseForm.tsx` | 1 | ROW-INLINE | **DIALOG** | |
| 139 | Void a receipt or statement (reason) | Billing → Statements and receipts | `BillingDocuments.tsx` | 1 | ROW-INLINE | **DIALOG** | |

## Supplemental entries (outside the product row count)

Added by the owner on 2026-12-01 for the F7 presentation guard. They are not product rows and do not change the count of product rows.

| # | Form | Screen | Code | Disposition | Notes |
|---|---|---|---|---|---|
| S1 | Design-system field demonstration | Component Showcase (development only, `/showcase`) | `ShowcasePage.tsx` | **PAGE** (dev-only own page) | Interactive field demonstration; persists nothing |

## Totals of the proposal
| Proposed | Rows | Of which shown open today (ALWAYS) |
|---|---|---|
| SIDE PANEL | 54 (4 of them already are: #8, 24, 25, 30) | 17 (#14, 15, 26, 44, 53, 62, 72, 73, 77, 88, 90, 91, 107, 110, 123, 131, 133) |
| DIALOG | 40 | 8 (#39, 63, 65, 76, 81, 86, 101, 127) |
| OWN PAGE | 20 (13 of them already are) | 2 (#12, 82) |
| INLINE (keep: filters, view switches, settings, charting) | 25 | n/a |
| **All rows** | **139** | 27 create or action forms shown open today |

Counted by script from the table above, not by hand.

## Decisions for the owner
1. **The four patterns and the five rules above.** Accept them, or change one.
2. **Row 42 (reply to a message):** keep the reply under the thread, as email does, or use a side panel?
3. **Rows 107-108 (prescriptions):** convert them now, or leave them to the separate prescription story (D-04)?
4. **Row 12 (patient details):** a read-only view plus an "Edit details" own page, or keep the tab as an always-open edit form?
5. **Scope and order.** This is 139 rows, of which about 100 change presentation, far larger than S3-11's one line, and R05's PKG-14 rule says a large redesign is done one pattern at a time. Proposed order, each step with its own focused tests and a real-browser check:
   - one shared side-panel component and one shared dialog component;
   - then the side-panel conversions, area by area (patient workspace first, then setup, then administration);
   - then the dialogs.

   Whether this stays in ALV-N027, as an amended S3-11, or becomes its own story is the owner's call. It needs an amendment and review either way.
6. **Rows marked *(to verify)*:** #21, 62 (edit and inactivate of a party), 70 and 79. They are checked when the amendment is written.
