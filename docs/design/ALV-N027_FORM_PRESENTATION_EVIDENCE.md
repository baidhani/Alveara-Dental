# ALV-N027 Amendment A4 R03: form presentation evidence (F7)

Session CC-20261123-q4vn, 2026-12-01. The final map of every inventory row (`docs/design/ALV-N027_FORM_INVENTORY.md`) to its code, its presentation-guard classification and the A4 commits that changed it. F7 itself made no conversions; row 118b was an owner-approved inventory correction completed before F7 (bab94a1).

## 1. How this file is produced (reproducible)

- **Row count:** `node scripts/formInventoryCount.mjs` (exit 0 required). It fails on a missing row, a duplicated id, a row both whole and split, or split letters with gaps. Result on the final inventory:

```
{
  "file": "docs/design/ALV-N027_FORM_INVENTORY.md",
  "productRows": 139,
  "productLineItems": 140,
  "splitRows": [
    "76(a)",
    "118(ab)"
  ],
  "supplemental": [
    "76b",
    "S1"
  ]
}
```

  139 product rows (140 line items: row 118 is split into 118a and 118b; row 76's product row is 76a); supplemental entries 76b and S1 are outside the product count.
- **Row map (section 3):** `node scripts/formPresentationEvidence.mjs`. For every row it lists the code files the inventory names, their classification by the presentation guard, the A4 commits that changed those files (or, for a field piece, the files that render it), and the A4 commits whose message names the row. Nothing is inferred; a row without an A4 commit says "none".
- **Presentation guard:** `src/alveara-client/src/test/formPresentationGuard.test.ts` with `src/alveara-client/src/test/formPresentationAllowlist.json` (107 entries: 57 field pieces with checked consumer chains, 5 SHARED_FIELD_DEFINITION, the rest PAGE, INL and DEF-D04). It runs in the ordinary client unit suite.

## 2. Final-state rules and owner decisions

A row's final state is the inventory's **Proposed** presentation, except where an owner decision recorded below changed it:

| Rows | Final state | Decision |
|---|---|---|
| 12 (and 14, 15) | Read-only Details + own edit page; Household & guarantor stay in their own tab | F6, owner 2026-11-30 (A4 R03 §1.4 corrected) |
| 25, 28b | Calendar drawer steps (Reschedule, Change provider or room, Complete visit); board-owned Complete confirmation | U-071, owner 2026-11-30 |
| 118a / 118b | Plan-side link/unlink dialog (F5); appointment-side unlink as a drawer reason step | U-078, owner 2026-12-01 (row 118 split) |
| 49 | No confirmation added where none existed | owner 2026-11-29 (F5 row classifications) |
| 139 | Not applicable (no void action; immutable replacement flow) | owner 2026-11-29 |
| 107, 108 | Excluded (D-04) | A4 R03 §3 |
| 100 | Inline: charting is the screen's purpose (PerioComparisonPanel's display filter included) | A4 R03; owner 2026-12-01 |
| 42, 124 | Inline (reply under the thread; document filters, U-056 separate) | owner decisions in A4 R03 |
| 62c, 70a, 70c, 70d | Immediate actions kept; missing confirmations logged as U-057 | A4 R03 P-10 |
| 70e | Role selector inline | A4 R03 §1.1 |
| 76a / 76b | Break-glass review dialog / history status filter inline (supplemental) | owner 2026-12-01 (row 76 split) |
| S1 | ShowcasePage: development-only own page, persists nothing | owner 2026-12-01 (supplemental) |
| F3 exceptions | `docs/design/ALV-N027_A4_F3_OWNER_EXCEPTIONS.md` | owner, F3 |

## 3. Row map (generated)

