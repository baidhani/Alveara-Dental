# ALV-N028 Stage 1 freeze record, revision 16 (A-H1 host serving, U-134/U-136 test corrections, U-135 Option A, Chrome re-pin)

**The candidate is the commit that adds this file.** Its parent is `d6bce0b8eec7f4ebfbc50bd6f2bdd397212a03e2`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

## Replaces

- **Replaces as candidate:** `a79f4fb4f268c3b7fab32be99be003f25b9746a1` (`FREEZE_RECORD_R15.md`).
- Its windows were not restarted after the A-H1 hosting proposal.
- `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R15.md` are kept unchanged, as is all earlier window and run evidence.

## Authority (owner, 2026-12-15)

- **A-H1 accepted**, with the W03 and W47 corrections.
- **U-134 and U-136** test corrections: verified.
- **U-135 Option A:** implementation approved and R16 freeze ordered.
- **Chrome re-pin:** Option A ("Re-pin Chrome to 159.0.8154.107, verify it, and freeze R16"). Chrome's updater settings are left unchanged.
- **Windows:** the before-and-after browser checks stay in place for each window, and a window stops if a browser drifts from its pin.

**Independent reviews:**
- `ALV-N028_A-H1_VERIFICATION_INDEPENDENT_REVIEW.md`
- `ALV-N028_U135_R16_INDEPENDENT_REVIEW.md` (approved for freeze)

## What changed since R15

| Change | Commits | Record |
|---|---|---|
| A-H1: walkthroughs are served the verified production build by the application host; failure-only diagnostics | `7eff764` | `stage2/A-H1_VERIFICATION_RECORD.md` |
| W03 and W47 corrections | `0f7b0ea` | `stage2/A-H1_VERIFICATION_RECORD.md` |
| U-136 (owner-transfer landing), U-134 (PrescriptionIssued content check), U-135 boundary tests | `dc6d19e`, `64321a6` | `stage2/A-H1_VERIFICATION_ADDENDUM.md` |
| **U-135 Option A (product)** | `e881bc7` (with `1b548ff` inventories and pins) | `stage2/A-H1_U135_FIX_RECORD.md` |
| **Browser change:** branded Google Chrome updated itself from 159.0.8154.59 to **159.0.8154.107** on 2026-12-15 at 17:13. The freeze check on `d13a177` failed (40 of 41: `version chrome`). Re-pinned in `environment.json` and the contract browser row. | `d6bce0b` | this record |

Edge is unchanged at 159.0.4402.55.

## Authorized product-path pins: 11

All match the committed blobs; CheckEnvironment checks each one.

- **3 earlier:** the react-router upgrade (2 files) and U-132.
- **8 new for U-135:** 5 production files and 3 test files.

| # | File | sha256 | Authority (commit) |
|---|---|---|---|
| 1 | `src/alveara-client/package.json` | `fe98dadc8e9c72b537509e840da8ea4dfebdebcc6fdcde6d07af431b34325532` | owner Option A 2026-12-14, react-router upgrade (`db87782`) |
| 2 | `src/alveara-client/package-lock.json` | `c95ffdffc454d8aa94d86be7de14c6b9c7b036331fcae341fee07852a19bcb05` | same (`db87782`) |
| 3 | `src/Alveara.Api/Architecture/FollowUps/FollowUpService.cs` | `6d4a281f31c0804094ee319c4a3bc7068245fc8f40015864c286af792fd2f29e` | U-132, R14 (`6476784`) |
| 4 | `src/Alveara.Api/Architecture/Completion/CompletedProcedureService.Readiness.cs` (production) | `99425e519e43d2f984e4262f4622890300f93ab040c45bd7732f49fff314bbcd` | U-135 Option A (`e881bc7`) |
| 5 | `src/Alveara.Api/Architecture/Completion/CompletionViews.cs` (production) | `6e43c8c80227b581d391b8ac48d82ac2b5fb58be97215240080560765f438a1d` | U-135 (`e881bc7`) |
| 6 | `src/alveara-client/src/services/completionApi.ts` (production) | `789df06511e1a2539860275396ff97489acd5e710c6e5338361fc968711c410d` | U-135 (`e881bc7`) |
| 7 | `src/alveara-client/src/pages/treatmentplan/performedDefault.ts` (production, new) | `9cd90b932acd9e773039fc0f6991f99a9b6bc1ce73028fee45361ecb56e907b9` | U-135 (`e881bc7`) |
| 8 | `src/alveara-client/src/pages/treatmentplan/TreatmentPlanReviewComplete.tsx` (production) | `dff9b7e7f0fa1d52ba751052a622aa62c6eac92d60a083387c359a876dab76aa` | U-135 (`e881bc7`) |
| 9 | `src/alveara-client/src/pages/treatmentplan/TreatmentPlanReviewComplete.test.tsx` (test) | `ab2aa96f6a5323b9eb6651dfbce996c0c8183be1da9b764531da9956137a2324` | U-135 (`e881bc7`) |
| 10 | `src/alveara-client/src/pages/treatmentplan/TreatmentPlanReviewComplete.performedTime.test.tsx` (test, new) | `13a31952c0b21383cf2aa9738b13cc375a06ff725b3928da7444241efc05ae7f` | U-135 (`e881bc7`) |
| 11 | `src/alveara-client/src/pages/treatmentplan/performedDefault.test.ts` (test, new) | `160795a5505a3a109f1da5f3073d9b5ef5f5ae96f3d377eac74b6feb81c34537` | U-135 (`e881bc7`) |

