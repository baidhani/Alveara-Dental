# U-085: intermittent "Open patient" failure in the follow-ups walkthrough - the two runs

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-02
- **Context:** ALV-N027 slice 5 Part D2, run 2 (the pre-change `follow-ups` walkthrough). The product was identical to `12a9271`; the only change in the tree was the D2 scenario appended to the end of `follow-ups-real-backend.spec.ts`, after the failing scenario.
- **Status:** **UNEXPLAINED INTERMITTENT FAILURE.** It did not recur in one unchanged rerun. This is not a proven flake: the failing run kept no server log, so the failing request and its cause are unknown.

## Run 1 (failed)

- **Scenario:** `REMINDER` (STORY-009, existing): "within seconds the hygienist finds a reminder, with no title or note, and opens the patient's follow-ups from it".
- **Failure:** after the reminder appeared and every earlier check passed, clicking "Open patient" left the page on `/notifications`. The check `toHaveURL(/patients/{id}/follow-ups$)` failed after 5 s at `follow-ups-real-backend.spec.ts:168`.
- **Page snapshot at the failure:** the status line read "Could not open it. Try again.". `NotificationsPage.open` shows that text when `GET api/notifications/{id}/patient-link` or `POST api/notifications/{id}/read` fails with anything other than 403.
- **What is unknown:**
  - which of the two requests failed, its status and error body, and whether either was sent more than once
  - The walkthrough script does not keep the API's output, and Playwright's results folder (the snapshot) was cleared by the next run.
- **Result:** 1 passed, 1 failed, 8 did not run (46 s). Console output kept as `run1-console.txt`.

## Run 2 (one unchanged rerun, with capture)

- **Unchanged:** tests, assertions, waits and the product.
- **Capture (diagnostic only, deleted afterwards):**
  - a temporary copy of `scripts/Invoke-RealBackendWalkthrough.ps1` that wrote the API's console output to a file, with ASP.NET's one-line-per-request log turned on
  - a temporary Playwright config importing `playwright.follow-ups.config.ts` unchanged and adding only `trace: "on"`
- **Result:**
  - The 9 existing scenarios passed, including `REMINDER`.
  - The new D2 scenario failed only its 6 soft (presentation and new-behaviour) checks, as expected on the unchanged product.
  - 85 s.
- **The two `REMINDER` requests:** each was sent exactly once, and both answered 200.
  - `GET /api/notifications/1840b3f5-…/patient-link`: 200 in 20 ms.
  - `POST /api/notifications/1840b3f5-…/read`: 200 in 66 ms.
- **Whole run:** 581 requests, **no 500**, 74 answered 499 (the browser had already cancelled them, for example on navigation).
  - The log's `fail` entries are database exceptions on those cancelled requests ("SqlException … sql_error=0" next to `ClientAborted`), not errors a person would see.
  - Logging a cancellation as `fail` with `error_class=SqlError` is misleading. That is an observation, recorded here and not in scope.

## Raw evidence (not committed)

Kept in this session's scratchpad (`u085/`), which is not durable:
- `run1-console.txt`
- `run2-console.txt`
- `run2-api-console.log` (2,495 lines)
- `run2-REMINDER-trace/trace.zip`

## What would explain it next time

Keep the API's output and a Playwright trace for this walkthrough whenever it fails. Then the request that failed, its status and its body can be read directly.

**Owner ruling (2026-12-02, D2 review):** do not permanently enable traces or API logs in the shared walkthrough; those artifacts can contain sensitive operational data. If the failure recurs, stop and report, then use the diagnostic procedure above:
- a temporary, untracked copy of the script that writes the API output with one log line per request
- a temporary config that adds only `trace: "on"`
- one unchanged rerun, then delete both temporary files
