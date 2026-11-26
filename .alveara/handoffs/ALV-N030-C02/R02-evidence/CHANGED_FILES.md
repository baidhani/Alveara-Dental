# ALV-N030-C02 R02: changed files, Stage 2 (`23435be..04c7756`, `src` only)

Between `23435be` and `254b328` only documents and `.alveara` records changed (the R01 package and the review record). Stage 2 code is `254b328` (server) and `04c7756` (client).

```
 src/Alveara.Api.Tests/MfaEnrollmentGateTests.cs    |   271 +
 .../MustEnrollMfaMigrationTests.cs                 |    64 +
 src/Alveara.Api.Tests/RealMigrationInventory.cs    |     1 +
 .../RealMigrationInventoryTests.cs                 |     2 +-
 .../Architecture/Identity/AccountService.cs        |     2 +
 .../Architecture/Identity/AuditLogEntry.cs         |     1 +
 .../Identity/DeploymentRecoveryService.cs          |     1 +
 .../Identity/DeploymentSetupService.cs             |     1 +
 .../Architecture/Identity/IdentityEntities.cs      |     5 +
 .../Architecture/Identity/MfaEnrollmentGate.cs     |    67 +
 src/Alveara.Api/Controllers/AuthController.cs      |     7 +
 src/Alveara.Api/Data/AlveraDbContext.cs            |     1 +
 .../20261126155505_AddMustEnrollMfa.Designer.cs    | 11204 +++++++++++++++++++
 .../Migrations/20261126155505_AddMustEnrollMfa.cs  |    29 +
 .../Migrations/AlveraDbContextModelSnapshot.cs     |     5 +
 src/Alveara.Api/Program.cs                         |     4 +-
 .../e2e/account-bootstrap-real-backend.spec.ts     |     2 +
 .../e2e/mfa-qr-enrolment-real-backend.spec.ts      |    23 +-
 .../owner-transfer-recovery-real-backend.spec.ts   |    21 +-
 src/alveara-client/e2e/support/mfaEnrolment.ts     |    32 +
 src/alveara-client/src/App.tsx                     |     4 +-
 .../src/app/MfaEnrollmentRequired.test.tsx         |    99 +
 src/alveara-client/src/app/RouteGuards.tsx         |     5 +
 src/alveara-client/src/contexts/AuthContext.tsx    |     1 +
 .../src/contexts/authContextObject.ts              |     2 +
 src/alveara-client/src/pages/MfaSettingsPage.tsx   |    31 +-
 src/alveara-client/src/services/authApi.ts         |     3 +
 27 files changed, 11874 insertions(+), 14 deletions(-)
```
