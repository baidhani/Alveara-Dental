# ALV-N036 R01: changed files

Source and test paths changed from baseline `be49ccd` to implementation `c8698d4` (`git diff --name-status be49ccd c8698d4 -- src`; 54 paths). Every step commit also touched `PROGRESS.md` and its own evidence folder `docs/design/evidence/ALV-N036/s0`..`s5`.

| Commit | Step |
|---|---|
| `c9593c5` | ALV-N036 S0: move appointment mappings to Data/AppointmentModel.cs (owner exception E-1) |
| `4068cbb` | ALV-N036 S1: replacement migration, service, route and manual-link lock |
| `cba3bb1` | ALV-N036 S2: reports exclude replaced originals |
| `a56d388` | ALV-N036 S3: client replace step, link display and Replaced wording |
| `044a052` | ALV-N036 S4: real-backend walkthrough, API tests, replay and rollback tests |
| `2f1877f` | ALV-N036 S5: race tests, plan-edit version tests, negative controls; plan edits hold the plan row (F-1, F-2) |
| `c8698d4` | ALV-N036 S5b: refusal tests per guard code and availability reason, plan link kept |

| Status | Path |
|---|---|
| A | `src/Alveara.Api.Tests/AppointmentReplacementApiTests.cs` |
| A | `src/Alveara.Api.Tests/AppointmentReplacementMigrationTests.cs` |
| A | `src/Alveara.Api.Tests/AppointmentReplacementPlanLinkTests.cs` |
| A | `src/Alveara.Api.Tests/AppointmentReplacementPlanRaceTests.cs` |
| A | `src/Alveara.Api.Tests/AppointmentReplacementRaceTests.cs` |
| A | `src/Alveara.Api.Tests/AppointmentReplacementRefusalTests.cs` |
| A | `src/Alveara.Api.Tests/AppointmentReplacementTests.cs` |
| M | `src/Alveara.Api.Tests/RealMigrationInventory.cs` |
| M | `src/Alveara.Api.Tests/RealMigrationInventoryTests.cs` |
| A | `src/Alveara.Api.Tests/ReplaceFingerprintTests.cs` |
| A | `src/Alveara.Api.Tests/ReplacementRaceSupport.cs` |
| A | `src/Alveara.Api.Tests/ReplacementReportTests.cs` |
| A | `src/Alveara.Api.Tests/TreatmentPlanEditVersionTests.cs` |
| M | `src/Alveara.Api.Tests/VisitActionsTests.cs` |
| M | `src/Alveara.Api/Architecture/Reporting/CancellationDrillService.cs` |
| M | `src/Alveara.Api/Architecture/Reporting/CancellationReportService.cs` |
| M | `src/Alveara.Api/Architecture/Reporting/MetricsService.cs` |
| M | `src/Alveara.Api/Architecture/Reporting/ProviderActivityDrillService.cs` |
| M | `src/Alveara.Api/Architecture/Reporting/ProviderActivityReportService.cs` |
| M | `src/Alveara.Api/Architecture/Reporting/ReportResult.cs` |
| M | `src/Alveara.Api/Architecture/Scheduling/Appointment.cs` |
| A | `src/Alveara.Api/Architecture/Scheduling/AppointmentReplacementService.cs` |
| M | `src/Alveara.Api/Architecture/Scheduling/AppointmentViews.cs` |
| M | `src/Alveara.Api/Architecture/Scheduling/BookingTreatmentLinks.cs` |
| A | `src/Alveara.Api/Architecture/Scheduling/ReplaceFingerprint.cs` |
| A | `src/Alveara.Api/Architecture/Scheduling/ReplacementPlanLinks.cs` |
| M | `src/Alveara.Api/Architecture/Scheduling/SchedulingGuards.cs` |
| M | `src/Alveara.Api/Architecture/Scheduling/SchedulingModels.cs` |
| M | `src/Alveara.Api/Architecture/Scheduling/VisitActions.cs` |
| M | `src/Alveara.Api/Architecture/Treatment/TreatmentPlanService.Items.cs` |
| M | `src/Alveara.Api/Architecture/Treatment/TreatmentPlanService.Links.cs` |
| M | `src/Alveara.Api/Architecture/Treatment/TreatmentPlanService.States.cs` |
| M | `src/Alveara.Api/Architecture/Treatment/TreatmentPlanService.cs` |
| M | `src/Alveara.Api/Controllers/AppointmentsController.cs` |
| M | `src/Alveara.Api/Data/AlveraDbContext.cs` |
| A | `src/Alveara.Api/Data/AppointmentModel.cs` |
| A | `src/Alveara.Api/Migrations/20261211041321_AddAppointmentReplacement.Designer.cs` |
| A | `src/Alveara.Api/Migrations/20261211041321_AddAppointmentReplacement.cs` |
| M | `src/Alveara.Api/Migrations/AlveraDbContextModelSnapshot.cs` |
| M | `src/Alveara.Api/Program.cs` |
| A | `src/alveara-client/e2e/replace-appointment-real-backend.spec.ts` |
| M | `src/alveara-client/playwright.config.ts` |
| A | `src/alveara-client/playwright.replace-appointment.config.ts` |
| M | `src/alveara-client/src/pages/calendar/AppointmentHistory.tsx` |
| M | `src/alveara-client/src/pages/calendar/AppointmentPanel.tsx` |
| M | `src/alveara-client/src/pages/calendar/CalendarGrid.tsx` |
| A | `src/alveara-client/src/pages/calendar/ReplaceStep.test.tsx` |
| A | `src/alveara-client/src/pages/calendar/ReplaceStep.tsx` |
| A | `src/alveara-client/src/pages/calendar/ReplacementLink.tsx` |
| M | `src/alveara-client/src/pages/calendar/calendarLayout.ts` |
| M | `src/alveara-client/src/pages/reports/CancellationsView.tsx` |
| M | `src/alveara-client/src/services/reportsApi.ts` |
| M | `src/alveara-client/src/services/schedulingApi.ts` |
| M | `src/alveara-client/src/services/visitsApi.ts` |

Line counts at `c8698d4`: `AlveraDbContext.cs` 722 (was 787; E-1), `Data/AppointmentModel.cs` 94, `AppointmentReplacementService.cs` 234, `AppointmentsController.cs` 212, `TreatmentPlanService.cs` 217, `AppointmentPanel.tsx` 437. No file over 600 lines was created or grown except the migration Designer and model snapshot (generated).
