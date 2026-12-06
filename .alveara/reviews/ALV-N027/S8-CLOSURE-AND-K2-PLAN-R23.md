# ALV-N027 slice 8 — closure revision 2 and K2 plan review R23

Date: 2026-12-05
Decision: Both drafts are substantially aligned with R22, with the corrections below required before the K2 plan freeze. No run or closure is authorized by this review.

## Reviewed

- Closure reconciliation revision 2, SHA-256 `34156f71fd30993c8f1c7226d526f602ad59e3210c1037e8d8b0637c350a6897`.
- K2-only supplemental plan revision 1, SHA-256 `26984eec39080f06d9160e4b05de1d8f329e58d79d93e6c73e9ca1d5915e36bf`.
- The closure draft now covers the four numbered display-site gaps, the carried `ScheduleView` site, the post-Gate-E evidence and `fullRegression: "DEFERRED_TO_ALV-N028"` rule, and the distinction between slice closure and ALV-N027 completion. Git confirms no `src/` or `scripts/` change since frozen revision-6 tree `239a417` through current HEAD `336a4a5`.
- The frozen revision-6 manifest accepted three K2 outcomes: green 2801/2801; 2800/2801 with one exact U-054 signature; and 2799/2801 with both exact U-054 signatures. The latter two were expressly **not green**. U-072 was a stop in all cases.

## K2 result rule — answer to the agent's question

Include **both exact U-054 signatures together** as an accepted, **not-green** 2799/2801 outcome in the supplemental plan. R22's omission of that outcome was an unintended narrowing of the frozen manifest's known-failure rule. This R23 ruling supersedes only that part of R22. Require exactly 207 files, 2801 tests, zero skips and todos, and the exact two test names, lines and error text. For a known-failure outcome, record the expected nonzero test-process exit status rather than treating it as a green exit. U-072, any other failure or any signature/count drift stops the attempt.

This acceptance rule describes how to evaluate **one K2 run**. It does not turn a not-green result into a pass, repair U-054, change campaign 3's stopped verdict, or approve slice closure. The separate closure review must decide explicitly whether the remaining known U-054 limitation is acceptable for this slice.

## Required text changes before freeze

1. Revise the K2 plan's §4 table to include the 2799/2801 U-054-only outcome, remove the open question, and state the exit-code handling for both not-green outcomes. Keep its one-attempt rule, 300-second cap, state checks and U-072 stop.
2. In closure draft §10, replace the sentence that says the pending K2 route “decides” acceptance of the known limitation. The K2 route establishes evidence; **a later owner closure review** decides whether to accept any remaining non-green K2 result. Make §12's order explicit: K2 plan review and freeze, separate K2 Go and result review, then a separate closure decision before any closure commit.
3. Preserve the draft's statement that no campaign passed end to end and that ALV-N027's package-level handoff, status, deferred-regression record, BR-7, owner walkthrough and final approval remain. Do not mark slice 8 closed in the revised draft.

Return the two corrected document hashes for review. Their freeze/commit, the K2 run, closure, push, checkpoint and archiving each require later decisions.
