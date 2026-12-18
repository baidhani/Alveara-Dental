# Review request R01: ALV-N038 pre-implementation brief (treatment-plan internal layout, U-012)

- **Date:** 2026-12-17. **Requested by:** the implementation agent, on the owner's Go of 2026-12-17 ("Start the ALV-N038 pre-implementation brief ... Stop for independent review before writing implementation code").
- **Inspected:** `main` at `f3800c078c4f437e37ace58bf26c614a079e3914` (= `origin/main` after a read-only fetch; working tree clean before this folder was added). This brief and its screenshots are **uncommitted**. No product code, test or fixture has been changed.
- **Sources read:** Execution Plan v4 ("Recorded later stories": ALV-N038 = treatment-plan internal layout, U-012, needs its own approved brief); Engineering & Product Reference v2; `docs/stabilization/BACKLOG_RECONCILIATION_2026-12-10.md` (item 14, U-012 -> later design story); `docs/stabilization/UNASSIGNED_FINDINGS.md` row U-012 (owner suggestion of 2026-11-18 and the agent's design notes); `docs/design/ALV-N027_OWNER_DECISION_RECORD.md` ("U-009, U-012: separate later design stories"); the client code in `src/alveara-client/src/pages/treatmentplan/`; the unit tests next to it; the real-backend walkthroughs in `src/alveara-client/e2e/`.
- **Scope lock:** display/layout only. No API, schema, permission or wording change to any action is proposed. ALV-N042, ALV-N037 and ALV-N039 are not touched.

---

## 1. What the screen does today (verified in code and on a running build)

**Where it lives:** Patient workspace -> Clinical -> Treatment plan (`/patients/{id}/treatment-plan`, `PatientTreatmentPlanTab` -> `TreatmentPlansPanel`). Read needs `ViewClinicalDocumentation`; changes need `ManageTreatmentPlans` (`canWrite` only decides which controls are drawn; the server checks every call).

**Page order (`TreatmentPlansPanel.tsx`):** section heading and intro -> status line (`role="status"`) -> conflict banner -> "Create a treatment plan" (side panel) -> "Plans on record" + "Show withdrawn plans" -> **one card per plan, stacked** -> "Old diagnosis references" (writers only) -> "Clinical history".

**One plan card (`TreatmentPlanCard.tsx`), top to bottom:**

| # | Content | Component |
|---|---|---|
| 1 | Heading: title, state badge (`data-testid="plan-state"`), "Just saved"; heading id `alv-tp-plan-{id}` is the focus target after saves | card |
| 2 | Locked note (finished plan with completed care) | card |
| 3 | Created / last changed by and when; Revision n; Reference code | card |
| 4 | Patient's answer (if anything is unanswered); Withdrawn by/when/why | card |
| 5 | Clinical rationale; "For the patient" explanation | card |
| 6 | **Procedures by phase**, each with its state line (answer, target date, booking) and per-item buttons: Accept/Decline, Set/Change target date, Link/Unlink appointment, Withdraw | `TreatmentPlanPhaseGroups`, `TreatmentPlanItemRow`, `TreatmentPlanStateControls`, `WithdrawItemControl` |
| 7 | Estimate total, accepted so far, label and source | `TreatmentPlanEstimate` |
| 8 | "Show revision history": list, View revision n, Compare two revisions | `TreatmentPlanRevisions` |
| 9 | "Show activity": every recorded event | `TreatmentPlanActivity` |
| 10 | "Show patient copy" (inline printable copy, issue PDF) | `TreatmentPlanPatientCopy` |
| 11 | **Plan actions**, grouped (D-03): Answers and completion (Accept/Decline all unanswered, Review and complete..., Adopt earlier completions...); Plan changes (Add procedure, Revise plan, Rename plan, Set reference code); Withdraw plan. Locked plan: Revise anyway..., Adopt earlier completions... | `TreatmentPlanActions` |

Every form is already a side panel or modal dialog (ALV-N027 A4), with discard-question handling (`requestCloseActive`), focus return to the plan heading, and conflicts routed into the open dialog (`dialogMessageRouting`). **No editor is inline any more.** That is what makes a tab layout low-risk for unsaved edits (section 4).

**Measured on the current build** (synthetic data: one 1-procedure plan, one 4-procedure plan in 2 phases with rationale, 2 accepted, 1 target date; `screenshots/metrics.json`):

| Viewport | Page height | 4-item plan: heading -> plan actions | with history + activity open |
|---|---|---|---|
| Desktop 1440x900 | 3,075 px | 1,241 px | 1,960 px (page 3,795) |
| Narrow 390x844 | 4,455 px | 1,801 px | 2,926 px (page 5,579) |

The real problem is not reaching the first procedure, which sits about 230 px below the plan heading. The problem is that the **plan-level actions are at the bottom of every card**, below the procedures, estimate, history, activity and patient copy. Every plan also repeats about 600–2,000 px of content, so a second plan is far down the page. On a phone the workspace tabs alone take most of the first screen (`narrow-390-0-first-screen.png`).

Screenshots (synthetic data only; captured with a temporary, uncommitted capture spec on a fresh walkthrough database, since dropped):
`screenshots/desktop-1440-0-first-screen.png`, `-1-current-collapsed.png`, `-2-current-history-activity-open.png`, and the same three for `narrow-390-*`. They show the **current** screen. No prototype of the proposed layout was built (that would be implementation); section 2 gives a wireframe.

---

## 2. Recommended layout

Each plan card keeps its place in the list, but becomes **a persistent summary header plus four tabs**.

```
┌ Comprehensive care plan [In progress] [Just saved]                       ┐
│ Revision 3 · Reference code TP-12 · Patient's answer: Partly accepted     │
│ Estimate $485.00 for 4 procedures · accepted so far $270.00               │
│ (locked note / withdrawn note, when they apply)                           │
│ [Review and complete…] [Accept all unanswered] [Decline all unanswered]   │
│ [Add procedure] [Revise plan] [Rename plan] [Set reference code]          │
│ [Patient copy]                                         Withdraw plan       │
├───────────────────────────────────────────────────────────────────────────┤
│ [Procedures] [Plan details] [Activity] [Versions]       <- role=tablist   │
├───────────────────────────────────────────────────────────────────────────┤
│ Phase 1: Visit 1 - gums … per-procedure rows and their buttons            │
└───────────────────────────────────────────────────────────────────────────┘
```

**Header (always visible, never inside a tab):** title + state badge + Just saved; revision and reference code; patient's answer; **estimate total and accepted total** (one line; the full source/label wording moves to Plan details); locked note; withdrawn note; **all plan-level actions** in their existing D-03 groups, unchanged in wording, visibility rules and order, plus the Patient copy entry. The heading keeps id `alv-tp-plan-{id}` and stays the focus target after saves.

**Tabs:**

| Tab | Content (moved, not rewritten) | Loads |
|---|---|---|
| **Procedures** (default) | Phase groups, item rows, state lines and every per-item control (Accept/Decline, target date, link/unlink appointment, Withdraw) | with the plan, as now |
| **Plan details** | Created/changed by and when; clinical rationale; "For the patient"; full estimate block (label, source, not-insurance wording); withdrawal reason in full | with the plan |
| **Activity** | Today's Activity list (all events, who, when, reason) | on first selection (today: on "Show activity") |
| **Versions** | Today's revision history: list, View revision n, Compare | on first selection (today: on "Show revision history") |

Why this split and these names:

- **Procedures as the default** matches U-012 and the owner's request. It is where the daily work happens (answers, target dates, bookings).
- **Plan actions in the header, not in a tab**, as U-012's notes recommend. This alone removes the 1,200–2,900 px scroll to reach them, and they stay visible whichever tab is open.
- **Activity vs Versions, kept separate.** They are different things: Activity covers every event (answers, dates, links, renames); Versions are frozen snapshots of the plan's content that can be opened and compared. They use different endpoints and their components already exist. The owner's word "History" is ambiguous next to Activity, so the brief proposes **"Versions"**, as the U-012 note suggests (OD-2).
- **Old diagnosis references and Clinical history stay where they are**, below the plan list. They belong to the patient, not to one plan.
- **Patient copy is a header action, not a tab.** It is an output of the whole plan and is printed. The proposal: "Patient copy" in the header opens the **unchanged** `TreatmentPlanPatientCopy` component directly below the header, in place of the tab panel, with its own Close. Print CSS (`.alv-tp__copy` absolute, everything else hidden) is unaffected. A fifth tab was considered and rejected: the copy is not a view of the record, and five tabs wrap badly at 390 px.

**Tab pattern:** WAI-ARIA tabs, in-page (not route links; the existing link-based tabs are page navigation and cannot address one of several plans). `role="tablist"` with an accessible name "Sections of {plan title}"; buttons with `role="tab"`, `aria-selected`, `aria-controls`; roving `tabindex` (only the selected tab is in the Tab order); Left/Right arrows move between tabs and wrap; Home/End go to the first and last tab; automatic activation (panels show immediately, and Activity/Versions show their own loading line). Panels use `role="tabpanel"`, `aria-labelledby` and `tabIndex=0`. Panels that have been opened stay mounted but `hidden`, so an open revision, a comparison or a loaded activity list survives switching tabs. One small shared component (`PlanSectionTabs`, about 80 lines) is styled with the existing `alv-tab` tokens so it looks like the workspace sub-tabs, one level down.

**Narrow screens (<= 576 px):** the tab row is one line, `overflow-x: auto`, with no wrapping and with full-size touch targets (the four short labels fit at 390 px; measure in implementation). Header actions wrap as today. The header estimate line stays one sentence.

**Several plans:** keep the stacked list (each card has its own header and tabs). With procedures as the only open panel, a 4-procedure card shrinks from about 1,380 px to about 1,000 px on desktop. Collapsing, or a plan picker, is **OD-1**.

---

## 3. Mapping: every existing item to its new place

| Today | New place | Behaviour change |
|---|---|---|
| Heading, badge, Just saved | Header | none |
| Locked note, withdrawn line | Header | none |
| Created/changed by | Plan details | moved |
| Revision n, reference code | Header | none |
| Patient's answer | Header | none |
| Rationale, For the patient | Plan details | moved |
| Phase groups, items, item controls | Procedures (default) | none |
| Estimate total + accepted | Header (short) + Plan details (full block) | total also in the header |
| Show revision history / View / Compare | Versions tab | the "Show/Hide revision history" button goes; it loads on selection |
| Show activity | Activity tab | the "Show/Hide activity" button goes; it loads on selection |
| Show patient copy | Header "Patient copy" | the copy opens below the header instead of mid-card |
| All plan actions and their dialogs/panels | Header | position only |
| Create a treatment plan, Show withdrawn, References, Clinical history | Panel, unchanged | none |

Nothing is removed or reworded except the two show/hide buttons that the tabs replace (a disclosed, intended change; see AC-7).

---

## 4. How the layout preserves the existing guarantees

- **Plan state and lock.** The badge, locked note and withdrawn note are in the header and visible on every tab. Item controls are drawn under exactly the same conditions as today (`change && !plan.locked`). A locked plan's header shows only Revise anyway... and Adopt (when `hasAdoptable`). A withdrawn plan shows no actions and no patient copy; all four tabs stay readable.
- **Permissions.** No change: `canWrite` still only decides which controls are drawn. Read-only roles see the header without actions and all four tabs. "Anyone who may read the plan may read its history" still holds for Activity and Versions. Billing still has no tab (route guard unchanged).
- **Unsaved edits.** Every editor is a modal side panel or dialog, so the page behind it (including the tab row) is inert while an edit is open. No tab switch can discard typed text. The discard question, `busy` blocking and focus return are untouched. Revise/rename/withdraw from the header behave exactly as from the bottom of the card today.
- **Reloads and conflicts.** Cards stay keyed by `plan.id`, so the selected tab and any opened Versions/Activity state survive the reload after every save and the "Reloaded" path. Activity and Versions keep their existing refetch triggers (`rowVersion`, `currentRevision`). Conflict routing into dialogs is unchanged.
- **Focus after save.** It still goes to `alv-tp-plan-{id}` (now the header heading, so nearer the actions), or to "Plans on record" when the plan leaves the list (withdraw). The selected tab is kept, so after an item action in Procedures the user is back where they were.
- **Procedure, booking, revision, comparison and patient-copy workflows** use the same components with the same props; only their container changes. Revise anyway, Review and complete, Adopt and the appointment link/unlink dialogs are untouched.
- **New plan / just saved:** a newly created plan opens on Procedures.

---

## 5. Owner decisions needed

| # | Question | Recommendation |
|---|---|---|
| **OD-1** | How are several plans shown? (a) stacked cards, each with header + tabs; (b) the same, but cards collapsed to their header except the most recently changed; (c) a plan picker with one plan shown | **(a)** for N038: smallest change, keeps every plan visible, and tabs already remove most of the length. (b) can follow if real use shows it is needed |
| **OD-2** | Tab names, and are Activity and History separate? | **Procedures · Plan details · Activity · Versions**, kept separate (different content; "History" is ambiguous beside Activity and beside the Clinical history section) |
| **OD-3** | Does the patient copy belong in the header (opening below it) or in its own tab? | **Header action** (section 2) |

All other choices (component split, keyboard model, narrow behaviour) are implementation decisions, reversible and local. They are recorded here for the reviewer.

---

## 6. Acceptance criteria

- **AC-1 Default and header.** On load, every plan card shows its header (title, state badge, revision/reference code, patient's answer where it applies, estimate total and accepted total, locked/withdrawn note where it applies) and its Procedures tab selected, for every plan state (Proposed, In progress, Accepted, Completed/locked, Withdrawn with "Show withdrawn plans").
- **AC-2 Actions reachable.** Every plan-level action that is offered today, under the same conditions, is in the header and visible whichever tab is selected. No action's wording or visibility rule changes (proof: the existing visibility unit tests pass unchanged apart from locators).
- **AC-3 Mapping complete.** Every item in the section 3 table is found in its new place. Nothing on today's card is missing.
- **AC-4 Keyboard.** Tab reaches the selected tab only. Left/Right/Home/End move and select, with wrap. Tab then moves into the panel. `aria-selected`, `aria-controls` and `aria-labelledby` are correct. The tablist names its plan, so two plans' tablists are distinguishable.
- **AC-5 Focus.** After every save from the header or from Procedures, focus lands where it lands today (the plan heading, or "Plans on record" after a plan is withdrawn), and the selected tab is unchanged.
- **AC-6 State kept.** Switching tabs and back keeps an opened revision, a comparison and a loaded activity list. A reload after a save keeps each card's selected tab.
- **AC-7 Lazy loading kept.** Activity and Versions request nothing until first selected, and show their existing loading and failure wording ("Do not assume there is none"). Only the two show/hide buttons are gone.
- **AC-8 Permissions and lock.** A read-only role (hygienist) sees no actions and can open all four tabs. A locked plan shows only Revise anyway/Adopt, with no item controls. A withdrawn plan shows no actions and no patient copy. Billing is still refused at the address.
- **AC-9 Unsaved edits.** With any side panel or dialog open, the tab row cannot be used. Escape and Cancel still ask the discard question.
- **AC-10 Patient copy.** It opens from the header below it and closes. Printing prints the copy alone (existing print rule). Issuing the PDF is unchanged.
- **AC-11 Narrow screens.** At 390x844 and at the tablet width the walkthroughs use, the tab row stays on one line (scrollable if needed), and nothing overlaps or is cut off. The header actions wrap. Screenshots are kept as evidence.
- **AC-12 Accessibility.** There are no critical or serious axe violations in light and dark themes, on each of the four tabs, for a writer and for a read-only role.
- **AC-13 No back-end change.** There is no diff under `src/Alveara.Api*`, and no change to API calls (the same requests in the same order on load).

---

## 7. Focused verification and expected test changes

**Unit (vitest).** One new `PlanSectionTabs.test.tsx` covers keyboard, ARIA, roving tabindex and hidden-but-mounted panels. A new `TreatmentPlanCard.layout.test.tsx` covers the header and default-tab contents per state and role (locked, withdrawn, read-only), state kept across tab switches, and lazy loading. Existing tests that need **locator-only** updates (they click "Show revision history"/"Show activity"/"Show patient copy", or read rationale/estimate text that moves to Plan details): `TreatmentPlanRevisions.test.tsx`, `TreatmentPlanPatientCopy.test.tsx`, `TreatmentPlansPanel.test.tsx`, `TreatmentPlanN023*.test.tsx`, `TreatmentPlanRevise.test.tsx`, `TreatmentPlanReferences.test.tsx`; I'll confirm each by running the suite (expected 5–8 files). Tests of forms and dialogs (`ReviewComplete`, `AdoptCompletion`, `Answers`, `ProcedureDialogs`, `Dialogs`) render forms directly and are expected to pass unchanged. That is useful proof that the workflows did not move.

**Real-backend walkthroughs** (about 1 minute each). These open the plan screen: `treatment-plans`, `treatment-plans-complete`, `treatment-plan-integrity`, `completion`, `completion-adoption` (the heavy users: history, activity, copy, rationale), and `finalized-encounter`, `diagnoses`, `diagnoses-structure`, `billing`, `billing-ledger`, `billing-integrity`, `billing-statements`, `slice2-matrix`, `patient-export-package` (they use procedures and plan actions; expected to pass unchanged, but each must be run). Expected spec edits: select the Versions/Activity/Plan details tab before those assertions; plan-scoped `card()` locators unchanged; existing `scanBothThemes` calls extended to each tab; one new narrow-viewport step in `treatment-plans` capturing AC-11. The shared fixtures (`e2e/support/legacyCompletion.ts`) are expected to be unchanged.

**Reusable evidence:** the API and back-end test classes (`TreatmentPlan*Tests.cs`) are not affected (AC-13: no back-end diff, so no back-end run). The R26 Stage 2 evidence stays valid for everything outside this screen.

**Integration coverage for the later release candidate:** the strict chain and Stage 2 window steps that drive the treatment-plan screen (the walkthroughs above) must run on the integrated candidate after N038 **and** N042. N038 adds no new chain step. The final manual E2E script's treatment-plan steps need their wording updated ("open the Versions tab" instead of "Show revision history"). I'll list those as part of N038's closure.

Every focused run above is a group of under 10 minutes (unit about 2 min; 14 walkthroughs about 15–20 min in total, run as 2–3 groups). Anything broader is asked for first.

---

## 8. Estimate

| Work | Days |
|---|---|
| `PlanSectionTabs` component + CSS (narrow, themes) | 0.5 |
| Card restructure: header, 4 panels, patient-copy placement, Activity/Versions to load on selection | 1.0 |
| Unit tests: new + locator updates | 0.75 |
| Walkthrough spec updates, focused runs, fixes, narrow screenshots, axe per tab | 1.25 |
| Evidence pack, PROGRESS/progress.json, closure notes, manual-E2E wording | 0.5 |
| Independent review round(s) and corrections | 0.5–1.0 |
| **Total** | **4.5–5 working days** (up to 6 if review asks for OD-1 (b)) |

The backlog's 3–5 days holds, at the upper end. Code effort is small because every editor is already a modal surface and the components move whole. **The test surface drives the estimate:** 14 real-backend walkthroughs and about 6 unit files touch this screen, and axe per tab doubles the scan steps. Second-order cost: the release candidate re-run covers these walkthroughs again (counted in the release work, not here).

---

## Requested decision

1. Approve the layout (section 2) and acceptance criteria (section 6), or request changes.
2. Owner answers to OD-1, OD-2 and OD-3.

Implementation, commits, pushes, official regression windows and release work stay on hold until both are given.
