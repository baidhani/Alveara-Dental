# ALV-N035 R02: test results

All runs on the working tree that became implementation `5d37c1c` (no change after the runs except PROGRESS.md). Logs in `docs/design/evidence/ALV-N035/r02/` (ZIP `artifacts/evidence/r02/`). Each run was expected under 10 minutes (owner rule 2026-12-10).

| Run | Command (from `src/alveara-client`) | Result | Duration | Log SHA-256 |
|---|---|---|---|---|
| R2-a | `npx vitest run src/services/staffNameLabels.test.ts src/pages/TransferPracticeOwnerDialog.test.tsx` | 2 files, 15/15 | 13 s | `53ece6de...e39d` (R2-a_labels_and_transfer.log) |
| R2-b | same label file with `staffNameLabels.ts` temporarily restored from `6427e08` (then put back) | 2 failed, 6 passed (the 4- and 8-character collision tests fail on the old helper) | ~10 s | `5fc973fe...ab5d` |
| R2-c | vitest: AccountBootstrap, OwnerAdministration, ProvidersTab, StaffLoginDialogs, StaffPhotoAction, staffProfileFields, partFWordingGuard, staffNameLabels | 8 files, 88/88 | 9 s | `cec54ad7...fcf43f` |
| R2-d | vitest: AccountBootstrap, AdminUsersPage.mfaRecovery, AdminUsersPage, ProvidersTab, OwnerAdministration, TransferPracticeOwnerDialog | 6 files, 76/76 | 12 s | `aed4769b...cf3fcf` |
| R2-e | vitest: the 3 test files that serve `/api/config/scheduling` (consumers of `getSchedulingSnapshot`, which labels providers) | 3 files, 113/113 | 32 s | `d7200c17...a847` |
| tsc | `npx tsc --noEmit -p tsconfig.app.json` | clean | - | - |
| FU attempt 1 | `FU_command_attempt1.txt` | 1 failed (FU-1, provider refused for an unlinked legacy profile), 1 did not run | 36 s | `ae9ea4f9...6c47` |
| FU attempt 2 | same | 1 failed (FU-1 calendar locator), 1 did not run | 38 s | `85e77382...4d9b` |
| FU attempt 3 | same | 2 passed (exit code lost, see R02.md) | 36 s | `776158d3...2c3e` |
| FU | `FU_launch_note.txt` (variable escaped) | **2 passed, exit 0** | 34 s | `2f1e3d30...678d` (FU_output.txt); `FU_summary.txt` `d21886f9...39d` |
| M-3 | `npx playwright test --list` | 252 tests in 19 files; 0 lines mention staff-profile | - | `ad41bdff...f43f` |
| M-4 | `npx playwright test --list -c playwright.staff-profile-followup.config.ts` | 2 tests in 1 file | - | `6d73e655...4ef4` |

Carried forward from R01 (`R01-evidence/TEST_RESULTS.md`), unchanged paths: server G1-a..G1-c2; client full Vitest **2,915 passed, 3 failed** with C1-g (date-format fix), C1-h (U-110 on `f9a0a2c`) and the U-077 isolated 10/10 recorded separately; W1a 10/10, W1b 3/3, W2a attempt 1 failed then 7/7, W2b 7 + 1 skipped, W2c 4 + 4 skipped (skips by database state, expected).
