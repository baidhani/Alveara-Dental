# ALV-N028 Stage 1 freeze record, revision 19 (U-137 chain scanner fix, pinned)

> **SUPERSEDED by `FREEZE_RECORD_R20.md` (2026-12-15).** Window 1 on this candidate (`f3a0b02a099d7b1fac4a03385db12dd084c8376e`), run `20261215-222433-w1-d0d12caa`, stopped at R-5: 11 scanner self-tests passed, but `expectations/R-5.json` expected the 5 tests that predate the U-137 controls. E1, L1-start, R-1 to R-4 passed. The record below is kept unchanged.

**The candidate is the commit that adds this file.** Its parent is `426c13474942f4902cdbb0f50f70f883fbe7e44b`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

## Replaces

- **Replaces as candidate:** `1be018eed30834ad17dd9ff219c770abb0a8fc03` (`FREEZE_RECORD_R18.md`, now marked SUPERSEDED). Its environment check failed 40 of 41: the two U-137 files under `src/alveara-client/chain/` were not authorized exceptions. No window ran on R18.
- **Last windows run (R17, `41a3840`):** Window 1 `20261215-180913-w1-55d0770a` PASS 56/56; Window 2 `20261215-184147-w2-f04d7729` stopped at X (chain `fa4630a9…`, U-137). Evidence kept unchanged.
- `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R18.md` are kept.

**Authority:** owner approval of 2026-12-15: pin the committed sha256 of each U-137 file; run the freeze checks on the clean parent before committing this record, then verify the candidate; keep R18 marked superseded; list the retained chain evidence in the starting inventory; then Window 1 from E1 and, on a complete pass, Window 2 on the same candidate with X inside it. The standalone chain is the pre-freeze proof. Window 3 needs separate approval.

## Change since R18

Parent commit `426c13474942f4902cdbb0f50f70f883fbe7e44b`:
- `environment.json` `authorizedProductExceptions` gains two entries (commit `9e2a36a`, committed blobs):
  - `src/alveara-client/chain/harness.ts`: `01c3f2c2262c986fdb1e2e9e02d8446f7715ac2ee0dd49b293bf25bfc5c08fe5`
  - `src/alveara-client/chain/selftest/drain-deadline.selftest.ts`: `c58d94e494eddf470bdd2c2a1a8536aba9a1b5f8433993f4dbc0cb78f3baca06`
- `FREEZE_RECORD_R18.md` gains its superseded note.

Authorized exceptions now 13 (11 from R16 + 2). No product behaviour changed since R18. The U-137 fix and its verification are described in `FREEZE_RECORD_R18.md`.

## Verification before the freeze

| Check | Result |
|---|---|
| Environment check on the clean parent `426c13474942f4902cdbb0f50f70f883fbe7e44b` | **PASS 43 of 43** (`alv-n028-f3-proof\u137\env-r19-parent.json`) |
| Standalone strict chain on `9e2a36a` (pre-freeze proof) | run `7ae3495ab0c94029965227fab48243d8`: PASS 209, FAIL 0, SKIPPED_BLOCKED 0; SCAN-14E PASS (0 unexplained of 149 unread); TIMING-14F PASS (slowest 926 ms) |
| U-137 controls + scanner self-tests | 11/11 |

The environment check on this candidate itself is run after this commit and recorded in the window evidence.

## Starting inventory

`alv-n028-f3-proof\u137\leak-r19-start.json` (sha256 `ab1f8f2244f190de725f4ca14c1460e15aeca7f77bb1d85474d4eb4874a04fbd`): 9 files, 16 folders, 213 run folders, 33 databases, 0 logins. Compared with the R2 baseline (`leak-freeze-r2.json`, 211 run folders) it adds exactly the two retained chain-evidence folders:

- `chain-output/fa4630a9b57b4aceafd7f7ca1966e071` (R17 Window 2 X failure, U-137)
- `chain-output/7ae3495ab0c94029965227fab48243d8` (standalone strict chain on `9e2a36a`, PASS 209)

Both are kept as evidence and are not removed by Stage 2.

## Hashes (committed blobs at the parent)

| File | sha256 |
|---|---|
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `a5097e9711759f23a38327d34928dbeae92d27a8f376be70a35fc7c9f8894caf` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `554248b9bde31ee9d639355d702701ecd0a7a8bb3bdbb8cd8ee748a5f7e717f5` |

Frozen inventories unchanged: 133 steps; B 7,642 / 4,747; C-5 3,023 / 234; R-1 58; R-2 181.

## Execution

- **Window 1:** from E1 on this candidate.
- **Window 2:** same candidate and plan, only after a complete Window 1 PASS with passing post-window browser and leak checks, with the Window 1 folder as `-FirstWindowFolder`. X runs inside Window 2.
- **Window 3:** needs a separate Go.
- Stop on any failure or browser drift. Nothing is pushed.
