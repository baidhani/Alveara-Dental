# ALV-N039 Phase A: review addendum R03 (three refinements)

- Date: 2026-12-19. Source: the owner's Go of 2026-12-19 for three Phase A refinements.
- Branch `feature/alv-n039-workspace-layout`, base `080b846c7b585ac1e49a1ea4247d9068fa8537bf`. **Uncommitted.**
- Unchanged and still in force: the brief, `R01.md`, `R02-ADDENDUM.md`, review requests R01 and R02 and their screenshots, and private evidence `ALV-N039-EV-IMPL`.
- Sidebar code is unchanged since R02, so the R02 sidebar evidence stands.

## Changes

| # | Change | Paths (`src/alveara-client/src/`) |
|---|---|---|
| 1 | MRN left and Edit details right in a new `div.alv-details-head` (flex, wrap, space-between: the button wraps below and left-aligned when it does not fit). The permission and merged notes follow it, with the same visibility rules. "Patient details saved." is on its own row below (`alv-details-saved`): 12 px below the button, so the 4 px focus-ring extent clears it, and 16 px above the cards. With no message the empty status region takes no space. Focus after Save is unchanged from R02: Edit details, fallback the Details tab; the live announcement is kept. | `pages/PatientDetailsView.tsx`, `pages/PatientWorkspace.css` |
| 2 | On the workspace page only (`div.alv-workspace-page`), the page header's bottom margin drops from 24 px to 12 px. A layout save error under it keeps a 12 px bottom margin. The patient header and Safety strip are untouched. | `pages/PatientWorkspacePage.tsx`, `pages/PatientWorkspace.css` |
| 3 | `PatientFieldsForm` legend "Demographics" becomes **Personal details**. The Register patient intro now reads "Capture the patient's personal and contact details." Fields, labels, order, required rules and validation are unchanged. | `components/PatientFieldsForm.tsx`, `pages/PatientRegistrationPage.tsx` |

Tests: no existing assertion used the old wording.
- **Added unit assertions** for "Personal details" in Register patient (and that the old legend and intro wording are gone) and in Edit details.
- **New unit test** for the MRN/button row and the status region's position: `PatientDetails.layout.test.tsx`, `pages/PatientDetailsEdit.test.tsx`, `pages/PatientRegistrationPage.test.tsx`.
- **New walkthrough step** "ALV-N039 R03" in `e2e/patient-workspace-real-backend.spec.ts`.

## Results

| Check | Result |
|---|---|
| `tsc -b` | pass |
| oxlint, changed files | 0 errors; 2 warnings, both present at base |
| Unit tests: `src/pages`, `src/app`, `src/components`, workspace, Details, registration | 1972/1972 after one test-only fix: my new test's status query matched several status regions |
| Patient-workspace walkthrough, rebuilt client | **18/18**; runner PASS, served build `65c1e7476a2552bd` (run r03-workspace-r3) |
| Patient-registration walkthrough (`playwright.patients.config.ts`) | **7/7**, same served build |
| axe in the walkthrough | no violations in any N039 scan |

Measured (r03-workspace-r3):
- **Desktop 1280 px:** MRN and Edit details on one row, button right; after Save, focus is on Edit details with the ring drawn (4 px extent); 12 px from button to confirmation, 16 px from confirmation to cards; no message: 16 px from button to cards.
- **390 px:** the button still fits on the MRN row, right of it, so it does not wrap. Spacing after Save is the same, and there is no horizontal scroll.
- **320 px:** the button wraps below the MRN, left-aligned.
- **Heading to tabs:** 28 px at desktop and at 390 px, in both layouts. By the CSS change it was 40 px; that baseline was not measured in the browser.
- **Selector:** unmoved across Grouped and All tabs, at (1167,64) desktop and (83,223) at 390 px.
- **Forms:** "Personal details" is shown in Register patient and Edit details; "Demographics" is gone from both.

A first workspace run (r03-workspace-r1) failed only on my 390 px expectation, which wrongly required the wrap. The order allows the wrap rather than requiring it. I corrected the check and added the 320 px wrap check; no product change.

## Screenshots (`screenshots-r03/`, synthetic data)

`after-01-desktop-after-save.png` and `after-02-narrow-after-save.png` (immediately after Save; confirmation and focus ring in frame) · `after-03-register-personal-details.png` · `after-04-320-wrapped.png`.

## Remaining issues and gaps

- **Real browser zoom:** not exercised; the headless runner cannot drive it. Only viewport reflow is covered: 390 px and 320 px here, and the R02 640 px reflow check. A real 200 % check remains for the manual E2E.
- **Record history overflow:** the overflow at 390 px predates N039 (R02 comparison) and is left out of this correction.
- **Not run:** the full client unit suite (last full run was in R02), a manual screen-reader pass, integrated regression.
