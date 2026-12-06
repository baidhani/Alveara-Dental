# ALV-N027 slice 8 — campaign 3 evidence commit review R20

Date: 2026-12-05
Decision: Approve **two separate local commits**, campaign 3 stopped record first and supplemental K3/K4 record second. Keep the verdicts separate. No push, checkpoint, archive or slice 8 closure is approved here.

## Reviewed

- `campaign-3-stopped/` contains 50 files: 44 logs, progress record, runner, three JSON records and note. Its note has SHA-256 `ee453115153f8bd1b3a80bd1027f3fec85f4a83f12ebb218d8a6d4ef4513d249`. All 44 copied logs match the source logs byte-for-byte.
- The campaign note records the frozen stop at K2, 2799/2801 and not green; U-054 and U-072's exact signatures; K3/K4 not run in campaign 3; backend 339/339, walkthroughs 100/100, chain PASS 44, K1 and KG passed; U-096 remains open. It does not merge the supplemental verdict.
- `supplemental-k3k4/` contains 5 files. Its note has SHA-256 `1199baa15c40b6c1fba80e2c4350a89a6ed1b17c8d6f0e472a0688d05059bd18`. Its four evidence files match their original source hashes and bytes. The note discloses the empty `tree:` headers and cites the independent boundary checks.
- Repository HEAD is still `239a417`; the proposed folders are untracked, and the two unrelated files plus `Test-Data/` remain outside the proposed commits.

## Commit conditions

1. **Commit A, campaign 3 stopped:** stage by explicit path only the 50-file `campaign-3-stopped/` folder, unchanged review records R15–R18 and one `PROGRESS.md` entry. Require exactly 55 staged files and no unrelated path. Fill the note's hash table from staged blobs, then restage the note and check the exact set and count again before committing.
2. **Commit B, supplemental:** stage by explicit path only the 5-file `supplemental-k3k4/` folder, unchanged R19 and this R20, and one `PROGRESS.md` entry. Require exactly 8 staged files and no unrelated path. Fill the note's hash table from staged blobs, then restage and recheck before committing.
3. After each commit, verify all note-listed hashes against that commit's blobs, the review-record hashes against their source records, the file count and path set, and the absence of the two unrelated files and `Test-Data/`. Preserve all original logs and scratchpad artifacts unchanged.
4. If staging normalizes line endings, use committed-blob hashes as primary and retain the original source hash where a byte-identical source copy differs from the blob. Stop and report any content difference beyond line endings, unexpected file, hash mismatch or count mismatch.

The separate records may later be considered together in a closure reconciliation, but campaign 3 is permanently recorded as stopped and its K2 suite as not green. U-054, U-072, U-094, U-095 and U-096 remain open pending that review.
