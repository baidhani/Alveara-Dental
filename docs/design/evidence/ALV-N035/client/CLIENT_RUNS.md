# ALV-N035 client runs (session CC-20261123-q4vn, 2026-12-10)

Permission route for every run: standing, owner order 2026-12-10 (runs of 10 minutes or less).

## Full client unit suite (recorded as run, not rerun)

| Run | Result | Duration | Log SHA-256 |
|---|---|---|---|
| C1-f full Vitest | **2,915 passed, 3 failed** (219 files, 3 failed), exit 1 | 222 s (expected about 4 min) | `e24ae367320f6379ffc7abcf8c296f088701dbc3a21f4a0bd8eb62d85a6bfbf3` |

The three failures and what followed, each recorded separately:

1. `dateFormatGuard` flagged `MyProfilePage.tsx:47` (a date rendered without `useDateFormat()`). **ALV-N035 defect, fixed** (the hook added to `ProfileDetails`). Rerun C1-g (`dateFormatGuard`, `MyProfilePage`, `formPresentationGuard`): dateFormatGuard and MyProfilePage pass; formPresentationGuard still fails as below (20 passed, 1 failed, 7 s, `34752081441438da3333828fe636e84e779c0dbfa0ef67b59833081b6fe3dd4a`).
2. `formPresentationGuard` flagged `ThemeScheduleFields.tsx` (ALV-N029) and `MfaRecoveryVerifyPage.tsx` (ALV-N033). **Pre-existing**: reproduced on clean baseline `f9a0a2c` (C1-h, guard alone, 7 passed, 1 failed, same two files, 4 s, `fe799ae94798393c98bf5ca78647efaaacc210c91ca0feb9cc76cc3c05afdaab`). Logged as **U-110**, an ALV-N028 preflight item; the allowlist is unchanged in ALV-N035 (owner decision 2026-12-10).
3. `AppShell.menuGroups` "falls back to every group open... when storage cannot be read" (`expected "warn" to be called`). **Known intermittent U-077.** Rerun of that file alone: 10/10 passed (console output not saved; the rerun is recorded here as a rerun, not as a replacement of the full-suite result).

No full client rerun was made solely to reconfirm the two known failures (owner decision 2026-12-10).

## Focused client runs

| Run | Scope | Result | Duration | Log SHA-256 |
|---|---|---|---|---|
| C1-a | wizard, bootstrap, owner panel, transfer, configuration and people tabs (before test updates) | 162 passed, 11 failed | 23 s | `9f5bcc915a8213ffb5e2a7126069862578bba4be68bb5bfd00f881dedf4d8eaa` |
| C1-b | the four failing files after updates and the provider-label fix | 68 passed, 1 failed (owner panel message) | 10 s | `c6085f66dccb74cbeb2b6763690e5c160d4544c844765ce7b1f00df70edcb286` |
| C1-c | AddPracticeOwnerPanel after the message fix | 7/7 | 4 s | `893fef82bda408eb89322b2d957cef5904fb89e36bef3f0469557da96173a2b9` |
| C1-d | new: staffNameLabels, staffProfileFields, MyProfilePage | 13/13 | 3 s | `797d7e48aa7c5141106075b4a2bf16293b36c2b294eb256e78e137a560a67977` |
| C1-e | new StaffPhotoAction plus people and provider tabs | 29/29 | 9 s | `366d11b67bc7c276f80b97b7be394af4a621725b6ceb71c4b61a8c3021a9dbc2` |

`npx tsc -p tsconfig.app.json --noEmit`: passes on the final client tree.
