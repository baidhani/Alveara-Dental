# ALV-N039 Phase B — implementation review request R01

| Field | Value |
|---|---|
| Story | ALV-N039 Phase B: Grouped sub-tab strip (R03 design) and the Follow-ups / Prescriptions counts |
| Approval | `.alveara/reviews/ALV-N039-PHASE-B-BRIEF/R03.md`: OD-B7 (decorative rule), OD-B8 (14 % light selected fill, dark palette as sketched) and the approved count scope. Brief `REVIEW-REQUEST-R03.md` and, for the count rules it carries forward, `REVIEW-REQUEST-R02.md` section 2. |
| Verified base | `beee0740cec5fd995a5f3b0cf475a838aaf4830d` (the Phase A merge). `origin` was fetched before branching, and `origin/main` was still at this SHA, so the reviewed scope and assumptions are unaffected. |
| Branch | `feature/alv-n039-phase-b`, created from `origin/main` at the verified base. The changes are **uncommitted and unstaged**. |
| Not touched | `.colaberry/`, Phase A records, the private archive, the patient header, the Safety strip and N037 counts, the server and the API |
| Out of scope (unchanged) | Clinical notes count, Billing balance badge, Patient Summary, any new summary endpoint |

## 1. Changed paths

| Path | Change |
|---|---|
| `src/alveara-client/src/app/workspaceCounts.ts` (new) | The counts hook (`useWorkspaceCounts`). It covers effective-permission gating; patient-keyed state with per-kind abort and a generation guard; refresh after an action; the pill text (`200+`); and the description wording. It also provides `WorkspaceCountRefreshContext` for tab panels. |
| `src/alveara-client/src/pages/PatientWorkspacePage.tsx` | Counts are placed on destination tabs only: sub-tabs, plus single-tab groups in Grouped and every tab in All tabs. A `TabCount` pill (`aria-hidden`) is linked to the tab through `aria-describedby` to a hidden description, so the accessible name stays the label. The refresh context is provided around the tab outlet. |
| `src/alveara-client/src/pages/PatientWorkspace.css` | The R03 strip: tinted background, 2 px decorative left rule, 4 px clearance, flush with the main row. Selected segment: 14 % fill (dark: 22 % info over surface), semibold label and a 3 px bottom accent. Sub-tabs are 44 px high. Focus is a 2 px outline inset by 4 px. The pill: R02 neutral fill, and the surface fill when on the selected sub-tab. Labels and pills never split (`nowrap`). Everything is scoped to `.alv-workspace-page`; the shared `tabs.css` is unchanged. The old `.alv-workspace__subtabs` negative margin is removed. |
| `src/alveara-client/src/pages/followups/FollowUpsPanel.tsx` | Requests a Follow-ups count refresh after the panel's own create, edit, complete or cancel (`done`) and after its reload. |
| `src/alveara-client/src/pages/prescription/workflow/PrescriptionComposerPage.tsx` | Requests a Prescriptions count refresh when a new draft is first saved, and on finalize and on discard. |
| `src/alveara-client/src/pages/prescription/workflow/PrescriptionsListPage.tsx` | Requests a Prescriptions count refresh when an amendment opens a draft. |
| `src/alveara-client/src/PatientWorkspace.counts.test.tsx` (new) | 12 tests: rules, placement, `200+`, zero, failure, loading, permissions and request suppression, All tabs, patient switch (late answer, and no stale frame), refresh |
| `src/alveara-client/src/styles/workspaceSubtabContrast.test.ts` (new) | 6 tests: the strip's colour-mix rules read from the CSS and resolved from tokens, in both themes |
| `src/alveara-client/src/pages/followups/FollowUpScreens.test.tsx` | +1 test: refresh wiring for complete and cancel |
| `src/alveara-client/src/pages/prescription/workflow/PrescriptionsWorkflow.test.tsx` | +3 tests: refresh wiring for create plus finalize, discard and amend. The test workspace provides the refresh context. |
| `src/alveara-client/e2e/patient-workspace-real-backend.spec.ts` | New step: "ALV-N039 PHASE B …" |
| `.alveara/reviews/ALV-N039-PHASE-B-BRIEF/R03.md` (new) | Approval record (OD-B7, OD-B8, counts) |
| `.alveara/reviews/ALV-N039-PHASE-B/` (new) | This request and `screenshots/` |

