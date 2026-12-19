# ALV-N039 Phase A: implementation re-review request R02 (review fixes)

- Date: 2026-12-19
- Branch: `feature/alv-n039-workspace-layout`, base `080b846c7b585ac1e49a1ea4247d9068fa8537bf` (unchanged). **Uncommitted**; nothing committed, pushed or opened as a PR.
- Decisions: `.alveara/reviews/ALV-N039-BRIEF/R02-ADDENDUM.md` (what supersedes R01, and where).
- Preserved unchanged: the brief and its screenshots, `R01.md`, `REVIEW-REQUEST-R01.md` and its `screenshots/`, private evidence `ALV-N039-EV-IMPL` (r1-r4).
- Phase B and the Patient Summary stay deferred. Main-tab versus sub-tab visual hierarchy is recorded as a Phase B design item only. `.colaberry/` untouched.

## What changed since R01

| Fix | Change |
|---|---|
| R02-1 toggle | `AppShell.tsx`: Dashboard and the icon toggle share `div.alv-shell__nav-row` (link left, button right, two tab stops); the separate tools row is gone. `AppShell.css`: row styles; at 820 px and below the row takes the full width. |
| R02-1 marker | The "Current page" pill is replaced by a 14 px location-pin SVG (`aria-hidden`, tooltip "Contains current page") in a fixed-width trailing slot that every heading reserves, so the marker cannot change a heading's width. The heading button has `aria-describedby` pointing to a hidden "Contains current page"; its name stays the group name. |
| R02-2 temporary state | `menuGroups.ts`: `loadCollapsed`/`saveCollapsed`/storage key removed; new `closedExcept(current)`. `AppShell.tsx`: the state resets during render whenever the pathname (or the destination's group) changes: all closed except the destination's. No storage reads or writes. This also removes Phase A's extra lint warning (the reopen effect). Old `alveara-menu-collapsed:*` keys left by Phase A builds are ignored, not deleted. |
| R02-3 focus | `PatientDetailsEditPage.tsx`: Save returns with focus target "edit". `PatientDetailsView.tsx`: Edit details, else the selected **Details** tab, else the hidden heading (kept for Back to details on a merged record). The target gets `data-focus-return`, styled with the standard focus ring in `PatientWorkspace.css` until it blurs: after a **mouse** click on Save, Chromium's `:focus-visible` alone did not draw the ring. |

### Test changes forced by "every group closed on a standalone page"

Many existing tests clicked or expected links inside groups from the Dashboard. They were diagnosed, not loosened:
- **Clicks and visibility checks now open the group first:** `App.unsavedNavigation`, `App.keyboard` (the keyboard path now tabs to Administration, opens it with Enter, then tabs to the link), `PatientRequirements`; walkthroughs via the new `e2e/support/shellMenu.ts` `openMenuGroupOf` (patient-registration, procedures, system-status, patient-export-package, patient-portability).
- **Permission-absence and presence checks now include hidden links** (`hidden: true` / `includeHidden: true`): a collapsed group's links are not in the accessibility tree, so without this the "not shown" checks would pass trivially. Affected: `AppShell.permissionAwareNav`, `AppShell.menuPerRole` (also reads Dashboard inside its row), `PatientWorkspace.test`, and walkthroughs auth, calendar, schedule, visit-board, billing-ledger, bulk-import, patient-merge, patient-registration, procedures, patient-export-package, patient-portability, patient-workspace.
- `AppShell.menuGroups.test.tsx` rewritten for R02 (19 tests); `PatientDetailsEdit.test.tsx`: Save focus on Edit details with the focus mark, and a fallback test (a merged record with the Save return state: focus on the selected Details tab, status still said).

## Changed files (vs base)

Product: `src/app/AppShell.tsx`, `src/app/AppShell.css`, `src/app/menuGroups.ts`, `src/components/PatientFieldsView.tsx`, `src/pages/PatientDetailsView.tsx`, `src/pages/PatientDetailsEditPage.tsx` (new in R02), `src/pages/PatientWorkspace.css`, `src/pages/PatientWorkspacePage.tsx` (all under `src/alveara-client/`).
Tests: `src/app/AppShell.menuGroups.test.tsx`, `AppShell.menuPerRole.test.tsx`, `AppShell.permissionAwareNav.test.tsx`, `src/App.keyboard.test.tsx`, `src/App.unsavedNavigation.test.tsx`, `src/PatientRequirements.test.tsx`, `src/PatientWorkspace.test.tsx`, `src/PatientWorkspace.grouping.test.tsx`, `src/pages/PatientDetailsEdit.test.tsx`, new `src/PatientDetails.layout.test.tsx`; walkthroughs `e2e/support/shellMenu.ts` and 13 `e2e/*.spec.ts` listed above.
Review docs: `R02-ADDENDUM.md`, this file, `screenshots-r02/`.

## Focused results

| Check | Result |
|---|---|
| Type check (`tsc -b`, `tsconfig.node.json`) | pass |
| Walkthrough specs (ad hoc strict `tsc` over the 15 edited files; no project config covers `e2e/`) | no errors on edited lines; 3 errors on untouched lines (auth 788, bulk-import 273-275, procedures 35), present before N039 |
| oxlint, changed files | 0 errors; 3 warnings, all present at base (Phase A's new one is gone) |
| Affected unit tests (shell, menu, Details, workspace, unsaved navigation, keyboard, requirements) | 219/219, then 28/28 after the requirements fix |
| Full client unit suite | 3087/3088; the one failure (`PatientRequirements`, same closed-group cause) fixed and re-run green; full suite not re-run after that one-line test fix |
| Patient-workspace walkthrough, rebuilt client | **17/17**, runner PASS on served build `3bdc49105ff56c31` (run r02-r4) |
| axe in the N039 step (light and dark) | 0 critical/serious, including the collapsed menu with the marker (FrontDesk) and the dentist's collapsed menu |

Measured in the real browser (r02-r4):
- **Dashboard row:** Dashboard link and "Collapse/Expand all groups" button on one row, button right of the link: desktop, 390 px phone menu, 640 px reflow.
- **Temporary state:**
  - Direct link `/patients/register` and its reload: only "Patient records" open.
  - Navigation to Calendar: only Schedule.
  - Dashboard and patient pages: all closed.
  - Phone menu after navigating to Messages: only Daily work.
  - No `alveara-menu-collapsed` key in storage.
- **Toggle:** from mixed (two open) collapses all; from fully collapsed expands all; Enter and Space; focus stays on it; label and tooltip follow.
- **Marker:** exactly one, on Patient records, described "Contains current page". All 7 headings are 28 px tall collapsed and expanded, so nothing wraps, Patient records included.
- **Permissions:** for the dentist, Expand all opens every group they can see; Administration is not among them.
- **Save focus:** Edit details focused, outline drawn (`saveFocusRing: true`).
- **Workspace (unchanged from R01):** the selector stays at (1167,64) desktop and (83,223) at 390 px; the cards and 13 facts as before; no sideways scroll on Details at 390 px.

**History overflow (R02-4):** with the same synthetic data, Record history at 390 px measures the same on both builds. The page is 724 px wide and the table 708 px, with no scroll wrapper, on the pre-N039 build `d9bdec789afa5330` (built from the base) and on this build. At 1280 px both fit. **It predates N039; not a regression, so it is not fixed here.** Proposed as a new unassigned finding, not logged: the history table at narrow widths needs a scroll wrapper or wrapping for long values. Comparison shots: `screenshots-r02/history-390-pre-n039.png` and `history-390-n039.png`. The temporary probe spec, its config and the base worktree were removed after use.

## Screenshots (`screenshots-r02/`, synthetic data)

`after-n039-01` desktop All tabs · `02` desktop Details · `03` desktop menu fully collapsed with the marker · `04` 390 px All tabs · `05` 390 px Details · `06` 390 px phone menu (Dashboard row, all expanded) · `07` reflow 640 px Details · `08` desktop focus on Edit details after Save · `09` 390 px menu after navigating to Messages · `10` reflow 640 px menu · the two history comparisons. Before: the brief's `current-*` and R01's `screenshots/`.

## Proposed manual E2E wording (replaces R01's 1.07 text; 2.11 extended; 2.15 and 14.b/c kept)

- **1.07 (left menu):** "Group headings are bold, with their items indented under a line. On the Dashboard every group is closed. On the Dashboard row, to the right of Dashboard, an icon button reads 'Expand all groups' (tooltip and screen reader). Press it: every group opens, the label becomes 'Collapse all groups' and focus stays on the button. Open a page inside a group (for example Calendar): only that group is open. Close that group: its heading shows a location-pin icon at the right edge and a screen reader says 'Contains current page'; no heading wraps. Reload: only the current page's group is open again; menu changes are not remembered. Check the same in the phone menu."
- **2.11 (open a patient, edit, save, reload):** R01 text, plus: "After Save, 'Patient details saved.' is announced and keyboard focus is on the Edit details button, with a visible focus ring."
- **2.15** and **14.b/14.c:** as in R01.

## Remaining gaps

- **Real 200 % browser zoom not exercised.** Headless Chromium in this runner cannot drive browser zoom. The 640 CSS px window at device scale 2 is labelled a **reflow check**. A manual check at real 200 % remains for the final manual E2E.
- No manual screen-reader pass.
- The first R02 walkthrough run (r02-r1) served the morning's Phase A client build, because the runner does not rebuild the client. That run is void. Runs r2-r4 use the rebuilt client `3bdc4910`. r2/r3 failed in the N039 step on a test-mechanics fault: the theme scan clicks the theme button, which takes focus off the toggle. The fix refocuses the toggle before pressing Space; no product change.
- Integrated regression and the chain were not run, as ordered. The edited walkthrough specs other than patient-workspace were not run; they wait for that regression.

## Time spent

About 35 minutes of agent time (about 11:40-12:15 CST), including about 12 minutes of test runs (full unit suite 3 min 39 s; four workspace walkthroughs about 1 min each; two history probes).
