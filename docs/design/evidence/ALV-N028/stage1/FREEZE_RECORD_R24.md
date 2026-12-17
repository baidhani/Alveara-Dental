# ALV-N028 Stage 1 freeze record, revision 24 (U-146 and U-147; two-window order with backend class batches)

**The candidate is the commit that adds this file.** Its parent is `e07fe61ac0f7f03ec0b3bb82afa99761365e3771`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

## Replaces

- **Replaces as candidate:** `1bfa1acc3fbd8d51daec21feb63ecb50f4589cc2` (`FREEZE_RECORD_R23.md`, kept unchanged).
- **Its candidate checks:** all passed (environment 52/52, plan 135 steps, coverage current, partition sound, list-tests 7,663).
- **Its Window 1 run** `20261216-191713-w1-26d72c13`: 23 steps PASS, then **FAIL at B01** (1,163 results, 1 failed: `AuthorizationArchitectureTests.The_permission_attributes_decide_through_the_seam_and_every_controller_permission_attribute_is_one_of_them`). Window 2 was not started. The folder, its `B01.trx` and the diagnosis (`alv-n028-f3-proof\r23-w1-b01-failure\`, `stage2-progress-r23.md`) are kept unchanged.
- `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R23.md` are kept.

## Authority

Owner order of 2026-12-16 (in chat), the conditional Go for both windows:

> 1. U-146. Handle `SqlException` from the reversal-refusal audit lookup so a SQL read failure preserves the permission filter's original 403. Add a focused control that exercises this exception path and verifies the same 403 is returned. Keep the existing audit role, event count and unchanged-ledger assertions.
> 2. U-147. Run `ConfirmationReminderJobTests` against the shared clock fix. Retain the passing daylight-saving boundary tests and the clean 18-class guard sweep as evidence.
> 3. R24. Commit the fixes and findings. Update the four exact production-file pins. Regenerate the backend inventory and batch partition, verify that the only discovery changes are the intended test additions, and run the plan, coverage and environment checks on the frozen candidate. Preserve R23's B01 report and failure evidence.
> 4. Execution. Once those checks pass, run the backend-first Window 1 and retain each completed TRX. Proceed directly to Window 2 only after Window 1 passes completely, using the same candidate and plan. If a step fails or reaches its cap, preserve the evidence and diagnose that step before any further official attempt.

Earlier owner directions of the same day: read the role for the audit text after the permission filter's 403 (U-146); reuse the clock's logic and keep the architecture guard unchanged (U-147).

## Changes since R23

- **Fix, commit `0e5e0c0`** (U-146, U-147; `docs/stabilization/UNASSIGNED_FINDINGS.md`):
  - `AuditReversalRefusalAttribute.cs`: the role for the audit text comes from the actor's account row; a lookup failure, including a `SqlException`, is logged and the 403 is returned unchanged.
  - `PracticeClock.cs`: `PracticeDayBoundary.ResolveUtc` (the day boundary now calls it) and `PracticeLocalTimes.Classify` (`FromPracticeLocal` now uses it).
  - `BusinessCalendar.cs` (`OpeningUtc` → `ResolveUtc`) and `PracticeLocalInput.cs` (→ `Classify`); field errors unchanged.
  - Tests: `LateNoShowFeeReversalApiTests` asserts the recorded role; new `AuditReversalRefusalFilterTests` (2).
  - Inventory, expectations, partition, contract 3.12 and the stabilization C1 counts regenerated (below).
- **Pins, commit `e07fe61`:** `environment.json` exceptions for the four product files (committed blobs of `0e5e0c0`); the `BusinessCalendar.cs` pin replaces its U-145 pin. 25 exceptions.

## Verification before the freeze

| Check | Result |
|---|---|
| U-146: AuthorizationArchitecture + reversal API + filter tests | 8/8 PASS |
| U-146 controls | catch narrowed → `ObjectDisposedException` escapes (red); `SqlException` unhandled → red before the fix |
| U-147: BusinessCalendar, PracticeLocalInput, PracticeLocalInputApi, PracticeClock, PracticeDayBoundary (both DST boundaries) | 55/55 PASS |
| `ConfirmationReminderJobTests` | 12/12 PASS |
| 18 source-guard classes (B01–B07) + U-146 classes | 330/330 PASS |
| Stabilization suite | 194 tests: 193 pass, 0 fail, 1 skip |
| Discovery | 7,665 = 7,663 + 2 (`AuditReversalRefusalFilterTests`), 0 removed |
| Partition | rebuilt with the same arguments; only B01 changes (gains the new class, 1,165 cases) |
| Plan / coverage | plan current, 135 steps (byte-identical); coverage map current |
| Environment on `e07fe61` | PASS 55 of 55 |

Evidence: `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\u146\`, `u147\`, `r24-prep\`.

## Plan

| Window | Steps | Estimate | Caps (sum) |
|---|---|---|---|
| 1 | 34 | 291 min | 749 min |
| 2 | 101 | 192 min | 1,043 min |

| Batch | Classes | Cases | Estimate | Cap |
|---|---|---|---|---|
| B01 | 96 | 1,165 | 39 min | 90 min |
| B02 | 63 | 1,017 | 40 min | 90 min |
| B03 | 51 | 1,044 | 38 min | 90 min |
| B04 | 104 | 1,121 | 40 min | 90 min |
| B05 | 89 | 1,478 | 38 min | 90 min |
| B06 | 65 | 871 | 39 min | 90 min |
| B07 | 53 | 969 | 37 min | 90 min |
| **Total** | **521** | **7,665** | | |

Every completed batch TRX is kept under `<window>\reports\trx\`. B-union must reconcile all 7,665 cases (4,755 methods).

## Hashes (committed blobs at the parent)

| File | sha256 |
|---|---|
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `867b43270c3fb35a9e9d526ae0faebf479a4990f704df3754c2b50a32e4e47e3` |
| `docs/design/evidence/ALV-N028/stage1/expectations/backend-partition.json` | `8dc1e43500bebbc6feb6b7b932ca7ea5c387220627adcb940d1b161e5caf4e47` |
| `docs/design/evidence/ALV-N028/stage1/expectations/B-list.txt` | `9cb8ef0d6e5b469f0ad56c5f223d8a3ba94ccd6d34f1dc5ebe38c67eca62a282` |
| `docs/design/evidence/ALV-N028/stage1/expectations/B.json` | `94099506bdf1e315fa94119cdc4a53d1f30249a129f7ef0692ce3b49f0a173af` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `511b506f114d7d54bf0483640f27543eefdf829840f2c56278b2c1379bac856b` |
| `docs/design/evidence/ALV-N028/stage1/expectations/C-5.json` | `8290d845e5d7fcace84e88c1280a33144a12dc0ca1c6721e0c94fa49e6ecf2e9` |

Frozen inventories: 135 steps; B 7,665 cases / 4,755 methods / 521 classes; C-5 3,025 / 235; R-2 194.

## Execution

- Candidate checks on this commit (clean tree): environment, plan, coverage, partition, build + list-tests = 7,665.
- **Window 1:** from E1 straight after the checks pass.
- **Window 2:** same candidate and plan, only after Window 1 PASS 34/34 and an unchanged environment, with the Window 1 folder as `-FirstWindowFolder`.
- On any failure, cap or drift: stop, keep the evidence, diagnose that step; a further official attempt needs the owner. Nothing is pushed.
