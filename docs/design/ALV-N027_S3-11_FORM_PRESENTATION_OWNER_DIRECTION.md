# ALV-N027 S3-11 — Form Presentation Owner Direction

**Date:** 2026-11-28  
**Status:** OWNER_DECIDED — prepare the S3-11 amendment, obtain review, then execute it inside ALV-N027  
**Source inventory:** `docs/design/ALV-N027_FORM_INVENTORY.md` at code survey commit `602953f`

## 1. Owner decision

Keep the application-wide form-presentation work inside **ALV-N027** by expanding **N27-S3-11** through a reviewed amendment.

Do not create a later story merely to keep ALV-N027 short. ALV-N027 may remain open for the time required to complete this work correctly.

Pause the current basic conversion that would merely add buttons which reveal the existing forms. First define and approve the shared presentation patterns, then convert the applicable forms once against that design. This avoids implementing S3-11 now and redesigning the same forms later.

The inventory is the application-wide roadmap. The work must be implemented in controlled slices, not as one unreviewable change.

## 2. Adopted presentation patterns

### 2.1 Side panel

Use a right-hand side panel for ordinary create and edit workflows where the surrounding list or record remains useful context.

- Opened by a clearly named action such as **Add …**, **New …**, **Edit**, or the specific clinical/financial action.
- Title at the top; primary and Cancel actions in a consistent footer.
- The form is not displayed before the user requests it.
- Full-width presentation at narrow/mobile widths.
- Only one side panel may be active at a time.

### 2.2 Modal dialog

Use a centred modal dialog for confirmations, required reasons, status changes, destructive actions, and genuine one-value decisions.

- The primary button names the action, for example **Withdraw diagnosis** rather than **OK**.
- Destructive actions use the established destructive styling.
- Do not force a multi-field workflow into a small dialog merely because it starts from a row action.

### 2.3 Own page

Use a dedicated page for long forms, document-like editors, multi-step workflows, and tasks that need substantial horizontal or vertical space.

- Back or Cancel is visible at the top.
- The primary action is clear at the end of the workflow.
- Patient-specific pages retain the selected-patient context.

### 2.4 Inline

Keep inline presentation where the controls are the continuing purpose of the screen:

- search and filter bars;
- view and layout selectors;
- page-wide settings;
- step-by-step clinical charting;
- an email-style reply directly under its message thread; and
- other rows explicitly classified as `INLINE (keep)` in the approved amendment.

## 3. Required interaction and accessibility rules

The shared components must implement these rules once so individual screens do not invent variants:

1. A create form is not shown open by default unless the final amendment records a specific inline exception.
2. A form that the user did not request does not appear.
3. Cancel and Escape close a panel or dialog when it is clean.
4. A close confirmation appears **only after the form is dirty**. It must distinguish discarding changes from continuing to edit.
5. Focus moves to the opened surface, stays within a modal surface, and returns to the action that opened it after close.
6. The surface has an accessible title and description relationship; modal dialogs expose correct dialog semantics, isolate the background, and are keyboard and screen-reader operable.
7. Validation errors remain connected to their fields and the error summary receives appropriate focus/announcement after a refused submission.
8. After a successful save, the surface closes unless the workflow explicitly continues to a next step (for example, displaying a temporary password once).
9. A successful save produces an accessible status announcement naming what was saved.
10. A newly created or changed row is brought into view and identified without relying on color alone.
11. Opening a different surface while a dirty one is open first invokes the discard/continue decision.
12. At phone/narrow widths a side panel becomes a usable full-width surface without horizontal clipping.
13. Loading, saving, refusal and retry states follow the existing shared application behavior; repeated submission is prevented while a save is pending.

## 4. Frozen owner decisions from the inventory

### 4.1 Message reply — row 42

Keep replies **inline below the message thread**. This is contextual, email-style composition and is not the unwanted blank-create-form problem.

### 4.2 Prescription entry — rows 107 and 108

Do **not** convert the quick prescription form or the prescription composer in S3-11. Both remain assigned to the separate D-04 prescription workflow story, which must first decide whether the two paths continue to exist.

S3-11 must not polish both paths and thereby pre-decide or duplicate D-04.

### 4.3 Patient Details — row 12

Change Patient Details to a read-only presentation with an **Edit details** action that opens a dedicated patient edit page.

- Route: the amendment must confirm the final route, with `/patients/:id/details/edit` as the proposed route.
- The page retains the selected-patient context.
- Save and Cancel return to Patient Details.
- Existing validation, permissions, history and audit behavior remain unchanged.
- Inactivate/reactivate remains a separately confirmed action, not part of an always-live edit form.

### 4.4 Rows requiring verification

Rows 21, 62, 70 and 79 must be verified against the code before the amendment freezes their treatment. Do not turn an inferred behavior into a requirement.

The amendment must record the verified current behavior and final disposition of each.

## 5. Scope boundaries

This is an application-wide **presentation** change. Unless a separately reviewed stop is raised, it must not change:

