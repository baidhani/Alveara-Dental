# ALV-N027 Amendment A4 — S3-11 Form Presentation (R01, for independent review)

**Date:** 2026-11-28
**Session:** CC-20261123-q4vn
**Status:** DRAFT R01. No conversion code may be written until this amendment is ACCEPTED.
**Code read at:** `963f7db` (survey at `602953f`; nothing in the client changed between them)
**Inputs:**
- `docs/design/ALV-N027_FORM_INVENTORY.md` (the inventory, 139 rows);
- `docs/design/ALV-N027_S3-11_FORM_PRESENTATION_OWNER_DIRECTION.md` (the owner direction, "OD" below).

This amendment replaces the one-line N27-S3-11 ("Add … buttons") with the application-wide form-presentation work. That work runs inside ALV-N027 as slices F1–F7. Section numbers follow OD §9:

| Section | OD §9 item |
|---|---|
| §1 | 1. verified inventory and final disposition |
| §2 | 2. shared component contracts |
| §3 | 3. F1–F7 file and route membership |
| §4 | 4. preservation and stop conditions |
| §5 | 5. test and evidence map, with run estimates |
| §6 | 6. decision map |

---

## 1. Verified inventory and final disposition

### 1.1 The four rows that needed verification (OD §4.4)

Each row was read in the code at `963f7db`.

| Row | Verified current behaviour | Final disposition |
|---|---|---|
| **21** Patient file and exports (`PatientWorkspacePage.tsx` → `PatientDetailsTab`) | **Not a form.** The section holds two or three buttons: `ExportPatientButton`, `DownloadReadableRecordButton`, and on the Clinical tab `ClinicalRecordCopyButton`. None of them has an input; each just runs its export. The inventory's "1 field" was the tab-layout select of row 22, which is in the same file. | **NOT A FORM. No change.** The buttons stay in the Details view (§1.3, row 12). |
| **62** Outside parties (`ExternalPartiesPage.tsx`) | **62a, add:** a 3-field `<form>` (kind, name, contact) is always shown above the list. **62b, edit:** "Edit" turns the table row into inline inputs for name and contact, with Save and Cancel in the row; the save sends the row's `rowVersion`. **62c, make inactive / make active:** an immediate row action with no confirmation; it sends the `rowVersion` and shows a status line. | **62a → SIDE PANEL** "Add outside party", with the button at the top of the list. **62b → the same SIDE PANEL in edit mode** (name and contact; kind is not editable today and stays so). **62c → KEEP as an immediate action.** It is reversible, and adding a confirmation would add a step that does not exist today (§4.2 P-10). |
| **70** User account actions (`AdminUsersPage.tsx`, `AdminUserDetailPage.tsx`) | **70a, Disable / Enable:** an immediate button on both pages, no confirmation. **70b, Reissue temporary password:** `ConfirmInline` (an in-page `alertdialog`), then `TemporaryPasswordPanel` shows the password once. **70c, Issue password reset:** immediate. **70d, Revoke sessions:** an immediate danger button, no confirmation. **70e, Role:** a `<select>` that saves as soon as it changes, on both pages; it was not listed in the inventory. | **70a, 70c, 70d → KEEP immediate.** They are not forms, and adding a confirmation would change the flow (§4.2 P-10). **70b → DIALOG.** The reissue question becomes the shared confirmation dialog, and the one-time password is shown in that dialog afterwards (§2.4 D-5). **70e → INLINE (keep)**, added as a new row. |
| **79** Document storage (`DocumentStoragePage.tsx`) | **Not a filter.** The page shows a status table and a "Check all stored files" button. A checkbox list selects unreferenced files, with Select all and Select none. Removal asks through an in-page `role="alertdialog"` block. | **79a, status, check and selection → INLINE (keep):** they are the page's purpose. **79b, the removal confirmation → DIALOG** (destructive). |

### 1.2 Corrections to the inventory found while verifying

