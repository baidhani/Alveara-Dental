# ALV-N027 Amendment A4 R01 Review — S3-11 Form Presentation

**Review attempt:** AMENDMENT-A4-R01  
**Reviewed artifact:** `docs/design/ALV-N027_AMENDMENT_A4_S3-11_FORM_PRESENTATION.md`  
**Decision:** **CHANGES_REQUIRED**  
**Date:** 2026-11-28

## Ruling

Amendment A4 R01 is a strong and substantially complete design for keeping the application-wide form-presentation work inside ALV-N027. Its pattern taxonomy, F1–F7 execution order, presentation-only boundary, prescription deferral, Patient Details direction, focus/dirty-state requirements and focused evidence strategy are accepted in principle.

Implementation must not begin from R01. Resolve the owner questions as ruled below and correct the three contract/proof gaps before returning A4 R02.

## Owner-question rulings

### OQ-1 — Calendar and Visit Board context panels

**Accept the recommendation: keep these two context panels non-modal.**

The schedule grid remains operable so selecting another appointment may replace the panel's context, as it does today. This is a named exception for the Calendar and Visit Board context panels only; all other new side panels are modal unless a later reviewed exception is recorded.

The R02 contract must add `modal?: boolean` to `SidePanelProps` and specify:

- default `modal = true`;
- `modal=true`: backdrop, `aria-modal=true`, background `inert`, focus containment and scroll lock;
- `modal=false`: no `aria-modal`, no inert background and no modal focus trap; focus still enters on open and returns appropriately on close;
- Escape, Cancel, dirty-state protection and pending-save behavior apply in both modes; and
- switching appointments from the grid while the non-modal panel is dirty invokes the same discard/continue decision before replacing its context.

### OQ-2 — In-surface discard step

**Accept the recommendation**, with the semantic correction in CR-2 below. Do not use `window.confirm`, and do not stack a second modal.

### OQ-3 — Document filters

**Leave row 124 fully inline.**

The owner direction explicitly classifies search and filter controls as `INLINE (keep)`. Folding eight document filters behind a new Filters button is an additional presentation change unrelated to the blank-create-form correction. Remove that fold from F2 and preserve the filters exactly as they are. It may be proposed later as its own finding if the current filter area is demonstrated to be a usability problem.

### OQ-4 — Immediate actions

**Keep 62c, 70a, 70c and 70d immediate**, preserving their current flow under P-10. Do not add a confirmation in A4.

Record the lack of confirmation for **Revoke sessions (70d)** as a new unassigned finding for later owner assignment. This finding must not block A4 and must not change 70d in S3-11.

## Required corrections

### CR-1 — Complete the modal/non-modal `SidePanel` contract

Apply OQ-1 to the public props, semantics, focus behavior, backdrop behavior and tests. R01 refers to `modal={false}` but the proposed interface does not expose that property and the general behavior contract assumes every panel is modal.

Add primitive tests for both modes, including changing the selected Calendar/Visit Board item while clean and while dirty.

### CR-2 — Do not nest an ARIA dialog inside a dialog

The dirty-discard step may replace the current surface content, but it must not create a nested `role=alertdialog` region inside an existing `role=dialog`/`aria-modal` container.

Specify one accessible state transition:

- the existing surface changes to discard-confirmation mode;
- its accessible title and description change to the unsaved-changes question;
- **Keep editing** receives initial focus;
- **Discard changes** is the destructive action;
- returning restores the prior form content and field focus; and
- for a non-modal context panel, discard-confirmation mode temporarily applies modal background isolation until the user chooses.

Tests must assert there is only one dialog/alertdialog semantic surface at a time.

### CR-3 — Protect the Patient Details edit route with `EditPatients`

The existing patient workspace route requires `ViewPatientRecords`, but editing requires `EditPatients`. A user holding only the view permission must not be able to deep-link to an edit form merely because the route sits beneath the workspace.

R02 must specify and test:

- the read-only Details page remains under `ViewPatientRecords`;
- the **Edit details** action appears only with `EditPatients` and when the record is editable;
- the edit route performs a client permission guard for `EditPatients` in addition to the existing patient-read boundary;
- direct navigation by a view-only user does not render the edit form and makes no update request; and
- server enforcement remains unchanged and authoritative.

Use the application's established unauthorized/not-available presentation; do not invent a new permission or broaden an existing one.

### CR-4 — Make F7 cover non-`form` field groups

The original survey found 56 files with inputs/selects/textareas outside a `<form>` element. Therefore a script that only proves that `<form>` elements have openers cannot establish the stated final condition.

R02 must define an auditable final guard covering both:

- actual `<form>` elements; and
- input/select/textarea field groups without a `<form>` tag.

The guard may use an explicit, reviewed allowlist keyed to the final inventory disposition. It must fail when a new always-rendered create/edit field group appears without being classified as an approved inline exception. The inventory-to-code map and focused rendered tests remain part of the proof; do not claim a text scan proves runtime visibility by itself.

### CR-5 — Correct the test-preservation wording

P-9 and §2.5 currently say existing tests change only by adding an opening step. Own-page routing, dialog semantics, moved action footers and accessible-name changes will legitimately require selector and navigation updates.

Revise this to the actual preservation rule:

- no behavioral, permission, payload, validation, concurrency, success or refusal assertion may be deleted or weakened merely to make a converted test pass;
- opening, routing, focus and selector steps may change to match the accepted presentation contract; and
- any pre-existing failure is diagnosed and disclosed rather than silently rewritten.

## Accepted without further change

Subject to the corrections above, the following parts are accepted:

- the verified treatment of rows 21, 62, 70 and 79;
- the complete disposition table, except row 124's proposed fold;
- keeping message replies inline;
- deferring prescription rows 107–108 to D-04;
- the Patient Details read-only view plus dedicated edit page, once CR-3 is added;
- the shared primitive ownership and no-new-dependency direction;
- the no-stacked-modal design;
- F1–F7 order and area membership;
- the presentation-only preservation and stop conditions;
- focused per-slice tests and browser proofs;
- no repeated broad backend regression for client-only slices; and
- ALV-N028 as the broad regression boundary.

## Review transition

Return **ALV-N027 Amendment A4 R02** with a correction map for OQ-1 through OQ-4 and CR-1 through CR-5. Do not begin F1 or any form conversion until A4 R02 is reviewed and accepted.
