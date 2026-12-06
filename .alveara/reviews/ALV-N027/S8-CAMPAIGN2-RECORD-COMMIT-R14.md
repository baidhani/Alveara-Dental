# ALV-N027 slice 8 campaign 2 record commit review R14

Date: 2026-12-05  
Decision: APPROVED for one local documents-and-evidence commit after the note corrections below. No campaign 3, API-log capture, push, checkpoint, archive or closure is approved.

## Reviewed

- Evidence note working-copy SHA-256 `2a7566c86f0abccf13405347236e797350e6e4ba2cbe753fe2e47f09abd8f028`.
- `campaign-2-stopped/` contains 39 files: 32 run logs plus seven others. The W1 failure log records 7 passed, 1 failed, 5 not run; the standalone W1 log records 13/13, exit 0. Before/after checks show the same tree, 72-file `Test-Data/` match and residue `1 0 0`. U-096 remains open with cause unknown.
- `W1-failure-error-context.md` is 18,627 bytes and SHA-256 `ed69f0a7ae4b4e7618d78f7494236436a09e916efc7306e3bd0cdccd0b558c84`, byte-identical to the preserved scratchpad original. It contains synthetic fixture credentials that already appear in committed test source; this is disclosed in the note. If Git normalizes the snapshot's CRLF bytes, record the committed-blob hash as primary and retain the original source hash separately.
- Independently compared `s8campaign2.sh` with campaign 1's runner. Changes are limited to the path, expected HEAD, P2, P2a and a header comment. No other runner behavior changed.

## Required note corrections

1. The “did not run” list must name **K1, KG, K2, K3 and K4**. KG is a separate guard check in the frozen manifest and was omitted from the current wording.
2. Disclose the R11 process deviation: the exact runner diff was required to be shown before P1, but it was not presented for independent review until after campaign 2 stopped. The later read-only comparison found only the allowed behavior changes and a header comment. Do not describe the pre-run review as completed.

## Commit boundary and count

Stage the 39 evidence files, the U-096 `UNASSIGNED_FINDINGS.md` edit, review records R09–R14 byte-unchanged, and one new PROGRESS.md entry. That is **47 files**, including this R14 record. The proposed 46 counted R09–R13 but omitted this commit review. If the staged count differs, stop and report. Take committed-blob hashes from the staged index and verify them against the commit, including the note's table. Exclude the two unrelated files, repository `Test-Data/` and scratchpad artifacts.

Campaign 2 remains a stopped attempt. Its 339/339 backend result and standalone W1 13/13 may be cited as evidence but must not be merged into a later campaign's totals. Prepare manifest revision 6 only after this commit is checked; its freeze and run each need separate decisions.
