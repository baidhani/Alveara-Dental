# ALV-N027 R02: changed files

Range: `dee8de0` (approved brief) to `35f475b` (final implementation). 1,344 files changed in total; 687 under `src/` (155 added, 392 modified, 2 deleted in the API and client source trees). Derived with `git diff --name-only dee8de0 35f475b`. The full list is reproducible from the repository; it is grouped here.

## Server (`src/Alveara.Api`, 107 files)
- **Migrations (8, forward only):** `AddTemporaryPasswordExpiry`, `AddUserPreferences`, `ReversibleNotificationVisibility`, `IndexRecallPlanAudit`, `CodeProviderSpecialties`, `BaselineNameKeyUnique`, `PracticeDateFormat`, `PrintIssueVersions` (each with its designer file; model snapshot updated).
- **Architecture (70 files):** Identity 11, Configuration 10, Patients 7, FollowUps 5, Reporting 5, Billing 4, ExternalCases 3, Notifications 3, Procedures 3, Recall 3, and 1-2 each in Auditing, Backup, Clinical, Completion, Documents, Hosting, Imports, Pdf, Prescribing, Scheduling, Startup, Treatment.
- **Controllers (7):** `AuthController`, `BackupController`, `ConfigurationController`, `NotificationsController`, `StaffMembersController`; new `PatientAppointmentsController`, `ReportProvidersController`.
- **Data (5):** `AlveraDbContext`, `DataExportHistoryModel`, `PrescriptionWorkflowModel`, `ReportBaselineModel`, `TreatmentPlanRevisionModel`.
- **PDF templates (6):** new versions `prescription/p3`, `treatment-plan-copy/v3`, `clinical-record-copy/v2`, `statement/v5`, `receipt/v5` and the manifest; earlier versions kept for reprints.
- **Project and startup:** `Alveara.Api.csproj` (embedded resources only: the U-047 word lists and the new print templates; **no package added**), `Program.cs` (`ClientShellMiddleware`, A4 F6 Addendum 02).

## Server tests (`src/Alveara.Api.Tests`, 73 files)
New or changed classes include `AccountSafetyTests`, `ApiFallbackBoundaryTests`, `PatientAppointmentsApiTests`, `ReportProvidersApiTests`, `MessageReadContractTests`, `NotificationVisibilityTests`, `RecallReasonAndClosedListTests`, `ProviderSpecialtyApiTests`, `ProviderEligibilityTests`, `MeasurementBaselineTests`, `ReportReconciliationTests`, `PracticeDateFormatTests`, `PrintDatesTests`, the eight migration test classes and `RealMigrationInventory`.

## Client (`src/alveara-client`)
- `src/` 442 files: shared components (form fields, tables, tabs, buttons, status lines), the side menu and dashboard, the patient workspace, billing, configuration, messaging and follow-up pages, the date-format store and formatters.
- `e2e/` 58 files (real-backend walkthroughs and the slice 2 visual matrix), `chain/` 3 files.
- Playwright configurations: `playwright.config.ts`, `playwright.bulk-import.config.ts`, `playwright.provider-specialty.config.ts`, `playwright.slice2-matrix.config.ts`.
- `package.json` unchanged.

## Scripts (11)
`Invoke-AccumulatedChain.ps1`, `Invoke-RealBackendWalkthrough.ps1` (`-nr:false` in `35f475b`), the owner walkthrough scripts (`OwnerWalkthroughSession.ps1`, `Start-`, `Stop-`, `Show-OwnerSetupToken.ps1`, `Watch-OwnerWalkApi.ps1`), `dev/CheckTemporaryPasswordWords.py`, `dev/ReportBaselineDuplicates.ps1`, `formInventoryCount.mjs`, `formPresentationEvidence.mjs`.

## Documents and evidence
`docs/design` 467 files (brief, amendments, addenda, slice evidence and closure records, evidence folders), `docs/stabilization` 2, `.alveara` 175 (reviews), `.gitattributes`, `PROGRESS.md`.

## After the implementation (`35f475b` to `0c4cff2`)
Documents and evidence only; no `src/` or `scripts/` change.

## R02 implementation (`57ca6fd`, on `8d0736a`)
- `src/alveara-client/src/app/AppShell.tsx`: brand mark `AD` -> `DK` (U-091).
- `src/alveara-client/src/app/AppShell.menuGroups.test.tsx`: U-091 test.
- `src/alveara-client/src/pages/MfaSettingsPage.test.tsx`: U-052 container check.
- `src/alveara-client/e2e/mfa-page-spacing.spec.ts`: new mocked spec (U-052 gaps).
- `PROGRESS.md`.