| Row | Correction |
|---|---|
| 21 | Removed from the form count (not a form). |
| 62 | Split into 62a, 62b and 62c, as in §1.1. |
| 70 | Split into 70a–70e, as in §1.1. 70e is new. |
| 79 | Split into 79a and 79b, as in §1.1. |
| 13, 14/15, 50, 81, 102 | These already use an in-page `alertdialog`: `ConfirmInline` or their own markup. They become the shared dialog in F5. In F1 the shared dialog replaces `ConfirmInline`'s rendering for its callers (§3, F1). |

### 1.3 Final disposition of every row

Rows are as in the inventory, with §1.1 and §1.2 applied. The other columns of the inventory (screen, code file, field count and "today") are adopted as written.

The disposition codes are:

| Code | Meaning |
|---|---|
| **SP** | side panel |
| **SP-W** | wide side panel |
| **SP-step** | a step inside an existing side panel |
| **DLG** | modal dialog |
| **PAGE** | own page |
| **INL** | inline (keep) |
| **KEEP-IMM** | immediate action, unchanged |
| **DEF-D04** | deferred to D-04 |
| **NF** | not a form |
| **DONE** | already conforms; migrated onto the primitive only |

| Area | SP / SP-W | DLG | PAGE | INL | Other |
|---|---|---|---|---|---|
| A Sign-in (1–7) | — | — | 1, 2, 3, 4, 5, 6, 7 (keep) | — | — |
| B Dashboard (8–9) | 9 | — | — | — | 8 DONE |
| C Patients (10–22) | 14, 15 | 13, 16 | 11, 17, 18, 19, 20 (keep); **12 edit page** (§1.4) | 10, 22, **12 read-only view** | 21 NF |
| D Schedule (23–30) | 26, 29 | 28; 25's cancel/undo/keep reasons → **SP-step** (§2.4 D-5), not a stacked dialog | — | 23, 27 | 24, 25, 30 DONE (migrated in F3) |
| E Daily work (31–45) | 32, 34, 35, 36, 37, 41, 44 | 33, 38, 39 | — | 31, 40, 42 (owner OD §4.1), 43, 45 | — |
| F Practice setup (46–67) | 48, 51, 53, 55, 57, 62a, 62b, 66, 67 | 49, 50, 58, 63, 65 | **60 editor** | 46, 47, 54, 56, 59, 61, 64 | 52 in-surface (§2.4 D-5); 62c KEEP-IMM |
| G Administration (68–83) | 71, 72, 73, 77 | 68, 70b, 74, 76, 79b, 81, 83 | 78 (keep); **82 restore** | 69, 70e, 75, 79a, 80 | 70a, 70c, 70d KEEP-IMM |
| H Clinical (84–109) | 84, 88, 90, 91 (W), 92 (W), 93, 96, 98, 103, 105 | 85, 86, 89, 94, 95, 97, 99, 101, 102, 104, 106 | 87 (keep) | 100, 109 | 107, 108 DEF-D04 (OD §4.2) |
| I Treatment plan (110–122) | 110 (W), 111, 113, 119 (W), 120 | 112, 114, 115, 116, 117, 118, 122 | — | 121 | — |
| J Documents, forms, billing (123–139) | 123, 125, 131, 132, 133, 134, 135, 136, 137 | 126, 127, 130, 138, 139 | 128, 129 (keep) | 124 (filters fold behind a "Filters" button: **presentation only**, no filter changes) | — |

The final count is produced by script from this table and recorded in the F7 evidence (§5.4). It is not hand-counted here.

### 1.4 Patient Details (row 12, OD §4.3)

- **Route:** `/patients/:patientId/details/edit`, a child route of the existing `/patients/:patientId` workspace route in `App.tsx`. It sits under the same `RequirePermission permission="ViewPatientRecords"` and keeps the workspace header and the patient in context.
  - `details` does not exist as a segment today, because Details is the workspace's index route. The new child route is the only new segment.
  - In the tab bar (`patientWorkspaceTabs.ts`), Details shows as current while the edit page is open.
