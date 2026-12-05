# ALV-N027 slice 8 step 5 commit review R16

Date: 2026-12-05  
Decision: APPROVED with the evidence-count correction below. This authorizes one local step 5 commit only. It does not authorize push, checkpoint, the final campaign, or deleting walkthrough artifacts.

## Reviewed state

- Base commit: `465b05e`. The working tree has nine modified real-backend walkthrough specs, the untracked step 5 evidence folder, untracked `Test-Data/`, and the two previously unrelated files. The proposed commit must stage only the nine specs, step 5 evidence, the specified byte-unchanged reviews, and a new PROGRESS entry.
- Evidence note reviewed as working copy SHA-256 `d664fc8dd8e8fafab4edae9706d8ea43eff4289ceddc459999ca33ace756984e`.
- The nine-spec diff changes display expectations to MDY while leaving ISO inputs, URL/data attributes, and stored-value checks intact. The auth negative assertion now checks the entire later Training line; the original ISO regex had become vacuous.
- Independently checked ten run logs: the first eight walkthroughs exit 0, the original auth attempt exits 1 with 15/16, and the auth rerun exits 0 with 16/16. Each log records residue `1 0 0` before and after. The final successful attempts total 100/100. The reports log records 39 F-157 permissions calls, with no call over 1,000 ms. The note correctly limits the practice-time substring and visit-board date-shape assertions.

## Required correction before staging

The evidence note says the folder has **13 files and 11 walkthrough outputs**. The actual folder has **12 files: 10 walkthrough logs, one saved pre-fix diff, and the note**. Correct both counts in the note and commit proposal. Preserve the failed auth log and the successful rerun as distinct logs. Fill the committed-blob hash table from the staged index, then verify it against the completed commit. No rerun is needed for this count correction.

## `Test-Data/` decision

**Keep the untracked `s8-step5-*` walkthrough artifacts for now; exclude them from this commit.** They are 72 files across eight output folders, about 6.4 MB. Do not delete them after the commit. The final verification manifest must explicitly decide their retention or archival and account for them in working-tree checks. Any later cleanup should first inventory and hash the exact paths and verify a retained copy before removal.

## Commit conditions

Copy R12–R16 byte-for-byte after checking their hashes. Stage explicit paths only; exclude the two unrelated files and `Test-Data/`. Record the original auth failure, R14 fix, and final 100/100 without treating the first attempt as passing. Verify every recorded committed-blob hash and report the final staged/committed file counts. Keep push and checkpoint as separate decisions.
