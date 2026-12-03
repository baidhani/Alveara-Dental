# ALV-N027 slice 6, Part A: U-010 (null episode key) and U-021 (visible practice-header failure) - evidence

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-02
- **Items:**
  - N27-S6-12 (U-010), proof "build + U"
  - N27-S6-11 (U-021), proof "C"; a real-browser check was added at the owner's request
- **Base:** `f3260bc` (origin/main)
- **Owner direction:** part order A → B → C → D → E → F → wrap-up.
  - **U-010:** option 2, no disabling of the constraint.
  - **U-021 wording:** approved as written.
  - **Layout:** the notice sits in its own full-width row.
  - **Abort test:** goes through the real cleanup path.
  - **Negative control 2:** reverts the parameter and the old caller together.
- **Guard numbers:** none used. Part A has no migration. 51314 stays reserved for Part B, if its migration needs one.

## 1. Verify-first (before any code)

**U-010:**
- **Build:** the API build had exactly one product warning, `UnscheduledTreatmentJobs.cs(121,79): warning CS8604`. A nullable `FollowUpTasks.SourceKey` was passed to `SameEpisode(string taskKey, …)`.
- **Second caller:** line 134 had the same pattern, hidden by `t.SourceKey!`.
- **Runtime:** a null key was only compared with `==`, so it could not throw or stop the pass.
- **Database:** `CK_FollowUpTasks_Source` already requires a non-null `SourceKey` for every `UnscheduledTreatment` task, and only that kind carries a plan item. A null key is therefore impossible for a valid row.

**U-021:**
- **Current behaviour:** `TreatmentPlanPatientCopy.tsx:17` swallowed every error from `getPracticeHeader` with an empty `catch`. A failed read left the copy without the practice name, address and phone, and said nothing.
- **Telling failures apart:** the shared `request` uses plain `fetch`, so the outcomes can be distinguished:
  - an aborted read rejects with an `AbortError` `DOMException`
  - a refusal rejects with an `ApiError`
  - an unreachable server rejects with a `TypeError`

**Also seen, out of scope:** the test project has three unrelated CS8604 warnings, in `BillingApiTests`, `BillingLedgerApiTests` and `BillingStatementsApiTests`, all on a legacy fixture call. U-010 names only the product warning.

## 2. Changes

**U-010** (`UnscheduledTreatmentJobs.cs`):
- `SameEpisode(string? taskKey, …)` returns `false` when `taskKey is null`. Otherwise its rule is unchanged.
- The second caller passes `t.SourceKey` without `!`.
- **No schema change.** By owner decision, the constraint is not disabled in any test: a corrupted schema state is not something slice 6 must support.

**U-021** (`TreatmentPlanPatientCopy.tsx`):
- **On a refused or unreachable read**, the copy shows `PRACTICE_HEADER_FAILED`: "The practice's name, address and phone could not be loaded. The copy can still be printed without them."
  - It is a `role="alert"` paragraph in its own full-width row, outside the button row, marked `alv-tp__no-print` so it never prints.
  - The server's own error text is not shown.
- **On an aborted read** (the signal is aborted, or the error is an `AbortError`), nothing is shown.
- **Everything else is unchanged:** Print stays enabled, and the copy renders without the header.

## 3. Tests

**Server** (`UnscheduledTreatmentJobTests`; the 26 existing scheduler tests are unchanged):
- **`A_null_task_key_is_never_the_same_episode`:** a null key is false for four episode shapes. As a control, the real key still matches for each.
- **`The_database_refuses_an_unscheduled_treatment_task_without_a_key_and_the_constraint_stays_enabled_and_trusted`:**
  - The insert fails with SQL error 547, naming `CK_FollowUpTasks_Source`.
  - As a control, the same row with a key is accepted.
  - `sys.check_constraints` shows the constraint once, enabled and trusted.

**Client** (`TreatmentPlanPatientCopy.test.tsx`, 4 new tests):
- **HTTP 500:** the notice appears; Print is enabled; the content is shown; the server's text is absent.
- **Unreachable** (`TypeError`): the notice appears, and Print is enabled.
- **Real cleanup path:** the header read is kept pending, then the copy is closed.
  - The read's own signal is aborted.
  - On reopening there is no notice and no alert, the new read is still pending (not failed), and Print is enabled.
