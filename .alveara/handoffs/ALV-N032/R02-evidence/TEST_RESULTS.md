# ALV-N032 R02: test results (focused, on 299ea15)

| Run | Route | Expected | Actual | Result | Log (SHA-256) |
|---|---|---|---|---|---|
| Server focused: LateNoShowViewsTests (7), LateNoticeBoardLinkApiTests (1), NotificationApiTests (24) | `dotnet test --filter ...` | < 5 min | 3.0 min | **32/32** | `server-focused.log` (`5ab32080...b9b4`) |
| Server: ConfirmationReminderDisplayTests (confirmation-link route in the changed controller) | `dotnet test --filter ...` | < 2 min | 53 s | **4/4** | `server-confirmation-link.log` (`2ec47904...0403`) |
| Client type check | `tsc -p tsconfig.app.json --noEmit` | < 1 min | ~20 s | clean | (no output) |
| Client build | `vite build` | < 1 min | < 1 s build | passes (chunk-size warning, as before) | - |
| Client focused vitest: LateNoticeBoardLink, LateNoShow, ConfirmationReminders, pages/notifications, pages/flow | `vitest run ...` | < 1 min | ~6 s | **77/77** (9 files) | `client-focused-vitest.log` (`9ac1a3b6...51c`) |
| Real-backend walkthrough r9 | `Invoke-RealBackendWalkthrough.ps1 -Config playwright.late-no-show.config.ts -OutputDir <absolute> -InjectedClockUtc 2030-01-14T13:30:00Z -ClockControl -LateNoShowPollSeconds 3` | < 5 min | 81 s | **5/5** | `docs/design/evidence/ALV-N032/r02/walkthrough-r9.log` (`23199f58...c9ae`) |

The filter also named `ConfirmationList*`; it matched no class, so the confirmation-link tests were run separately under their real class name. The 32-test server group and vitest were each run twice on the final tree: first during development, then again to save the logs. Both runs passed. The first server run had failed once on a test-setup clash: two notices booked the same 09:00 slot. Fixed in the test before the commit; no product change.

## r9 artefacts (SHA-256 of the committed blobs; the working copies of the text files carry CRLF and hash differently)
| File | SHA-256 |
|---|---|
| check2-c-notices-open.png | `fc0b7bef07bc517a73fbaa686c254fbf47f260d1d7f254eee605deaf86635339` |
| check2-d-notice-opens-board.png | `66d1d457541caac938d53254c90a1020745ba5124494d620cd51eac036180da3` |
| evidence.json | `6736247a8e68f8224b5ebd5d7c908ce03112c75d9478e473f00441e76dedb042` |
| clock-advances.jsonl | `6135597448e4abe687aa4632be5c8bf6e6fac29bf7140e8151834e27a281fcb4` |

Carried forward from R01 (not rerun): the job, fee, ledger, schema and settings groups, the 12 negative controls, the full client vitest of record, and walkthroughs r1-r8.
