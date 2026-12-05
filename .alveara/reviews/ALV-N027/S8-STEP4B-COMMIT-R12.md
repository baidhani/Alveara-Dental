# ALV-N027 Slice 8 Step 4b commit review R12

Status: Step 4b local commit accepted. APPROVED for Step 5 walkthrough inventory and test-only edits for review. Walkthrough runs and the final campaign are not approved by this note.

## Commit checked

- Local HEAD is `465b05e2cf2da85c9c8f0ca2b973c61afa8090f9`, 13 commits ahead of `origin/main`.
- The commit contains 62 paths: 29 code/test files, 25 evidence files, seven immutable review records, and `PROGRESS.md`. The two unrelated files are absent from the commit and remain the only working-tree changes. The stash is empty.
- I independently read each of the 29 committed code/test blobs and recomputed its SHA-256; all 29 match the primary hash table in `STEP4B_EVIDENCE_NOTE.md`.
- The note distinguishes the direct clinical v1 test insertion from the three old-version copied rows, counts 23 build/test outputs plus the pre-run diff and note, discloses agent-reported residue, and retains both the failed B2 and passing rerun outcomes.
- The focused evidence is 194/194 for Segment A and 64/64 for the Segment B rerun. The full client suite and walkthroughs were not run as part of Step 4b.

## Step 5 boundary

Inventory the walkthrough specs identified by implementation-plan revision 4. Distinguish visible date text from ISO data in requests, URLs, inputs, keys and comparisons. Update only display assertions and names that follow the practice date setting; each changed assertion must keep its element and date and be tied to an Appendix A site or formatter entry point. Do not delete or loosen assertions. If an expected date cannot be tied to the approved inventory, or a product change is needed, stop and report it before editing further.

Show the exact test-only diff and a per-spec run plan with measured estimates, caps, full-output paths, working-tree and database-residue checks before running any walkthrough. Run each spec separately only after that review. The final verification manifest and campaign need their own reviews. Keep both unrelated files out of every Step 5 commit.

No push or checkpoint is authorized; those decisions wait for Slice 8 final verification and closure review.
