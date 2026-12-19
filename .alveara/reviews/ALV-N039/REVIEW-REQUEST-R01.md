# ALV-N039 Phase A: implementation review request R01

- **Scope:** U-100 (heading and layout selector), U-101 (Patient Details cards), U-102 (sidebar groups, Option A, one expand/collapse-all toggle), as approved in `.alveara/reviews/ALV-N039-BRIEF/R01.md`. **Phase B and the Patient Summary are deferred and not built:** no tab counts, no balance placement change, no summary endpoint.
- **Branch:** `feature/alv-n039-workspace-layout`, from `origin/main`.
- **Base:** `080b846c7b585ac1e49a1ea4247d9068fa8537bf`, the reviewed base. `origin/main` was unchanged at branching and still is.
- **State:** uncommitted. Nothing was committed, pushed or opened as a PR. ALV-N039 is not marked complete. `.colaberry/` is untouched.
- **Approval record:** `.alveara/reviews/ALV-N039-BRIEF/R01.md` (SHA-256 `835d5df1f0affdebfac35940a60f71e1e562ae99f6f29874e60dd6de2f8ab1a1`).
- **Brief:** `REVIEW-REQUEST-R01.md` (SHA-256 `260c7756196bb3d5b7bc88abaa8f33a871f73229121a381a58f1e28309d3645c`, unchanged).
- **Private evidence:** identifier `ALV-N039-EV-IMPL`. It holds the walkthrough runs r1–r4, the Safety run, the full vitest and node logs, and a 69-file manifest (SHA-256 `b39d1149caca5b440c1c4c6f03065b5ca5c96dcb740bbe8a3c3703a0637887c6`). It is kept outside Git.

## Changed files

Product (client only; no API change):

| File | Change |
|---|---|
| `src/alveara-client/src/pages/PatientWorkspacePage.tsx` | The Tab layout selector moves into the "Patient workspace" heading's action slot. The intro sentence is removed. The failed-save message sits under the heading row, above the tabs. |
| `src/alveara-client/src/pages/PatientWorkspace.css` | Selector margin removed. New card grid (`.alv-details-cards`), cards with container queries (three, two or one column), and the wide and row-start fact classes. |
| `src/alveara-client/src/components/PatientFieldsView.tsx` | The two cards "Personal details" and "Contact details". Middle name becomes "Middle". New order (Sex · Date of birth on row 2; Country after Postal code). An empty value shows "—" with visually hidden "Not recorded". "Not specified" is unchanged. |
| `src/alveara-client/src/pages/PatientDetailsView.tsx` | The "Details" h2 is visually hidden. It still names the section and still takes focus after Save. |
| `src/alveara-client/src/app/AppShell.tsx` | Option A: the lock and its tooltip are removed. Navigation and reload reopen the current page's group. A "Current page" marker shows on that group when it is closed. A new icon-only toggle is first in the menu. |
| `src/alveara-client/src/app/menuGroups.ts` | `isGroupOpen` no longer forces the current group open. Header comment updated. |
| `src/alveara-client/src/app/AppShell.css` | Bold title-case headings, indented items with a vertical line while open, marker pill, toggle row (left-aligned in the phone menu). |

Tests:

| File | Change |
|---|---|
| `src/alveara-client/src/app/AppShell.menuGroups.test.tsx` | The old "cannot be closed" test is replaced by Option A tests. New tests cover the navigation reopen, the marker and the toggle (first; label and tooltip; mixed → collapse → expand; keyboard; focus kept; permission-hidden groups untouched). |
| `src/alveara-client/src/PatientWorkspace.grouping.test.tsx` | New U-100 tests: heading row; above the tabs; same parent across switches; URL, tab and patient kept; failed save placed and rolled back; direct link in All tabs. |
| `src/alveara-client/src/PatientDetails.layout.test.tsx` (new) | U-101: card names, all 13 labels and values in order, dash accessibility, Not specified, wide and row-start classes, hidden-but-named heading with MRN and permission text, Edit details for editors only. U-100 across a patient switch. |
| `src/alveara-client/e2e/patient-workspace-real-backend.spec.ts` | New step `ALV-N039 PHASE A`, described under Verification. |

## Acceptance

Results are mapped to the brief's acceptance criteria as amended by the owner's decisions. "WT" is the patient-workspace walkthrough run r4.

