# ALV-N027 Slice 8 Step 5 walkthrough code review R13

Status: APPROVED for the nine proposed real-backend walkthrough runs. Step 5 is not approved for commit; the final campaign is not approved.

## Review

- The saved diff is test-only: nine walkthrough specs, 20 insertions and 19 deletions. The changed assertions follow the Slice 8 MDY display sites. ISO strings used as inputs, API/database values, `data-day`, filenames and the two open server-built-string findings remain unchanged.
- The nine named Playwright config files exist. `Invoke-RealBackendWalkthrough.ps1` builds the ChainHost when `-SkipBuild` is absent, then uses the built host for subsequent `-SkipBuild` runs. It accepts the proposed injected clock for the visit-board spec.
- The practice-time assertion's new padded string will reject the old unpadded date; it is still a `toContain` check, so describe it as checking the exact expected date/time substring, not the whole item's exact text.
- The visit-board assertion remains a date-shape regex, now MDY instead of ISO. It did not previously pin a particular calendar day. Describe it accurately in the evidence note; do not claim it proves the exact carried-over day.

## Run contract

Run the nine walkthroughs in the proposed order, one at a time, with the first run building the ChainHost and later runs using `-SkipBuild`. Use the visit-board injected clock `2030-01-14T13:30:00Z`. Save each command's full stdout/stderr, exit code, times and result under a distinct Step 5 evidence filename. Check test-database residue before and after each run (expected `1 0 0`) and the working-tree scope between runs. A run over five minutes, total over fifteen minutes, an unexpected skip, residue change, missing output or any failure stops the set. U-072 is not a pass exception here; stop and report it if it occurs. Do not capture traces or API logs without a new ruling.

After the run set, report each spec's result and timing, the saved-output hashes, any F-157 timing record produced by the reports walkthrough, and the final working-tree state. Keep failed output and do not rerun or repair a failure before review. The Step 5 commit and frozen final verification manifest remain separate decisions, as do push and checkpoint.
