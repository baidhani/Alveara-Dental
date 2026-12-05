# ALV-N027 Slice 8 Step 5 auth walkthrough failure review R14

Status: APPROVED for the narrow test-only correction, wider assertion inventory, and one auth walkthrough rerun. Step 5 is not approved for commit.

## Evidence inspected

- `S5-9-auth.txt` reports 15 passed and one failed, with exit 1 and residue `1 0 0` after cleanup. The failure is the Part C soft assertion that the scheduling preview shows the within-range blocked time. The visible-date expectation at `auth-real-backend.spec.ts` line 735 still uses the test's ISO `inside` value.
- The same block's line 737 checks absence of `outside` in ISO form. Because the preview now displays MDY, that absence check could pass without proving that the outside block is omitted.
- The approved Step 3b `SchedulingPreviewTab` renders these visible dates through the practice formatter. This is a missed Step 5 assertion inventory site. The first eight walkthrough results are unaffected by this test-only edit and need no rerun.

## Correction and rerun

Define a small MDY helper for the ISO `YYYY-MM-DD` test values in this block and use it at the saved-block check and the within-range preview check. For the outside check, test the absence of the full expected preview line, including `mdy(outside)`, `12:00-13:00`, and `Training`, rather than only a date regex. Keep the same time, label, range and business assertions. Do not change product code.

Before rerunning, widen the read-only inventory search across all walkthrough specs to include template literals and `RegExp` checks built from variables of any name. Report the actual display assertions it finds and whether each is already converted. If another relevant gap appears, stop and bring it back before the auth rerun.

If the search finds no further gap, rerun only the auth walkthrough with `-SkipBuild`, saving full output under a new filename and leaving `S5-9-auth.txt` unchanged. Check residue before and after (`1 0 0`), working-tree scope, skips and the five-minute run cap. Any failure, including U-072, stops work for review. Record the original 15/16 failure and the rerun separately in the Step 5 evidence note.

This review does not authorize a Step 5 commit, the final campaign, push, or checkpoint.
