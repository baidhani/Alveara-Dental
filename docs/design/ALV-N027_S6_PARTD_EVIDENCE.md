# ALV-N027 slice 6, Part D: merge review wording, checkbox and one table (N27-S6-09, N27-S6-10) - evidence

- **Session:** CC-20261123-q4vn
- **Scope:** U-025 and U-026 (N27-S6-09, proof "C"); U-027 (N27-S6-10, proof "C + U": presentation only, MRG-1 stands).
- **Owner decisions (2026-12-03):**
  - **D1:** the sentence is "The surviving record keeps its own name and date of birth. If the other record has the correct identity, use "Keep the other record instead" to make it the surviving record." It names the button exactly.
  - **D3, option (a):** use only the values the review response already carries. No API change.
  - **D4:** no default selection. Every differing field still needs an explicit answer; `choice_required` and MRG-1 are unchanged.
  - The radio groups keep their accessible names and keyboard behaviour in the single table.
- **No server change, no API contract change, no migration.**

## 1. Verify-first (read-only)

- **U-025:** already fixed in A4 F5 part 12 (see UNASSIGNED_FINDINGS). Recorded only; no change.
- **U-026:**
  - The note carried MRG-1's original text, "cancel this merge and choose that record as the surviving record", but the button swaps the records in place.
  - The same-person checkbox sat inside the red `role=alert` block, inline and in the alert colour.
- **U-027:**
  - The screen had a six-row comparison table, then a separate "Fields that differ" section of fieldsets, then a filled-in note.
  - The server requires an answer for every conflict (`choice_required`) and offers no default.

## 2. Changes (client only)

- **`MergeReview.tsx`:**
  - **Identity note:** the D1 sentence.
  - **Warning:** the red alert holds only the warning. The same-person checkbox is a separate label below it, with `display:block` and normal text colour.
  - **One table** replaces the table and the separate section:
    - It carries the caption "The two records side by side, with a choice for each detail that differs".
    - Above it, a line reads "Choose a value for each detail that differs (N still to answer)."
  - The filled-in summary line is kept.
- **`mergeReviewRows.ts`** (new, pure): it builds the rows from the preview.
  - **Name and date of birth:** "fixed", with no choice.
  - **A differing field:** "choice".
  - **A field the kept record leaves empty:** "filled". The kept cell reads "None", marked "Filled in with the retired record's value."
  - **Any other brief field:** "same".
  - **City and State:** split into two rows once either has a choice or a fill.
  - **Non-brief differing or filled fields:** follow in the server's field order.
- **Choice rows:**
  - Each is a `<fieldset>` with the field's legend (hidden visually; the row header shows it), spanning both record columns in two equal halves.
  - "Take the retired record's: X" sits under the retired column and "Keep the kept record's: Y" under the kept column.
  - The accessible names, the group names and the native radio arrow-key behaviour are unchanged. Nothing is pre-selected.
- **`merge.css`:**
  - `table-layout: fixed` and `overflow-wrap: anywhere`. This fixes the old table's sideways scroll at 390 px, which long names caused (baseline below).
  - The choice grid, the filled marker and the confirmation line.
- **Recorded limit (D3 (a)):** a field that is the same in both records and is not a brief field (middle name, sex, address lines, postal code, country) is not in the review response, so it has no row. It had none before either.

## 3. Tests

- **Component tests (`PatientMergeScreens.test.tsx`):**
  - **Adapted:** the MRG-1 test now pins the D1 sentence; its other checks are unchanged.
  - **New, 6 tests:**
    - a boundary: no sentence when the identity is the same;
    - the checkbox is outside the alert;
    - the one table: fixed rows without radios, three named groups with nothing checked, filled rows marked, City/State split, the count;
    - arrow keys move the answer within one group only;
    - **the "U" proof:** the exact `mergePatients` request body for fixed answers in the new layout (fieldChoices Phone Source, AddressLine1 Survivor, State Source; confirmIdentityDifference true);
    - a failure path: one unanswered row keeps Merge disabled, says why, and sends nothing.