Every other product path is byte-equal to `9e580f1`.

## Frozen inventories

| Inventory | Frozen value |
|---|---|
| Plan | 133 steps (56 / 70 / 7) |
| B | 7,642 listed cases / 4,747 methods |
| C-5 | 3,023 tests in 234 files |
| R-1 | 58 |
| R-2 | 181 (180 + 1 environment-gated skip) |
| Build identity | chain host 3 assemblies, test assembly 4, client dist 11 files (host serving) |

## Verification before the freeze (parent `d6bce0b8eec7f4ebfbc50bd6f2bdd397212a03e2`)

**Branded Chrome 159.0.8154.107.** All five branded-Chrome steps passed with the evaluator, in host mode (`alv-n028-f3-proof\r16-freeze\chrome\`):

| Step | Result |
|---|---|
| F-chrome | PASS 131 (129 passed + 2 skipped, as expected) |
| F-chrome-W04 | PASS 16/16 |
| F-chrome-W11 | PASS 13/13 |
| F-chrome-W26 | PASS 12/12 |
| F-chrome-W32 | PASS 13/13 |

**Other checks:**
- Browser versions before and after the runs: Edge 159.0.4402.55, Chrome 159.0.8154.107 (unchanged).
- **CheckEnvironment: PASS 41 of 41**, including `version chrome: 159.0.8154.107` and all 11 pins.
- Plan `--check`: current (133). Coverage: current.
- R-1 junit 58/58 passed; R-2 junit 181 (180 + 1 skip). These were run directly; the evaluator's "no log" note applies only to that ad-hoc invocation.
- Leak inventory: identical to the R2 baseline (33 databases, 9 files, 16 folders, 211 run folders, 0 logins). 0 walkthrough request logs; ports 5072 and 5173 free.
- Earlier evidence for this candidate's content:
  - U-135: W14, W15, W23 and W60 PASS on `1b548ff`;
  - W35 and W47 PASS on `64321a6`;
  - the A-H1 A/B comparison and the 88/91 sweep (historical).

## Hashes (committed blobs at the parent)

| File | sha256 |
|---|---|
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `a5097e9711759f23a38327d34928dbeae92d27a8f376be70a35fc7c9f8894caf` |
| `docs/design/evidence/ALV-N028/stage1/expectations/B.json` | `68e7bb8e0fac7348a4f329da5e253e2201b50b9824f4b3887c32221e2443044e` |
| `docs/design/evidence/ALV-N028/stage1/expectations/C-5.json` | `6d5de8133967acc27a9d84dd161cd810b2a50ec42861f4036d0752ff673bad39` |
| `docs/design/evidence/ALV-N028/stage1/expectations/R-2.json` | `74d441cebe9956506a835dff660afe90764fd7b394b9e0d1e763d8bc3378f653` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `7e232876f4a7e267e6dae3c0cc9bd673429dfc655b34051ee92421430a9a76e6` |

Leak baseline: `leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`.

## Execution

- **Window 1:** from E1, after one owner Go.
- **Window 2:** only after a complete Window 1 PASS on this same candidate.
- **Window 3:** needs a separate Go.
- **Each window:** checks browser versions before and after, and stops on any failure or on browser drift, keeping all diagnostics.
- Nothing is pushed.
