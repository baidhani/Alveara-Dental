# ALV-N032 R02: changed files (03349ff..299ea15, implementation only)

The handoff and review records between those commits (`1933ad0`, `e6f6d47`) are bookkeeping and are not listed.

| Change | Path | +/- |
|---|---|---|
| M | `src/Alveara.Api/Architecture/Notifications/NotificationViews.cs` | +6 -1 (view fields `AppointmentTime`, `HasBoardLink`; `BoardLinkTarget`) |
| M | `src/Alveara.Api/Architecture/Notifications/NotificationService.cs` | +17 -1 (list fields; `BoardLinkAsync`) |
| M | `src/Alveara.Api/Controllers/ConfirmationListController.cs` | +6 -1 (`GET api/notifications/{id}/board-link`, ViewSchedule) |
| M | `src/Alveara.Api.Tests/LateNoShowViewsTests.cs` | +30 (219 lines) |
| A | `src/Alveara.Api.Tests/LateNoticeBoardLinkApiTests.cs` | +64 |
| M | `src/alveara-client/src/services/notificationsApi.ts` | +6 |
| M | `src/alveara-client/src/pages/notifications/NotificationsPage.tsx` | +8 -5 |
| M | `src/alveara-client/src/pages/flow/FlowBoardPage.tsx` | +5 -1 |
| A | `src/alveara-client/src/pages/flow/boardDay.ts` | +7 |
| A | `src/alveara-client/src/LateNoticeBoardLink.test.tsx` | +63 |
| M | `src/alveara-client/e2e/late-no-show-real-backend.spec.ts` | +11 -2 |
| A | `docs/design/evidence/ALV-N032/r02/walkthrough-r9.log`, `walkthrough-r9/*` (8 png, evidence.json, clock-advances.jsonl) | evidence |

No migration, no schema change, no new dependency.