| Row | Form | Proposed (inventory) | Code files | Guard classification | A4 commits changing the files | A4 commits naming the row |
|---|---|---|---|---|---|---|
| 1 | Sign in | **OWN PAGE (keep)** | LoginPage.tsx | LoginPage.tsx: PAGE | none | none |
| 2 | Authenticator code | **OWN PAGE (keep)** | MfaChallengePage.tsx | MfaChallengePage.tsx: PAGE | none | none |
| 3 | Reset password | **OWN PAGE (keep)** | ResetPasswordPage.tsx | ResetPasswordPage.tsx: PAGE | none | none |
| 4 | Change password (forced or voluntary) | **OWN PAGE (keep)** | ChangePasswordPage.tsx | ChangePasswordPage.tsx: PAGE | none | none |
| 5 | First-run setup | **OWN PAGE (keep)** | SetupPage.tsx | SetupPage.tsx: PAGE | none | none |
| 6 | Deployment Administrator recovery | **OWN PAGE (keep)** | RecoveryPage.tsx | RecoveryPage.tsx: PAGE | none | none |
| 7 | MFA set-up: enter the code (2 forms) | **OWN PAGE (keep)** | MfaSettingsPage.tsx | MfaSettingsPage.tsx: PAGE | none | none |
| 8 | Add Practice Owner | **SIDE PANEL (done in S3-02)** | AddPracticeOwnerPanel.tsx | AddPracticeOwnerPanel.tsx: surface | ddaebb0, dc8f22f | none |
| 9 | Designate the Practice Owner (upgraded practices) | **SIDE PANEL** | PracticeOwnerNotice.tsx | PracticeOwnerNotice.tsx: surface | 4f4b099 | 4f4b099 |
| 10 | Search patients | **INLINE (keep)** | PatientSearchPage.tsx | PatientSearchPage.tsx: INL | none | none |
| 11 | Register patient | **OWN PAGE (keep)** | PatientRegistrationPage.tsx | PatientRegistrationPage.tsx: PAGE | none | none |
| 12 | Patient details (edit demographics and contact) | **Read-only view + "Edit details" → OWN PAGE** (`/patients/:id/details/edit`, Back and Save) | PatientDetailsPanel.tsx | PatientDetailsPanel.tsx: PAGE | 37d06ae, f8337ca | 37d06ae |
| 13 | Inactivate or reactivate patient | **DIALOG** | PatientDetailsPanel.tsx | PatientDetailsPanel.tsx: PAGE | 37d06ae, f8337ca | f8337ca |
| 14 | Set guarantor (responsible party) | **SIDE PANEL** "Set guarantor" | HouseholdGuarantorPanel.tsx | HouseholdGuarantorPanel.tsx: surface | a8a1f80 | a8a1f80 |
| 15 | Add household member, set relationship | **SIDE PANEL** "Add household member" | HouseholdGuarantorPanel.tsx | HouseholdGuarantorPanel.tsx: surface | a8a1f80 | none |
| 16 | Duplicate patients: dismiss pair (reason) | **DIALOG** | PatientMergePage.tsx | PatientMergePage.tsx: no field group | f8337ca | f8337ca |
| 17 | Merge review | **OWN PAGE (keep)** | MergeReview.tsx | MergeReview.tsx: PAGE | none | none |
| 18 | Undo a merge | **OWN PAGE (keep)** | UnmergeReview.tsx | UnmergeReview.tsx: PAGE | none | none |
| 19 | Import a patient (file) | **OWN PAGE (keep)** | PatientImportPage.tsx | PatientImportPage.tsx: PAGE | none | none |
| 20 | Export patient data | **OWN PAGE (keep)** | ExportCenterPage.tsx | ExportCenterPage.tsx: PAGE | none | none |
| 21 | Patient file and exports (workspace section) | **INLINE (keep)** | PatientWorkspacePage.tsx | PatientWorkspacePage.tsx: INL | 37d06ae | none |
| 22 | Tab layout | **INLINE (keep)** | PatientWorkspacePage.tsx | PatientWorkspacePage.tsx: INL | 37d06ae | none |
| 23 | Calendar date, provider and view | **INLINE (keep)** | CalendarPage.tsx | CalendarPage.tsx: surface | c4f4157, a205d22 | none |
| 24 | Book an appointment | **SIDE PANEL (keep)** | NewAppointmentPanel.tsx | NewAppointmentPanel.tsx: FIELD_PIECE | 8df957c, 52370f4, c4f4157, a205d22 | none |
| 25 | Appointment: reschedule, note, cancel (`CancelForm`), assign (`AssignPanel`), undo check-in, keep despite block (`ReasonForm`), unlink treatment | **SIDE PANEL steps (keep)**; the cancel, undo and keep reasons become a **DIALOG** over the panel | AppointmentPanel.tsx | AppointmentPanel.tsx: FIELD_PIECE | bab94a1, 9e94f04, c4f4157, a205d22 | 9e94f04, c4f4157 |
| 26 | Schedule page: book an appointment | **SIDE PANEL** "Book an appointment" (the same panel as the Calendar) | SchedulePage.tsx | SchedulePage.tsx: surface | 8df957c, 52370f4 | none |
| 27 | Visit board date | **INLINE (keep)** | FlowBoardPage.tsx | FlowBoardPage.tsx: INL | 9e94f04, c4f4157 | none |
| 28 | Visit card: undo check-in, keep despite block | **DIALOG** | VisitCardView.tsx | VisitCardView.tsx: surface | 9e94f04, c4f4157, 5da9e9d | c4f4157 |
| 29 | Visit card: assign provider or room | **SIDE PANEL** | VisitCardView.tsx | VisitCardView.tsx: surface | 9e94f04, c4f4157, 5da9e9d | none |
| 30 | Checkout: record an outcome | **SIDE PANEL steps (keep)** | CheckoutPanel.tsx | CheckoutPanel.tsx: FIELD_PIECE | bab94a1, 9e94f04, c4f4157, a205d22, 5da9e9d | none |
| 31 | Work queue filters | **INLINE (keep)** | WorkQueuePage.tsx | WorkQueuePage.tsx: surface | 4f4b099 | none |
| 32 | Change owner and priority | **SIDE PANEL** | QueueRowEditor.tsx | QueueRowEditor.tsx: FIELD_PIECE | 4f4b099 | 4f4b099 |
| 33 | Complete or cancel a follow-up | **DIALOG** | FollowUpActionForm.tsx | FollowUpActionForm.tsx: surface | 486d21d | 486d21d |
| 34 | New or edit a follow-up | **SIDE PANEL** | FollowUpForm.tsx | FollowUpForm.tsx: FIELD_PIECE | ddaebb0 | none |
| 35 | Arrange this patient's recall | **SIDE PANEL** | PatientRecallCard.tsx | PatientRecallCard.tsx: surface | ddaebb0 | none |
| 36 | New referral or lab case | **SIDE PANEL** | NewCaseForm.tsx | NewCaseForm.tsx: FIELD_PIECE | ddaebb0 | none |
| 37 | Edit a case | **SIDE PANEL** | CaseEditForm.tsx | CaseEditForm.tsx: FIELD_PIECE | 4f4b099 | 4f4b099 |
| 38 | Move a case to a status (with note) | **DIALOG** | CaseStatusForm.tsx | CaseStatusForm.tsx: surface | 486d21d | 486d21d |
| 39 | Link another document to a case | **DIALOG** "Link a document" | CaseDocumentsSection.tsx | CaseDocumentsSection.tsx: surface | 486d21d | 486d21d |
| 40 | Referrals and labs filters | **INLINE (keep)** | ExternalCasesPage.tsx | ExternalCasesPage.tsx: INL | none | none |
| 41 | New message | **SIDE PANEL** | ComposeMessage.tsx | ComposeMessage.tsx: FIELD_PIECE | 7bb5585, 4f4b099 | 4f4b099 |
| 42 | Reply to a message | **INLINE under the thread (keep)** - *owner decision*; the alternative is a side panel | ComposeMessage.tsx | ComposeMessage.tsx: FIELD_PIECE | 7bb5585, 4f4b099 | 37d06ae |
| 43 | Report filters | **INLINE (keep)** | ReportFilterBar.tsx | ReportFilterBar.tsx: INL | none | none |
| 44 | Set a baseline | **SIDE PANEL** "Set a baseline" | BaselineSection.tsx | BaselineSection.tsx: surface | 4f4b099 | 4f4b099 |
| 45 | Compare with a baseline | **INLINE (keep)** | ComparisonSection.tsx | ComparisonSection.tsx: INL | none | none |
| 46 | Practice information | **INLINE settings (keep)**, with Save at the end | PracticeTab.tsx | PracticeTab.tsx: INL | none | none |
| 47 | Visit workflow | **INLINE settings (keep)** | VisitWorkflowPanel.tsx | VisitWorkflowPanel.tsx: INL | none | none |
| 48 | Add or edit: location, operatory, appointment type, staff member, provider (5 tabs, one shared component) | **SIDE PANEL** (one change covers all 5 tabs) | ConfigEntityPanel.tsx | ConfigEntityPanel.tsx: surface | 8df957c, 02d5719 | none |
| 49 | Inactivate or reactivate a configuration record | **DIALOG** | ConfigEntityPanel.tsx | ConfigEntityPanel.tsx: surface | 8df957c, 02d5719 | 5447bd7 |
| 50 | Staff: confirm inactivation (the login is disabled too), unlink a login | **DIALOG** | StaffLoginDialogs.tsx | StaffLoginDialogs.tsx: surface | 5447bd7 | 5447bd7 |
| 51 | Staff: create a login for a legacy record | **SIDE PANEL** | StaffMemberDialogs.tsx | StaffMemberDialogs.tsx: surface | 8df957c, 78ace5c | none |
| 52 | Temporary password, shown once | **inside the SIDE PANEL that created it** | StaffMemberDialogs.tsx | StaffMemberDialogs.tsx: surface | 8df957c, 78ace5c | 8df957c |
| 53 | Add blocked time | **SIDE PANEL** "Add blocked time" | AvailabilityTab.tsx | AvailabilityTab.tsx: surface | 78ace5c | none |
| 54 | Sign-in screen: background and display mode | **INLINE settings (keep)** | SignInScreenTab.tsx | SignInScreenTab.tsx: surface | 78ace5c | none |
| 55 | Add a background image | **SIDE PANEL** | AddBackgroundForm.tsx | AddBackgroundForm.tsx: FIELD_PIECE | 78ace5c | none |
| 56 | Procedures: search and filters | **INLINE (keep)** | ProcedureCatalogPage.tsx | ProcedureCatalogPage.tsx: surface | 1a93e6a | none |
| 57 | Add a procedure / change a procedure | **SIDE PANEL**, "Add procedure" button at the top | ProcedureForm.tsx | ProcedureForm.tsx: FIELD_PIECE | 1a93e6a, 5447bd7 | 1a93e6a |
| 58 | Inactivate or reactivate a procedure (reason) | **DIALOG** | ProcedureRow.tsx | ProcedureRow.tsx: surface | 5447bd7, 1a93e6a | 5447bd7 |
| 59 | Patient registration requirements | **INLINE settings (keep)** | PatientRegistrationSettingsPage.tsx | PatientRegistrationSettingsPage.tsx: INL | none | none |
| 60 | Form template editor (new or edit) | **OWN PAGE** for the editor (`/admin/form-templates/new`, `/:id`) | TemplateEditor.tsx | TemplateEditor.tsx: PAGE | 06a9932 | 06a9932 |
| 61 | Recall settings | **INLINE settings (keep)** | RecallSettingsPage.tsx | RecallSettingsPage.tsx: INL | none | none |
| 62 | Add an outside party | **SIDE PANEL** "Add outside party" | ExternalPartiesPage.tsx | ExternalPartiesPage.tsx: no field group | dc8f22f | none |
| 63 | Document settings: new category | **DIALOG** "Add category" | DocumentSettingsPage.tsx | DocumentSettingsPage.tsx: surface | f1c5cff | f1c5cff |
| 64 | Document settings: upload size limit | **INLINE settings (keep)** | DocumentSettingsPage.tsx | DocumentSettingsPage.tsx: surface | f1c5cff | none |
| 65 | Document settings: block a file type | **DIALOG** "Block a file type" | DocumentSettingsPage.tsx | DocumentSettingsPage.tsx: surface | f1c5cff | f1c5cff |
| 66 | Billing settings: add a payment method | **SIDE PANEL** | PaymentMethodsSettings.tsx | PaymentMethodsSettings.tsx: surface | 1a93e6a | 1a93e6a |
| 67 | Clinical note templates: new or edit | **SIDE PANEL** | TemplateForm.tsx | TemplateForm.tsx: FIELD_PIECE | 1a93e6a | 1a93e6a |
| 68 | Transfer Practice Owner | **DIALOG** (real modal; it holds a password and a code) | TransferPracticeOwnerDialog.tsx | TransferPracticeOwnerDialog.tsx: surface | fbbb20d | fbbb20d |
| 69 | User details: session timeout | **INLINE settings (keep)** | AdminUserDetailPage.tsx | AdminUserDetailPage.tsx: surface | dc8f22f | none |
| 70 | User account actions: disable, enable, reissue temporary password, issue reset, revoke sessions | **DIALOG** | AdminUsersPage.tsx, AdminUserDetailPage.tsx | AdminUsersPage.tsx: INL; AdminUserDetailPage.tsx: surface | fbbb20d, dc8f22f | none |
| 71 | Permission matrix: change one cell (reason, confirm) | **SIDE PANEL** | CellEditor.tsx | CellEditor.tsx: FIELD_PIECE | 7bb5585, fbbb20d | 7bb5585 |
| 72 | Delegation rules: add a rule, then save | **SIDE PANEL** "Edit delegation rules" | DelegationAdminPanel.tsx | DelegationAdminPanel.tsx: surface | 7bb5585 | 7bb5585 |
| 73 | Document import permission (delegation card) | **SIDE PANEL** | DocumentImportCard.tsx | DocumentImportCard.tsx: surface | 7bb5585 | 7bb5585 |
| 74 | Remove an invalid policy row | **DIALOG** | PolicyHealthPanel.tsx | PolicyHealthPanel.tsx: surface | fbbb20d | fbbb20d |
| 75 | Audit log filters | **INLINE (keep)** | AuditLogPage.tsx | AuditLogPage.tsx: INL | none | none |
| 76a | Break-glass: open one message for review (reason, confirm) (split by the owner on 2026-12-01: 76a) | **DIALOG** "Open a message for review..." | AdminNotificationsPage.tsx | AdminNotificationsPage.tsx: INL | fbbb20d | none |
| 76b | Filter the notification history by status | **INLINE (keep)** - a view filter; it saves nothing | AdminNotificationsPage.tsx | AdminNotificationsPage.tsx: INL | fbbb20d | none |
| 77 | Data import: send a file | **SIDE PANEL** "Import a file" | ImportBatchesPage.tsx | ImportBatchesPage.tsx: surface | 7bb5585 | 7bb5585 |
| 78 | Data import batch: column mapping, commit, row filter | **OWN PAGE (keep)** | MappingStep.tsx, CommitStep.tsx, ImportRowsTable.tsx | MappingStep.tsx: PAGE; CommitStep.tsx: PAGE; ImportRowsTable.tsx: PAGE | none | none |
| 79 | Document storage | **INLINE (keep)** | DocumentStoragePage.tsx | DocumentStoragePage.tsx: surface | b1ba5dc | none |
| 80 | Backup settings | **INLINE settings (keep)** | BackupSettingsForm.tsx | BackupSettingsForm.tsx: INL | none | none |
| 81 | Set up the recovery key | **DIALOG** "Set up recovery key" | RecoveryKeyPanel.tsx | RecoveryKeyPanel.tsx: surface | b1ba5dc | b1ba5dc |
| 82 | Restore wizard | **OWN PAGE** (`/admin/backup/restore`) | RestoreWizard.tsx | RestoreWizard.tsx: PAGE | 9948940 | 9948940 |
| 83 | Remove a restore-drill target (password) | **DIALOG** | BackupLists.tsx | BackupLists.tsx: surface | 9948940, b1ba5dc | b1ba5dc |
| 84 | Add or edit a history, allergy or medication entry | **SIDE PANEL** | EntryForm.tsx | EntryForm.tsx: FIELD_PIECE | 368994a | 368994a |
| 85 | Entry status, remove as entered in error (reason) | **DIALOG** | ChartSectionPanel.tsx | ChartSectionPanel.tsx: surface | 42f423b, 368994a | 42f423b |
| 86 | Start a note (choose a template) | **DIALOG** "New note" (choose a template) | NotesPanel.tsx | NotesPanel.tsx: surface | 42f423b | 42f423b |
| 87 | Note editor (sections, add a section) | **OWN PAGE (keep)** | NoteEditor.tsx, NotesPanel.tsx | NoteEditor.tsx: PAGE; NotesPanel.tsx: surface | 42f423b | none |
| 88 | Record vital signs | **SIDE PANEL** "Record vital signs" | VitalsPanel.tsx | VitalsPanel.tsx: surface | 42f423b, 368994a | 368994a |
| 89 | Void a vital-signs entry | **DIALOG** | VitalsPanel.tsx | VitalsPanel.tsx: surface | 42f423b, 368994a | 42f423b |
| 90 | Add an addendum | **SIDE PANEL** "Add an addendum" | AddendumPanel.tsx | AddendumPanel.tsx: surface | 368994a | 368994a |
| 91 | Record a diagnosis | **SIDE PANEL** (wide) "Record a diagnosis" | DiagnosisForm.tsx | DiagnosisForm.tsx: FIELD_PIECE | 7f49ece, 3cd3c65 | none |
| 92 | Correct a diagnosis | **SIDE PANEL** | DiagnosisForm.tsx | DiagnosisForm.tsx: FIELD_PIECE | 7f49ece, 3cd3c65 | none |
| 93 | Amend a diagnosis | **SIDE PANEL** | DiagnosisAmendForm.tsx | DiagnosisAmendForm.tsx: FIELD_PIECE | 7f49ece, 3cd3c65 | none |
| 94 | Link a diagnosis | **DIALOG** | DiagnosisLinkForm.tsx | DiagnosisLinkForm.tsx: FIELD_PIECE | 3cd3c65, 7f49ece | 3cd3c65 |
| 95 | Withdraw, resolve, reactivate a diagnosis (reason) | **DIALOG** | DiagnosisReasonForm.tsx | DiagnosisReasonForm.tsx: FIELD_PIECE | 3cd3c65, 7f49ece | 3cd3c65 |
| 96 | Record a tooth finding | **SIDE PANEL** | RecordFindingForm.tsx | RecordFindingForm.tsx: FIELD_PIECE | 971276d | none |
| 97 | Withdraw a finding (reason) | **DIALOG** | FindingRow.tsx | FindingRow.tsx: surface | 694ee6e, 3cd3c65, 971276d | 3cd3c65 |
| 98 | Add a condition type | **SIDE PANEL** | ConditionTypesPanel.tsx | ConditionTypesPanel.tsx: surface | 694ee6e, 3cd3c65, 971276d | none |
| 99 | Retire or reactivate a condition type (reason) | **DIALOG** | ConditionTypesPanel.tsx | ConditionTypesPanel.tsx: surface | 694ee6e, 3cd3c65, 971276d | 3cd3c65 |
| 100 | Perio step-by-step entry (site, tooth controls, extras) | **INLINE (keep)** | PerioEntryForm.tsx, PerioToothControls.tsx, PerioSessionPanel.tsx, PerioGrid.tsx | PerioEntryForm.tsx: INL; PerioToothControls.tsx: INL; PerioSessionPanel.tsx: surface; PerioGrid.tsx: INL | 18a84ce | none |
| 101 | Link a perio chart to a record | **DIALOG** "Link this chart" | PerioChartExtras.tsx | PerioChartExtras.tsx: surface | 18a84ce | 18a84ce |
| 102 | Discard a chart in progress | **DIALOG** (real modal) | PerioSessionPanel.tsx | PerioSessionPanel.tsx: surface | 18a84ce | 18a84ce |
| 103 | Add or edit a safety alert | **SIDE PANEL** | SafetyForms.tsx | SafetyForms.tsx: FIELD_PIECE | 694ee6e, 3cd3c65, 971276d, 5447bd7, 1a93e6a, ee7705b, e77b354 | none |
| 104 | Resolve or reopen an alert (reason) | **DIALOG** | SafetyEntryRow.tsx | SafetyEntryRow.tsx: surface | 694ee6e, ee7705b, e77b354 | ee7705b |
| 105 | Request a clearance | **SIDE PANEL** | SafetyPanel.tsx | SafetyPanel.tsx: surface | 694ee6e, ee7705b, e77b354 | none |
| 106 | Clearance: receive, attach a document, resolve, cancel | **DIALOG** | ClearanceCard.tsx | ClearanceCard.tsx: surface | 694ee6e, ee7705b, e77b354 | ee7705b |
| 107 | Prescribe a medication (quick form) | **SIDE PANEL** "Prescribe" - *or leave for the prescription story (D-04)* | PrescriptionForm.tsx | PrescriptionForm.tsx: DEF-D04 | none | none |
| 108 | Prescription composer (draft) | **OWN PAGE** - *or leave for D-04* | DraftComposer.tsx | DraftComposer.tsx: DEF-D04 | none | none |
| 109 | Finalized prescriptions filter | **INLINE (keep)** | PrescriptionRecordList.tsx | PrescriptionRecordList.tsx: INL | none | none |
| 110 | Create a treatment plan (with phases) | **SIDE PANEL** (wide) "Create treatment plan" | TreatmentPlanForm.tsx | TreatmentPlanForm.tsx: FIELD_PIECE | a0d8253, d8604d8 | none |
| 111 | Add a procedure to a plan | **SIDE PANEL** | TreatmentPlanAddItemForm.tsx | TreatmentPlanAddItemForm.tsx: FIELD_PIECE | a0d8253, 502a60d, d8604d8 | none |
| 112 | Rename a plan | **DIALOG** | TreatmentPlanActions.tsx | TreatmentPlanActions.tsx: surface | 502a60d, d8604d8, a0d8253 | d8604d8 |
| 113 | Revise a plan | **SIDE PANEL** | TreatmentPlanReviseForm.tsx | TreatmentPlanReviseForm.tsx: FIELD_PIECE | a0d8253, 502a60d, d8604d8 | none |
| 114 | Set the reference code | **DIALOG** | TreatmentPlanReferenceCodeForm.tsx | TreatmentPlanReferenceCodeForm.tsx: FIELD_PIECE | d8604d8, 502a60d, a0d8253 | d8604d8 |
| 115 | Accept or decline a plan or a procedure | **DIALOG** | TreatmentPlanDecisionForm.tsx | TreatmentPlanDecisionForm.tsx: FIELD_PIECE | 502a60d, d8604d8, a0d8253 | 502a60d |
| 116 | Withdraw a plan or a procedure (reason) | **DIALOG** | TreatmentPlanReasonForm.tsx | TreatmentPlanReasonForm.tsx: FIELD_PIECE | d8604d8, 502a60d, a0d8253 | d8604d8 |
| 117 | Target date of a procedure | **DIALOG** | TreatmentPlanScheduleForm.tsx | TreatmentPlanScheduleForm.tsx: FIELD_PIECE | 502a60d | 502a60d |
| 118a | Link or unlink an appointment (treatment-plan side) | **DIALOG** | TreatmentPlanAppointmentLink.tsx | TreatmentPlanAppointmentLink.tsx: FIELD_PIECE | 502a60d | none |
| 118b | Unlink a procedure from an appointment (appointment side) | **SIDE PANEL step** of the appointment drawer | AppointmentTreatment.tsx, UnlinkTreatmentStep.tsx, AppointmentPanel.tsx | AppointmentTreatment.tsx: no field group; UnlinkTreatmentStep.tsx: FIELD_PIECE; AppointmentPanel.tsx: FIELD_PIECE | bab94a1, 9e94f04, c4f4157, a205d22 | bab94a1 |
| 119 | Review and complete procedures | **SIDE PANEL** (wide) | TreatmentPlanReviewComplete.tsx | TreatmentPlanReviewComplete.tsx: FIELD_PIECE | a0d8253, 502a60d, d8604d8 | none |
| 120 | Adopt an earlier completion | **SIDE PANEL** | TreatmentPlanAdoptCompletion.tsx | TreatmentPlanAdoptCompletion.tsx: FIELD_PIECE | a0d8253, 502a60d, d8604d8 | none |
| 121 | Compare two revisions | **INLINE (keep)** | TreatmentPlanRevisions.tsx | TreatmentPlanRevisions.tsx: INL | none | none |
| 122 | Choose the plan for an old diagnosis reference | **DIALOG** | TreatmentPlanReferences.tsx | TreatmentPlanReferences.tsx: surface | 502a60d | 502a60d |
| 123 | Import a document | **SIDE PANEL** "Import a document" | DocumentImportForm.tsx | DocumentImportForm.tsx: FIELD_PIECE | b6f20c2, f1c5cff | none |
| 124 | Document filters and view | **INLINE (keep)**; the 8 filters fold behind a "Filters" button | DocumentFilters.tsx, DocumentsPanel.tsx | DocumentFilters.tsx: INL; DocumentsPanel.tsx: surface | f1c5cff, b6f20c2 | none |
| 125 | Edit a document | **SIDE PANEL** | DocumentEditForm.tsx | DocumentEditForm.tsx: FIELD_PIECE | b6f20c2, f1c5cff | none |
| 126 | Inactivate a document | **DIALOG** | DocumentInactivateForm.tsx | DocumentInactivateForm.tsx: FIELD_PIECE | f1c5cff, b6f20c2 | f1c5cff |
| 127 | Start a form or consent (choose a template) | **DIALOG** "Start a form" | PatientFormsPanel.tsx | PatientFormsPanel.tsx: surface | 9f1b747 | 9f1b747 |
| 128 | Fill in a form | **OWN PAGE (keep)** | PatientFormView.tsx | PatientFormView.tsx: PAGE | 9f1b747 | none |
| 129 | Review and sign | **OWN PAGE step (keep)** | FormSignReview.tsx | FormSignReview.tsx: PAGE | none | none |
| 130 | Void a form | **DIALOG** | FormVoidPanel.tsx | FormVoidPanel.tsx: surface | 9f1b747 | 9f1b747 |
| 131 | Record a payment | **SIDE PANEL** "Record a payment" | BillingPaymentForm.tsx | BillingPaymentForm.tsx: FIELD_PIECE | 0b42449, 2defef2 | none |
| 132 | Record an adjustment | **SIDE PANEL** "Record an adjustment" | BillingAdjustmentForm.tsx | BillingAdjustmentForm.tsx: FIELD_PIECE | 0b42449, 2defef2 | none |
| 133 | Record who is responsible | **SIDE PANEL** "Change responsibility" | BillingResponsibilityPanel.tsx | BillingResponsibilityPanel.tsx: surface | 0b42449 | none |
| 134 | Apply a payment to charges | **SIDE PANEL** | BillingApplyForm.tsx | BillingApplyForm.tsx: FIELD_PIECE | 0b42449, 2defef2 | none |
| 135 | Refund a payment | **SIDE PANEL** | BillingRefundForm.tsx | BillingRefundForm.tsx: FIELD_PIECE | 0b42449, 2defef2 | none |
| 136 | Correct an entry (reverse and replace) | **SIDE PANEL** | BillingCorrectForm.tsx | BillingCorrectForm.tsx: FIELD_PIECE | 0b42449, 2defef2 | none |
| 137 | Move what a payment pays | **SIDE PANEL** | BillingMoveForm.tsx | BillingMoveForm.tsx: FIELD_PIECE | 0b42449, 2defef2 | none |
| 138 | Reverse an entry (reason) | **DIALOG** | BillingReverseForm.tsx | BillingReverseForm.tsx: FIELD_PIECE | 2defef2, 0b42449 | 2defef2 |
| 139 | Void a receipt or statement (reason) | **DIALOG** | BillingDocuments.tsx | BillingDocuments.tsx: FIELD_PIECE | 2defef2, 0b42449 | 2defef2 |
| S1 | Design-system field demonstration |  | ShowcasePage.tsx | ShowcasePage.tsx: PAGE | none | none |

