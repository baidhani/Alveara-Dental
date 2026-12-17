# ALV-N028 G9 qualifying diagnostic run 1 - result and diagnosis

Session CC-20261123-q4vn, 2026-12-13. Owner conditional Go (R02). One run, no retry.

| Item | Value |
|---|---|
| Run id | `2c6da8e75a69407ab15056fb845775e5` (FRESH, full: no `-OnlyStage`, no resume, no `-RequireNoBlocking`) |
| Implementation | `aa68836afa1de209f6fd5f565621cfe12a3e5d83`, clean (Test-Data/ excluded locally in .git/info/exclude, folder untouched) |
| Manifest / register | `79963a7b...ead250` / `6a11609e...6d333ce72` (22 blocking exceptions OPEN, unchanged) |
| Result | **FAIL** - PASS 161, FAIL 7, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 37, exit 1 |
| SCRIPTS | PASS, 9 of 9 tests (R02 item 1 fix effective) |
| Scan | 0 14.e violations; unread bodies: request_failed 9, discarded_by_navigation 10, page_closed 0, empty_body 0, **unexplained 0**; SCAN-14E/TIMING-14F FAIL only because skipped steps have no record |
| Evidence kept | `C:\.alvera-data\Test-Data\Temp\chain-output\2c6da8e75a69407ab15056fb845775e5` (report, scan records, trace of S09.0140), runner log `qualifying-aa68836.log` |

## Root failure: S09.0140 (U-096 recurrence)

The one root failure is S09.0140: billing1's billing page for Daniel never showed its "Billing" heading. The step's trace (Playwright `trace.zip`) shows why: after the navigation at 22:40:48.321Z the page requested about 345 dev-server modules; one of them, `GET http://127.0.0.1:5173/src/pages/reports/FollowUpsView.tsx`, failed after 67 ms with `net::ERR_CONNECTION_TIMED_OUT` (the same file had loaded three times earlier in the run in about 20 ms). The application's module graph could not complete, so the page never rendered. It is the only connection failure in the trace; every API call in the step succeeded (33 responses, slowest 23 ms).

This is U-096 (Vite dev-server connection timeouts) recurring on the IPv4 loopback the mitigation moved the chain to: the mitigation reduced it but did not remove it, and its root cause is still not established. It is a test-harness / dev-server fault, not a product defect. U-128 (run 71, S13.0190) was very likely the same failure class; its run kept no network trace, so that is not proven.

Cascade (not separate defects): S09.0150 onward in stage 9 skipped, so the visit completion (S11.0010), the clock advance (S12.0010, S13.0010) and the stage 9 checkpoint (S14.0030) were missing.

No code was changed and the run was not retried. Next step is the owner's decision (see the session report).

## U-096 Option A verification - development run 73 (2026-12-13)

Commit `81f8e05`; client built from the clean tree and served by `vite preview` (build `2c3703cf...`, 11 files, Vite 8.3.1, recorded in client-build.json). Run `09f6ac74` (PARTIAL development run, stages 0-14, about 30 min): **PASS 201, FAIL 3, SKIPPED_BLOCKED 2, exit 1**. Stage 9 and every later stage ran; no dev-server connection failure (no dev server); SCRIPTS 9/9, CREATE, CHECKPOINT, RESTORE path, E10 and CLEAN pass; 0 unexplained unread bodies; no 14.f violation (slowest 951 ms). The single root failure is S14.0020: 14.e found the raw code `destination_unavailable` on /admin/backup - the backup alert history prints stored alert messages that contain raw failure codes (U-129, awaiting owner ruling). SCAN-14E and TIMING-14F fail only because of that step and the 2 steps it blocked.

## Development run 74 `e945ac27` (2026-12-13, built client, after U-129 and the deterministic 14.e catalogue)

PASS 197, FAIL 3, SKIPPED 9, 20.6 min. Single root failure S13.0100: 14.e `raw_error_code:reason_required` on `/admin/audit-log` (a scheduling refusal stored as "Appointment refused: reason_required (...)"); the U-127 word table had no entry. Earlier runs missed it because the code was only learned from API refusals; the catalogue-seeded scanner caught it as designed. The other two failures are the SCAN-14E and TIMING-14F aggregates (no request was over budget; 14.f failed only through the skipped stage 13 steps). U-096 did not recur; U-129 passed. Owner approved completing U-127 for all system-generated codes (see the U-127 row); scanner unchanged.

## Development run 75 `f916a090` (2026-12-13, built client from 38a9ff6, after the U-127 completion)

PASS 209, FAIL 0, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 0 (Playwright 193 passed), 25.3 min. Every step passed 14.e (catalogue-seeded) and 14.f. U-096, U-129 and the U-127 `reason_required` path did not recur. Second qualifying run not started; awaiting owner approval.