- **Unit tests (`mergeReviewRows.test.ts`), 3 new:**
  - a boundary with no differences;
  - the kinds and their order;
  - an unknown field is appended under its own name.
- **Walkthrough:** a new final test, `PART D`, uses its own pair (Bea and Rosalind Birch, same birth date, first names far enough apart to raise the identity warning).
  - **Hard checks:**
    - nothing is pre-selected;
    - Merge stays off until all three fields, the reason, the comparison confirmation and the identity confirmation are in;
    - the merge happens;
    - the kept record ends with exactly the chosen values and the filled email;
    - the retired record is inactive.
  - **Soft checks:**
    - the sentence;
    - the checkbox is outside the alert and in body text colour;
    - one table with no "Fields that differ" heading, and the three groups inside it;
    - an arrow key moves the answer;
    - no sideways scroll and no critical or serious axe findings at 1280 and 390 px in light and dark.
  - **Setup note:** the second patient is registered a day off and corrected in SQL, as the existing SETUP does, because the API refuses a same-name-and-birth-date registration.
- **Backend:** no change. `PatientMergeServiceTests` was run before and after as evidence that the merge result for the same request is unchanged.

## 4. Runs (each separate; all under 5 minutes)

| Run | What | Result | Time |
|---|---|---|---|
| B1 | merge component tests (2 files) before | 38/38 | 12 s |
| B2 | `PatientMergeServiceTests` before | 20/20 (I estimated 21; the runner counts 20) | 139 s |
| B3 (1st) | walkthrough before, with the new PART D test | 10/10 existing; PART D stopped in its own setup (409 on the second registration) | 73 s |
| B3 (2nd) | after the setup fix | 10/10 existing; PART D hit the 30 s default timeout: the theme button is hidden at 390 px | 82 s |
| B3 (final) | after the test-mechanics fix (theme switched at 1280 px; this test 120 s) | 10/10 existing; PART D: every hard check passed, soft checks recorded the unchanged screen (below) | 62 s |
| A1 | merge component tests after | 47/47 (38 existing + 6 + 3 new) | about 12 s |
| A2 | `PatientMergeServiceTests` after | 20/20 | 135 s |
| A3 | walkthrough after | 11/11, all PART D soft checks met | 54 s |

**Baseline soft results (B3 final), the unchanged screen:**
- the old "cancel this merge…" sentence;
- the checkbox inside `role=alert`, in the alert colour;
- one table plus a separate "Fields that differ" heading;
- 0/3 groups inside the table;
- sideways scroll at 390 px in light and dark;
- the arrow-key check and all four axe scans already passed.

**Other checks:**
- `tsc -p tsconfig.app.json` passes, and `vite build` passes.
- oxlint shows 4 `set-state-in-effect` warnings, all pre-existing: `MergeReview.tsx` has the same warning at HEAD (line 41), and the other three are in files this part does not touch.
- Database residue after the runs: 1 0 0 (the baseline).

**Walkthrough output:**
- B3 final: `C:\.alvera-data\Test-Data\Temp\walkthrough-output\AlveraWalk_playwright_patient_merge_config_b2c28678`
- A3: `C:\.alvera-data\Test-Data\Temp\walkthrough-output\AlveraWalk_playwright_patient_merge_config_3feb52bd`

These hold the screenshots `08-partd-review-{1280,390}-{light,dark}.png`, which show only disposable test identifiers.

## 5. Negative controls (component tests; each file restored byte-identical, sha256 024344d15354...)

| NC | Mutation in `MergeReview.tsx` | Caught by |
|---|---|---|
| NC1 | the old MRG-1 sentence back | the MRG-1 sentence test (1 failed) |
| NC2 | removed the closing `</div>`. Not valid: the JSX no longer parsed, so the file failed to load. Redone as NC2b. | not counted |
| NC2b | the checkbox back inside the alert (valid JSX; tsc passes) | "keeps the red alert to the warning…" (1 failed) |
| NC3 | an unanswered field no longer blocks Merge | the new failure-path test and the existing unanswered-field test (2 failed) |
| NC4 | the retired-record radio sends "Survivor" | the new exact-request test and the existing request test (2 failed) |