## 2. Build identity and runs

- **Build:** client rebuilt with `npm run build`. Every walkthrough run reported `PASS client serving at start-up: 11 of 11 files match build 7ead41cbfc752ef8`.
- **Evidence:** raw reports, console logs and screenshots are kept privately under evidence identifier **`ALV-N039-PB-IMPL`** and are not in Git.
  - `patient-workspace` run 5 report SHA-256 `dd724b948a04ceee7f953c56b43b0c032736b32f1615f23c9cd5029f724e801d`.
  - Outcome JSON SHA-256 `ec53917832b634d34cbc37f04d453d040fb2d87bc1b0b0db761783c6fd77ac14`.

| Check | Result |
|---|---|
| `tsc -p tsconfig.app.json --noEmit` | Pass, rerun on the final tree |
| `oxlint` on the changed files | 0 errors. The two warnings are pre-existing: `only-export-components` on `usePatientWorkspace`, and the unused `saved` in the Phase A walkthrough step. |
| Full client unit suite (`vitest run`) | **3116 / 3116 passed** (220 s) |
| Focused client tests on the final tree | 241 / 241 (12 files) |
| Negative controls (temporary; files restored and verified byte-identical) | (1) Patient and generation guard removed: both patient-switch tests fail. (2) The drafts gate reduced to ViewPrescriptions only: both permission tests fail. (3) The refresh calls removed: the three wiring tests for follow-ups and the composer fail. |
| Repository checks (`node --test tests/*.test.mjs tests/stabilization/*.test.mjs`) | **251 pass, 1 skipped, 0 fail** (142 s), run on its own |
| `git diff --check` | Clean |
| `patient-workspace` walkthrough | **20 / 20** (run 5, 67 s) |
| `follow-ups` | 10 / 10 |
| `prescription-workflow` | 20 / 20 |
| `prescriptions` | 8 / 8 |
| `safety` | 16 / 16 |
| `billing` | 12 / 12 |
| `billing-ledger` | 11 / 11 |
| `billing-statements` | 9 / 9 |
| `billing-integrity` | 7 / 7 |

### Failures and retries, preserved

| Run | Result | Cause | Change |
|---|---|---|---|
| patient-workspace run 1 | 19 / 20 | The test's synthetic draft omitted dose, unit and frequency; the server refused it (`validation_failed`) | Test data only: a valid draft |
| run 2 | 19 / 20 | The test's contrast helper could not parse a hex token (`--color-focus-ring`) | Test helper only: hex parsing |
| run 3 | 19 / 20 (timeout) | The theme switch sits behind the narrow menu at 390 px; `setTheme` waited for it | Test only: switch the theme at 1440 px, then resize |
| run 4 | 19 / 20 (timeout) | After the new draft saved and its pill showed `1`, the finalize confirmation did not open for this synthetic patient. The composer stopped after its safety check. The cause was not investigated further; the composer is unchanged by Phase B. | Test only: the new draft is **discarded** instead of finalized (the brief allows finalize or discard). The finalize refresh stays proven by a unit test. **Recorded as a deviation (D-1).** |
| run 5 | **20 / 20** | — | — |
| Repository checks, first run | 1 fail | **Process error.** I started them while the dependent walkthroughs were running in the background, so the runner self-test found the walkthrough host already on port 5072 ("clock mode 'real' but 'injected' was requested"). It created and dropped its own database. The dependent walkthroughs all passed regardless. | Re-run on its own: 251 / 1 / 0 |

No product expectation was changed to make a check pass.

## 3. Acceptance criteria and evidence

Abbreviations:
- **U:** unit test.
- **W:** the patient-workspace walkthrough, Phase B step, run 5 (outcome JSON `n039PhaseB`).
- **S:** screenshot.

