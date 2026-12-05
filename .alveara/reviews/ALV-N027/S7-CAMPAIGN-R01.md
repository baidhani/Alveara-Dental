# ALV-N027 slice 7 final campaign — review R01

- Date: 2026-12-04
- Frozen tree: `4fe9fcdd91aca95bffede4b34d3f20a3d24b674e`
- Decision: **GO to draft the closure reconciliation, not to close slice 7.** Keep the draft uncommitted for review.

## Evidence checked

- The saved W1 log shows 8/8, with the disposable walkthrough database dropped. Its `reports-evidence.json` has 39 permissions calls, numbered through 39; the first is 17 ms, the maximum is 186 ms, and statuses are 200 or 401. F-157 did not meet the 1,000 ms rerun trigger.
- The saved chain log shows 40/40 Playwright tests and runner PASS 44, FAIL 0, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 0. The `ECONNREFUSED` lines occur when stage 13.05 deliberately stops the API; the runner later records API-STOP and API-START as PASS, and the database is dropped.
- The saved K2 log shows 2765 passed, 2 failed, 2767 total. Both failures match U-054's frozen test names, missing-button error and lines 68 and 89. This suite is **not green**. U-072 did not fail.
- The saved K4 log shows 191 passed and 33 skipped. Its 502 mode warnings coincide with shell tests that deliberately exercise the disconnected API; those tests pass. These warnings are retained as observed output, not recast as failures.
- The commit remains `4fe9fcd`; no product or test commit was made during the campaign.

## Evidence limit to disclose

The stated `s7final` scratchpad contains W1, chain, K2 and K4 logs and W1 evidence/screenshots. It does **not** contain saved raw B1–B9 backend outputs or a backend summary. The reported 63/63 backend results are consistent with the listed class counts, but I cannot independently verify their N/M and durations from that scratchpad. Check for any existing durable runner output elsewhere; do not manufacture it. If none exists, state this limit in the closure draft and bring it back for the closure review. Do not rerun a class without a separate Go under the frozen stop rules.

## Closure draft

Draft one row for each S7 item, with required proof, delivered proof, part/commit and evidence; list the two U-054 failures by exact signature; record F-157's measured result; preserve the P2 four-file ruling as a separate review decision; and account for the two warning contexts and the temporary K3 output-file slip. Cross-check the finding survey, migration inventory and PROGRESS records. Do not mark slice 7 CLOSED or APPROVED in the draft.

No push or checkpoint is authorized here. ALV-N027 remains open.
