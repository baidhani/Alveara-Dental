# ALV-N027 slice 7 closure reconciliation — review R03

- Date: 2026-12-04
- Reviewed commit: `289e1ba676b3ca070a16d283d02ffc5d4d830cc3`
- Reviewed reconciliation: revision 3, committed SHA-256 `e25178894ee80aa7a32195c6b1cf82108dca9bb90a9a5b6d59dd65ce900f62b6`
- Decision: **CHANGES REQUIRED. Slice 7 remains open.**

## Checks accepted

The 32-file commit is documents and evidence only. I checked the committed SHA-256 of the reconciliation, survey, form inventory, PROGRESS entry, four review records, campaign text evidence, and ten supplemental backend files. They match the reported committed hashes. The survey records all five slice 7 outcomes, and form-inventory row 44 records the existing panel's new 409. The saved B1–B9 outputs each name the frozen class filter and show exit 0; their passing totals sum to 63/63. The reconciliation keeps the original backend campaign's unsaved-output limitation, the supplemental run as separate evidence, and K2 as 2765/2767, not green, due to U-054.

## Required correction

Closure review R02 required **committed-blob hashes as the primary hashes wherever Git changes line endings**. Revision 3 §5.4 still labels all ten supplemental backend hashes as working-copy hashes and says committed hashes will be recorded at closure. Section 6.2 still lists the original working-copy hashes, says evidence was copied unchanged, and leaves the committed hashes outside the repository. The committed CH and W1 logs and all ten supplemental files have different hashes. A reviewer using the current tables to verify the committed evidence will get a mismatch.

Revise only the reconciliation and its PROGRESS entry:

1. In §5.4, make each B0–B9 committed-blob SHA-256 the primary hash. Retain the original working-copy hashes only if clearly labeled as such.
2. In §6.2, make the committed-blob SHA-256 primary for W1, CH, K2, K4 and `reports-evidence.json`. State that Git normalized line endings in W1 and CH; they were not copied byte-unchanged. Keep the original hashes separately if useful. Clarify that the JSON hash belongs to the JSON file, not to the nine screenshots; the screenshots may be listed separately or described as byte-identical without treating the JSON hash as theirs.
3. Refresh the revision/status metadata: it still says local main is 35 commits ahead at `4fe9fcd`, whereas `289e1ba` is 36 ahead of `0c849dc`. Keep the frozen tree under test as `4fe9fcd` and the reconciliation DRAFT pending final review.

The committed hashes are in the implementation agent's handoff and can be verified with `git show 289e1ba:<path>`; do not calculate them from a Windows working copy. The evidence files, manifests, review records, survey, form inventory, product code and tests need no change. No rerun is required. Commit the corrected reconciliation and PROGRESS locally, then provide their committed hashes and exact changed-file list for final closure review. Do not mark slice 7 CLOSED or APPROVED yet; do not push or create a checkpoint. ALV-N027 remains open.
