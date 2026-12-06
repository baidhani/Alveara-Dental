# ALV-N027 slice 8 campaign 3 drafting decision R15

Date: 2026-12-05  
Decision: GO to draft manifest revision 6 and a campaign-3 proposal for review. No freeze commit, campaign run, API-log capture, push, checkpoint, archive or closure is approved.

## Commit audit

- HEAD is `ad5081b199ef71bf3b25719b7ee60e7be2236532`, 18 commits ahead of `origin/main`. The commit has exactly 47 files. The working tree has only the two unrelated files and repository `Test-Data/`.
- The stopped campaign-2 note's 39 committed-blob hashes were independently checked against HEAD: 39/39 match. The note itself hashes to `5d3001461406d5c0636b109f64f59c9dd54b610b010b1949e89560944f8cb3c3` as a committed blob. It records KG as not run and the R11 runner-diff timing deviation.
- U-096 remains OPEN, cause unknown. The standalone W1 run passed 13/13 and did not establish a cause or resolution.

## Revision-6 requirements

- The change is **more than a scratchpad substitution**. Name `ad5081b` as the new tree under test, use a new initially nonexistent campaign-3 scratchpad path, and update P2's comparison base and freeze-file list. Preserve the previously frozen Test-Data and K4 lists through a P2a committed-blob pin; return for review if their bytes changed.
- Add campaign 2 to the history as a distinct stopped attempt: P1–P8 and backend 339/339 passed, W1 stopped at 7 passed / 1 failed / 5 not run, and W2–W9, F-157, CH, K1, KG and K2–K4 did not run. Cite the committed campaign-2 evidence, automatic snapshot, U-096 and the standalone W1 13/13 without merging those results into campaign 3.
- Preserve campaign 1 and campaign 2's scratchpads and external evidence. Use no path that can overwrite them. Keep the full rerun scope, order, pinned counts, 65-minute cap, F-157 rule, chain verdict, 72-file Test-Data check, K4 skip identities and stop rules unless a specific change is reviewed.
- The new runner copy must be shown **and reviewed before P1**. Record the exact diff from campaign 2's runner, and stop if it changes behavior beyond the new path, HEAD, P2/P2a and harmless history comments. Do not repeat the R11 timing deviation.
- The standing chain trace-on-failure rule remains as documented; no new API-log or trace capture is approved. If W1 fails again, stop for a separate capture decision.

Show the revision-6 manifest draft and its SHA-256 before requesting a freeze. The new campaign requires a separate Go after the freeze is verified.
