# ALV-N039 Phase A: review addendum R04 (Patient status in Personal details; the final Phase A refinement)

- Date: 2026-12-19. Source: the owner's Go of 2026-12-19 to move Patient status into the Personal details card and add an Active/Inactive badge.
- Branch `feature/alv-n039-workspace-layout`, base `080b846c7b585ac1e49a1ea4247d9068fa8537bf`. **Uncommitted.**
- Unchanged and still in force: the brief, `R01.md`, `R02-ADDENDUM.md`, review requests R01/R02, addendum R03 and every screenshot folder, and private evidence `ALV-N039-EV-IMPL`.

## Changes (client only, under `src/alveara-client/src/`)

| Change | Paths |
|---|---|
| `PatientFieldsView` takes an optional `personalFooter`, placed in the Personal details card below the fields, after a divider. `PatientDetailsView` passes the existing `PatientStatusSection` there under the unchanged guard (EditPatients and a record that is not merged). The old placement below the two cards is gone. | `components/PatientFieldsView.tsx`, `pages/PatientDetailsView.tsx` |
| `PatientStatusSection`: the heading and a badge sit on one wrapping row. The badge reads "Active" or "Inactive" from `patient.isActive`: Active is muted green, Inactive neutral grey, with the text colour in both themes, so the word carries the state. The heading is now level 4 because it sits inside the card's level-3 title; its text is unchanged. The explanation and the action follow below. The dialog, refusal and conflict handling, and the announcements are unchanged. | `pages/PatientStatusSection.tsx`, `pages/PatientWorkspace.css` |
| **Focus return after Reactivate (found in verification):** the action is disabled while the request runs, and a real browser drops focus from a disabled button, so after Reactivate focus fell to the page. The code is identical at base, so this predates N039; jsdom does not model it. The action now takes focus back when the request ends, only if it had focus when pressed. Deactivate already returned focus through its dialog. | `pages/PatientStatusSection.tsx` |

Tests:
- **Unit:** `PatientDetails.layout.test.tsx` has 4 new tests: placement and order; badge, text and action updating after deactivate and reactivate, with focus and announcements; no section for a viewer; no section on a merged record.
- **Walkthrough:** new step "ALV-N039 R04" in `e2e/patient-workspace-real-backend.spec.ts`. The extra blank line at the end of that file is trimmed, and `git diff --check` is now clean.

## Results

| Check | Result |
|---|---|
| `tsc -b` | pass |
| oxlint, changed files | 0 errors; 1 warning, present at base (`PatientDetailsView` effect) |
| Details, workspace, status and wording-guard unit tests | 73/73, then 62/62 after the focus fix |
| Patient-workspace walkthrough, rebuilt client | **19/19**; runner PASS, served build `247312f78cb72830` (r04-workspace-r2) |
| axe, Active and Inactive, light and dark (includes badge colour contrast) | 0 violations |
| `git diff --check` | clean |

Measured in the browser (r04-workspace-r2):
- **Layout:** desktop and 390 px, Active and Inactive. The badge is right after the heading on the same row, the explanation is below it, and the action below that. Everything sits inside the Personal details card, with no horizontal scroll.
- **Deactivate:** the confirmation dialog appears; then the badge reads Inactive, the explanation and action change, focus is on Reactivate, and "Patient deactivated." is announced.
- **Reactivate:** the badge reads Active, focus is on Deactivate, and "Patient reactivated." is announced.
- **Guards:** a Dentist sees no status heading, badge or action. The merged-record guard is unit-tested.
- **R03 still holds:** the Edit details row, the save announcement and focus after Save, and the selector in both layouts, at desktop, 390 px and 320 px.
- **Earlier steps:** all earlier N039 and Details walkthrough steps pass unchanged.

A first run (r04-workspace-r1) failed only on the Reactivate focus check, which led to the fix above.

## Screenshots (`screenshots-r04/`, synthetic data)

`after-01-desktop-active.png` · `after-02-desktop-inactive.png` · `after-03-narrow-inactive.png` · `after-04-narrow-active.png`.

## Remaining gaps

- **Real 200 % browser zoom: still pending.** Carry it into the final manual E2E. Only viewport reflow was checked.
- **Visible focus ring:** the walkthrough confirms focus is on the status action, but it did not check that a ring is drawn after a mouse-driven action.
- **Not run:** the full client unit suite (last run in R02), a manual screen-reader pass, and integrated regression. The Record history overflow that predates N039 remains out of scope.
