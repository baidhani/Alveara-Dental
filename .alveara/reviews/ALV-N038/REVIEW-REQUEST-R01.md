# Review request R01: ALV-N038 implementation (treatment-plan internal layout, U-012)

- **Date:** 2026-12-17. **Approval implemented:** `.alveara/reviews/ALV-N038-BRIEF/R02.md` (owner Go, `APPROVED_FOR_IMPLEMENTATION` of brief R02).
- **Branch:** `feature/alv-n038-plan-layout`, created from `origin/main` = `f3800c078c4f437e37ace58bf26c614a079e3914` (the inspected base). **Nothing is committed or pushed** (owner hold).
- **Scope:** client layout only. **No diff under `src/Alveara.Api*`**: no API, schema, authorization or clinical change. N042, N037, N039, official regression windows and release work were not started.

## Changed paths

| Path | Change |
|---|---|
| `src/alveara-client/src/pages/treatmentplan/PlanSectionTabs.tsx` | **new** (72 lines): WAI-ARIA tabs with manual activation, roving Tab stop, Left/Right wrapping, Home/End, Enter/Space selection, panels mounted on first selection and then kept hidden, focused tab scrolled into view |
| `.../TreatmentPlanCard.tsx` | the plan header (heading, state badge, Just saved, lock or withdrawal note, revision and reference code, patient's answer, labelled estimate, **View** group with Patient copy, then the unchanged `TreatmentPlanActions`), followed by the tabs Procedures · Plan details · Activity · Versions; preview swap; focus to the copy heading on open and back to the button on close |
| `.../TreatmentPlanActivity.tsx`, `.../TreatmentPlanRevisions.tsx` | Show/Hide buttons removed; they load when mounted (on first selection of their tab); fetch, refetch and failure wording unchanged |
| `.../TreatmentPlanPatientCopy.tsx` | optional `titleId` on the copy heading (focus target); Print (PDF), the issue flow and the print rule are unchanged |
| `.../TreatmentPlan.css` | header estimate line, tab row on one line with sideways scroll, 44 px tabs, panel focus ring |
| `.../PlanSectionTabs.test.tsx`, `.../TreatmentPlanCard.layout.test.tsx` | **new** unit tests (6 + 13) |
| `.../TreatmentPlanRevisions.test.tsx`, `TreatmentPlanPatientCopy.test.tsx`, `TreatmentPlanN023.test.tsx`, `TreatmentPlansPanel.test.tsx` | locator changes only ("Show revision history" -> Versions tab; "Show patient copy" -> "Patient copy"; "not an insurance estimate" now appears twice, so the header line is asserted and the count is checked) |
| `src/alveara-client/e2e/treatment-plans-complete-real-backend.spec.ts` | locators; preview focus and tab restore; the **stale "Print this page" assertion replaced**; reader keeps Patient copy; new step **PATIENT COPY PDF (ALV-N038)** |
| `.../treatment-plan-integrity-real-backend.spec.ts` | locator; Closed/locked header checked on every tab |
| `.../treatment-plans-real-backend.spec.ts` | reader: Patient copy present, no edit groups |
| `.alveara/reviews/ALV-N038-BRIEF/R02.md` | approval record |
| `.alveara/reviews/ALV-N038/` | this request and its evidence |

## Acceptance results

| AC | Result | Evidence |
|---|---|---|
| AC-1 header + default tab, each state | PASS | layout test "shows the state ... for each plan" (Proposed, two plans); Completed, Closed/locked, Withdrawn tests; integrity FINISHED (real Closed plan) |
| AC-2 edit actions in header, unchanged rules | PASS | layout test (groups, order, "Set reference code" hidden when a code exists, unchanged rule); all existing action tests unchanged and passing |
| AC-3 mapping complete | PASS | layout "Plan details" test; walkthrough content assertions (`toContainText`) unchanged and passing |
| AC-4 keyboard, manual activation | PASS | `PlanSectionTabs.test.tsx` (arrows wrap, Home/End, no selection on focus, Enter/Space, Tab into panel); real browser in PATIENT COPY PDF step |
| AC-5 lazy loading | PASS | layout test (no `/history` or `/revisions` on focus moves, one each on selection, none for the other plan); real request log in PATIENT COPY PDF step: `[]` after focus moves, then exactly `/revisions`, `/history` for that plan |
| AC-6 two plans scoped, state kept | PASS | layout tests (open revision kept across switches; other plan untouched; both tabs kept across the post-save reload); real two-plan check for Bo |
| AC-7 focus after save | PASS, unchanged | rename: focus returns to the plan's Rename plan button (existing A4 behaviour, now in the header); withdraw-type saves keep `focusAfterSave` (unchanged code) |
| AC-8 permissions and lock | PASS | reader unit + `treatment-plans` + `treatment-plans-complete` hygienist (Patient copy kept, no edit groups); locked: unit + integrity on all four tabs; withdrawn: no copy, no actions |
| AC-9 unsaved edits | PASS | layout test: with a dialog open, all tabs and the Patient copy button are `inert` (established surface pattern); discard-question code untouched |
| AC-10a preview | PASS | layout tests (writer and reader): opens below header, tabs hidden, focus to copy heading; close restores Plan details and focuses Patient copy; real: same in PATIENT COPY |
| AC-10b PDF | PASS | real: issue POST **201**, page got **200 application/pdf**, new tab sent to a **blob:** URL delivering a **28,480-byte `%PDF-`** document; follow-up fetch `%PDF-`. Refusal: plan withdrawn from the admin session with the preview open, then **409 `plan_withdrawn`**, "Nothing was printed. This treatment plan was withdrawn, so it has no patient copy.", tabs opened 1, left open **0**. Unit refusal tests unchanged and passing |
| AC-11 mobile | PASS | see below; no horizontal page overflow at 1440/390/320 px; every keyboard-focused tab fully visible while the row scrolls (390 and 320 px) |
| AC-12 estimate wording | PASS | header: "Estimated total (practice fees, not an insurance estimate): $X for N procedures · accepted so far $Y"; full wording in Plan details (unit) |
| AC-13 accessibility | PASS | jest-axe on each tab and with the preview; real axe, light and dark, 0 critical/serious: plan-details-tab, activity-tab, versions-tab, patient-copy, read-only and all earlier scans |
| AC-14 no back-end change | PASS | `git diff --stat -- src/Alveara.Api*` is empty; page-load requests unchanged (Activity/Versions not fetched) |

## Mobile and desktop measurements (same seed and viewports as R01)

The temporary capture script used for both measurements is kept as text in `evidence/mobile/capture-script-after.spec.ts.txt`; it was not committed as a spec. Distances are from the card's top edge, the R01 method; the heading sits 13 px below it.

| 4-procedure plan | R01 before | After | Target |
|---|---|---|---|
| 390 px: plan actions | 1,801 px (2,926 with history/activity open) | **203 px** on every tab (190 from the heading) | <= 400 |
| 390 px: first procedure | 335 px | **588 px** (575 from the heading) | <= 650 |
| 1440 px: plan actions | 1,241 px | **158 px** | — |
| 1440 px: first procedure | 228 px | **423 px** | — |
| 390 px page height | 4,455 (5,579 open) | 4,059 (3,384 on Versions) | — |

Both targets are met, so no action was hidden or regrouped. As expected, the first procedure moves down about 195–250 px because the actions now come before it. Screenshots: `evidence/mobile/*-after-*.png`; baseline: `.alveara/reviews/ALV-N038-BRIEF/screenshots/`.

## Verification runs (focused groups, all on the rebuilt client `af7a1d0d343fc98b`)

- **Type check** `npx tsc -b`: clean. **Lint:** no new warnings in the changed files.
- **Unit:** treatment-plan folder 201/201; **full client suite 3,044/3,044** (3 min 41 s).
- **Real-backend walkthroughs (14):** changed: treatment-plans-complete 13/13, treatment-plan-integrity 9/9, treatment-plans 11/11 (final evidence run, outputs in `evidence/walkthroughs/`). Run once and unedited: completion 11/11, completion-adoption 8/8, finalized-encounter 1/1, diagnoses 12/12, diagnoses-structure 12/12, billing 12/12, billing-ledger 11/11, billing-integrity 7/7, billing-statements 9/9, slice2-matrix 10/10, patient-export-package 11/11. Total walkthrough machine time about 13 minutes, run in groups of 2–6 minutes.
- **Back-end:** not run (no diff).

## Failures met on the way (all diagnosed; no expectation was loosened)

1. **Merging "Patient's answer" into the revision line** broke three existing tests that read that text as its own line. Fix: the product was restored to the existing separate lines, and the tests are unchanged.
2. **New-test mistakes** (the header also shows "· accepted so far"; the modal makes the page `inert` rather than removing it; more than one status region; "Set reference code" is correctly absent when a code exists; rename returns focus to its opener, which is today's behaviour). Fix: the tests were corrected to match the verified existing behaviour.
3. **The first walkthrough round served the old client.** Host mode serves the existing `dist` build. Fix: rebuilt with `npm run build` and reran. The identical earlier R01 baseline build (`c9ec4625`) confirms the baseline screenshots show `main`.
4. **The PDF tab address stayed `about:blank`.** Headless Chromium turns the tab's navigation to the `blob:` PDF into a download on that tab, which is the arrival the prescription walkthrough already recorded in ALV-N026 R06. Fix: the check now requires the tab's `blob:` target (the tab address or the download's URL), plus the downloaded bytes being `%PDF-` whenever it arrives as a download.
5. **My first runs passed the wrong output-variable name,** so their (git-ignored) outputs went to default folders under `src/alveara-client/`. Fix: the folders were moved to the session scratchpad, and the final runs used the correct variables.

## Disclosures

- The **Patient copy** button wording changed from "Show patient copy" to "Patient copy" (R02 header action); its accessible state is `aria-expanded`.
- The **"Show/Hide activity"** and **"Show/Hide revision history"** buttons are gone; the Activity and Versions tabs replace them (R02).
- Plan details and Procedures are mounted from the start (they need no request), so text in a hidden Plan details panel still satisfies the walkthroughs' `toContainText`. Visibility is proven separately by the unit tests and the new tab steps.
- I have not updated PROGRESS.md or `.colaberry/progress.json`. Following the owner's "never mark a story complete" rule, I'll add them at closure with the commit, after review.

## Final manual E2E: treatment-plan steps that need new wording

1. "Show revision history" -> "open the plan's **Versions** tab"; View revision and Compare are unchanged inside it.
2. "Show activity" -> "open the plan's **Activity** tab".
3. "Show patient copy" -> "**Patient copy** (in the plan header)"; add: closing it returns to the tab you were on.
4. Reading the clinical rationale, the explanation for the patient, who created the plan, or the full estimate wording -> "open **Plan details**".
5. Plan actions (Accept/Decline all unanswered, Review and complete, Adopt, Add procedure, Revise plan, Rename plan, Set reference code, Withdraw plan, Revise anyway) -> "in the **plan header**, above the tabs".
6. Add one step: on a phone-width screen, move along the tabs with the arrow keys and press Enter; check that the focused tab stays visible.

## Requested decision

Approve the implementation for closure (PROGRESS, progress.json, commit), or request changes. Commits and pushes stay on hold until the owner says otherwise.
