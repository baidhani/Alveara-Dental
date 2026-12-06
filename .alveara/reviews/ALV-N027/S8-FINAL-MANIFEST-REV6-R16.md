# ALV-N027 slice 8 final manifest revision 6 review R16

Date: 2026-12-05  
Decision: APPROVED for a two-file documents-only freeze commit after the two history edits below. No campaign run, API-log capture, push, checkpoint, archive or closure is approved.

## Reviewed

- Revision-6 draft working-copy SHA-256 `6743286adbf09b73e47d0c928dcdd56a99161fcce6e949ecb386a496af349c46`.
- HEAD is `ad5081b`, 18 commits ahead of `origin/main`. There is no diff under `src/` or `scripts/` from `36eadde` to HEAD, and neither frozen list changed from `ab6ae04` to HEAD. The working tree contains only the manifest draft, the two unrelated files and repository `Test-Data/`.
- The reserved `s8-campaign-3` scratchpad path does not exist. P2 correctly compares with `ad5081b` and expects only the manifest and PROGRESS.md; P2a continues to pin the two unchanged lists. The campaign-2 stopped record, U-096 and the standalone W1 result remain separate from future results. The runner-review gate explicitly requires showing and reviewing the diff before P1.

## Required history edits before staging

1. In the campaign-1 history (§0), say **K1, KG, K2, K3 and K4 did not run**. The current “K1–K4” wording omits KG, which is a separately named guard check. Make no change to campaign-1's results.
2. Put the spec-folder section `§0a` before the campaign-2 section `§0b`, so the headings follow their stated order. This is a document-order edit only.

These two edits need no test run. Report the corrected manifest's SHA-256 and verify that its diff from this reviewed draft contains only those edits. If any other content changes, return for review before freezing.

## Freeze boundary

Commit exactly the corrected manifest and one new PROGRESS.md entry. Keep R09–R16 outside the freeze commit, preserve the old manifest versions and both stopped-campaign records, and exclude the two unrelated files and `Test-Data/`. After the commit, verify the committed manifest blob against the corrected copy, the two-file diff from `ad5081b`, both P2a list hashes and the expected working tree. A separate campaign Go is required, and the runner diff must be presented and reviewed before P1.
