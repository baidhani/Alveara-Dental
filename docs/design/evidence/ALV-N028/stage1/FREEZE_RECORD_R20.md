# ALV-N028 Stage 1 freeze record, revision 20 (R-5 expectation includes the U-137 controls)

**The candidate is the commit that adds this file.** Its parent is `f500b749b8da4d53f9eeaa4af772018d743c3980`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

## Replaces

- **Replaces as candidate:** `f3a0b02a099d7b1fac4a03385db12dd084c8376e` (`FREEZE_RECORD_R19.md`, now marked SUPERSEDED).
- **Its Window 1 run** `20261215-222433-w1-d0d12caa`: E1 (43/43), L1-start, R-1 (58), R-2 (181), R-3 and R-4 passed; **stopped at R-5**. All 11 scanner self-tests passed, but `expectations/R-5.json` expected only the 5 that predate the U-137 controls.
- **After the stop:** browsers unchanged (Edge 159.0.4402.55, Chrome 159.0.8154.107); leak inventory identical to the window's own starting inventory (`alv-n028-f3-proof\u137\r19-w1-r5-failure-leak.json`); ports free. Nothing retried. The window folder and its FAIL verdicts are kept unchanged.
- `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R19.md` are kept.

**Authority:** owner approval of 2026-12-15: regenerate `expectations/R-5.json` from the saved report and verify it; keep the failed R19 verdict; run the environment check on the clean parent before this record, then verify the candidate; Window 1 from E1, and on a complete pass Window 2 on the same candidate and plan. Window 3 needs separate approval.

## Change since R19 (parent `f500b749b8da4d53f9eeaa4af772018d743c3980`)

- `expectations/R-5.json` regenerated with `BuildStage2Expectations.mjs playwright` from `20261215-222433-w1-d0d12caa\reports\R-5.json`:
  - the 5 existing tests (project, file, title, status) are preserved;
  - the 6 U-137 controls in `drain-deadline.selftest.ts` are added, each `passed`; 11 in total.
  - The previous file is kept as `alv-n028-f3-proof\u137\R-5.expectation.before.json`.
- `Evaluate-Stage2.mjs step --step R-5` on the saved R-5 log and report: **PASS** (11 tests, expected 11).
- `FREEZE_RECORD_R19.md` gains its superseded note.

No product or harness code changed since R19. The 13 authorized exceptions are unchanged.

## Verification before the freeze

| Check | Result |
|---|---|
| Environment check on the clean parent `f500b749b8da4d53f9eeaa4af772018d743c3980` | **PASS 43 of 43** (`alv-n028-f3-proof\u137\env-r20-parent.json`) |
| R-5 expectation against the saved R19 R-5 log and report | PASS (11 of 11) |
| Standalone strict chain on `9e2a36a` (pre-freeze proof, unchanged code) | run `7ae3495a…` PASS 209; SCAN-14E and TIMING-14F PASS |

## Starting inventory

As in R19: 9 files, 16 folders, 213 run folders, 33 databases, 0 logins. The two retained chain-evidence folders are `chain-output/fa4630a9b57b4aceafd7f7ca1966e071` (U-137 failure) and `chain-output/7ae3495ab0c94029965227fab48243d8` (standalone PASS 209).

## Hashes (committed blobs at the parent)

| File | sha256 |
|---|---|
| `docs/design/evidence/ALV-N028/stage1/expectations/R-5.json` | `7e91ef8f407150f3a3f3b6e12b6785c4be969bf9dd790ab7271b08c1a329342e` |
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `a5097e9711759f23a38327d34928dbeae92d27a8f376be70a35fc7c9f8894caf` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `554248b9bde31ee9d639355d702701ecd0a7a8bb3bdbb8cd8ee748a5f7e717f5` |

Frozen inventories otherwise unchanged: 133 steps; B 7,642 / 4,747; C-5 3,023 / 234; R-1 58; R-2 181; R-5 11.

## Execution

- **Window 1:** from E1 on this candidate.
- **Window 2:** same candidate and plan, only after a complete Window 1 PASS with passing post-window browser and leak checks, with the Window 1 folder as `-FirstWindowFolder`. X runs inside Window 2.
- **Window 3:** needs a separate Go.
- Stop on any failure or browser drift. Nothing is pushed.