- **The Details view** (index route) is read-only. It shows the same fields `PatientFieldsForm` edits today, with the same labels and the same "not recorded" wording, plus the "Patient file and exports" section (row 21) and the household and guarantor sections (rows 14 and 15). "Edit details" is shown only to someone allowed to edit today; it uses the same gate the current form uses.
- **The edit page** reuses `PatientDetailsPanel`'s form, validation, save call, concurrency handling and error mapping unchanged.
  - Save success and Cancel both navigate back to `/patients/:patientId`.
  - Unsaved input is protected by the existing `useUnsavedChangesWarning` and `NavigationGuard`.
  - A deep link or refresh of the edit URL loads the patient and the form.
  - A merged or inactive patient follows the same rules the current tab applies; nothing new is added.
- **Inactivate and reactivate (row 13)** leave the edit form and become a DLG action on the Details view, with the same call and the same wording.

---

## 2. Shared component contracts

### 2.1 Ownership and location

| Module | Role |
|---|---|
| `src/alveara-client/src/components/surface/` | The new folder; one owner for every panel and dialog. |
| `SidePanel.tsx` | The side-panel primitive. |
| `ModalDialog.tsx` | The dialog primitive. |
| `ConfirmDialog.tsx` | A thin confirmation built on `ModalDialog`. It replaces `ConfirmInline`'s rendering. |
| `SurfaceFooter.tsx` | The common action footer. |
| `useSurface.ts` | The single "one surface at a time" coordinator and the dirty-state hook. |
| `focusTrap.ts` | Focus entry, containment and restoration. |
| `Surface.css` | Styling. It is lifted from `.cal-drawer` in `Calendar.css`; Calendar then uses it (F3). |

- **No new dependency:** no focus-trap library, no UI kit. The native `<dialog>` element is **not** used. jsdom does not implement `showModal`, and the existing vitest suite runs in jsdom, so the primitives are plain elements with ARIA. Background isolation uses the `inert` attribute, which React 19 supports and which applies to the application root sibling.
- **No module creates its own panel or dialog shell** after F1. `TransferPracticeOwnerDialog`, `RestoreWizard`'s dialog shell, `AddPracticeOwnerPanel`, `.cal-drawer` and the in-page `alertdialog` blocks move onto these primitives in the slice that touches them.

### 2.2 `SidePanel`

```ts
interface SidePanelProps {
  open: boolean;
  title: string;                 // visible heading; also the accessible name (aria-labelledby)
  description?: string;          // optional; wired with aria-describedby
  width?: "normal" | "wide";     // normal ≈ 28rem, wide ≈ 44rem; full width below 40rem viewport
  dirty: boolean;                // the form reports it; drives the discard step (2.4)
  onClose: () => void;           // called only after the close is allowed (clean, or discard chosen)
  footer: React.ReactNode;       // normally <SurfaceFooter …/>
  busy?: boolean;                // a save is pending: close, Escape and footer buttons are disabled
  children: React.ReactNode;     // the unchanged form body
}
```

- It is **modal** by default: a dimmed backdrop, `aria-modal="true"`, `role="dialog"`, `inert` on the rest of the application, and focus contained.
- The one exception is the Calendar and Visit Board context panels, which take `modal={false}`. This is review question Q-1 in §6.2.
- It renders into a portal on `document.body`, so it never clips inside a scrolling list.
- Clicking the backdrop counts as Cancel: the same dirty rule applies, and nothing closes silently.

### 2.3 `ModalDialog`, `ConfirmDialog`, `SurfaceFooter`

```ts
interface ModalDialogProps {
  open: boolean;
  title: string;                 // aria-labelledby
  description?: string;          // aria-describedby
  role?: "dialog" | "alertdialog"; // alertdialog for destructive/irreversible questions
  dirty?: boolean;               // a reason box counts; default false
  busy?: boolean;
  onClose: () => void;
  footer: React.ReactNode;
  children?: React.ReactNode;    // e.g. the unchanged reason field
}
interface ConfirmDialogProps {   // replaces ConfirmInline's markup; same props it has today
  title: string; message: string; confirmLabel: string; cancelLabel: string;
  onAnswer: (confirmed: boolean) => void; busy?: boolean; destructive?: boolean;
}
interface SurfaceFooterProps {
  primaryLabel: string;          // names the action ("Withdraw diagnosis"), never "OK"
  onCancel: () => void;
  primaryVariant?: "primary" | "danger";
  primaryType?: "submit" | "button";  // submit when the body is a <form>
  form?: string;                 // id of the <form> the submit belongs to
  busy?: boolean; busyLabel?: string; // "Saving…"; the button stays disabled while busy
}
```