## 4. Guard negative control (A4 R03 §5.1 item 11)

On 2026-12-01 an unclassified `<input>` was planted in `src/pages/DashboardPage.tsx`; the guard failed with `src/pages/DashboardPage.tsx: a form or field group that is neither in a surface nor in the allowlist` (exit 1; output kept). The file was restored from its saved copy and its git blob hash verified unchanged (`3d41b480a4f380fd1a209c74d45ac62cf21ccae5` before and after, no diff); the guard then passed (7/7).

## 5. Limit

The guard is a text scan: it proves that every form or field group is classified, not that it is hidden until asked for. Runtime visibility is proven by each conversion's rendered tests (A4 R03 §5.2 item 1) and walkthroughs, recorded per slice in PROGRESS.md and the F5/F6 evidence files.

## 6. Owner-approved corrections after the A4 closure

Sections 1-5 are the A4 closure record (735e3d7) and are not rewritten. Later changes to the guard's allowlist are recorded here.

| Date | Change | Decision | Effect |
|---|---|---|---|
| 2026-12-01 | **Row 139 (`BillingDocuments.tsx`): FIELD_PIECE (consumer `BillingPanel.tsx`) → INL.** The replacement-reason step is shown inline, inside the replacement preview, only after "Issue a replacement for receipt N…" is chosen; it is not the void action row 139 originally described (none exists). | Owner, 2026-12-01 (ALV-N027 slice 4 Part 1), citing the approved F5 row-139 classification (`docs/design/ALV-N027_A4_F5_ROW_CLASSIFICATIONS.md`, owner 2026-11-29). | The entry no longer lists a consumer. It had passed the guard only because `BillingPanel.tsx` rendered side panels for other forms; that weakness is logged separately as **U-080** and was not hidden by naming another consumer. Allowlist after the change: 107 entries, 56 field pieces (was 57), one more INL. |
| 2026-12-01 | Billing forms of rows 131-138 (`BillingAdjustmentForm`, `BillingApplyForm`, `BillingCorrectForm`, `BillingMoveForm`, `BillingPaymentForm`, `BillingRefundForm`, `BillingReverseForm`): declared consumer `BillingPanel.tsx` → `BillingAccountSection.tsx`. | Slice 4 Part 1 (D-09 billing sub-tabs), as proposed and approved 2026-12-01. | The forms moved file unchanged with their side panels and dialog; their presentation is unchanged. |

**Section 3 is not regenerated.** On 735e3d7 its output already differs at row 118b (d029e5d, the closure-correction commit, names the row), and the script follows a field piece's *current* consumers, so after slice 4 it would drop A4 commits 2defef2 and 0b42449 from rows 131-138 and show row 139 as INL with no commits. Regenerating would silently rewrite the closure record. Logged as **U-082**. Current output: `node scripts/formPresentationEvidence.mjs` (18 changed lines against section 3 after slice 4 Part 1, 2 of them the pre-existing 118b difference).

**Owner decision (2026-12-01, U-082):**
- Section 3 is a **frozen closure record** of 735e3d7. It is not regenerated, and its historical commit attribution is not rewritten, during slice 4 or later.
- The current generator is **unsuitable for reproducing a historical closure snapshot**. Its output depends on the Git history and the consumers at the time it runs, not on the commit it describes. The A4 rule "section 3 equals the script output" therefore held only at the moment of closure.
- U-082 stays open for a focused tooling correction: produce the evidence as of a recorded commit, or consume a frozen manifest.
- Slice 4 updates only its own evidence (`ALV-N027_S4_PART1_EVIDENCE.md` and later parts) and the explicit corrections in this section.
