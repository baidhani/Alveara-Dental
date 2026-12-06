# ALV-N027 owner walkthrough second-start failure and launch review R23

**Decision: STOP after attempt 2. No third start Go yet.** Preserve both failed attempts, prepare a separate attempt-2 record and a correction record, then show the exact third-attempt wrapper and a harmless exit-code probe before requesting a new Go. Do not issue a token or alter the product scripts under this review.

## Attempt 2 evidence reviewed

- HEAD `cf1c796c067bf0035df44c176f8bf043c5eed766`; prechecks reported the three expected working-tree entries, 72 `Test-Data/` files matching, residue `1 0 0`, no owner session folder or database files, and ports 5072 and 5173 free.
- `start.log` SHA-256 `99e4782c51aa74160dc9a56eadea411b1099a0b84bc1b844d46560fd42b30883` shows the same `The specified wildcard character pattern is not valid: AI-Project-[Alveara-Dental]` error, exit 1 after zero reported seconds. The after-failure checks report the same clean residue, tree, inventory, and free ports. No token was issued.
- The saved `launch-probe.log` SHA-256 `e58ee2e30b1a19498b94d41d5f6281681bf28cfabe7b0459cfc31470aa47bb2a` reproduces that error with harmless `-File` scripts located in `probe-[Alveara-Dental]`, by relative and absolute path, including when the current folder has no brackets. `-Command` with `Set-Location -LiteralPath` and `& .\probe.ps1` runs the harmless probe. A folder named `[bracket]` does not reproduce it. The probe used no database or product service.
- A separate preflight-only probe, SHA-256 `1d7dceddac4e1b1b683bfbc7c9640ffa8363309c693bfff523b79b25b06a27c5` for its log, loads the committed helpers and passes the start script's refusal checks without creating the session folder or starting services. It is not a full start test.

## Correction of earlier reviews and record

R19 said attempt 1 had reached the script's `-like` preflight, and R22 repeated the `-File` invocation. That diagnosis and instruction were wrong. The probe evidence now supports that both recorded failures occurred while Windows PowerShell processed the invalid wildcard range in the **script file path**, before the script body ran. The logs' folder-only error agrees with the `-File` probes; an independently evaluated old `-like` expression produced a different, full-path pattern error. The `-like` defect was real and the R20 code fix remains appropriate, but it was not the observed cause of attempts 1 or 2. This R23 record corrects R19 and R22 without editing those immutable reviews or the committed attempt-1 note. The attempt-2 note must explicitly supersede that note's cause statement; do not rewrite the earlier evidence.

## Next review boundary

1. Preserve attempt 2's prechecks, full start log and exit, after-failure checks, probe scripts and logs as a separate stopped attempt. The note must distinguish observed failure from the separately discovered and fixed `-like` defect, and keep the original attempt-1 files unchanged. Append a new `PROGRESS.md` correction entry rather than rewriting history.
2. Use `-Command` plus `Set-Location -LiteralPath` and `&` for the eventual start. Show the **exact invocation as passed through the outer shell**. If the outer shell is PowerShell, its `-Command` argument must preserve a literal `$LASTEXITCODE` for the child (for example, put the whole child command in outer single quotes, using double quotes inside). Do not use an outer double-quoted command that interpolates `$LASTEXITCODE` prematurely.
3. Before the new Go, run a harmless probe from an invalid-bracket folder that exits 7 and demonstrate both the wrapper status and its saved log report 7; also show an exit-0 probe. These probes must run only scratchpad code, never the owner start or token script.
4. Present the exact evidence-commit path set and hashes for review. A third environment start requires a fresh explicit Go after the correction record and wrapper are reviewed. Repeat the full prechecks at that time. No automatic retry or manual cleanup is authorized now.

The OneDrive sync check and `Test-Data/` archive stay deferred.
