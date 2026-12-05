# ALV-N027 slice 8 Step 2 code — review R01

- Date: 2026-12-04
- Tree reviewed: local `main` at `9b4b2e0`, uncommitted Step 2 client code and tests
- Decision: **GO for the proposed Step 2 run set after the narrow wording correction below. Do not commit Step 2 until the results are reviewed.**

The new store uses `useSyncExternalStore`, notifies only when the code changes, and takes the identity response as authority. `formatInstant` builds the date from practice-zone calendar parts while retaining the existing time options. `formatDateOnly` does not zone-convert date-only values. The five direct sites move into Step 2, including the drill-label exception. The static check is per component, follows formatting helpers, and has the required planted two-component case. The authoring check reports 117 rendering components across 98 files rather than the plan's estimate of about 75; the test run must save its exact list and prove zero findings. No run result is presumed by this review.

## Narrow correction before the runs

`DateFormatPanel` calls `await refresh()` after a successful save, but `AuthContext.refresh()` catches network failure and returns without changing the formatter store. The current success toast says "Screens now show dates this way" even in that case. Use wording that accurately reports the save without promising an immediate screen update when identity refresh fails. This is a copy correction within Step 2; keep the save, refresh and failure contracts unchanged.

## Authorized run set

Run the proposed type check; hard guard and hook-check test; new formatter, session and settings tests; K1–K5; the three updated date-assertion files; and one full client unit suite. Save complete output for each run. The Step 2 set has a 10-minute cap and each individual run a 5-minute cap. The full-suite rule in plan §3a applies: only the exact two U-054 signatures may be classified as known, and the suite is **not green** if they recur. U-072 or any other failure stops the step. Any other failed focused run, new untied assertion change, guard finding or missing hook also stops it. No push or checkpoint is authorized.