| AC | Criterion | Evidence |
|---|---|---|
| B-H1 | The strip is flush with the main row; tinted background; rule at the strip's left edge | W: `alignDx` 0 and rule `2px solid` at 1440 and 390, light and dark. S: `n039b-1440-light`, `-dark`, `n039b-390-light`, `-dark` |
| B-H2 | At 390 px the strip wraps; background and rule cover every line | W at 390: `lines` 2, `tabsInsideStrip`, `tabsClearOfRule`, `ruleSpansStrip` all true, light and dark |
| B-H3 | The selected segment has its fill, a 3 px accent and semibold; no other sub-tab is filled or accented | W: `accentWidth` 3px, weight 600, `fillDiffersFromStrip`, `othersPlain` in all four combinations |
| B-H4 | Focus is distinct from selection | W `focus`: Appointments focused with `solid 2px -4px` and no fill or accent, while Follow-ups stays selected with no outline (`selectedWhileFocused`). S: `n039b-390-focus-beside-rule` |
| B-H5 | Focus clearance: beside the rule, and at the start of a wrapped line | W: outline left 24 ≥ rule right 18. Referrals & labs on the wrapped line (top 685 > 641), outline inside the strip. S: `n039b-390-focus-wrapped-line` |
| B-H6 | The hierarchy reads with the rule hidden | W `ruleHidden`: still aligned, filled, accented and plain-elsewhere, strip tinted. S: `n039b-390-rule-hidden` |
| B-H7 | Contrast in both themes | U `workspaceSubtabContrast.test.ts`. W (computed, rendered): selected text 13.37 / 8.49; unselected 5.12 / 6.69; accent 5.61 / 4.47; focus on strip 4.92 / 8.67; focus on selected 4.32 / 5.31; pill 12.64 / 9.98 (light / dark) |
| B-H8 | All tabs: one boxed level, no strip, pills on their own tabs | W `allTabs` `{strips: 0, pills: 2}`; no overflow at 390. U All tabs test. S: `n039b-1440-alltabs`, `n039b-390-alltabs` |
| B-H9 | Routes, direct links, sub-tab memory, layout preference and keyboard order unchanged | The existing unit tests (`PatientWorkspace.grouping`, routes, keyboard) and the 19 existing walkthrough steps pass unchanged. The Phase B step uses direct links to `/follow-ups` and `/appointments` in Grouped. |
| B-P1 | Pill fit: label and pill on one line, `1`, multi-digit, `200+` | W: `pills[].sameLine` true at both widths. `200+` on the real backend (201 open tasks). The multi-digit `12` is shown in unit tests; the walkthrough data showed `1`, `3` and `200+`. |
| B-P2 | Pill contrast | U and W (above) |
| B-P3 | The accessible name equals the label; the description carries the count | W: `getByRole("tab", { name: "Follow-ups", exact: true })` with description "3 open follow-ups", "1 open prescription draft", "more than 200 open follow-ups", "2 open follow-ups". U: `toHaveAccessibleDescription` |
| B-C1 | Follow-ups equals the open tasks; Completed and Cancelled excluded; `200+` only when `more` | W: Gus (3 open + 1 completed + 1 cancelled) shows `3`; Ann (201) shows `200+`. U |
| B-C2 | Prescriptions equals the open drafts; Discarded excluded | W: Gus (1 open + 1 discarded) shows `1`. U. Finalized drafts are excluded by the same server filter (`Status == Draft`); the walkthrough's finalize path was replaced (D-1). |
| B-C3 | Permissions and request suppression | W `permissions`: a hygienist (ViewPrescriptions only) sees the Prescriptions tab, no pill and `draftRequests: []`; front desk sees no Prescriptions tab and `draftRequests: []`; both get the Follow-ups count. U: matrix, including no follow-up request without ViewFollowUps, and NC2 |
| B-C4 | Plain label while loading and after a failure | W: the held request shows no pill; a 500 on drafts shows no pill, and the count appears after a reload. U: held, 500 and zero cases |
| B-C5 | Refresh after the user's own actions | W `refreshAfterActions`: follow-ups 3 > 2 (complete) > 1 (cancel) through the UI; drafts 1 > 0 (discard), 0 > 1 (new draft saved), 1 > 0 (discard). U: complete, cancel, create, finalize, discard and amend wiring, plus NC3 |
| B-C6 | Patient switch: cleared at once; a late answer ignored | W: Gus's count held, switch to Mia, release: Mia shows `2` with description "2 open follow-ups", never Gus's. U: two tests (late answer; no stale frame), plus NC1 |
| B-C7 | No totals on parent groups | W: only the single-destination Prescriptions tab has a pill on the main row; Visits & Orders has no description. U |

