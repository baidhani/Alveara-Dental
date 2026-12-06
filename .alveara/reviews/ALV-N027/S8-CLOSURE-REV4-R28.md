# ALV-N027 slice 8 — closure revision 4 review R28

Date: 2026-12-05
Decision: **Changes required to the closure record; no closure commit yet.** The combined evidence is sufficient to consider slice-level closure without another run, provided the record accurately states the separate runs, historical stops and accepted open risks. Return a corrected draft for final closure review.

## Evidence verified

- Current HEAD `ba32440`; its supplemental K2 evidence commit has exactly 11 files. Its committed `K2.log` and `checks.txt` hashes are `cfdde6d71df2e413ce260f10c21223a72fecef1a9478a6bf7d0ba33b819a0c9c` and `5432d3a38a080bf7defbf042746009ad7ca61121574a9218a5490bcecda43521`.
- Closure draft revision 4 hashes to `bdba7c5f3ef00030fec417d657223f34fb90c9490a1603a7f9875cb9af0c043f`. It correctly records the green supplemental K2 at 2801/2801, exit 0, on source equivalent to `239a417`, while retaining campaign 3's stopped 2799/2801 verdict.
- Git confirms zero `src/` or `scripts/` change between `239a417` and `ba32440`. The current range `798c020..ba32440` contains **23** commits, **11** touching `src/` or `scripts/`, and **79** committed `S8-` review records. The working tree contains the uncommitted closure draft, untracked `Test-Data/` and the two unrelated files.
- The same source has passing backend 339/339, walkthroughs 100/100, chain PASS 44, K1 and KG 10/10 from campaign 3; K3 exit 0 and K4 191 passed/33 expected skips from their separate supplemental run; and now a separate green K2. **No end-to-end campaign passed.** These are distinct records, not a reconstructed campaign verdict.

## Slice-level evidence ruling

No fourth full campaign is requested. The passing checks on source-equivalent trees provide sufficient breadth to **consider** closing slice 8, while leaving campaign 1, 2 and 3 stopped as recorded. U-054 and U-072 remain open despite the green K2; U-096 remains open with unknown cause despite later W1 passes; U-094 and U-095 remain open scope questions. For slice 8 only, these historical failures and open findings may be carried as explicit, tracked limitations. This does not mark any finding resolved, waive ALV-N027 package requirements, or approve release.

## Required draft corrections

1. In §6, distinguish the K3/K4 supplemental run from the K2 supplemental run. Replace the stale statement that “the supplemental run” proves only K3/K4. Preserve the two historical closure routes as history, then say route 2 is **complete** and give its green result. Remove “whatever that run shows”, “pending K2 run” and other pre-result language.
2. In §10, replace “what is open: the non-green K2” with the accurate state: campaign 3's K2 remains historically non-green; the separate K2 rerun is green; U-054 and U-072 remain open. The K2 run is no longer pending. Keep the package-level `fullRegression: "DEFERRED_TO_ALV-N028"`, handoff, BR-7, owner walkthrough and final ALV-N027 review outstanding.
3. In §11, update the Git cross-checks to **23 commits** and **79 committed `S8-` review records** at `ba32440`; 11 source/script commits remain. Distinguish the 21-commit count at `336a4a5` as historical if retained. Recheck session-tagged `PROGRESS.md` entries for the two added commits.
4. In §9, add the preserved `s8-k2-supplemental` scratchpad to the outside-git artifact list. Do not copy, delete or archive anything under this review.
5. In §12, explicitly propose slice-level closure on the **combined, separate** evidence, state that no single campaign passed end to end, and list U-054, U-072, U-094, U-095 and U-096 as still open. Explain that the later owner approval would accept these as tracked slice-level limitations; it would not complete ALV-N027. Keep the closure commit after the final review decision.

Return the corrected draft hash for final review. No additional test is required by this review if product/test source stays unchanged. No closure, push, checkpoint or `Test-Data/` archive is authorized yet.
