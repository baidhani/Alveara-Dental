# ALV-N027 slice 6, Part C: availability rows, scheduling preview blocked time, procedure wording (N27-S6-02 to S6-05) - evidence

- **Session:** CC-20261123-q4vn
- **Scope:** F-025 with O-E6a/O-E6b (N27-S6-02), F-026 (N27-S6-03; N27-7 "blocked time is shown"), F-027 (N27-S6-04), F-028 (N27-S6-05).
- **Owner decisions (2026-12-03):**
  - The existing availability test may change from "errors appear on a Save click" to "errors show as the row changes and Save is disabled". It keeps the messages and the no-save-request check.
  - Blocked time is shown for 14 practice-local calendar dates, today through day 13 inclusive. Only labels and local times are shown. The preview stays usable if that read fails.
  - F-027 is recorded as fixed by `1a93e6a` (A4 F3c), with a button-position pin test only and no product change.
  - New unsaved availability rows have stable identities, so removing a row cannot move its error to another row.
- **No migration, no new endpoint, no new permission.**

## 1. Verify-first (read-only)

The raw v6 log lines 130, 131, 133, 135, 137, 138 and 140 match the survey rows; there is no scope drift.

- **F-025:**
  - Row errors were set only by a Save click and never cleared on edit, add, remove or revert.
  - The errors were keyed by row position, so a removed row's error could land on the next row.
- **O-E6b:** Save was disabled only when nothing had changed or a save was running.
- **F-026:**
  - The preview read only the configuration snapshot.
  - The calendar's existing `GET /api/calendar/blocked-time` gives what the preview needs:
    - it needs ViewSchedule, the same permission as the preview tab;
    - it returns the label only, never the private reason;
    - it accepts at most 31 days per request.
  - No new endpoint is needed.
- **F-027:** already fixed in `1a93e6a`: "Add a procedure" sits at the top and the form opens in a side panel.
- **F-028:** `ProcedureCatalogService.cs:133` printed the stored code-system value ("Local"), while the screens say "Practice code".

## 2. Changes

- **`availabilityRules.ts`:**
  - `validateWindows` keys every error by the row's stable `key`, never its position.
  - Rows already carry a stable `key`, assigned at load and on Add window.
- **`AvailabilityTab.tsx`:**
  - The errors are derived from the rows (`useMemo`), so they show as a row changes and leave once it is valid, after a revert or a reload.
  - Each error is rendered for its own row.
  - Save is disabled while any row is invalid. It is described by "Correct the marked windows to save.".
  - The save guard stays in place.
- **`SchedulingPreviewTab.tsx`:**
  - A second, independent read: `listCalendarBlocks(today, today + 13)`, with "today" taken from the practice zone (`practiceToday`), never the browser.
  - Each provider lists its blocks as `yyyy-MM-dd HH:mm-HH:mm Label`. A block crossing midnight shows `... to yyyy-MM-dd HH:mm Label`.
  - A provider with no blocks shows "No blocked time in the next 14 days."
  - A note states the window.
  - **On failure:** an alert reads "Blocked time could not be loaded, so it is not shown below; the rest of this summary is current.", with a Retry button.
  - **Abort:** the read is aborted when the tab closes.
  - **Logging:** the failure is logged with the status class only.
- **`ProcedureCodeSystems.DisplayName` (server):**
  - Local is shown as "Practice code", CDT as "CDT code", External as "External code set", and an unknown value as "this code system".
  - The duplicate refusal now reads "There is already a procedure with the code {code} ({display name}). Open it to change it, or use another code."
  - The code and status are unchanged (`procedure_exists`, 409), and so is the field error.

## 3. Tests

