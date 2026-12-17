# ALV-N028 Stage 1 freeze record, revision 22 (U-139 reversal Reload guard)

**The candidate is the commit that adds this file.** Its parent is `4e56d023d42cf0dc6286961ffafb930b2539e17a`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

## Replaces

- **Replaces as candidate:** `f868d562fdb6b469211f6365432a280be3623bb0` (`FREEZE_RECORD_R21.md`, kept unchanged).
- **Its Window 1 run** `20261216-042507-w1-19269fcf`: **PASS 56/56**; post-window checks passed.
- **Its Window 2 run** `20261216-045750-w2-b007eaee`: 8 steps passed; **stopped at W06** (`billing-ledger-real-backend.spec.ts:366`, 7 passed, 1 failed, 3 skipped). X was not reached. After the stop: leak inventory equal to the Window 1 start, browsers on their pins, ports free. Nothing retried; both folders kept unchanged.
- `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R21.md` are kept.

**Authority:** owner decision of 2026-12-16, U-139 Option A: keep the entered reason, show "Reloading…", guard the submit handler as well as the button, allow submission once the refreshed account version has arrived; a failed Reload shows the failure and offers Reload again while the reversal stays blocked; prove it with a controlled delayed response; run W06 in full with the evaluator; update the exact pins and the C-5 inventory; verify the freeze checks; Window 1 from E1, then Window 2 including X only after a complete Window 1 pass. Window 3 needs separate approval.

## Cause (U-139)

After a conflict, the reversal dialog's Reload re-reads the account, but "Reverse entry" stayed enabled while that read was in flight. In W06 the walkthrough clicked it 116 ms before the refetch returned. The POST carried the old version and got 409 again. A fast user could do the same.

## Change

- **Fix, commit `acdcb1efc630511209a33eb12e00905c4c034628`** (product):
  - `BillingPanel.tsx`: the dialog's Reload tracks idle, loading or failed; it sets the refreshed account before going back to idle.
  - `BillingAccountSection.tsx`: passes that state, and Reload again, to the reversal form, and resets it when the dialog closes.
  - `BillingReverseForm.tsx`: while loading or failed, the button is disabled and the submit handler returns without sending. It shows "Reloading…", or on failure an alert with "Reload again". The reason is kept.
  - New `BillingReverseReload.test.tsx` (2 tests).
- **Pins and inventory, parent commit `4e56d023d42cf0dc6286961ffafb930b2539e17a`:**
  - `environment.json` gains 4 authorized exceptions (committed blobs of `acdcb1e`): `BillingPanel.tsx` `aa979fc6…`, `BillingAccountSection.tsx` `8947b6d3…`, `BillingReverseForm.tsx` `fe8de146…`, `BillingReverseReload.test.tsx` `1c08b48b…`. There are now 17 exceptions.
  - `C-5.json` now expects 3,025 tests in 235 files. The 3,023 old identities are kept in their order; 1 file and 2 tests are appended.
  - The contract's C-5 counts (2,414 declarations) and its exception sentence (U-137, U-139) are updated.
- No stabilization control was added, so R-2 stays at 181.

## Verification before the freeze

| Check | Result |
|---|---|
| New tests with a controlled delayed account read | 2/2 PASS. While Reload is held, the button is disabled, `fireEvent.submit` sends nothing, the reason is kept and "Reloading…" is shown. After the read arrives, the next POST carries `rowVersion` v2 and succeeds. A failed read shows the alert, stays blocked, and Reload again recovers and succeeds with v2. |
| Negative control | Both new tests fail against the three unchanged product files. |
| Full client suite (frozen C-5 command shape) | 3,025/3,025 in 235 files. `Evaluate-Stage2` C-5 on the saved run PASS (expected 3,025 in 235). |
| `tsc -b`, oxlint | 0 errors (119 warnings, as before). |
| W06 in full, host mode, through the evaluator on `4e56d023d42cf0dc6286961ffafb930b2539e17a` | **PASS 11/11** (47 s); browsers unchanged; leak inventory unchanged (`alv-n028-f3-proof\u139\w06-run`). |
| Environment check on the clean parent `4e56d023d42cf0dc6286961ffafb930b2539e17a` | **PASS 47 of 47** |

Evidence: `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\u139\`.

## Starting inventory

As in R19–R21: 9 files, 16 folders, 213 run folders, 33 databases, 0 logins. The retained chain-evidence folders are `chain-output/fa4630a9b57b4aceafd7f7ca1966e071` and `chain-output/7ae3495ab0c94029965227fab48243d8`.

## Hashes (committed blobs at the parent)

| File | sha256 |
|---|---|
| `docs/design/evidence/ALV-N028/stage1/expectations/C-5.json` | `8290d845e5d7fcace84e88c1280a33144a12dc0ca1c6721e0c94fa49e6ecf2e9` |
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `a5097e9711759f23a38327d34928dbeae92d27a8f376be70a35fc7c9f8894caf` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `f21c7abbd67d30b7752143bbcb0fa4b02f6bd62f776f23bb0d5c6aa33dc91c1f` |

Frozen inventories: 133 steps; B 7,642 / 4,747; C-5 3,025 / 235; R-1 58; R-2 181; R-5 11.

## Execution

- **Window 1:** from E1 on this candidate.
- **Window 2:** same candidate and plan, only after a complete Window 1 PASS with passing post-window checks, with the Window 1 folder as `-FirstWindowFolder`; X runs inside it.
- **Window 3:** needs a separate Go.
- Stop on any failure or browser drift. Nothing is pushed.
