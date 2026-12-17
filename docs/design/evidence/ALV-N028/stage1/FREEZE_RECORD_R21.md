# ALV-N028 Stage 1 freeze record, revision 21 (U-138 W48 audit privacy check)

**The candidate is the commit that adds this file.** Its parent is `7809538f0c215f38bb2d52fd09ba350eb47bd43e`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

## Replaces

- **Replaces as candidate:** `268293187bbefb6fa8cfbead25c8e95fc4ba36de` (`FREEZE_RECORD_R20.md`, kept unchanged).
- **Its Window 1 run** `20261215-224825-w1-d0166056`: **PASS 56/56**. Post-window checks passed: leak inventory equal to its start, browsers on their pins, ports free.
- **Its Window 2 run** `20261215-232102-w2-a24774e5`: 50 steps passed; **stopped at W48** (`e2e/prescriptions-real-backend.spec.ts`, 2 passed, 1 failed, 7 skipped). X was not reached. After the stop: leak inventory equal to the Window 1 start, browsers on their pins, ports free. Nothing retried; both window folders kept unchanged.
- `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R20.md` are kept.

**Authority:** owner decision of 2026-12-16: reuse W47's `auditContent` and `wholeNumber(400)`; keep the medication and allergy checks over the remaining content fields; prove both cases; run W48 in full with the evaluator; no new pin (the spec is under the approved `e2e/` prefix); verify R21 on the clean candidate; Window 1 from E1 and, on a complete pass, Window 2 on the same candidate including X. Window 3 needs separate approval.

## Cause (U-138)

Line 182 matched the whole audit entry against `/Ibuprofen|400|Penicillin|Latex/`. The only match was `400` inside the dentist's display name, which the test stamps with `Date.now()` (`...1797400588561`). No medication, dose or allergy was in the entry. The check failed whenever the stamp contained `400`.

## Change (test only, commit `7809538f0c215f38bb2d52fd09ba350eb47bd43e`)

`src/alveara-client/e2e/prescriptions-real-backend.spec.ts` (committed blob sha256 `6ed6e0a0c4d0245fe4fe1b5aab84c294a91291bae198a44b6e09e8f6d2f5e461`):
- the entry is reduced with `auditContent` (GUID ids and the timestamp left out; every other field kept, fail closed);
- `/Ibuprofen|Penicillin|Latex/` is checked over that content;
- the dose is checked with `wholeNumber(400)`.

No product code, harness or expectation changed. No stabilization control was added, so R-2 stays at 181. The 13 authorized exceptions are unchanged.

## Verification before the freeze

| Check | Result |
|---|---|
| Proof script (`alv-n028-f3-proof\u138\proof.txt`) | 6/6: the R20 failing entry's shape (400 inside the timestamped name) passes; bare `400`, `400 mg`, `400mg`, the medication and an allergy in the details are each caught. The old check flags the failing shape. |
| W48 in full, host mode, through the evaluator on `7809538f0c215f38bb2d52fd09ba350eb47bd43e` | **PASS 10/10** (43 s); browsers unchanged; leak inventory unchanged (`u138\w48-run`) |
| Environment check on the clean parent `7809538f0c215f38bb2d52fd09ba350eb47bd43e` | **PASS 43 of 43** |
| Standalone strict chain (U-137, pre-freeze proof) | run `7ae3495a…` PASS 209 on `9e2a36a`; the chain code is unchanged since |

## Starting inventory

As in R19/R20: 9 files, 16 folders, 213 run folders, 33 databases, 0 logins. The two retained chain-evidence folders are `chain-output/fa4630a9b57b4aceafd7f7ca1966e071` and `chain-output/7ae3495ab0c94029965227fab48243d8`.

## Hashes (committed blobs at the parent)

| File | sha256 |
|---|---|
| `src/alveara-client/e2e/prescriptions-real-backend.spec.ts` | `6ed6e0a0c4d0245fe4fe1b5aab84c294a91291bae198a44b6e09e8f6d2f5e461` |
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `a5097e9711759f23a38327d34928dbeae92d27a8f376be70a35fc7c9f8894caf` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `554248b9bde31ee9d639355d702701ecd0a7a8bb3bdbb8cd8ee748a5f7e717f5` |
| `docs/design/evidence/ALV-N028/stage1/expectations/R-5.json` | `7e91ef8f407150f3a3f3b6e12b6785c4be969bf9dd790ab7271b08c1a329342e` |

Frozen inventories: 133 steps; B 7,642 / 4,747; C-5 3,023 / 234; R-1 58; R-2 181; R-5 11.

## Execution

- **Window 1:** from E1 on this candidate.
- **Window 2:** same candidate and plan, only after a complete Window 1 PASS with passing post-window checks, with the Window 1 folder as `-FirstWindowFolder`; X runs inside it.
- **Window 3:** needs a separate Go.
- Stop on any failure or browser drift. Nothing is pushed.