| # | Result | Evidence |
|---|---|---|
| AC-1 / OD-2: selector position | **Pass.** The selector is in the heading row, right-aligned at desktop (x1167, y64) and left on its own row at 390 px (x83, y223). It is above the tabs, and the box is identical in Grouped and All tabs at both widths. The intro sentence is gone. The patient header and Safety strip are unchanged. | WT outcome `selectorDesktop`, `selectorNarrow`, `selectorAboveTabs`; grouping tests |
| AC-2: switching, links, refresh, sign-in, patient switch | **Pass.** URL, sub-tab and patient are kept on switching. A direct link and a refresh land on the same sub-tab with the saved layout. A new sign-in session shows the saved layout (`layoutAfterSignIn: AllTabs`). A patient switch keeps the selector and the layout. | WT; grouping tests; `PatientDetails.layout.test.tsx` |
| AC-3: failed save | **Pass.** The message sits under the heading row and above the tabs. The old layout is kept. | grouping test (failed save) |
| AC-4 / OD-3: Details content | **Pass.** The same 13 fields and values for FrontDesk and Dentist (13 and 13 in the real browser). Edit details only for editors, and the separate edit page is unchanged: the DETAILS PAGE step passes all 12 outcomes, including focus on the (now hidden) Details heading after Save. Field order and names are as decided. | WT `factCount`, `dentistFactCount`; DETAILS PAGE; unit |
| OD-3: arrangement | **Pass.** Cards side by side at 1280 px. First · Middle · Last on one row with Sex below (`namesOnOneRow`). Cards stacked at 390 px. Address lines take a full row; Phone · Email, City · State and Postal code · Country are paired. | WT; screenshots 02, 05, 07 |
| OD-3: dash | **Pass.** "—" is `aria-hidden` and "Not recorded" is visually hidden, for every empty personal and contact value. "Not specified" is unchanged. | WT `dashesHaveScreenReaderText`; unit |
| AC-5: 390 px and 200 % zoom | **Pass.** No sideways scroll at 390 px or at a 640 px viewport (200 % of 1280). A long synthetic email wraps inside its card (`emailInsideCard390`). | WT; screenshots 05, 07 |
| AC-6 / OD-4: headings | **Pass.** Bold title-case headings, indented items with a vertical line while open. `aria-current` and the active link style are unchanged. | screenshots 02, 03, 06; per-role menu test |
| AC-7 / OD-4: toggle | **Pass.** One icon-only toggle, first in the menu and above Dashboard and Patients, on desktop and in the phone menu. Its label and tooltip follow the state. It acts on every visible group, the current one included, from mixed and fully collapsed states. Groups hidden by permission keep their saved state. Its effect is saved per account per browser. *Superseded:* the brief's "disabled when nothing would change" does not apply to a single toggle. | unit (5 tests); WT `toggleFirst`, `toggleFirstNarrow`, `allClosed` |
| AC-8 / OD-4: Option A | **Pass.** The current group closes. The marker "Current page" is visible and part of the button's name ("Schedule Current page"). Reload and navigation reopen the current group, while other closed groups stay closed. | unit; WT (reload on Register patient) |
| AC-9: keyboard | **Pass.** Enter and Space operate the toggle and the headings. Focus stays on the toggle after activation (unit and WT). | unit; WT |
| AC-10: permission filtering | **Pass.** The per-role menu test (all default roles) is unchanged and passes. The toggle ignores groups that are not visible. | `AppShell.menuPerRole.test.tsx` in the full vitest run |
| AC-11: axe | **Pass.** 0 violations of any impact in all 12 scans (light and dark): workspace Details (FrontDesk), Details cards (FrontDesk), All tabs layout (FrontDesk), Details (Dentist), collapsed menu (FrontDesk and Dentist). | WT evidence `axe` |

## Verification

All runs were on 2026-12-19.

- **Client unit tests:**
  - Focused groups: `src/app` plus Patient*, components and Safety, 476/476.
  - Full vitest: **3084/3084**, 237 files, 3 min 41 s.
- **Type check and lint:**
  - `tsc -b` passes; `tsc --noEmit -p tsconfig.node.json` passes.
  - oxlint: no errors. One new warning, `react(set-state-in-effect)` at `AppShell.tsx` (the reopen-on-navigation effect). It is the same pattern as the two existing warnings in that file.
- **Repository checks:** `node --test tests/*.test.mjs tests/stabilization/*.test.mjs`: 251 pass, 0 fail, 1 skipped by design (2 min 18 s).
- **Patient-workspace walkthrough:**
  - The client was rebuilt (`npm run build`). The runner confirmed it served that build: "PASS client serving at start-up: 11 of 11 files match build `4ac5807b90e3f340`".
  - **17/17** in run r4 (1 min 13 s).
  - Earlier runs: r1 failed at the new step because the test reloaded while the layout save was still in flight (the server logged the PUT as aborted). The step now waits for the PUT response. This is a test-mechanics fix; the product was not changed. r2 passed. r3 passed after the card fixes described below. r4 added the sign-in and Dentist checks.
