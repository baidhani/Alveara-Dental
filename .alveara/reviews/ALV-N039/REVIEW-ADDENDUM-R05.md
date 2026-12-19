# ALV-N039 Phase A - review addendum R05: focus after Reactivate

Date: 2026-12-19. Branch `feature/alv-n039-workspace-layout`, base `080b846c`, uncommitted.
Owner order: fix the R04 Reactivate focus restoration so that it never takes focus from a control the user moved to; verify both outcomes in a real browser. No visual change.

## Change

`src/alveara-client/src/pages/PatientStatusSection.tsx`: when the reactivate request finishes, focus goes back to the status action only if the action had focus at the start **and** focus is now on the page itself (`document.body`, the document element, or none), which is where a browser leaves it after disabling the focused button. If any other control has focus, it is left there. The Deactivate confirmation flow, status updates, error and conflict handling, announcements and permissions are unchanged.

## Tests changed

- `src/alveara-client/src/PatientDetails.layout.test.tsx`: new unit test "R05". It holds the request and covers both cases. jsdom does not drop focus from a disabled button, so the test moves focus to the page by hand to stand in for the browser.
- `src/alveara-client/e2e/patient-workspace-real-backend.spec.ts`, step "ALV-N039 R04":
  - Two held-response cases, using one route handler that holds only the reactivate request.
  - Each case starts Reactivate from the focused button by pressing Enter and records where the browser put focus while the request was held.
- Same spec, step "ALV-N039 PHASE A": after `reload()`, the step now waits for the current-page link before reading which groups are open. One run (r2) read the menu before the shell had loaded; the expectation itself is unchanged.

## Results

| Check | Result |
|---|---|
| Type check (`tsconfig.app.json`) | pass |
| oxlint, changed files | 0 errors. One warning (unused `saved`, R03 step), the same one reported in R04 |
| Unit: PatientDetails.layout, PatientDetailsEdit, PatientWorkspace | 52/52 |
| Unit negative control (old unconditional restore) | R05 test fails |
| Walkthrough, patient workspace, fixed build `676f139ab1860706` | 19/19 (runs r5 and final) |
| Walkthrough negative control, old code, build `d9c2bfa5af04f3a9` | 18/19: fails "Edit details toBeFocused" in case (b) |
| `git diff --check` | clean |

The runner confirmed at start-up that it served the build under test: "11 of 11 files match build" for each build above. After the negative control, the fix was restored and rebuilt, giving the same build ID `676f139ab1860706`.

### Real-browser focus outcomes (Chromium, build `676f139ab1860706`)

1. **User stays put.** While the request was held, focus moved to the page (`body`). Chromium did this at its next rendering update, not at once, and the test asserts it. On release the badge reads Active and focus is on **Deactivate patient**. The existing R04 focus-return checks (dialog deactivate, then reactivate by click at 390 px) also still pass.
2. **User moves on.** While the request was held, focus again moved to the page. One Shift+Tab reached **Edit details**. On release the badge reads Active, "Patient reactivated." is announced, and focus is still on Edit details 300 ms later. Under the old code this check fails: focus was pulled back to the status action.

## Evidence

Raw reports and console logs are private, under evidence identifier `ALV-N039-EV-IMPL` (run folders below):

| Folder | Contents |
|---|---|
| `r05-workspace-r1` | failed: the hold also caught the deactivate request |
| `r05-workspace-r2` | failed: Phase A reload race |
| `r05-workspace-r3` | failed: "route already handled" from two handlers |
| `r05-workspace-r4` | failed: focus was read before Chromium moved it |
| `r05-negative-control` | 18/19, the expected failure |
| `r05-workspace-r5`, `r05-workspace-final` | 19/19 |

Each run from r1 to r4 failed in the test mechanics and was corrected in the spec; none required a change to the product code. No new screenshots: there was no visual change, and the R04 screenshots stand.

## Remaining gaps

- The real 200 % browser zoom check is still carried into the final manual E2E.
- The browser check was done in Chromium only.
- No manual screen-reader pass, full client unit suite or integrated regression (not ordered).

Nothing was committed or pushed, and `.colaberry/` is untouched. Phase B and Patient Summary remain deferred.
