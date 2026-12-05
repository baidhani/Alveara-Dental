# ALV-N027 slice 8 final campaign Go R05

Date: 2026-12-05  
Decision: GO for one final verification campaign under the frozen manifest. This does not approve a push, checkpoint, artifact archive, or closure.

## Freeze verified independently

- HEAD: `ab6ae0462c291e80feec6dcbaa917e09f3d88156`, 15 commits ahead of `origin/main`.
- `git diff --name-only 3fd756d HEAD` lists exactly four paths: `PROGRESS.md`, the manifest, `K4_EXPECTED_SKIPS.txt`, and `TEST_DATA_INVENTORY.txt`.
- Committed-blob SHA-256 values match the approved draft: manifest `9948e98b3e185002b63cfe0308197142aad06d45c83e7cb53b6fd1ec6cb60f09`; Test-Data inventory `d951027be3be0e9be9de1179c8b5726496cfe7bb891acd94a219cf166e7c4158`; K4 skip list `d1a82b4ac311094fc34aed50937611cd9889e4cc10efca21692107b9dfb467d3`.
- The working tree shows exactly the three P3 entries: the two unrelated files and untracked `Test-Data/`.

## Authorized run

Execute the frozen revision-4 manifest once, beginning with P1–P8 and proceeding in its specified order only if each gate permits it. Keep the nine walkthroughs and the chain. The campaign has a 65-minute cap, with the per-run caps and safe-boundary rule in the manifest. Save full outputs to the designated scratchpad; inspect the chain's own evidence JSON and keep the repository tree and 72-file `Test-Data/` inventory unchanged between runs.

Stop and report under the manifest's stop rules. The only allowed diagnostic rerun is the unchanged W3 rerun when the F-157 threshold requires it. U-054 failures must match the exact frozen signatures and be reported as not green. Do not fix, rerun, alter the manifest, push, checkpoint, archive or delete artifacts as part of this Go.