- **Safety walkthrough:** **16/16** on the same build. Its ACCESS step finds Tab layout by label and is unaffected.
- **Chain:** no chain spec references the changed text or classes (searched `scripts/chain`, `src/alveara-client/chain`).

### Corrections made during verification

The r2 screenshots showed two layout faults, both fixed before r3:

- **Personal details card:** it showed two columns at 1280 px. The container threshold was too high, so it was lowered from 30 rem to 24 rem. Its rows were also stretched by the form fieldset grid class (`alv-patient-fields`), which the view no longer uses.
- **Contact details card:** Email took a full row and left Phone alone. Email is now paired with Phone and wraps inside its column.

## Screenshots (synthetic: generated usernames, test patients "Cal Lee" and others)

- **Before (brief R01, build `9895da3d`):** `.alveara/reviews/ALV-N039-BRIEF/screenshots/current-*.png`.
- **After (run r3, build `4ac5807b`):** `.alveara/reviews/ALV-N039/screenshots/`:
  - `after-n039-01-desktop-alltabs.png`: selector in the heading row, All tabs.
  - `after-n039-02-desktop-details.png`: Details cards at 1280 px, with a long synthetic email.
  - `after-n039-03-desktop-menu-collapsed.png`: all groups collapsed on Register patient, "Current page" marker.
  - `after-n039-04-narrow-alltabs.png`: 390 px, selector on its own row above the tabs.
  - `after-n039-05-narrow-details.png`: 390 px, cards stacked.
  - `after-n039-06-narrow-menu.png`: phone menu, toggle first.
  - `after-n039-07-zoom200-details.png`: 640 px viewport (200 % zoom).

## Final manual E2E wording changes (plan R05 step ids)

- **1.07 (left menu):** add "Group headings are bold, with their items indented under a line. The first item in the menu is an icon button labelled 'Collapse all groups'. Pressing it closes every group, including the one holding the current page, and the label changes to 'Expand all groups'. Dashboard and Patients stay visible. The closed group holding the current page shows 'Current page'. Reloading the page opens that group again. Check it in the phone menu too."
- **2.11 (open a patient, edit, save, reload):** read as "Open a patient: the Tab layout selector is on the 'Patient workspace' heading row, above the tabs. Switch to All tabs and back: the selector does not move, and the patient and tab stay. Details shows 'Personal details' (First name · Middle · Last name, then Sex · Date of birth) and 'Contact details' (Country after Postal code). Empty values show '—'. Edit the phone with Edit details, save and reload."
- **2.15 (role opens a patient):** add "the same 13 Details fields for every role that can open the patient; Edit details only for editors".
- **14.b and 14.c (phone width, 200 % zoom):** add "Patient Details: the cards stack and a long email wraps, with no sideways scroll; the Tab layout selector sits on its own row above the tabs".

## Assumptions and items for the reviewer

1. **Hidden "Details" heading as the focus target:** after Save, focus goes to the hidden heading, as the existing F6 tests require. The "Patient details saved." status is announced. A sighted keyboard user sees no focus ring at that moment. The alternative is to move focus to the MRN line, which would change the F6 tests.
2. **Reopening is remembered:** when navigation or reload reopens the current group, the reopened state is saved.
3. **Toggle glyphs:** "⊟" (collapse) and "⊞" (expand). They are `aria-hidden`; the name comes from `aria-label` and `title`.
4. **Thresholds:**
   - Cards go side by side at a content width of 2 × 22 rem or more.
   - The personal card uses three columns above 24 rem of card width and two at 24 rem or below.
   - Both cards use one column at 18 rem or below.
5. **US state names:** in the unit tests' fake server, a US state shows its code ("TX") because that fake sends no state list. This is unchanged behaviour. The real server shows "Texas (TX)" (screenshots).

## Not verified

- **Real browser zoom:** the walkthrough proves 200 % zoom with a 640 px viewport, not with the browser's zoom control. Screen readers were not run manually; accessible names were checked programmatically.
- **Sign-out and sign-in:** a fresh sign-in session was checked, not an explicit sign-out followed by a sign-in in the same browser.
- **Integrated regression and the accumulated chain:** not run, as ordered. They wait for the candidate.

## Time spent

About 30 minutes of agent time on 2026-12-19 (09:04–09:32 CST). This covers implementation, about 10 minutes of machine-run verification (3 min 41 s vitest, 2 min 18 s node checks, five walkthrough runs of about 1 minute each), and this request. That is well inside the brief's Phase A estimate of 3.0 days, which included review time.
