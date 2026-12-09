# ALV-N033 R01: changed files

Paths per commit from `git show --name-status` (A added, M modified). Implementation range `55cd95e..ceabc7e`; the U-105 ledger commit `ade7bfd` is documents only.

## Server slice (41 paths): `bdf6487d427eed2b43e26448b92654f83f125d7f`

| Status | Path |
|---|---|
| M | `PROGRESS.md` |
| A | `docs/design/evidence/ALV-N033_SERVER/baseline/BASELINE-1-ImportDocuments-55cd95e.txt` |
| A | `docs/design/evidence/ALV-N033_SERVER/g1/G1-1-run.txt` |
| A | `docs/design/evidence/ALV-N033_SERVER/g1/G1-2-run.txt` |
| A | `docs/design/evidence/ALV-N033_SERVER/g2/G2-1-run.txt` |
| A | `docs/design/evidence/ALV-N033_SERVER/g3/G3-1-run.txt` |
| M | `src/Alveara.Api.Tests/MfaEnrollmentGateTests.cs` |
| A | `src/Alveara.Api.Tests/MfaRecoveryAuthorizationTests.cs` |
| A | `src/Alveara.Api.Tests/MfaRecoveryConcurrencyTests.cs` |
| A | `src/Alveara.Api.Tests/MfaRecoveryFlowTests.cs` |
| A | `src/Alveara.Api.Tests/MfaRecoveryLockingTests.cs` |
| A | `src/Alveara.Api.Tests/MfaRecoveryMigrationTests.cs` |
| A | `src/Alveara.Api.Tests/MfaRecoveryTestBase.cs` |
| M | `src/Alveara.Api.Tests/PermissionPolicyWriteTests.cs` |
| M | `src/Alveara.Api.Tests/PermissionRegistryTests.cs` |
| M | `src/Alveara.Api.Tests/PolicySnapshotBuilderTests.cs` |
| M | `src/Alveara.Api.Tests/RealMigrationInventory.cs` |
| M | `src/Alveara.Api.Tests/RealMigrationInventoryTests.cs` |
| A | `src/Alveara.Api/Architecture/Identity/AccountService.Mfa.cs` |
| M | `src/Alveara.Api/Architecture/Identity/AccountService.cs` |
| M | `src/Alveara.Api/Architecture/Identity/AuditLogEntry.cs` |
| M | `src/Alveara.Api/Architecture/Identity/IdentityEntities.cs` |
| A | `src/Alveara.Api/Architecture/Identity/MfaRecoveryGate.cs` |
| A | `src/Alveara.Api/Architecture/Identity/MfaRecoveryHandoff.cs` |
| A | `src/Alveara.Api/Architecture/Identity/MfaRecoveryService.Verify.cs` |
| A | `src/Alveara.Api/Architecture/Identity/MfaRecoveryService.cs` |
| A | `src/Alveara.Api/Architecture/Identity/MfaRecoveryViews.cs` |
| M | `src/Alveara.Api/Architecture/Identity/Permission.cs` |
| M | `src/Alveara.Api/Architecture/Identity/PermissionProtection.cs` |
| M | `src/Alveara.Api/Architecture/Identity/PermissionRegistry.json` |
| M | `src/Alveara.Api/Architecture/Identity/SessionCookies.cs` |
| M | `src/Alveara.Api/Controllers/AuthController.cs` |
| A | `src/Alveara.Api/Controllers/MfaEnrollmentController.cs` |
| A | `src/Alveara.Api/Controllers/MfaRecoveryController.cs` |
| M | `src/Alveara.Api/Controllers/SystemStatusController.cs` |
| A | `src/Alveara.Api/Data/AlveraDbContext.MfaRecovery.cs` |
| M | `src/Alveara.Api/Data/AlveraDbContext.cs` |
| A | `src/Alveara.Api/Migrations/20261209141344_AddMfaRecoveryHandoffs.Designer.cs` |
| A | `src/Alveara.Api/Migrations/20261209141344_AddMfaRecoveryHandoffs.cs` |
| M | `src/Alveara.Api/Migrations/AlveraDbContextModelSnapshot.cs` |
| M | `src/Alveara.Api/Program.cs` |

