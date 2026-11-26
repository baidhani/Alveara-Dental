# ALV-N030-C02 R02: test results (Stage 2)

All runs were focused, and each stayed under the owner's 5-minute rule. The final evidence is the set of runs whose content equals `04c7756`.

- **Server runs:** made on the committed head `04c7756`.
- **Client and browser runs (1 to 6):** made on the working tree immediately before it was committed as `04c7756`, with the same content. Nothing changed between the runs and the commit except `PROGRESS.md`.
- **Server code since slice 4:** unchanged between `254b328` and `04c7756`.

## Final runs (2026-11-26)
| # | Command | Result | Time |
|---|---|---|---|
| 1 | `npx tsc -p tsconfig.app.json --noEmit` | 0 errors | under 30 s |
| 2 | `npx oxlint` of the touched client files | 4 warnings, all pre-existing on lines slice 5 did not change; none new | in run 1's time |
| 3 | `npx vitest run src/app/MfaEnrollmentRequired.test.tsx src/pages/MfaSettingsPage.test.tsx src/app src/pages/ChangePassword` (S52 client, S47, S54, route guards, forced password change) | 18 files, 69/69 passed | 16 s |
| 4 | `scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.mfa-qr.config.ts -OutputVariable MFA_QR_E2E_OUT` (S48/S52, SetUp) | 1/1 passed; database `AlveraWalk_playwright_mfa_qr_config_8654d3d7` dropped | 1 m 41 s with the build; the test itself took 6.8 s |
| 5 | the same runner, `-Config playwright.owner-transfer.config.ts -SkipBuild` (C01-a, C01-b, C01-c, now enrolling the recovered Deployment Administrator) | 3/3 passed; database dropped | 37 s |
| 6a | the same runner, `-Config playwright.account-bootstrap.config.ts -DatabaseState Fresh -SkipBuild` (S14-b now enrols) | 4 passed and S14-a skipped by design (it needs SetUp); one planned server restart (exit 75); database dropped | 41 s |
| 6b | the same runner, `-DatabaseState SetUp -SkipBuild` | S14-a passed and 4 skipped by design (they need Fresh); database dropped | 28 s |
| 7 | `dotnet test src/Alveara.Api.Tests --filter "MfaEnrollmentGateTests\|MustEnrollMfaMigrationTests\|RealMigrationInventoryTests"` (S39, S49, S50, S51, inventory 38) on `04c7756` | 11/11 passed | 48 s of tests; 2 m 05 s with the build |
| 8 | `dotnet build src/Alveara.Api.Tests --no-incremental` | 0 errors, 40 warnings; none in a Stage 2 file (list below) | about 1 min |

**Build warnings in run 8, by file (all pre-existing):**
- `AccountSafetyTests`, `BillingApiTests`, `BillingLedgerApiTests`, `BillingReconciliationTests`, `BillingStatementsApiTests`, `ClinicalReportsTests`, `CompletedProcedureAdoptionServiceTests`, `CompletionAdoptionSchemaTests`, `CompletionDeadlockTests`, `ExternalCaseServiceTests`, `OwnerInvariantAuditTests`, `UnscheduledTreatmentJobs.cs`;
- `MfaProvisioningTests.cs` (CS8631), a Stage 1 file; see R02.md disclosure 3.

**Running the runner:** each runner run went through a temporary `subst W:` mapping, removed afterwards.

**Runs 6a and 6b:** the `ECONNREFUSED` lines in 6a's log come from Vite proxying during the planned restart, not from a failure.

## During slice 4 (history, on `254b328`)
| Run | Result |
|---|---|
| The new server group | 10/11 on the first run (46 s). The test expected 200 from add-staff, which answers 201 Created. This was a test fault: the expectation was corrected and the product left unchanged |
| `MfaEnrollmentGateTests` rerun | 5/5 (39 s) |
| Neighbours: `PasswordChangeGate`, `DeploymentRecovery`, `DeploymentSetup*`, `AccountServiceMfa`, `MfaEnrollmentQrApi` | 61/61 in 4 m 24 s. The estimate was 2 to 3 minutes; the run was still under 5 minutes |

## Databases
- No test or walkthrough database is left by Stage 2.
- Still present:
  - `AlveraDev`, untouched;
  - `AlveraManualN030`, the Stage 1 walkthrough throwaway, disclosed at R01;
  - `AlveraTest_b62446e8...`, which predates C02.