- **Component tests (`ConfigurationHubPage.test.tsx`):**
  - The adapted refusal test.
  - "error leaves on correct/revert; Save only for valid changed rows".
  - "removing an invalid row never moves its error".
  - `validateWindows` keyed by stable keys.
  - The preview lists blocks for 14 dates (exact request range, the label, a block crossing midnight, another provider's block not listed).
  - The preview's "no blocked time" message.
  - The failure path: the summary stays usable, the alert shows, and Retry reads again.
- **Component test (`ProcedureCatalogPage.test.tsx`):** "Add a procedure" comes before the filters and the list (F-027 pin).
- **Backend (`ProcedureCatalogRulesTests`):**
  - The duplicate refusal names each of the 3 code systems by its display name; the code, field error and catalogue are unchanged.
  - Every code system has a display name, and an unknown value is never echoed.
- **Walkthroughs:**
  - Auth: a final `PART C` test with its own context and administrator, reusing Dr. E2E.
    - Hard checks: the blocks are saved, and nothing is saved from invalid rows.
    - Soft checks: six presentation checks.
  - Procedures: a final `PART C` test.
    - Hard checks: the duplicate is refused beside the field, and CLEAN-1 stays single.
    - Soft checks: the button position and the banner wording.

## 4. Runs

| # | Run | Result | Time |
|---|---|---|---|
| B1 | component tests (HEAD) | 54/54 | 17 s |
| B2 | ProcedureCatalogApiTests + ProcedureCatalogRulesTests (HEAD) | 54/54 | 266 s (estimate 2-3 min exceeded; under 5) |
| B3 | auth walkthrough, first attempt | 8 passed, 1 failed, 6 did not run: the stale Specialty step left by Part B (U-090) | 34 s |
| B3 | after the U-090 repair (`d25af34`), Part C checks inside the configuration test | the existing checks passed; 3 Part C soft checks differed; a soft failure in a serial test skipped tests 10-15, so the Part C checks were moved into their own final test | 67 s |
| B3 | final baseline | **15/15 existing passed**; Part C hard checks passed; soft: errorWhileTyping false, saveDisabledWhileInvalid false, errorGoneAfterRevert true, previewShowsBlock false, previewOmitsLater true, previewOmitsReason true | 66 s |
| B4 | procedures walkthrough (first measured) | **8/8 existing passed**; Part C hard checks passed; soft: addAboveList true, bannerNamesPracticeCode false; bannerHidesInternalName read true only because the check was broken (a backspace character in its regex). The captured banner read "...CLEAN-1 in the Local code system...". The check was corrected before the after-run | 45 s |
| A1 | component tests | **60/60** (54 + 6) | 22 s |
| A2 | backend classes | **58/58** (54 + 4) | 248 s |
| A3 | auth walkthrough | the first after-run had 15/15 existing passed and previewShowsBlock false: the check read the page before the second (blocked-time) read finished. A bounded 5 s wait for the blocked-time note was added to the check. Final run: **16/16**, all six Part C soft checks true | 64 s |
| A4 | procedures walkthrough | **9/9**; addAboveList, bannerNamesPracticeCode and bannerHidesInternalName all true | 48 s |
| — | tsc (`tsconfig.app.json`), vite build | clean | — |
| — | oxlint (changed files) | no new warnings; the two set-state-in-effect warnings are in existing effects present at HEAD | — |

## 5. Negative controls (each restored byte-identical, checked with sha256)

| NC | Mutation | Caught by |
|---|---|---|
| NC1 | the errors are not recomputed when the rows change (`useMemo` deps `[]`) | 3 tests: the refusal, error-leaves, and row-removal tests |
| NC2 | Save is not disabled for invalid rows | 2 tests: the refusal and error-leaves tests |
| NC3 (rerun as NC3b after the lint restructure) | the preview does not render the blocks | 3 tests: blocks listed, no blocked time, failure path |
| NC4 | `DisplayName(Local)` returns "Local" | the duplicate Theory's Local case (1 of 4 failed; 58 s with build) |
| NC5 | an inverted row's error keyed by position (`rows.indexOf(row)`) | 4 tests, including row removal and the stable-key test |

**Residue after the runs:** AlveraTest_ 1 (old, unchanged), AlveraWalk_ 0, AlveraChain 0.

## 6. Not done here

- The full client unit suite and the other walkthroughs; they are not in Part C's approved plan.
- The chain was not rerun. Part C touches no chain step.