## 4. Deviations and unverified items

- **D-1: finalize in the walkthrough.**
  - The walkthrough proves the count refresh after **discard** (twice) and after a **new draft saved**, but not after a finalize through the UI. In run 4 the finalize confirmation did not open for the synthetic patient (see the retries table).
  - Finalize's refresh call is proven by `PrescriptionsWorkflow.test.tsx` and by negative control NC3.
  - A UI finalize with a count check is added to the final manual E2E below.
- **Multi-digit pill on the real backend:** not shown in the running app; the walkthrough data showed `1`, `3` and `200+`. `12` is covered by unit tests and was shown in the R03 sketches.
- **Actual 200 % browser zoom:** not verified (the runner simulates reflow only). Carried into the final manual E2E.
- **Changes by other users:** they appear at the next patient open or refresh, with no polling. This is by design (R02), not tested as a live update.
- **Not run (by instruction):** integrated regression, the accumulated chain, backend suites, release work.

## 5. Final manual E2E wording (add to the list)

1. Sign in as a dentist. Open a synthetic patient with 3 open, 1 completed and 1 cancelled follow-up, plus 1 open draft. In **Grouped**, open **Visits & Orders**. Expected:
   - Follow-ups reads `Follow-ups` with a `3` pill;
   - the Prescriptions tab shows `1`;
   - no group shows a total;
   - a screen reader announces "Follow-ups, … 3 open follow-ups".
2. Check the strip in light and dark at desktop width and at a 390 px window. Expected:
   - the tinted strip lines up with the main tabs, with a thin line on its left;
   - the selected sub-tab has a stronger fill, a bottom accent and bold text;
   - at 390 px the strip wraps and its tint and line continue.
3. Press Tab from the last main tab. Expected:
   - **Appointments** shows a focus outline, clear of the line, while **Follow-ups** stays selected without an outline;
   - Tab twice more puts the outline on **Referrals & labs** at the start of the wrapped line.
4. Complete one follow-up, then cancel one. The pill goes 3, then 2, then 1.
5. **Finalize a new prescription through the UI** (D-1). The pill rises to 1 while the draft is saved, then disappears after finalizing. Discard a draft; its pill disappears.
6. Open a patient with more than 200 open follow-ups. The pill reads `200+`.
7. Switch quickly between two patients with different counts. The previous patient's number never appears on the next patient.
8. Sign in as a hygienist. The Prescriptions tab has no pill, and the browser's network panel shows no `prescription-drafts` request.
9. Switch to **All tabs**. One row of boxed tabs, with no strip; the pills sit on Follow-ups and Prescriptions.
10. **Actual 200 % browser zoom** (carried over from Phase A): the strip, the pills and the tabs remain usable with no horizontal scrolling.

## 6. Screenshots (`screenshots/`, synthetic, from the rebuilt app)

| File | Shows |
|---|---|
| `n039b-1440-light.png`, `n039b-1440-dark.png`, `n039b-390-light.png`, `n039b-390-dark.png` | The four width and theme combinations, Grouped, Visits & Orders → Follow-ups `3`, Prescriptions `1` |
| `n039b-390-focus-beside-rule.png`, `n039b-390-focus-wrapped-line.png` | A focused unselected sub-tab beside the rule and at the start of the wrapped line |
| `n039b-390-rule-hidden.png` | The rule hidden |
| `n039b-1440-alltabs.png`, `n039b-390-alltabs.png` | All tabs |

Stopped here for independent implementation review. No story closure, commit, push, PR, accumulated chain, integrated regression or release work.