- **Direct abort** (`AbortError`): no notice, and Print is enabled.

**Walkthrough:** the "SLICE 6 PART A" scenario in `treatment-plans-complete-real-backend.spec.ts`, against the real API. Only the `practice-header` request is made to fail (HTTP 500), in that browser.
- **Cells:** 1280 px, 390 px and 200 % zoom (640×400 at 2×), each in light and dark.
- **Each cell checks:**
  - the notice text, and that the server's text is absent
  - Print is enabled and the copy content is present
  - the notice is not inside the button row
  - the notice box fits the width, and the page doesn't scroll sideways
  - no critical or serious axe violation in the copy
  - a screenshot
  - under print media, the notice is hidden while the copy stays visible

| Cell | Sideways overflow | Notice width / viewport |
|---|---|---|
| 1280 light, dark | 0 px | 914 / 1280 |
| 390 light, dark | 0 px | 280 / 390 |
| zoom200 light, dark | 0 px | 530 / 640 |

**Screenshots:** reviewed `s6a-header-failed-390-dark.png`; the notice wraps on its own row under Print and Close. The six screenshots stay in the session scratchpad and are not committed.
- **Observed and not investigated:** in the 390 px full-page screenshot, a thin bar overlaps the POL-1 buttons in the plan card above the copy. It looks like a sticky element captured by the full-page screenshot, and is unrelated to this change.

## 4. Negative controls

Each was planted, run, and restored byte-identically (sha256 checked):

| Planted defect | Result |
|---|---|
| 1. A null key matches every episode (`taskKey is null \|\| (…)`) | server 27/28: only `A_null_task_key_is_never_the_same_episode` fails (153 s) |
| 2. The parameter non-nullable again, plus the old `t.SourceKey!` caller (the combined regression) | caught by the build: `CS8604` at `UnscheduledTreatmentJobs.cs(123,79)` and `CS8625` at the null-key test (17 s). At runtime the null test still passes, because the old `==` was already null-safe; the warnings are what catch it. |
| 3. An abort treated as a failure (abort guard removed) | client 11/12: "stays quiet when the read is aborted" fails |
| 4. The visible notice removed | client 10/12: both failure-path tests fail |

- **Not counted:** the first attempt at control 1 planted nothing, because my multi-line search pattern did not match. It ran the unchanged code (28/28, 142 s) and was redone with single-line patterns.
- **What the cleanup-path test does not catch:** control 3. The cleanup abort happens only while the copy is closing, and the closed copy's state is discarded with it, so it cannot show a notice. That test proves the real close path aborts the pending read and that reopening shows nothing. The "abort is quiet" rule itself is caught by the direct abort test.

## 5. Runs (one at a time)

| Run | Tree | Result | Duration |
|---|---|---|---|
| API build (warning capture) | before | succeeded; one product warning, CS8604 at line 121 | — |
| `UnscheduledTreatmentJobTests` (existing) | before | 26/26 | 142 s |
| `TreatmentPlanPatientCopy.test.tsx` (existing) | before | 8/8 | 6 s |
| `UnscheduledTreatmentJobTests` with the 2 new tests | before | 28/28; the null-key test raises CS8625 against the non-nullable parameter (the type gap) | 155 s |
| Client with the 3 first new tests | before | 9/11: both failure-path tests fail at the notice (today's silence); the abort test passes | 15 s |
| API build | after | succeeded, **no warnings** | 19 s |
| `UnscheduledTreatmentJobTests` | after | 28/28, no CS8625 | 148 s |
| `TreatmentPlanPatientCopy.test.tsx` (with the cleanup-path test) | after | 12/12 | 6 s |
| `tsc --noEmit -p tsconfig.app.json` | after | clean | — |
| `treatment-plans-complete` walkthrough | after | 12/12 (11 existing + Part A) | 67 s |
| Negative controls | planted | all four caught (§4); files restored identical; client 12/12 after restoring | 153, 17, ~10, ~15 s |

**Not run:**
- The walkthrough before the change. Its new scenario checks only the new notice, and the pre-change silence is captured by the client tests.
- The full client unit suite and the other walkthroughs. They are not in Part A's approved sequence.

**Residue:** AlveraTest_ 1 (the 2026-11-16 leftover); AlveraWalk_ 0. None added by this part.
