# ALV-N027 — V4 Q1 result review (R61)

Date: 2026-12-08

## Decision

Q1 under Go R60 **failed and is closed as a failed probe**. Its recorded driver exit was 85 after 12 seconds. Q2–Q4, V4, the application commit and BR-7 remain blocked. The observed behavior supports a narrowly scoped source correction to the timeout classification, followed by source and manifest review before a fresh Q1 Go. This decision does not authorize an edit or a probe run.

## Evidence independently checked

All 12 reported Q1 evidence files matched the supplied SHA-256 hashes. The driver exit file says `driver exit 85, seconds 12`. `q1-results.txt` reports `TIMEOUT_AMBIGUOUS 124` as the sole failed Q1 check. The timeout log contains exactly `timeout: sending signal KILL to command 'powershell'`; the raw exit was 124 after five seconds. The child PID 45892 with start time `2026-12-08T06:10:20.4276425Z` was absent afterward. The sentinel PID 51604 retained its reported creation time and remained alive through the timeout check; a later read-only check found that PID absent. The plain `exit 137` control was classified `EXIT 137` with no timeout diagnostic. The post-run gates passed, including the database, ports, repository and Test-Data checks.

The R3 source at `v4.sh:151-166` requires raw 137 for `TIMEOUT`. GNU coreutils documents raw 124 for a timed-out command when `--preserve-status` is not used. It also documents 137 when the command **or timeout** receives KILL, so 137 alone does not prove the cause. Source: https://www.gnu.org/software/coreutils/manual/html_node/timeout-invocation.html

## Narrow correction to prepare for review

1. Change only the `x_launch` timeout classification and its associated Q1 expectation/comments as necessary. Classify a timeout only when raw exit is 124, the timeout diagnostic is exactly the one observed line, there is no other stderr, and elapsed time meets the five-second limit in Q1. Keep all other combinations, including a timeout diagnostic with raw 137, as ambiguous failures. A child exit 137 without the diagnostic remains `EXIT 137`.
2. Preserve the Q1 folder and all existing evidence. Prepare a fresh, separate Q1 output folder; do not reuse or overwrite this one.
3. Show the exact diff, full hashes of the revised four-file source set and an independent manifest pinned to those hashes. Check that the application revision 4 diff, repository HEAD, Test-Data and the R2/R3 source and V3 evidence are unchanged. Report any interaction with the V4 verdict layer.
4. Do not execute Q1 until the corrected source and manifest have been reviewed and a separate Q1 Go has been issued. No Q2–Q4 or V4 execution follows automatically from a future Q1 pass.

This is an authorization to **prepare a correction proposal and source diff for review only**, not to execute it.
