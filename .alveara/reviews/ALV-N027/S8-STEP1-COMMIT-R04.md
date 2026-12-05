# ALV-N027 slice 8 Step 1 commit — review R04

- Date: 2026-12-04
- Reviewed commit: `9b4b2e09ed9b2fb03a49a7ea82b6157064ce2eba` (37 files)
- Decision: **Step 1 accepted. GO to write and present Step 2 code under the approved plan. Step 2 runs, its commit, push and checkpoint remain separate decisions.**

The commit includes the 10 product files, four test files, 15 saved run outputs, the evidence note, corrected amendment and plan, four immutable Step 1 review records, and PROGRESS. The evidence note retains the original 1/2 migration failure and diagnostic, then records the passing resumed segment. The route and no-op corrections match Step 1 code review R01. The product comments now distinguish the two exact CHECK text pins from the direct-SQL behaviour checks. Sample committed-blob hashes for the migration, migration test, failed output and passing output match the evidence note. The reported complete hash check covers the remaining files.

## Narrow record correction

The implementation plan still says Step 1 proves a normalised three-way CHECK text comparison (§1 Step 1 and §1a item 4), although diagnostic review R02 replaced it with two exact pins plus direct-SQL behaviour checks. Correct those stale statements in a dated plan note citing R02 and the Step 1 evidence; preserve the plan's original reviewed hash in its history. This is a documentation correction only and needs no Step 1 rerun. Do not rewrite the earlier failure record.

For Step 2, keep the hard type-aware date guard and the per-component hook check, including the mandatory two-component planted fixture. The full client suite's exact U-054 continuation rule remains as approved; any other failure stops the step. Show the Step 2 code and test plan before its runs. ALV-N027 remains open.
