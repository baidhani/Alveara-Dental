# ALV-N032 R01: changed files

Source, test and script paths changed from baseline `f5ec3ef` to implementation `03349ff` (`git diff --name-status f5ec3ef 03349ff -- src scripts`; 84 paths). Every step commit also touched `PROGRESS.md` and its own evidence folder under `docs/design/evidence/ALV-N032/`; S5 also touched `docs/design/ALV-N027_FORM_INVENTORY.md` (row 47c) and `docs/stabilization/UNASSIGNED_FINDINGS.md` (U-113 assigned, U-114 recorded and closed).

| Commit | Step |
|---|---|
| `aed3fd1` | ALV-N032 S1: late and no-show schema and settings |
| `f855b89` | ALV-N032 S2: late-arrival and automatic no-show job |
| `03ec914` | ALV-N032 S2b: complete S2 coverage, shared no-show write, skip counts |
| `a35527a` | ALV-N032 S3: no-show fee posting and ledger consumers |
| `540a652` | ALV-N032 S3b: Late flag, late-notice state, history label, fee-line drill |
| `330c59e` | ALV-N032 S4: client labels, Late badge, notice states, settings panel, walkthrough |
| `03349ff` | ALV-N032 S5: negative controls, NC7 fee-on race test, panel classification, mocked-run exclusion |

