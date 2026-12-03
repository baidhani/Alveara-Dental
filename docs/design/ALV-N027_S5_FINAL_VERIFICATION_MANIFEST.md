# ALV-N027 slice 5 wrap-up: frozen final verification manifest

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-02
- **Tree under test:** `a55c3f8` (origin/main), with no product or test changes. The working tree changes only the two files that are never committed.
- **Owner approval:** the 51-minute estimate, with a stop at the next safe boundary after 60 minutes.
- **Frozen:** after the first run, nothing below may change: the class list, the order, the walkthroughs, the clock, or the commands. Results go in `ALV-N027_S5_CLOSURE_RECONCILIATION.md`, never in this file.
- **Correction before freezing (disclosed to the owner):**
  - The proposal said W3 needs `-InjectedClockUtc 2030-01-14T13:30:00Z`. That was wrong.
  - None of the seven walkthrough configs reads an injected clock, and every earlier `follow-ups` run (Parts D1 and D2, U-085) ran without one.
  - No walkthrough below uses an injected clock.

## Commands

All paths are relative to the repository root. `<OUT>` is a fresh folder per run under the session scratchpad.

**Backend:**
- **Build once:** `dotnet build src/Alveara.Api.Tests`
- **Then each class, one at a time:** `dotnet test src/Alveara.Api.Tests --no-build --filter "FullyQualifiedName~Alveara.Api.Tests.<Class>."`
  - The trailing dot matches exactly that class's tests and no class whose name starts the same way.
- **Record for each run:** N/M from the summary line, and the wall-clock duration.

**Walkthroughs:** one at a time, from the repository root, with no `-InjectedClockUtc`, no trace and no API log:
- `.\scripts\Invoke-RealBackendWalkthrough.ps1 -Config playwright.<name>.config.ts -OutputVariable <VAR> -OutputDir '<OUT>'`

**Client** (in `src/alveara-client`):
- **K1:** `npx tsc --noEmit -p tsconfig.app.json`
- **K2:** `npx vitest run`
- **K3:** `npm run build`
- **K4:** `npx playwright test`, recording passed **and** skipped

**Residue:** `sqlcmd -S .\SQLEXPRESS -E -Q "SELECT name FROM sys.databases WHERE name LIKE 'AlveraTest[_]%' OR name LIKE 'AlveraWalk[_]%'"`

## Backend classes (in this order)

| # | Class | Part | Estimate |
|---|---|---|---|
| 1 | `ExportHistoryServiceTests` | C | ~35 s |
| 2 | `ImportIntakeServiceTests` | C | ~35 s |
| 3 | `ClinicalNamesTests` | C | ~35 s |
| 4 | `NotificationApiTests` | A, B | 123 s |
| 5 | `MessageUnreadFilterTests` | A, B | 47 s |
| 6 | `NotificationPermissionTests` | A, B | 2 s |
| 7 | `MessageReadContractTests` | A | 66 s |
| 8 | `NotificationSchemaTests` | B | 256 s |
| 9 | `NotificationVisibilityTests` | B | 56 s |
| 10 | `ReversibleNotificationVisibilityMigrationTests` | B | 35 s |
| 11 | `RealMigrationInventoryTests` | B, D2, U-083 | 3 s |
| 12 | `WorkQueueApiTests` | D1, D2 | 218 s |
| 13 | `FollowUpApiTests` | D1 | 141 s |
| 14 | `FollowUpReminderTests` | D1 | 81 s |
| 15 | `FollowUpReminderJobTests` | D1 | 78 s |
| 16 | `FollowUpValidationTests` | D1 | 3 s |
| 17 | `FollowUpPermissionTests` | D1 | 2 s |
| 18 | `FollowUpCompletionNoticeTests` | D1 | 63 s |
| 19 | `RecallReasonAndClosedListTests` | D1, D2 | 31 s |
| 20 | `ExternalCaseTaskJobTests` | D1 | 76 s |
| 21 | `UnscheduledTreatmentJobTests` | D1 | 127 s |
| 22 | `AuditLogApiTests` | D2 | ~45 s |
| 23 | `AuditLogImmutabilityTests` | D2 | ~45 s |
| 24 | `AuditSessionLifecycleTests` | D2 | ~45 s |
| 25 | `RecallAuditTextTests` | D2 | 5 s |
| 26 | `IndexRecallPlanAuditMigrationTests` | D2 | 40 s |
| 27 | `AlternateCollationAuditMigrationTests` | D2 | 17 s |
| 28 | `RecallTimelineTests` | D2 | 47 s |
| 29 | `ExternalCaseApiTests` | E | 89 s |
| 30 | `ExternalCaseServiceTests` | E | 120 s |
| 31 | `ExternalCaseSchemaTests` | E | 90 s |
| 32 | `ExternalCaseRulesTests` | E | 4 s |
| 33 | `ExternalCaseControllerPermissionTests` | E | 33 s |
| 34 | `ExternalCaseChangedFieldsTests` | E | 105 s |

**Subtotal:** about 37 minutes. Estimates marked "~" are shares of a recorded group total.

## Walkthroughs (after the backend, in this order)

| # | Config | `-OutputVariable` | Estimate |
|---|---|---|---|
| W1 | `playwright.notifications.config.ts` | `NOTIFICATIONS_E2E_OUT` | 70 s |
| W2 | `playwright.slice2-matrix.config.ts` | `SLICE2_MATRIX_E2E_OUT` | 125 s |
| W3 | `playwright.follow-ups.config.ts` | `FOLLOW_UPS_E2E_OUT` | 65 s |
| W4 | `playwright.work-queue.config.ts` | `WORK_QUEUE_E2E_OUT` | 68 s |
| W5 | `playwright.external-cases.config.ts` | `EXTERNAL_CASES_E2E_OUT` | 67 s |
| W6 | `playwright.bulk-import.config.ts` | `BULK_IMPORT_E2E_OUT` | 98 s |
| W7 | `playwright.patient-export-package.config.ts` | `PATIENT_EXPORT_PACKAGE_E2E_OUT` | 46 s |

**Subtotal:** about 9 minutes.

## Client (after the walkthroughs, in this order)

| # | Check | Estimate |
|---|---|---|
| K1 | Type check | ~20 s |
| K2 | Full client unit suite, reported as N/M | ~220 s |
| K3 | Build | ~10 s |
| K4 | Mocked Playwright, passed and skipped. The once-only full frontend regression (BR-7) is still after slice 8. | ~26 s |
| R | Leftover test databases | — |

**Total estimate:** about 51 minutes.

## Stop rules

1. **Any failure that is not a known signature below:** stop the campaign and report. No fix, rerun or loosening without the owner's decision.
2. **Known failures:** a failure counts as known only when the exact previously recorded test **and** failure signature recur:
   - **U-054:** `src/app/MfaEnrollmentRequired.test.tsx`, the wait on `findByRole("button", { name: "Set up an authenticator app" })` or the post-confirm Continue step timing out.
   - **U-072:** `src/pages/BackupRecoveryPage.test.tsx`, "makes notification delivery testable and shows a broken channel as a failure", the `findByText(/could NOT be delivered/)` multiple-elements failure.
   - Any other test, or any other failure in these tests, stops the campaign.
   - A suite with any failure is reported as N/M and is not called green.
3. **U-085:** if the `REMINDER` scenario in W3 fails with "Could not open it", stop and report immediately. No diagnostic capture rerun until the owner approves it.
4. **Time:** if the total passes 60 minutes, stop at the next safe boundary (between runs) and report.
