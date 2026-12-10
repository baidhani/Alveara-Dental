# ALV-N029 R01: changed files (`9c552b6..c3135e7`)

## Server slice `d1cb0a7` (33 paths)
- Product: `src/Alveara.Api/Architecture/LoginPresentation/` LoginThemeSchedule.cs (A), LoginThemeState.cs (A), LoginThemeRotationWriter.cs (A), LoginThemeRotationEntities.cs (A), LoginPresentationService.cs (M), LoginPresentationEntities.cs (M), LoginBackgroundCatalogGuard.cs (M); `Controllers/LoginPresentationController.cs` (M); `Data/AlveraDbContext.LoginTheme.cs` (A), `Data/LoginPresentationModel.cs` (M); `Architecture/Patients/Portability/Package/ExportDomainCatalog.cs` (M); migration `20261209220618_AddLoginThemeRotation` (.cs, .Designer.cs) (A), `AlveraDbContextModelSnapshot.cs` (M)
- Tests: LoginThemeScheduleTests, LoginThemeRotationApiTests, LoginThemeRotationGraceApiTests, LoginThemeRotationMigrationTests, LoginThemeRotationRaceTests, LoginThemeRotationTestBase (A); LoginBackgroundBackupRestoreTests, LoginBackgroundCatalogConcurrencyTests, RealMigrationInventory, RealMigrationInventoryTests (M)
- Evidence and records: `docs/design/evidence/ALV-N029_SERVER/` (README + 5 logs), `docs/stabilization/UNASSIGNED_FINDINGS.md` (U-106, U-107), `.gitattributes`, `PROGRESS.md`

## Client slice `2a2da5b` (18 paths)
- `src/alveara-client/src/services/loginPresentationApi.ts` (M); `src/pages/configuration/` SignInScreenTab.tsx (M), SignInScreenTab.css (M), themeScheduleDraft.ts (A), ThemeScheduleFields.tsx (A), ThemeSchedulePreview.tsx (A), themeScheduleDraft.test.ts (A), SignInScreenTab.schedule.test.tsx (A); `e2e/login-theme-schedule.spec.ts` (A)
- `docs/design/evidence/ALV-N029_CLIENT/` (7 logs), `.gitattributes`, `PROGRESS.md`

## Walkthrough `44cac03` (19 paths)
- `src/alveara-client/e2e/login-theme-rotation-real-backend.spec.ts` (A), `playwright.login-theme.config.ts` (A), `playwright.config.ts` (M: spec added to the real-backend ignore list)
- `docs/design/evidence/ALV-N029_WALKTHROUGH/` (3 logs, 11 screenshots), `.gitattributes`, `PROGRESS.md`

## Follow-up `c3135e7` (10 paths)
- Product: `src/Alveara.Api/Controllers/LoginPresentationController.cs` (M: image route `no-store`, set before the lookup)
- Tests: `LoginThemeRotationGraceApiTests.cs` (M), `LoginThemeRotationApiTests.cs` (M), `ExportDomainCatalogTests.cs` (M), `LoginThemeHostZoneTests.cs` (A)
- Evidence and records: `docs/design/evidence/ALV-N029_FOLLOWUP/` (G4_command, G4_output, V3_output), `.gitattributes`, `PROGRESS.md`
