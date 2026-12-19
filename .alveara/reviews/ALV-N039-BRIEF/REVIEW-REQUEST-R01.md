# ALV-N039 — Patient workspace layout: pre-implementation brief R01

**Status:** draft for independent review. No product or test code has been written or changed. Not committed.

| | |
|---|---|
| Story | ALV-N039: patient workspace layout — tab counts and balance, U-100, U-101, U-102; the brief decides the Patient Summary sub-tab (Execution Plan v4, "Recorded later stories") |
| Inspected SHA | `080b846c7b585ac1e49a1ea4247d9068fa8537bf` (local `main` = `origin/main`, includes PR #4; tree `d56d76ca94f1dd50ddba6c6fa2ae5155e7b9e4d7`) |
| Screens | Captured through the walkthrough runner on build `9895da3d33e63f1a` (same tree; "PASS client serving … match build 9895da3d33e63f1a"), synthetic data only; temporary capture spec deleted, never committed |
| Sources read | Execution Plan v4 (later-stories table; workspace extension-point rule, line 1128); Engineering & Product Reference v2 (line 248: no placeholder summaries); `docs/stabilization/BACKLOG_RECONCILIATION_2026-12-10.md` items 19–26; U-100/U-101/U-102 in `docs/stabilization/UNASSIGNED_FINDINGS.md`; ALV-N027 owner decision record (D-05 side menu, collapsible groups option A, tab layout selector, Summary and counts deferrals); `docs/PATIENT_WORKSPACE.md` ("add nothing here that does not exist") |

## 1. Current behaviour (verified)

| Area | What the code and screens show | Evidence |
|---|---|---|
| U-100 Tab layout | The control sits in the tab bar (`PatientWorkspacePage.tsx`, `.alv-workspace__layout`). Desktop Grouped: right of the tab rows (x 1220, y 292). All tabs: the 16 tabs wrap to two rows and the control drops below them on the left (x 304, y 442). At 390 px it moves from y 607 to y 849. It jumps whenever the value changes. Switching keeps the URL, patient and sub-tab (layout only rearranges; addresses do not depend on it). The preference is server-held per account (`PUT /api/auth/preferences/workspace-tab-layout`), "Grouped" when unknown. | `metrics.json`; `current-*-details-{grouped,alltabs}.png` |
| U-101 Details | `PatientFieldsView` renders Demographics (5 fields) and Contact details (8 fields) as one label-over-value column each, the heading in a left column; 13 rows; on desktop the values sit in the right half of a wide card with the left half empty. "Edit details" (EditPatients, not merged) opens `details/edit`. | `current-desktop-1440-details-*.png`, `current-narrow-390-details-grouped.png` |
| U-102 Sidebar | Groups (D-05, frozen): small uppercase muted headings, items not indented, so headings read like items. The current page's group cannot be closed: `toggleGroup` returns early (`AppShell.tsx:59`); the only explanation is a hover `title`. Verified live: clicking "Schedule" on `/calendar` leaves `aria-expanded="true"`. Collapsed state is per account in this browser (`menuGroups.ts`, localStorage). Narrow (≤ 820 px): the menu folds behind one Menu button. | `current-desktop-1440-sidebar.png`, `current-narrow-390-menu-open.png` |
| Counts and balance | None on workspace tabs. The header shows only identity; the Safety strip (ViewClinicalDocumentation) is the only status summary; N037 added Safety's local tab counts. | code |
| Summary | Not present (owner decision 2026-11-27: not added in ALV-N027; the owner's "do we need it, and why" is still unanswered — backlog item 20). | decision record |

A suspicion I checked and **dropped**: that a saved layout reverts when the workspace is reopened in-app (the page seeds its state from the account loaded at sign-in). In the browser the saved layout was kept in both directions, so this is not claimed as a defect; implementation will add a unit test for it anyway.

## 2. Proposal

Sketches: `screenshots/proposed-desktop-1440.png`, `screenshots/proposed-narrow-390.png` (static mock, synthetic data, annotated).

### U-100 — Tab layout control

- One fixed row between the intro text and the first tab row, right-aligned on desktop, left-aligned at ≤ 600 px; identical in both layouts, so it never moves when the value changes. Same label, `<select>`, values and failure message ("The tab layout could not be saved. Try again.", which moves with it, under the row).
- Unchanged: switching keeps the patient, the current page and its URL (direct links and refresh land on the same sub-tab in either layout); the choice is saved per account on the server, restored at sign-in; a failed save restores the old layout.

### U-101 — Patient Details

- Desktop (≥ 900 px): Demographics and Contact details side by side as two cards, each a two-column list. Address and Address line 2 take a full row; City · State, Postal code · Country pair up so the address reads as one block. Below 900 px the cards stack; below 600 px long values (Email, Address) take the full width and wrap (`overflow-wrap: anywhere`).
- Unchanged: the 13 fields, their labels, values, "Not recorded"/"Not specified" wording, MRN line, permission notes, the separate Edit details page and its focus return, the status section and exports. Only the order within Contact changes (Country moves after Postal code). **Owner decision OD-3.**

### U-102 — Side menu groups

- Headings: bold, title case, larger, a disclosure arrow; items indented under a thin rule, so groups and items are distinct. The current page keeps its highlighted, `aria-current="page"` link.
- **Expand all / Collapse all**: two small buttons at the top of the menu (desktop) and of the folded menu panel (narrow). They act on every group the person can see and save the result like a manual toggle. They are disabled when everything is already in that state.
- The active-group lock — two options (**owner decision OD-4**):
  - **A (recommended): allow closing.** Any group can close, including the current page's. A closed current group shows a visible "current page" marker on its heading, so the place in the menu is never lost, and screen readers hear it in the button's name. Navigation into a page opens that page's group (not saved); reload applies the saved state but still opens the current page's group; closing it again is remembered. Collapse all then really collapses all.
  - **B: keep the lock and explain it visibly.** The current group's heading has no toggle arrow and shows "Holds the current page" beside it; Collapse all leaves it open and says so.
  - Recommendation A: the owner reads the lock as a defect (U-102); A removes the surprise while the marker keeps the current place visible, and it is the smaller rule.
- Narrow screens: same rules inside the folded menu; any navigation still closes the panel (unchanged).
- Unchanged: permission-filtered entries and groups (a group with nothing visible is absent), Dashboard and Patients never collapse, state per account per browser, never on the server.

### Tab counts and balance (recommend Phase B, separate approval)

Candidates, each using an **existing** endpoint and its existing permission; a badge is drawn only for a person who already holds that permission, so no inaccessible data appears:

| Tab | Badge | Source and permission | Notes |
|---|---|---|---|
| Billing | "Billing · $120.00 owed" (only when > 0) | `GET /api/patients/{id}/billing` `balanceOwed`, ViewBilling | For a patient whose guarantor carries the account, the figure is that account's balance as the Billing tab already shows it — **OD-6** confirms that meaning |
| Follow-ups | "Follow-ups (2)" open | `GET /follow-ups?status=Open` `count`, ViewFollowUps | |
| Clinical notes | "Clinical notes (1 unsigned)" | `GET /encounters` status, ViewClinicalDocumentation | "Unsigned work" is the count the plan names as acceptable once real |
| Prescriptions | "Prescriptions (1 draft)" | `GET /prescription-drafts`, ManagePrescriptions | writers only |

Not proposed: Safety (strip plus N037's counts already cover it); Appointments, Documents, Forms and Diagnoses (counts without a decision value).

Behaviour: a badge appears only after its own request succeeds; while loading or after a failure, no badge (never a zero or a stale number); zero shows nothing; counts refresh after the user's own change through the existing reload paths and on patient switch (keyed by patient id, a late answer for patient A is dropped once B is shown, as `PatientContextProvider` does). In Grouped, a group tab shows the sum of its visible sub-tab counts only if **OD-5** agrees; otherwise counts appear on sub-tabs only.

New aggregation and privacy: the client fan-out (up to 4 extra GETs per patient open, each already permission-checked) needs no API change. A single new `GET /api/patients/{id}/workspace-summary` returning only permitted fields would be faster but is a new API aggregation (contract, permission matrix tests) — **OD-5**. Phase B adds the badges' wording to the screens and is priced separately below.

### Patient Summary sub-tab (recommend: defer, do not add now)

- What it would add: one page with next appointment, open follow-ups, unsigned notes, open plan total and balance.
- Why defer: every item already has a home one click away, the header plus the Safety strip carry the identity and safety context on every tab, and Phase B's badges would surface the same signals without a new page. A Summary would duplicate data under mixed permissions (each tile needs its own rule) and would be the first workspace page with no single owner module. Revisit after Phase B is used. **OD-7** (this answers the owner's open "do we need it, and why").

## 3. Acceptance criteria and verification

| # | Observable criterion | Proof |
|---|---|---|
| AC-1 | Tab layout sits in one place in both layouts and does not move when changed (same box before and after, desktop and 390 px) | New walkthrough step (bounding box equal across switch); unit test for the row |
| AC-2 | Switching keeps patient, sub-tab and URL; direct link and refresh land on the same sub-tab in both layouts; the saved choice survives sign-out/in and an in-app return | `PatientWorkspace.grouping.test.tsx` (extend) + walkthrough |
| AC-3 | A failed save keeps the old layout and says so, in the new place | existing unit test (locator kept) |
| AC-4 | Details shows the same 13 fields and values in the new arrangement for viewer and editor; Edit details flow and focus unchanged | `PatientWorkspace.test.tsx` and F6 tests (assertions kept); new arrangement test |
| AC-5 | Details at 390 px and 200 % zoom: no sideways scroll, long email wraps | walkthrough 390 + zoom |
| AC-6 | Sidebar headings distinct (bold, indented items); current page has `aria-current` | `AppShell.menuGroups.test.tsx` (extend) |
| AC-7 | Expand all / Collapse all act on visible groups, persist per account per browser, disabled when nothing would change | unit |
| AC-8 | Option A: the current group can close, shows the marker (visible and in its name), reopens on navigation and reload; option B equivalent if chosen | unit + walkthrough |
| AC-9 | Keyboard: Tab reaches the buttons and each heading; Enter/Space toggle; focus is never lost when a group closes | unit + walkthrough |
| AC-10 | Permission filtering unchanged for every role (6 roles × menu; 6 roles × both layouts) | existing tests kept; one role matrix |
| AC-11 | Accessibility: workspace (both layouts) and sidebar, both themes, Dentist and FrontDesk: no critical or serious axe violations | walkthrough axe |
| AC-B1..B6 (Phase B) | each badge equals its source; absent when loading, failed, zero or not permitted; updates after an action; patient switch never shows the previous patient's badge; no inaccessible value in any role | unit (fakes per state), walkthrough with a synthetic patient per case, role matrix |

Affected walkthroughs: `patient-workspace-real-backend` (layout, Details), Safety (its ACCESS step finds Tab layout by label — unaffected), any walkthrough reading menu groups (none found by search). Chain: no stage asserts the layout control, Details arrangement or group toggles (searched `chain/`); Details values are read by text, which is unchanged. Final manual E2E: workspace steps gain "Tab layout above the tabs", the new Details arrangement, Expand/Collapse all and the chosen lock behaviour; Phase B adds badge checks.

## 4. Estimate (working days)

| Part | Implementation | Focused verification | Review | Total |
|---|---|---|---|---|
| Phase A: U-100, U-101, U-102 | 1.5 | 1.0 | 0.5 | **3.0** |
| Phase B: counts and balance, client fan-out | 1.5 | 1.0 | 0.5 | **3.0** (+1.0 with a new summary endpoint) |
| Summary sub-tab | — deferred — | | | 0 |

Total 6 days (7 with the endpoint), inside the 4–7 day range. **Recommendation: phase it — approve Phase A now; approve Phase B after OD-5/OD-6; defer Summary.** Integrated regression waits for the candidate containing all selected pre-release stories.

## 5. Owner decisions needed before coding

| # | Decision | Recommendation |
|---|---|---|
| OD-1 | Phasing: Phase A now, Phase B separately, Summary deferred | Yes |
| OD-2 | U-100 placement: one fixed row between intro and tabs, right-aligned (left at ≤ 600 px) | Yes |
| OD-3 | U-101: two side-by-side cards, two-column lists, Country after Postal code | Yes |
| OD-4 | U-102 lock: A allow closing with a visible "current page" marker, or B keep the lock with a visible explanation | A |
| OD-5 | Phase B: which badges (Billing balance, Follow-ups open, Clinical notes unsigned, Prescription drafts); group sums or sub-tabs only; client fan-out or a new summary endpoint | the four badges, sub-tabs only, client fan-out |
| OD-6 | Billing badge meaning for a patient whose guarantor carries the account | show the figure the Billing tab already shows |
| OD-7 | Patient Summary sub-tab | defer |

## 6. Evidence

Committed screenshots in `screenshots/` (synthetic: "Sample Patient", 555 number, `example.com` email, generated user name): `current-desktop-1440-details-{grouped,alltabs}.png`, `current-narrow-390-details-{grouped,alltabs}.png`, `current-narrow-390-menu-open.png`, `current-desktop-1440-sidebar.png`, `metrics.json`, `proposed-desktop-1440.png`, `proposed-narrow-390.png`. The capture log, raw output and the sketch source stay private (`ALV-N039-EV-BRIEF`).
