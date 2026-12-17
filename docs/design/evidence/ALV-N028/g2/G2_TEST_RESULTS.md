# ALV-N028 preflight G2: backend test-only repairs (U-111, U-112)

Session CC-20261123-q4vn, 2026-12-11, base `a8e3143`, .NET SDK 10.0.403. Diff: five test files only; no product code changed.

| Run | Command | Expected | Actual | Result | Log (SHA-256) |
|---|---|---|---|---|---|
| G2a attempt 1 | `dotnet test --no-build --filter "FullyQualifiedName~TreatmentPlanCompleteAccepted"` | about 3 min | 108 s | 15/16 (withdraw step refused, see below) | `G2a_attempt1_withdraw_refused.log` (b91b426a...) |
| G2a final | same | about 3 min | 104 s | **16/16** | `G2a_treatment_plan_classes.log` (4adababc...) |
| G2b attempt 1 | filter `AppointmentReplacementMigrationTests\|VisitCheckoutMigrationTests\|MigrationUpgradeTests` | about 5 min | 263 s | 47/48 (upgrade test, see below) | `G2b_attempt1_upgrade_failed.log` (79ba0c96...) |
| G2c probe | temporary step-by-step downgrade probe (`ZzProbeU112`, deleted, never committed) | 1 min | about 1 min | diagnostic | `G2c_probe_u112.log` (c0615c6a...) |
| G2b final | same as attempt 1 | about 5 min | 254 s | **48/48** | `G2b_migration_classes.log` (67987a8c...) |

Every run stayed under 10 minutes. The failed attempts are kept as history and are not results of record.

## Diagnosis and repair (class T, test defects; no assertion weakened)

- **U-111, both tests.** They date from STORY-008 (2026-10-11); the locked-plan rule PD-14 and CR-3 came in ALV-N023 (891ed08, 2026-11-18). Revising a plan whose care is all completed now needs the deliberate "Revise anyway": the service test passes `reviseAnyway: true`, the API test sends `reviseAnyway = true`. The service test then withdrew the finished plan; CR-3 ("a finished plan is never withdrawn", `TreatmentPlanService.WithdrawAsync`) refuses that on purpose. That step now asserts the refusal (`plan_finished`, 409) and that the plan is not withdrawn. This is a stronger check of the current rule; the test name is kept for traceability.
- **U-112, `AppointmentReplacementMigrationTests.Rolling_back_is_refused...`.** It rolled back from the newest migration, so the later migrations reversed first and stayed reversed. It now migrates to its own migration first, asserts the refusal (51321), that the database stays on this migration and that the link is kept (read by plain SQL), then migrates forward and asserts no pending migrations and the link through the model.
- **U-112, `VisitCheckoutMigrationTests.M1_refuses...`.** After the refused rollback, the later migrations are reversed, so reading through the current entity named a missing column. It now reads `CancelCategory` by plain SQL (the pattern of `ReversibleNotificationVisibilityMigrationTests`); the refusal 51280 and the kept value are asserted as before.
- **U-112, `MigrationUpgradeTests.Upgrading...`.** The probe showed the full downgrade stops at `AddPatients` because `PatientMrnArchive` (FK_PatientMrnArchive_Patients) still exists. ALV-N025 ADDENDUM-R01 keeps that table on `AddPatientMrn` Down on purpose ("an intentional, disclosed exception"), so no rollback past `AddPatientMrn` is possible by design. **Correction to U-112's origin note:** this test has been unreachable since ALV-N025, not since ALV-N036/ALV-N031. The test now starts from the migration just before `AddPatientMrn` (the oldest reachable one), asserts that starting point exactly, seeds the same first-migration-shaped user row, upgrades, and asserts no pending migrations, the row kept, and the Patients table queryable through the current model. Not a product defect.
