# ALV-N027 Slice 8 Step 5 walkthrough results review R15

Status: Focused walkthrough results accepted for evidence preparation. Step 5 is not approved for commit; the final campaign is not approved.

## Outputs checked

- `S5-1` through `S5-8` each report exit 0 and the stated pass count, totaling 84/84. The first `S5-9` auth attempt reports 15 passed and one failed, exit 1, at the ISO scheduling-preview assertion. It is preserved under `S5-9-failed-auth.txt`.
- `S5-9r-auth-rerun.txt` reports 16/16, exit 0. Its `PART C AUTH` record has `previewShowsBlock`, `previewOmitsLater` and `previewOmitsReason` all true. The corrected test checks the full outside `Training` line's absence.
- Every saved walkthrough log reports database residue `1 0 0` before and after. No logged run exceeded five minutes. The final successful attempts total 100/100, but the original 15/16 auth failure remains a separate attempt, not a pass.
- `S5-3-reports.txt` reports F-157 permissions timing: 39 calls, startup 15 ms, slowest post-startup 67 ms, none over 1,000 ms. The approved A5 rule requires no unchanged rerun for this result.

## Evidence-note directions

Prepare the Step 5 evidence note with each run's committed-blob hash, exact result, time, residue and output path. State the original auth failure and R14's test-only repair separately. Disclose that the original `S5-9-auth.txt` was renamed to `S5-9-failed-auth.txt` without changing its bytes; keep the current names fixed. `S5-0-walkthrough-diff.txt` predates the R14 auth correction, so label it as the initial code snapshot and list the later three assertion edits and MDY helper. Do not call it the final diff.

The wider variable-name search was agent-reported and not saved as a separate output; describe its method and findings as such. The practice-time check asserts an expected substring, and the visit-board regex checks the MDY date shape rather than an exact carried-over day. Keep those limits explicit. Record F-157's 39/15/67 ms result and no-rerun decision. Do not claim the full client suite or final campaign ran in Step 5.

Show the evidence note, exact changed-file list, review records and local commit proposal before committing. Keep the two unrelated files out. The Step 5 commit, final verification manifest, push and checkpoint remain separate decisions.
