# ALV-N031 R01: changed files

Source, test and script paths changed from baseline `01e824c` to implementation `3d2da73` (`git diff --name-status 01e824c 3d2da73 -- src scripts`; 44 paths). Every step commit also touched `PROGRESS.md` and its own evidence folder.

| Commit | Step |
|---|---|
| `2e41954` | ALV-N031 S1: practice calendar, confirmation reminder settings, schema migration |
| `8474cd4` | ALV-N031 S2: confirmation reminder job |
| `277de4b` | ALV-N031 S3: reminder display state, counts, banner, confirmation link and list |
| `1ebac74` | ALV-N031 S4: calendar and reminder screens, notification badges, confirmation list, walkthrough |
| `3d2da73` | ALV-N031 S5: negative controls, T-5b duplicate-key fallback, mocked-run exclusion |

| Status | Path | Lines |
|---|---|---|
| M | `scripts/Invoke-RealBackendWalkthrough.ps1` | 269 |
| A | `src/Alveara.Api.Tests/BusinessCalendarTests.cs` | 71 |
| A | `src/Alveara.Api.Tests/ConfirmationReminderDisplayTests.cs` | 195 |
| A | `src/Alveara.Api.Tests/ConfirmationReminderJobTests.cs` | 299 |
| A | `src/Alveara.Api.Tests/ConfirmationReminderSchemaTests.cs` | 126 |
| A | `src/Alveara.Api.Tests/ConfirmationReminderSettingsTests.cs` | 183 |
| A | `src/Alveara.Api.Tests/PracticeCalendarTests.cs` | 213 |
| M | `src/Alveara.Api.Tests/ReversibleNotificationVisibilityMigrationTests.cs` | 186 |
| M | `src/Alveara.Api.Tests/StaffInactivationNotificationSchemaTests.cs` | 147 |
| M | `src/Alveara.Api/Architecture/Configuration/ConfigurationEntities.cs` | 157 |
| M | `src/Alveara.Api/Architecture/Configuration/ConfigurationSupport.cs` | 119 |
| A | `src/Alveara.Api/Architecture/Configuration/ConfirmationReminderSettingsService.cs` | 62 |
| A | `src/Alveara.Api/Architecture/Configuration/PracticeCalendarEntities.cs` | 59 |
| A | `src/Alveara.Api/Architecture/Configuration/PracticeCalendarService.cs` | 184 |
| A | `src/Alveara.Api/Architecture/ConfirmationReminders/BusinessCalendar.cs` | 76 |
| A | `src/Alveara.Api/Architecture/ConfirmationReminders/ConfirmationListService.cs` | 67 |
| A | `src/Alveara.Api/Architecture/ConfirmationReminders/ConfirmationReminderHostedService.cs` | 42 |
| A | `src/Alveara.Api/Architecture/ConfirmationReminders/ConfirmationReminderService.cs` | 132 |
| A | `src/Alveara.Api/Architecture/ConfirmationReminders/ConfirmationReminderState.cs` | 33 |
| M | `src/Alveara.Api/Architecture/Notifications/NotificationEntities.cs` | 115 |
| M | `src/Alveara.Api/Architecture/Notifications/NotificationService.cs` | 190 |
| M | `src/Alveara.Api/Architecture/Notifications/NotificationViews.cs` | 67 |
| A | `src/Alveara.Api/Controllers/ConfirmationListController.cs` | 41 |
| A | `src/Alveara.Api/Controllers/PracticeCalendarController.cs` | 94 |
| M | `src/Alveara.Api/Data/AlveraDbContext.cs` | 711 |
| M | `src/Alveara.Api/Data/NotificationModel.cs` | 153 |
| A | `src/Alveara.Api/Data/PracticeSettingsModel.cs` | 74 |
| A | `src/Alveara.Api/Migrations/20261211124856_AddConfirmationReminders.Designer.cs` | 11799 |
| A | `src/Alveara.Api/Migrations/20261211124856_AddConfirmationReminders.cs` | 356 |
| M | `src/Alveara.Api/Migrations/AlveraDbContextModelSnapshot.cs` | 11796 |
| M | `src/Alveara.Api/Program.cs` | 526 |
| A | `src/alveara-client/e2e/confirmation-reminders-real-backend.spec.ts` | 200 |
| M | `src/alveara-client/playwright.config.ts` | 61 |
| A | `src/alveara-client/playwright.confirmation-reminders.config.ts` | 20 |
| M | `src/alveara-client/src/App.tsx` | 401 |
| A | `src/alveara-client/src/ConfirmationReminders.test.tsx` | 159 |
| M | `src/alveara-client/src/pages/ConfigurationHubPage.tsx` | 91 |
| A | `src/alveara-client/src/pages/configuration/CalendarRemindersTab.tsx` | 50 |
| A | `src/alveara-client/src/pages/configuration/PracticeCalendarPanel.tsx` | 122 |
| A | `src/alveara-client/src/pages/configuration/ReminderSettingsPanel.tsx` | 69 |
| M | `src/alveara-client/src/pages/notifications/NotificationsPage.tsx` | 114 |
| A | `src/alveara-client/src/pages/scheduling/ConfirmationListPage.tsx` | 64 |
| A | `src/alveara-client/src/services/confirmationRemindersApi.ts` | 60 |
| M | `src/alveara-client/src/services/notificationsApi.ts` | 90 |

Generated migration files (Designer, snapshot) are exempt from the size rule. `AlveraDbContext.cs` 711 (one-time ALV-N031 exception); `Program.cs` 526 (owner 600-line rule).
