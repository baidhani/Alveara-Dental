# ALV-N028 G9 — qualifying-run readiness review R02

- Decision: **CONDITIONAL_GO_FOR_FULL_QUALIFYING_DIAGNOSTIC**. The remaining harness corrections below are prerequisites to starting the run; no extra readiness review is required for the narrowly scoped corrections if the stated checks pass. The owner must authorize the run.
- Reviewed tip: `c85e9ff8030afb9c2a0f9a2b2c60ff918821dd85` (tracked worktree clean).
- Committed manifest SHA-256: `79963a7ba201987123c5bc0841ba92baf46cb11a95b3aafed9f914df09ead250`.
- Committed register SHA-256: `6a11609e7411d26b8024d6c95d243f1ab4a123a3c26ceca7c739e6b7d333ce72` (22 OPEN blocking entries).

## Independently verified

All 197 manifest steps now have built status (157 BUILT, 40 EXISTS_VERIFY); none are TO_BUILD. The summary accounts for 356 R05 requirement rows and 22 distinct blocking IDs. The new runner-proof mappings and S03.0140 resolve the R01 structural gaps. U-121, U-123, U-124, U-125 and U-127 have targeted fixes and saved proof summaries; U-126 is assigned to N014. The later S03.0140 API ordering proof is accepted. U-096 and U-128 remain watched, not proven resolved by one pass.

I inspected actual development run 72 (`272b3a2e0c8e4187a0265320b82f8a4b`) meta, evidence and scanner summary. It records 209 PASS, 0 FAIL, 0 TRACKED_EXCEPTION, 0 SKIPPED_BLOCKED, exit 0, no manifest problems and all 22 distinct blocking tags as passing stale entries. The manifest hash matches. CHECKPOINT, RESTORE, E10, CLEAN, SCAN-14E and TIMING-14F record PASS. The scan reports 11,011 scanned responses, 5,588 scanned page texts; 11,230 timed requests, longest 959 ms, none excluded for long operations. This is PARTIAL development evidence with `onlyStage` 0–14 and a dirty-source SHA, not qualifying evidence.

## Required before launch — actual evidence, not empty success

1. **SCRIPTS false pass.** Run 72's **actual** SCRIPTS record reads `tests 0; pass 0; fail 0` despite PASS. The runner supplies absolute test paths under the repository name containing square brackets, which can be treated as globs by the Node runner; identify and correct the invocation (e.g. execute from the repository root with literal relative filenames). Require the expected nine tests to execute and pass, not only exit code 0; reject no match/zero tests and missing test file/result. Save the observed test counts. Add a fast negative control showing a zero-test success or missing file is refused. This is essential S00.0080 evidence; a qualifying run with SCRIPTS 0/0 must be red.
2. **Scan accounting.** The actual run 72 `scan-14ef.jsonl` also contains 177 `unreadBodies` (the success summary does not report them). Classify unread relevant responses without logging sensitive data. Legitimately empty, cancelled, or non-readable responses and expected navigation/outage behavior can be recorded as such. A successfully completed in-scope page/API response with a readable body that the scanner failed to read must not silently count as scanned or satisfied. Ensure the scan fails closed for unexplained missing relevant proof (and counts unexpected request failures distinctly from timing/cancellation), include counts and a focused negative control. Do not weaken 14.e/14.f. If remediation would require a material product change, stop and report it rather than authorize new scope.

Record the prior readiness R01 and this R02 verbatim. Perform the two bounded harness corrections in one commit or documented small group; run the fast manifest/harness and relevant existing tests; use the clean committed corrected tip and pinned manifest/register hashes for qualification (the reviewed values above provide the baseline). No need for another full development chain just to test these fast harness corrections.

## Qualifying diagnostic run (owner Go still required)

Once the prerequisites are verifiably green, run once from empty with no `-OnlyStage`, no resume, no `-RequireNoBlocking`, and all 22 blockers OPEN. Record the actual clean implementation SHA, database/schema, clock, manifest and register hashes, step-level results, SCRIPTS count, scan/timing coverage, restoration and leak accounting. Reject a partial/dirty run, missing proof or any failing/skipped required step. If it fails, preserve evidence, stop and diagnose; do not auto-retry or close a blocker. One full diagnostic run is authorized only by the owner's Go, not by this review alone. No final frozen Stage 2, release certification or push is authorized. G7 closure and G8 exit review remain separate after qualifying proof.