| Status | Path | Lines at `03349ff` |
|---|---|---|
| M | `scripts/Invoke-RealBackendWalkthrough.ps1` | 277 |
| M | `src/Alveara.Api.Tests/FinancialReportsApiTests.cs` | 108 |
| M | `src/Alveara.Api.Tests/FinancialReportsTests.cs` | 316 |
| A | `src/Alveara.Api.Tests/LateNoShowFeeJobTests.cs` | 257 |
| A | `src/Alveara.Api.Tests/LateNoShowFeeLedgerTests.cs` | 230 |
| A | `src/Alveara.Api.Tests/LateNoShowFeeReversalApiTests.cs` | 97 |
| A | `src/Alveara.Api.Tests/LateNoShowFeeTestBase.cs` | 127 |
| A | `src/Alveara.Api.Tests/LateNoShowJobCoverageTests.cs` | 466 |
| A | `src/Alveara.Api.Tests/LateNoShowJobTests.cs` | 523 |
| A | `src/Alveara.Api.Tests/LateNoShowSchemaTests.cs` | 220 |
| A | `src/Alveara.Api.Tests/LateNoShowSettingsTests.cs` | 226 |
| A | `src/Alveara.Api.Tests/LateNoShowViewsTests.cs` | 189 |
| M | `src/Alveara.Api.Tests/ReversibleNotificationVisibilityMigrationTests.cs` | 187 |
| A | `src/Alveara.Api/Architecture/Billing/AuditReversalRefusalAttribute.cs` | 43 |
| M | `src/Alveara.Api/Architecture/Billing/BillingAccount.cs` | 168 |
| M | `src/Alveara.Api/Architecture/Billing/BillingLedgerMath.cs` | 176 |
| M | `src/Alveara.Api/Architecture/Billing/BillingRules.cs` | 162 |
| M | `src/Alveara.Api/Architecture/Billing/BillingService.Corrections.cs` | 194 |
| M | `src/Alveara.Api/Architecture/Billing/BillingService.Ledger.cs` | 217 |
| A | `src/Alveara.Api/Architecture/Billing/BillingService.NoShowFee.cs` | 58 |
| M | `src/Alveara.Api/Architecture/Billing/BillingService.Queries.cs` | 83 |
| M | `src/Alveara.Api/Architecture/Billing/BillingService.Timeline.cs` | 84 |
| M | `src/Alveara.Api/Architecture/Billing/BillingService.cs` | 234 |
| M | `src/Alveara.Api/Architecture/Billing/FinancialDocumentBuilder.cs` | 196 |
| M | `src/Alveara.Api/Architecture/Billing/FinancialDocumentPdf.cs` | 81 |
| M | `src/Alveara.Api/Architecture/Configuration/ConfigurationEntities.cs` | 167 |
| M | `src/Alveara.Api/Architecture/Configuration/ConfigurationSupport.cs` | 121 |
| A | `src/Alveara.Api/Architecture/LateNoShow/LateArrival.cs` | 39 |
| A | `src/Alveara.Api/Architecture/LateNoShow/LateNoShowHostedService.cs` | 42 |
| A | `src/Alveara.Api/Architecture/LateNoShow/LateNoShowRules.cs` | 36 |
| A | `src/Alveara.Api/Architecture/LateNoShow/LateNoShowService.cs` | 236 |
| A | `src/Alveara.Api/Architecture/LateNoShow/LateNoShowSettingsService.cs` | 72 |
| A | `src/Alveara.Api/Architecture/LateNoShow/LateNoticeState.cs` | 35 |
| M | `src/Alveara.Api/Architecture/Notifications/NotificationEntities.cs` | 120 |
| M | `src/Alveara.Api/Architecture/Notifications/NotificationService.cs` | 208 |
| M | `src/Alveara.Api/Architecture/Reporting/FinancialDrillService.cs` | 83 |
| M | `src/Alveara.Api/Architecture/Reporting/FinancialLedger.cs` | 130 |
| M | `src/Alveara.Api/Architecture/Scheduling/Appointment.cs` | 190 |
| M | `src/Alveara.Api/Architecture/Scheduling/AppointmentManager.cs` | 225 |
| M | `src/Alveara.Api/Architecture/Scheduling/AppointmentViews.cs` | 88 |
| A | `src/Alveara.Api/Architecture/Scheduling/NoShowWriter.cs` | 36 |
| M | `src/Alveara.Api/Architecture/Scheduling/SchedulingModels.cs` | 76 |
| M | `src/Alveara.Api/Controllers/BillingController.cs` | 156 |
| A | `src/Alveara.Api/Controllers/LateNoShowSettingsController.cs` | 51 |
| M | `src/Alveara.Api/Data/AppointmentModel.cs` | 96 |
| M | `src/Alveara.Api/Data/BillingModel.cs` | 167 |
| M | `src/Alveara.Api/Data/NotificationModel.cs` | 159 |
| M | `src/Alveara.Api/Data/PracticeSettingsModel.cs` | 85 |
| A | `src/Alveara.Api/Migrations/20261211161237_AddLateArrivalAndNoShow.Designer.cs` | 11871 |
| A | `src/Alveara.Api/Migrations/20261211161237_AddLateArrivalAndNoShow.cs` | 414 |
| M | `src/Alveara.Api/Migrations/AlveraDbContextModelSnapshot.cs` | 11868 |
| M | `src/Alveara.Api/Program.cs` | 529 |
| A | `src/alveara-client/e2e/late-no-show-real-backend.spec.ts` | 274 |
| M | `src/alveara-client/playwright.config.ts` | 61 |
| A | `src/alveara-client/playwright.late-no-show.config.ts` | 20 |
| M | `src/alveara-client/src/ConfirmationReminders.test.tsx` | 181 |
| A | `src/alveara-client/src/LateNoShow.test.tsx` | 223 |
| A | `src/alveara-client/src/components/LateBadge.css` | 18 |
| A | `src/alveara-client/src/components/LateBadge.tsx` | 17 |
| M | `src/alveara-client/src/pages/billing/BillingApplyForm.tsx` | 75 |
| M | `src/alveara-client/src/pages/billing/BillingDocumentView.tsx` | 75 |
| M | `src/alveara-client/src/pages/billing/BillingLedger.tsx` | 86 |
| M | `src/alveara-client/src/pages/billing/BillingMoveForm.tsx` | 118 |
| M | `src/alveara-client/src/pages/billing/BillingPaymentForm.tsx` | 132 |
| M | `src/alveara-client/src/pages/billing/BillingReverseForm.tsx` | 69 |
| M | `src/alveara-client/src/pages/billing/billingLedgerView.ts` | 70 |
| M | `src/alveara-client/src/pages/calendar/AppointmentHistory.tsx` | 90 |
| M | `src/alveara-client/src/pages/calendar/Calendar.css` | 368 |
| M | `src/alveara-client/src/pages/calendar/CalendarGrid.tsx` | 178 |
| M | `src/alveara-client/src/pages/configuration/CalendarRemindersTab.tsx` | 57 |
| A | `src/alveara-client/src/pages/configuration/LateNoShowSettingsPanel.tsx` | 116 |
| M | `src/alveara-client/src/pages/flow/FlowBoard.css` | 301 |
| M | `src/alveara-client/src/pages/flow/VisitCardView.tsx` | 135 |
| M | `src/alveara-client/src/pages/notifications/NotificationsPage.tsx` | 117 |
| A | `src/alveara-client/src/pages/notifications/noticeState.ts` | 8 |
| M | `src/alveara-client/src/pages/reports/CollectionsView.tsx` | 61 |
| M | `src/alveara-client/src/pages/reports/MoreRecords.tsx` | 77 |
| M | `src/alveara-client/src/pages/reports/ProductionView.tsx` | 68 |
| M | `src/alveara-client/src/pages/reports/reportFormat.ts` | 80 |
| M | `src/alveara-client/src/services/billingApi.ts` | 232 |
| A | `src/alveara-client/src/services/lateNoShowApi.ts` | 48 |
| M | `src/alveara-client/src/services/notificationsApi.ts` | 90 |
| M | `src/alveara-client/src/services/schedulingApi.ts` | 241 |
| M | `src/alveara-client/src/test/formPresentationAllowlist.json` | 999 |
