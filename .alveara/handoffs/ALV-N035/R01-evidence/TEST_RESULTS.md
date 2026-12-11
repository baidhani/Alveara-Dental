# ALV-N035 R01: test results

Implementation `951409d`. Permission route: standing - the 5-minute rule until the owner raised it to **10 minutes on 2026-12-10** (G1-b2 onward). Full logs under `docs/design/evidence/ALV-N035/` (in the ZIP under `artifacts/`).

## Server (G1)

| Run | Filter | Result | Duration | Log SHA-256 |
|---|---|---|---|---|
| G1-a run 1 | StaffProfileInputTests, StaffProfileApiTests, StaffPhotoTests, StaffProfileMigrationTests | 41 passed, 2 failed (both StaffProfileApiTests: a byte[] tuple compared by reference; provider needed the Dentist role) - test faults, fixed | ~2.4 min | `39852baf65ec983b09812b5bb884396ffa0e5f3e3788572fa412ac23f634f372` |
| G1-a run 2 | StaffProfileApiTests | 1 failed (expected order assumed .NET GUID order; SQL Server orders differently) - test fixed to compare with the SQL order | - | `b18247cf636962e69d056429b3d87bf7ccdcd05c94701835590fc2f5e5e42891` |
| G1-b | 12 staff and configuration classes | **100 passed, 0 failed**; stopped by its own 420 s timeout (exit 124). Expected under 5 min, actual ~7 min: estimate exceeded, reported to the owner. The 39 "Failed" text matches are host log lines ("Failed to determine the https port"). Includes `Two_staff_members_may_share_a_name...` passing, so the G1-a run 2 fix was compiled | ~7 min | `64574fb101fd37dd7a8e191efb57c12b796023653621f8a59461c51390d4297e` |
| G1-b2 | PrescriptionWorkflowApiTests, StaffMemberAndOwnerTests, StaffInactivationServiceTests, TemporaryPasswordGeneratorTests, MfaEnrollmentGateTests, StaffProfileApiTests | **83/83**, exit 0 | 360 s | `df93480899ad5656b32ee06e3b77da5fe9650b335e1bfcd6662cab0b6c68d83b` |
| G1-c | LoginBackgroundPipelineTests, DocumentIntegrityServiceTests, DocumentOrphanServiceTests, RealMigrationInventoryTests, PatientRequirementsTests, ImportPatientDryRunTests, ExportDomainCatalogTests, LoginPresentationApiTests | 99 passed, 1 failed: the pinned rollback-class count 48 vs 49 (the new `StaffProfileMigrationTests`); raised to 49 with the note, as each earlier story did | 277 s | `cc923b01e3aa6523426541367a1ca42d56806fe467e86402d1bccc796f741d77` |
| G1-c2 | RealMigrationInventoryTests | **5/5** | 33 s | `79de1242d8cd902253bcf20c0243fb14cecbd05171d2e308926c90829e89ffd5` |

No server source changed after G1-a run 1 (15:42 local); only `StaffProfileApiTests.cs` and `RealMigrationInventoryTests.cs` changed afterwards, each passing in a later run.

## Client (C1)

| Run | Scope | Result | Duration | Log SHA-256 |
|---|---|---|---|---|
| C1-a | wizard, bootstrap, owner panel, transfer, configuration, people tabs (before test updates) | 162 passed, 11 failed (10 old "Display name" fills; 1 provider-label product fault) | 23 s | `9f5bcc915a8213ffb5e2a7126069862578bba4be68bb5bfd00f881dedf4d8eaa` |
| C1-b | the four failing files after updates | 68 passed, 1 failed (owner-panel message product fault) | 10 s | `c6085f66dccb74cbeb2b6763690e5c160d4544c844765ce7b1f00df70edcb286` |
| C1-c | AddPracticeOwnerPanel | 7/7 | 4 s | `893fef82bda408eb89322b2d957cef5904fb89e36bef3f0469557da96173a2b9` |
| C1-d | new staffNameLabels, staffProfileFields, MyProfilePage | 13/13 | 3 s | `797d7e48aa7c5141106075b4a2bf16293b36c2b294eb256e78e137a560a67977` |
| C1-e | new StaffPhotoAction + people/provider tabs | 29/29 | 9 s | `366d11b67bc7c276f80b97b7be394af4a621725b6ceb71c4b61a8c3021a9dbc2` |
| **C1-f** | **full Vitest** | **2,915 passed, 3 failed** (219 files), exit 1 - **recorded as run, not replaced** | 222 s | `e24ae367320f6379ffc7abcf8c296f088701dbc3a21f4a0bd8eb62d85a6bfbf3` |
| C1-g | dateFormatGuard, MyProfilePage, formPresentationGuard after the date-format fix | 20 passed, 1 failed (formPresentationGuard = U-110) | 7 s | `34752081441438da3333828fe636e84e779c0dbfa0ef67b59833081b6fe3dd4a` |
| C1-h | formPresentationGuard alone on clean baseline `f9a0a2c` (detached worktree) | 7 passed, 1 failed: same two files - **U-110 reproduced, pre-existing** | 4 s | `fe799ae94798393c98bf5ca78647efaaacc210c91ca0feb9cc76cc3c05afdaab` |
| U-077 rerun | `AppShell.menuGroups` file alone | 10/10 (console output not saved) | ~10 s | - |

The three C1-f failures, each recorded separately: (1) `dateFormatGuard` - ALV-N035 defect in `MyProfilePage.tsx`, fixed, guard passes in C1-g; (2) `formPresentationGuard` - U-110, pre-existing (C1-h), allowlist unchanged (owner); (3) `AppShell.menuGroups` - known intermittent U-077, isolated rerun 10/10. No full client rerun was made (owner decision). `npx tsc -p tsconfig.app.json --noEmit` passes on the final tree. A strict ad-hoc `tsc` over the real-backend specs passes for every spec changed here (two pre-existing errors in untouched lines of `auth-real-backend` and `procedures-real-backend`).

## Real backend (W1, W2) and listing (M)

| Run | Spec | Database | Result | Duration |
|---|---|---|---|---|
| (launch) | - | - | two launches failed in under a second before any test (`-File` with the bracketed repo path) | 0-1 s |
| W1a | practice-setup-wizard-real-backend | Fresh | **10/10** | 58 s |
| W1b | practice-setup-wizard-resume-real-backend | Fresh | **3/3** | 46 s |
| W2a attempt 1 | staff-profile-real-backend | SetUp | 3 passed, 1 failed (SP-4), 3 not run - test looked for a username an Office Manager does not load | 62 s |
| W2a | staff-profile-real-backend (spec fixed) | SetUp | **7/7** | 38 s |
| W2b | account-bootstrap-real-backend | Fresh | **7 passed, 1 skipped** (the SetUp-only case, by design) | 44 s |
| W2c | account-bootstrap-real-backend | SetUp | **4 passed, 4 skipped** (the Fresh-only cases, by design) | 29 s |
| M-1 | mocked `playwright.config.ts --list` | - | 252 tests in 19 files, **0** from the new spec | s |
| M-2 | `playwright.staff-profile.config.ts --list` | - | 7 tests in 1 file | s |