- `ConfirmDialog` keeps `ConfirmInline`'s current safe default: the **Cancel button gets the initial focus**, so Enter or a stray click never confirms by accident. `ConfirmInline` is kept as a re-export alias until its last caller is migrated, so callers change one at a time.
- Destructive styling is the existing `Button variant="danger"`. No new colour tokens are added; the surfaces use the existing `--color-*`, `--space-*` and `--font-size-*` tokens.

### 2.4 Behaviour rules (OD §3, rules 1–13)

| ID | Rule | Implementation |
|---|---|---|
| D-1 | Open on request only (OD 1, 2) | A surface renders only when `open` is true. Every caller starts closed. The only rows open by default are the INL rows listed in §1.3. |
| D-2 | Clean close (OD 3) | Cancel, Escape, the close button and a backdrop click all call `onClose` at once when `dirty` is false. |
| D-3 | Dirty close (OD 4, 11) | When `dirty` is true, a close attempt does **not** open a second modal. The surface shows a **discard step inside itself**: an in-surface `alertdialog` region saying "You have unsaved changes." with **Keep editing** (focused) and **Discard changes** (danger). Keep editing returns focus to the field that had it. Opening another surface while one is dirty first runs this same step on the open surface (`useSurface` coordinator). The existing `window.confirm` (`confirmDiscard`) is not used inside surfaces. Route navigation keeps the app-wide `NavigationGuard`, because the surface registers its dirty state through `useUnsavedChangesWarning`. |
| D-4 | Focus (OD 5) | On open, focus goes to the first invalid field, else the first field, else the title (`tabIndex=-1`). Tab and Shift+Tab cycle inside the surface. On close, focus returns to the element that opened it. If that element no longer exists (for example a row that was removed), focus goes to the list's heading. |
| D-5 | Nested actions (OD §6, F5) | **No stacked modals.** An action that starts inside an open surface becomes a **step of that surface**: its content is replaced by the step, with Back to return. Examples are a reason step in the Calendar appointment panel (row 25) and the one-time temporary password after a create (rows 8, 51, 52, 70b). This is the pattern `AppointmentPanel` already uses (`mode`). One surface is open at a time (OD §2.1). |
| D-6 | Semantics (OD 6) | `role="dialog"`, or `alertdialog` for destructive confirmations, with `aria-modal`, `aria-labelledby` set to the title and `aria-describedby` set to the description. The background is `inert`, and the page behind does not scroll. |
| D-7 | Validation (OD 7) | Unchanged. Each form keeps its own `FormField` errors (`aria-describedby`) and server-error mapping. After a refused submit, focus goes to the error summary (`role="alert"`) if the form has one, else to the first invalid field. That is the existing behaviour; the surface does not take focus away from it. |
| D-8 | Close after save (OD 8) | `onSaved` closes the surface unless the caller moves to a next step (D-5). |
| D-9 | Status announcement (OD 9) | After a save, the existing `notify("success", "<what> saved.")` live region (`Notification.tsx`, `role="status"`, `aria-live="polite"`) announces it. Each conversion keeps its existing success wording where it has one. |
| D-10 | Changed row (OD 10) | The new or changed row is scrolled into view and gets a visible **"Just saved"** text label next to the existing highlight, for 8 seconds. It does not rely on colour alone. |
| D-11 | Narrow width (OD 12) | Below a 40rem viewport the panel takes the full width and height, the footer sticks to the bottom and the body scrolls. Nothing clips horizontally. Checked in the browser at 375 px. |
| D-12 | Pending save (OD 13) | While `busy`, the primary button is disabled and shows "Saving…", and close and Escape are blocked. Loading, refusal and retry use the existing state patterns (`LoadingState`, `ErrorState`, the form's own error banner). Nothing is duplicated. |

### 2.5 The test harness every conversion uses

`src/alveara-client/src/test/surfaceHarness.ts` exports helpers that every conversion test calls:

- `openSurface(user, buttonName)`: clicks the opener and asserts the surface is open with that title.
- `expectFocusInside(surface)`.
- `expectClosedAndFocusReturned(opener)`.
- `closeDirty(user)`: Escape, then asserts the discard step.
- `expectSingleSubmit(fetchMock)`.

Every converted form's existing tests are updated **only** by adding the opening step (`openSurface`) before they fill the form. No assertion is deleted or loosened (§4.2 P-9).

---

## 3. Slice membership F1–F7

Paths are relative to `src/alveara-client/src/`. Each slice is one or more commits with its own focused tests and its own browser proof (§5). The order is fixed by OD §7.

| Slice | Rows | Files |
|---|---|---|
| **F1 Foundation** | Primitives; representative conversions 62a/62b (SP), 70b (DLG), 8 (DONE → migrated), and every `ConfirmInline` caller's rendering (13, 14/15 confirms, 70b) through the alias | new `components/surface/*`, `test/surfaceHarness.ts`; `pages/externalcases/ExternalPartiesPage.tsx`; `pages/AdminUserDetailPage.tsx`; `pages/dashboard/AddPracticeOwnerPanel.tsx`; `components/ConfirmInline.tsx` (becomes the alias) |
| **F2 Patient-workspace panels** | 14, 15, 34, 35, 36, 84, 88, 90, 91, 92, 93, 96, 98, 103, 105, 110, 111, 113, 119, 120, 123, 125, 131, 132, 133, 134, 135, 136, 137; 124's Filters fold | `pages/HouseholdGuarantorPanel.tsx`; `pages/followups/{FollowUpForm,PatientRecallCard}.tsx`; `pages/externalcases/NewCaseForm.tsx`; `pages/clinical/{EntryForm,ChartSectionPanel,AddendumPanel}.tsx` and the record-section callers; `pages/clinical/notes/VitalsPanel.tsx`; `pages/diagnosis/{DiagnosisForm,DiagnosisAmendForm}.tsx`; `pages/odontogram/{RecordFindingForm,ConditionTypesPanel}.tsx`; `pages/safety/{SafetyForms,SafetyPanel}.tsx`; `pages/treatmentplan/{TreatmentPlanForm,TreatmentPlanAddItemForm,TreatmentPlanReviseForm,TreatmentPlanReviewComplete,TreatmentPlanAdoptCompletion}.tsx`; `pages/documents/{DocumentImportForm,DocumentEditForm,DocumentsPanel,DocumentFilters}.tsx`; `pages/billing/{BillingPaymentForm,BillingAdjustmentForm,BillingResponsibilityPanel,BillingApplyForm,BillingRefundForm,BillingCorrectForm,BillingMoveForm}.tsx`. **Excluded:** 107, 108 (D-04), 100 (charting). |
| **F3 Practice and scheduling panels** | 26, 29, 48, 51, 53, 55, 57, 66, 67; 24, 25, 30 migrated onto `SidePanel` | `pages/scheduling/SchedulePage.tsx` (reuses the Calendar's `NewAppointmentPanel` and does not build a second booking form); `pages/flow/VisitCardView.tsx`; `pages/calendar/{CalendarPage,AppointmentPanel,NewAppointmentPanel}.tsx`, `Calendar.css` (the drawer CSS moves into `Surface.css`); `pages/flow/{FlowBoardPage,CheckoutPanel}.tsx`; `components/ConfigEntityPanel.tsx` (5 tabs); `pages/configuration/{StaffMemberDialogs,AvailabilityTab,AddBackgroundForm}.tsx`; `pages/procedures/ProcedureForm.tsx`, `pages/ProcedureCatalogPage.tsx` (also F-027: the Add button moves to the top); `pages/billing/PaymentMethodsSettings.tsx` (in its slice-4 home, F-193, if that has landed; otherwise where it is); `pages/clinical/notes/TemplateForm.tsx` |
| **F4 Daily-work and admin panels** | 9, 32, 37, 41, 44, 71, 72, 73, 77 | `pages/dashboard/PracticeOwnerNotice.tsx`; `pages/followups/QueueRowEditor.tsx`; `pages/externalcases/CaseEditForm.tsx`; `pages/notifications/ComposeMessage.tsx` (new message only; the reply stays inline, row 42); `pages/reports/BaselineSection.tsx`; `pages/permissions/{CellEditor,DelegationAdminPanel,DocumentImportCard}.tsx`; `pages/imports/ImportBatchesPage.tsx` |
| **F5 Dialogs** | 13, 16, 28, 33, 38, 39, 49, 50, 58, 63, 65, 68, 74, 76, 79b, 81, 83, 85, 86, 89, 94, 95, 97, 99, 101, 102, 104, 106, 112, 114–118, 122, 126, 127, 130, 138, 139; 25's reasons as SP-step | `pages/PatientDetailsPanel.tsx`; `pages/patientmerge/PatientMergePage.tsx`; `pages/flow/VisitCardView.tsx`; `pages/followups/FollowUpActionForm.tsx`; `pages/externalcases/{CaseStatusForm,CaseDocumentsSection}.tsx`; `components/ConfigEntityPanel.tsx`; `pages/configuration/StaffLoginDialogs.tsx`; `pages/procedures/ProcedureRow.tsx`; `pages/documents/{DocumentSettingsPage,DocumentStoragePage,DocumentInactivateForm}.tsx`; `pages/TransferPracticeOwnerDialog.tsx`; `pages/permissions/PolicyHealthPanel.tsx`; `pages/notifications/AdminNotificationsPage.tsx`; `pages/backup/{RecoveryKeyPanel,BackupLists}.tsx`; `pages/clinical/ChartSectionPanel.tsx` and the `RecordItemRow` reason; `pages/clinical/notes/{NotesPanel,VitalsPanel}.tsx`; `pages/diagnosis/{DiagnosisLinkForm,DiagnosisReasonForm}.tsx`; `pages/odontogram/{FindingRow,ConditionTypesPanel}.tsx`; `pages/perio/{PerioChartExtras,PerioSessionPanel}.tsx`; `pages/safety/{SafetyEntryRow,ClearanceCard}.tsx`; `pages/treatmentplan/{TreatmentPlanActions,TreatmentPlanReferenceCodeForm,TreatmentPlanDecisionForm,TreatmentPlanReasonForm,TreatmentPlanScheduleForm,TreatmentPlanAppointmentLink,TreatmentPlanReferences}.tsx`; `pages/forms/{PatientFormsPanel,FormVoidPanel}.tsx`; `pages/billing/{BillingReverseForm,BillingDocuments}.tsx`; the shared `ReasonForm` |
| **F6 Own pages** | 12 (view + `/patients/:patientId/details/edit`), 60 (`/admin/form-templates/new`, `/admin/form-templates/:templateId`), 82 (`/admin/backup/restore`) | `App.tsx` (3 new routes under the existing permission guards); `app/patientWorkspaceTabs.ts`; `pages/PatientWorkspacePage.tsx`, `pages/PatientDetailsPanel.tsx`, a new read-only `PatientDetailsView.tsx`; `pages/forms/TemplateEditor.tsx` and its list page; `pages/backup/RestoreWizard.tsx` and its host page. The guards copy the existing ones exactly; F6 checks them against the server permission of each route's existing calls before freezing. |
| **F7 Sweep** | all | No new conversions. `docs/design/ALV-N027_FORM_PRESENTATION_EVIDENCE.md` maps every row to its final state and commit. A script proves no `<form>` outside an INL row renders without an opener. Walkthrough updates. |

Each slice records any row it cannot convert without breaking §4. That row is **BLOCKED** and goes to the owner and reviewer. The slice continues with the others.

---

## 4. Preservation and stop conditions

### 4.1 Out of scope (OD §5, adopted verbatim)

The following do not change:

- APIs and their contracts;
- the schema and stored data;
- permissions and default grants;
- authorization;
- clinical, scheduling, financial and security rules;
- validation and required fields;
- idempotency and concurrency (row versions are sent exactly as today);
- audit events and their content;
- defaults, calculations and state transitions;
- the meaning of every action word.

Rows 107 and 108 are not touched.

### 4.2 Preservation rules

| ID | Rule |
|---|---|
| P-1 | The form body moves into the surface **unchanged**: fields, labels, hints, autofill, order, defaults and error text. |
| P-2 | The submit handler, the request payload and the success and refusal handling are unchanged. A representative test per slice compares the request body before and after (§5.2). |
| P-3 | An opener is shown under exactly the permission check that guards the form today. A hidden opener makes no request. |
| P-4 | Concurrency: the `rowVersion` the surface sends is the one the row showed when the surface opened, as today. A stale save shows the existing conflict banner inside the surface. |
| P-5 | The idempotency keys and pending-save guards in existing forms stay. D-12 adds the disabled button only where the form lacks it. |
| P-6 | Success wording and the status message stay. D-9 and D-10 add the announcement and the "Just saved" label where missing. |
| P-7 | Inline rows (INL) and immediate actions (KEEP-IMM) are not touched. |
| P-8 | Existing conforming surfaces (rows 8, 24, 25, 30) are migrated onto the primitive without changing their behaviour. |
| P-9 | Existing tests are updated only by adding the opening step. A test that fails for any other reason is diagnosed, not loosened. |
| P-10 | No confirmation is **added** to an action that has none today (62c, 70a, 70c, 70d). Any such need is logged as an unassigned finding (U-nnn). |

### 4.3 Stop conditions

Any of these makes the row BLOCKED, and the row stays as it is until the owner and reviewer decide:

- a conversion needs an API, permission or business-rule change;
- a form cannot be moved without changing its validation or submit order;
- a nested action needs a second modal that D-5 cannot express;
- a route guard in F6 would differ from the existing one;
- the Calendar drawer's behaviour would change beyond Q-1's decision.

---

## 5. Test and evidence map

### 5.1 F1 primitive tests (vitest, jsdom)

`components/surface/SidePanel.test.tsx`, `ModalDialog.test.tsx`, `ConfirmDialog.test.tsx` and `useSurface.test.tsx` cover:

1. keyboard open, Tab containment, Escape and Cancel;
2. clean close versus the dirty discard step: Keep editing restores focus, Discard closes;
3. focus entry and restoration, including when the opener was removed;
4. title and description wiring, `aria-modal`, and `inert` on the background;
5. busy: no close, no double submit;
6. one surface at a time, and a second open while the first is dirty;
7. the ConfirmDialog default focus is Cancel.

The narrow-width layout is asserted in the browser, not in jsdom.

### 5.2 Per-conversion tests

For every converted row, in its existing test file or a new one:

1. the opener is present and the form is not shown before it is clicked;
2. a successful save closes the surface, announces it and labels the row;
3. a refused save keeps the surface open with the input kept and the error connected;
4. a permission-hidden opener makes no request (P-3);
5. for one representative form per slice, the request payload is equal to a recorded baseline (P-2).

### 5.3 Browser proof (Playwright)

Each slice adds one spec, `e2e/form-presentation-F<n>.spec.ts`, against the mocked UI configuration (`playwright.config.ts`, the existing mocked suite). It proves each pattern the slice introduces:

- open, fill, save, close;
- Escape, dirty discard, focus return;
- 375 px width with no horizontal scroll.

For F2, F3 and F6, one existing **real-backend** spec per area is re-run after it has been updated with the opening step: `workspace`, `billing-ledger`, `calendar`, `schedule` and `patients`, as each slice needs.

### 5.4 Estimated focused run groups

Estimates come from the measured durations of 2026-11 and the 5-minute rule:

| Group | Estimate | Permission |
|---|---|---|
| F1 surface unit tests + ExternalParties + AdminUserDetail + AddPracticeOwnerPanel vitest | ≈ 10–20 s | no ask |
| F1 browser spec (mocked) | ≈ 30 s | no ask |
| Per area in F2–F5: the converted components' vitest files | ≈ 5–40 s each group | no ask |
| Per slice mocked Playwright spec | ≈ 30–60 s | no ask |
| Updated real-backend specs, one config at a time | **unknown per config, to be measured once.** I estimate 1–6 min each | **ask first** when unmeasured or over 5 min |
| tsc (`-p tsconfig.app.json`) + vite build per slice | ≈ 10 s | no ask |
| Full vitest (≈ 160 s) | under 5 min | run once per slice end, no ask |
| Full mocked Playwright (≈ 25 s) | under 5 min | run once per slice end, no ask |
| Backend `dotnet test` | **not needed.** No server file changes; any server change is a stop (§4.3) | — |

F7 runs the full vitest and the full mocked Playwright suite once on the final tree, and the updated real-backend specs once each, asking first for any group over 5 minutes. ALV-N028 remains the broad regression (OD §8).

### 5.5 Evidence per slice

Each slice records:

- the PROGRESS.md entry;
- the run routes with their expected and actual durations;
- the inventory map for its rows (converted, unchanged, deferred, blocked);
- the browser spec result;
- for F6, a deep-link and refresh check for each new route.

---

## 6. Decision map and open review questions

### 6.1 Owner direction → where it is satisfied

| OD section | Satisfied in |
|---|---|
| §1 inside ALV-N027, no later story, basic S3-11 paused | This amendment replaces S3-11; F1–F7 run before later ALV-N027 add/edit work (§3) |
| §2.1 side panel | §2.2, D-1, D-11; one surface at a time in D-5 and `useSurface` |
| §2.2 modal dialog | §2.3; `primaryLabel` names the action; danger variant |
| §2.3 own page | §1.4, F6 routes, Back/Cancel, patient context |
| §2.4 inline | §1.3 INL column; row 42 inline |
| §3 rules 1–13 | D-1 to D-12 (rule 1–2 → D-1; 3 → D-2; 4, 11 → D-3; 5 → D-4; 6 → D-6; 7 → D-7; 8 → D-8; 9 → D-9; 10 → D-10; 12 → D-11; 13 → D-12) |
| §4.1 row 42 | §1.3 E, INL; F4 excludes the reply |
| §4.2 rows 107–108 | DEF-D04; excluded in F2 and §4.1 |
| §4.3 row 12 | §1.4, F6 |
| §4.4 rows 21, 62, 70, 79 | §1.1 |
| §5 scope boundaries | §4 |
| §6 one primitive pair, Calendar reuse, API, focus, nesting, announcements, footer, tokens, harness | §2.1–2.5 (nesting D-5, harness 2.5) |
| §7 slices F1–F7 in order | §3 |
| §8 evidence and tests | §5 |
| §9 items 1–6 | §1–§6 |

### 6.2 Questions for the reviewer and owner

- **Q-1, Calendar and Visit Board panels: modal or not.** These panels are non-modal today: while the appointment panel is open, you can click another appointment in the grid and the panel switches to it. A fully modal panel would remove that.
  - Recommendation: keep them **non-modal**, `modal={false}`, as a documented exception for these two context panels only. The grid is the thing being worked on, and changing it would change scheduling behaviour (§4.3).
  - Every other panel is modal.
- **Q-2, the discard step inside the surface (D-3) instead of `window.confirm`.** Recommendation: accept. It is accessible, it does not stack, and it matches OD rule 4's "discard versus continue". Route navigation keeps the existing guard.
- **Q-3, row 124's "Filters" fold.** It changes presentation only. Recommendation: include it in F2, with the eight filters and their behaviour unchanged. Alternatively it can be left fully inline.
- **Q-4, immediate actions without a confirmation (62c, 70a, 70c, 70d).** Revoke sessions (70d) in particular is a danger action with no confirmation. Recommendation: leave all four unchanged under P-10, and log 70d as an unassigned finding for the owner to assign.
