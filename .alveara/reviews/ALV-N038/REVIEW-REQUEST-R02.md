# ALV-N038 implementation review — addendum R02 (review findings 1 and 2)

Branch `feature/alv-n038-plan-layout`, base `origin/main` `f3800c078c4f437e37ace58bf26c614a079e3914`, nothing committed. Supplements `REVIEW-REQUEST-R01.md`, which is unchanged; R01 evidence in `evidence/` is unchanged. New evidence is in `evidence-r02/`.

## Changed paths in this round

| Path | Change |
|---|---|
| `src/alveara-client/src/pages/treatmentplan/useRetryOnReselect.ts` (new) | Small hook: when a panel's tab goes from not selected to selected while its last load failed, clears the failure and increases an attempt number |
| `src/alveara-client/src/pages/treatmentplan/TreatmentPlanActivity.tsx` | Optional `selected` prop; the attempt number joins the load effect's dependencies |
| `src/alveara-client/src/pages/treatmentplan/TreatmentPlanRevisions.tsx` | Same; the open revision or comparison is separate state and is not touched |
| `src/alveara-client/src/pages/treatmentplan/TreatmentPlanCard.tsx` | Passes `selected={section === "activity"}` / `"versions"` |
| `src/alveara-client/src/pages/treatmentplan/TreatmentPlanCard.layout.test.tsx` | 3 new retry tests |
| `src/alveara-client/e2e/treatment-plans-complete-real-backend.spec.ts` | Reader scans of the four tabs in both themes; a visibility check before the writer `versions-tab` scan |

Error wording and loading behaviour are unchanged. Manual activation is unchanged. Only a selection change triggers a retry, and focus moves select nothing. Initial loading is also unchanged: a panel mounts and loads on its first selection, for that plan only. The existing refreshes after a plan change are untouched: plan id, revision and row version are still dependencies. A successful load is never repeated on reselection.

## Finding 1 — retry tests

From `TreatmentPlanCard.layout.test.tsx`, "retry after a failed Activity or Versions load". In each test the first request for the panel returns 500 and later requests succeed.

| Test | Proves | Result |
|---|---|---|
| Activity | Shows the existing error. Arrow-key focus moves away and back: still 1 request. Clicking the already-selected tab: still 1. Procedures, then arrows plus Enter back to Activity: 2nd request succeeds and the error is gone. Plan details, then Activity again: still 2. Other plan: 0 requests, still on Procedures | PASS |
| Versions | Shows the existing error. Home/ArrowLeft focus moves: still 1 list request. Activity, then arrow plus Space back to Versions: 2nd succeeds; View revision 2 opens. Procedures, then Versions: still 2, and revision 2 is still shown. Other plan: 0 requests | PASS |
| Two plans | Alternative plan's Activity loads (1 request). Gum health plan's Activity fails, then is retried by leaving and reselecting (2 requests). Alternative plan stays on Activity and is not asked again | PASS |

**Negative control.** With the hook's retry condition disabled, all 3 tests fail and the other 13 pass. With the fix restored, 16/16 pass.

**Unit runs.**
- Treatment-plan folder: 204/204 (201 earlier plus 3 new).
- No test outside that folder renders these components.

**Static checks.**
- `tsc -b`: clean.
- oxlint: no findings in the changed files. The only findings are 3 old warnings in other files.

## Finding 2 — AC-13 evidence matrix

All scans come from one fresh run of `treatment-plans-complete` on the rebuilt client.
- The runner logged: "PASS client serving at start-up: 11 of 11 files match build 27e4b059c45b7d2b".
- Result: 13/13 in 1 min 24 s.
- Evidence: `evidence-r02/walkthroughs/treatment-plans-complete/treatment-plans-complete-evidence.json` (`axe` keys), with `run-output.txt` next to it.

Every scan uses WCAG 2 A/AA tags and covers the whole page. Each theme is applied and then asserted on `<html data-theme>` before its scan. Writer = Dentist session; read-only = Hygienist session (no plan actions, asserted).

| Section | Writer, light | Writer, dark | Read-only, light | Read-only, dark |
|---|---|---|---|---|
| Procedures | `grouped-light` 0 | `grouped-dark` 0 | `read-only-procedures-tab-light` 0 * | `…-dark` 0 * |
| Plan details | `plan-details-tab-light` 0 | `plan-details-tab-dark` 0 | `read-only-plan-details-tab-light` 0 * | `…-dark` 0 * |
| Activity | `activity-tab-light` 0 | `activity-tab-dark` 0 | `read-only-activity-tab-light` 0 * | `…-dark` 0 * |
| Versions | `versions-tab-light` 0 † (also `history-light` 0, with a comparison open) | `versions-tab-dark` 0 † | `read-only-versions-tab-light` 0 * | `…-dark` 0 * |
| Patient copy preview | `patient-copy-light` 0 | `patient-copy-dark` 0 | `read-only-light` 0 | `read-only-dark` 0 |

The numbers are critical or serious violations. There were no violations of any impact in any of the 30 scans this run.

Before each scan, the run checked that the intended panel or preview was visible:
- **Writer Procedures:** both phase regions.
- **Writer Plan details:** the tab is selected, then scanned.
- **Writer Activity:** the activity region.
- **Patient copy:** the copy region, with its focused heading.
- **Reader preview:** the copy text.

\* New this round. For each: tab `aria-selected="true"`, its panel visible, and no Revise, Rename, Add procedure or Withdraw button.
† Strengthened this round: Versions is selected and the revision list is visible before the scan. Previously only the click came before it.

**Result: all 20 required combinations have zero critical or serious violations.** No finding was diagnosed and no check was suppressed.

## Not rerun (paths unchanged)

- Mobile measurements (`evidence/mobile/`): layout and CSS untouched this round.
- PDF success and refusal: they reran in this same walkthrough and passed (test 8), but the R01 PDF evidence stands as the reference.
- The integrated regression and the other 13 walkthroughs were not run, per the order.

## Remaining issues

- None from the findings.
- One process note: two Vitest runs during the negative control failed to start ("failed to find the runner" in `src/test/setup.ts`). Unmodified files failed the same way, and the next run passed with no change. I treat it as a transient tool fault, not a product or test failure.

Stopped before closure, commits and pushes. N042, N037, N039, official regression windows and release work remain on hold.