Count: 41 paths.

## U-105 findings ledger (2 paths, documents only): `ade7bfdf9fd98f7ef81cbe1b73d8f9d3f0d98af3`

| Status | Path |
|---|---|
| M | `PROGRESS.md` |
| M | `docs/stabilization/UNASSIGNED_FINDINGS.md` |

Count: 2 paths.

## Client slice (25 paths): `c919363639fe3c08fd34be1826dceaf1a0a24cdd`

| Status | Path |
|---|---|
| M | `PROGRESS.md` |
| A | `docs/design/evidence/ALV-N033_CLIENT/B1-build.txt` |
| A | `docs/design/evidence/ALV-N033_CLIENT/P1-playwright.txt` |
| A | `docs/design/evidence/ALV-N033_CLIENT/V1-vitest.txt` |
| A | `docs/design/evidence/ALV-N033_CLIENT/V2-vitest.txt` |
| A | `docs/design/evidence/ALV-N033_CLIENT/V3-vitest.txt` |
| A | `src/alveara-client/e2e/mfa-recovery.spec.ts` |
| M | `src/alveara-client/src/App.tsx` |
| M | `src/alveara-client/src/app/MfaEnrollmentRequired.test.tsx` |
| M | `src/alveara-client/src/app/RouteGuards.tsx` |
| M | `src/alveara-client/src/contexts/AuthContext.tsx` |
| M | `src/alveara-client/src/contexts/authContextObject.ts` |
| A | `src/alveara-client/src/pages/AdminUsersPage.mfaRecovery.test.tsx` |
| M | `src/alveara-client/src/pages/AdminUsersPage.test.tsx` |
| M | `src/alveara-client/src/pages/AdminUsersPage.tsx` |
| A | `src/alveara-client/src/pages/MfaRecoveryDialog.css` |
| A | `src/alveara-client/src/pages/MfaRecoveryDialog.tsx` |
| A | `src/alveara-client/src/pages/MfaRecoveryVerifyPage.test.tsx` |
| A | `src/alveara-client/src/pages/MfaRecoveryVerifyPage.tsx` |
| M | `src/alveara-client/src/pages/MfaSettingsPage.tsx` |
| A | `src/alveara-client/src/pages/mfaRecoveryRules.test.ts` |
| A | `src/alveara-client/src/pages/mfaRecoveryRules.ts` |
| M | `src/alveara-client/src/services/authApi.ts` |
| A | `src/alveara-client/src/services/mfaRecoveryApi.test.ts` |
| A | `src/alveara-client/src/services/mfaRecoveryApi.ts` |

Count: 25 paths.

## Real-backend walkthrough (35 paths): `ceabc7e5135700c471ec275b4275120381fa055f`

| Status | Path |
|---|---|
| M | `PROGRESS.md` |
| A | `docs/design/evidence/ALV-N033_WALKTHROUGH/W-1-run.txt` |
| A | `docs/design/evidence/ALV-N033_WALKTHROUGH/W-2-run.txt` |
| A | `src/alveara-client/e2e/mfa-admin-reset-real-backend.spec.ts` |
| M | `src/alveara-client/playwright.config.ts` |
| A | `src/alveara-client/playwright.mfa-admin-reset.config.ts` |
| A | `docs/design/evidence/ALV-N033_WALKTHROUGH/W-1-artifacts/` (13 screenshots, `01`-`13`) |
| A | `docs/design/evidence/ALV-N033_WALKTHROUGH/W-2-artifacts/` (16 screenshots, `01`-`16`) |

Count: 35 paths.

## This package (documents only; proposed, not yet committed)

See the file list in the owner report. No `src/`, test or evidence-run file changes in this package.