- APIs or response/request contracts;
- database schema or stored data;
- permissions or default-role grants;
- authorization enforcement;
- clinical, scheduling, financial or security business rules;
- validation rules or required fields;
- idempotency or concurrency behavior;
- audit events or audit content;
- default values, calculations or record state transitions; or
- the meaning of Save, Cancel, Edit, Void, Withdraw, Reverse, Deactivate or similar actions.

Existing field values, labels, help text, server error mapping, autofill, permissions and successful-submit behavior must be preserved unless another already-approved ALV-N027 requirement explicitly changes them.

If a conversion cannot preserve those behaviors, stop that row, document the conflict and obtain an amendment/review decision before proceeding.

Rows classified as `INLINE (keep)` require no presentation conversion. Existing conforming side panels, dialogs and own pages should be reused rather than rebuilt solely for uniformity.

## 6. Shared implementation requirement

Implement one reusable side-panel primitive and one reusable modal-dialog primitive, using or extending the established Calendar drawer where technically suitable. Do not create parallel panel/dialog systems for different modules.

The amendment must specify:

- component APIs and ownership;
- focus, dirty-state and close behavior;
- responsive behavior;
- how nested actions are handled without unsafe stacked modals;
- success/error announcements;
- the common action footer;
- styling tokens for normal and destructive actions; and
- the test harness used by every conversion.

## 7. Execution slices

The amendment may refine file membership after code verification, but it must preserve this order and the boundaries above.

### Slice F1 — Shared foundation

- Shared side-panel primitive.
- Shared modal-dialog primitive.
- Shared form footer/action layout.
- Dirty-state close protection, focus management, responsive behavior and accessibility tests.
- A small representative conversion proving each primitive before broad use.

### Slice F2 — Patient workspace side panels

Convert the applicable patient-workspace create/edit forms in Clinical, Diagnoses, Odontogram, Perio, Safety, Treatment Plans, Documents, Forms and Billing.

- Rows 107–108 are excluded for D-04.
- Keep true charting and view controls inline.
- Preserve each workflow's server contract and clinical/financial rules.

### Slice F3 — Practice and scheduling side panels

Convert applicable forms in Practice Configuration, availability, catalogues, Calendar/Schedule and Visit Board. Reuse existing appointment/checkout panel steps rather than creating competing shells.

### Slice F4 — Daily-work and administration side panels

Convert applicable forms in follow-ups, work queue, referrals/labs, message composition, reports, import tools, permission administration, account administration and backup/recovery.

### Slice F5 — Modal-dialog conversions

Convert confirmations, required-reason actions, one-value choices, state transitions, void/withdraw/reverse/deactivate actions and other approved dialog rows, area by area.

Avoid stacking a modal over another modal. Where an action starts inside a side panel, the amendment must define one safe interaction pattern and use it consistently.

### Slice F6 — Own-page conversions

Implement the approved long-form routes, including Patient Details edit, the form-template editor and restore workflow, after verifying routing, Back/Cancel behavior, refresh/deep-link behavior and permission guards.

### Slice F7 — Final presentation sweep

- Reconcile every inventory row to its final disposition.
- Prove no applicable blank create form remains permanently open.
- Prove every intentional inline exception is listed.
- Verify Cancel, Escape, dirty-state protection, focus restoration, mobile/narrow layout and accessible status/error announcements.
- Update affected focused walkthroughs and the ALV-N027 evidence map.

## 8. Evidence and test strategy

Do not run an application-wide long regression after every slice.

Each slice must provide:

- unit/component tests for the shared behavior it uses;
- focused tests for every materially changed form workflow;
- preservation tests for permission gating and submission behavior;
- at least one real-browser proof for each newly introduced presentation pattern in that slice; and
- an explicit inventory map of converted, unchanged, deferred and blocked rows.

The final F7 sweep provides focused cross-area browser evidence. The already-planned ALV-N028 broad regression remains the broad regression boundary unless a reviewed failure requires otherwise.

Tests must include at least:

- keyboard open, interaction, Cancel and Escape;
- dirty versus clean closing;
- focus entry, containment and restoration;
- accessible title/error/status behavior;
- narrow/mobile layout;
- successful save and refused save;
- no duplicate submit while saving;
- permission-hidden actions making no unauthorized request; and
- unchanged request payload and server outcome for representative converted forms.

## 9. Required amendment before code

Using the inventory and this owner direction, write a formal **ALV-N027 S3-11 Form Presentation Amendment** with:

1. the final verified inventory and disposition of every row;
2. the exact shared component contracts;
3. the file/route membership of F1–F7;
4. the preservation and stop conditions;
5. the test/evidence map and estimated focused run groups; and
6. a decision map showing how every section of this owner direction is satisfied.

Return that amendment for independent review. Do not begin the form conversions until it is accepted.

After acceptance, execute F1–F7 inside ALV-N027 before resuming later ALV-N027 work that would otherwise create or modify competing add/edit-form presentation.
