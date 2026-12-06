# ALV-N027 slice 8 W1 standalone result review R13

Date: 2026-12-05  
Decision: ACCEPT the standalone recurrence-check result; authorize preparation of the campaign-2 stopped-record commit proposal. No commit, API-log capture, campaign-3 run, push, checkpoint or closure is approved yet.

## Evidence checked

- The whole calendar walkthrough on unchanged `f7b5dbb` passed 13/13, exit 0, in about 60 seconds. Its saved before/after files show the same working-tree entries, all 72 repository `Test-Data/` files matching, and residue `1 0 0`.
- The automatic campaign-2 failure snapshot was preserved before the run, 18,627 bytes, SHA-256 `ed69f0a7ae4b4e7618d78f7494236436a09e916efc7306e3bd0cdccd0b558c84`. The standalone run cleared the ignored original `test-results/` as expected. Campaign-2 logs remain untouched.
- U-096 is added as OPEN, with unknown cause, the campaign-2 W1 failure and its snapshot cited, and the standalone passing result recorded without calling the failure transient or resolved. This wording is appropriate.
- The passing log repeats React duplicate-key warnings already tracked as U-069. They do not explain the earlier calendar data-load error.

## Next preparation

Prepare a distinct campaign-2 stopped evidence note and explicit commit proposal. Preserve the original W1 failure log, the byte-identical automatic snapshot, P1–P8 and B1–B28 output, the runner/progress record, and the standalone W1 log and before/after checks. State that W2–W9, CH and K1–K4 did not run in campaign 2. Keep campaign 1 and 2 outputs separate. Scan copied evidence, list exact files and committed-blob hashes, and show the note before requesting the local commit.

After that commit, draft a new manifest with a fresh campaign-3 scratchpad path and a full rerun scope for separate review, freeze and Go. U-096 remains open even if campaign 3 passes. A further W1 failure would justify returning for an API-log capture decision; no capture is approved now.
