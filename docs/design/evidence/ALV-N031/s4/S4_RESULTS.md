# ALV-N031 S4 - client, runner clock control, real-backend walkthrough

Date: 2026-12-11. Session CC-20261123-q4vn. Owner Go for S4 and for the opt-in runner switch (2026-12-11). S3 evidence (initial failures, final 66/66) is unchanged in ../s3/.

## Built
- Client: services/confirmationRemindersApi.ts; Configuration tab "Calendar and reminders" (CalendarRemindersTab, PracticeCalendarPanel, ReminderSettingsPanel) with the paused message,
  versioned calendar edits/confirm (409 calendar_changed -> reload prompt) and a "save the practice information first" state; NotificationsPage kind labels, displayPriority,
  reminder-state badges, "Open confirmations"; ConfirmationListPage at /schedule/confirmations (ViewSchedule).
- Runner: scripts/Invoke-RealBackendWalkthrough.ps1 `-ClockControl` (OFF by default; needs -InjectedClockUtc; fresh 32-byte token per run given only to the chain host and the
  Playwright process; advances logged to <OutputDir>/clock-advances.jsonl without the token) and `-ConfirmationReminderPollSeconds` (this run only). Every run now probes the
  advance route without a token: 404 expected when off, 403 when on; anything else stops the run.
- Walkthrough: e2e/confirmation-reminders-real-backend.spec.ts + playwright.confirmation-reminders.config.ts (serial, maxFailures 1).

## Runs (all output kept)
| Run | Result | Time (UTC) | Note |
|---|---|---|---|
| vitest-r1.txt | 18/18 | 14:21:25-14:21:33 | new tests + Notifications.test.tsx |
| vitest-r2-neighbours.txt | 72/72 | 14:21:52-14:22:11 | hub, gating, wording guard, setup wizard, unsaved navigation |
| walkthrough-r1 | SETUP failed (409) | -14:37:54 | fixture fault: both patients shared DOB and phone (duplicate refused) |
| walkthrough-r2 | CHECK 1 failed | -14:38:43 | fresh DB had no practice row: tab showed an editable calendar at version 0. Product fix: tab now says to save practice information first (+ vitest); spec saves practice info |
| vitest-r3.txt | 10/10 | | adds the not-configured test |
| walkthrough-r3 | CHECK 2 failed | -14:40:49 | spec fault: helper read only status=history (= READ notices). CHECK 1's "nothing sent" asserts in r3 therefore proved nothing; r3's CHECK 1 pass is NOT counted |
| walkthrough-r4 | **5/5** (28.5 s) | 14:41:30-14:41:59 | helper reads unread + history. All four owner checks pass |
| default-path-notifications | **13/13** (45.1 s) | 14:42:07-14:43:17 | runner without -ClockControl: "Clock control: disabled (advance route answers 404)"; also covers the NotificationsPage change |

tsc -p tsconfig.app.json --noEmit: clean.

## Owner checks (walkthrough-r4)
1. Paused until the reviewed version is confirmed: paused message shown; a calendar change by someone else (v1->v2) makes the admin's confirm of v1 refused (check1-a);
   Tue 08:05 opening passes unconfirmed -> no confirmation notice (unread or read); reload, confirm v2 -> paused message gone (check1-b); nothing sent on the confirmation day.
2. Thu 08:05: reminder (Open, Important, unread) + summary sent; banner "You have an important notification." and badge "Not yet confirmed" (check2).
3. Visit moved to Confirmed: unreadImportant 1 -> 0, item shows "Confirmed" without "Important:", banner gone (check3).
4. Admin closes Mon 2030-01-21 (check4-a); the summary opened from the notification centre lands on from=2030-01-19&to=2030-01-21 and lists Bo Bridge (check4-b).

## Token handling
clock-advances.jsonl holds run id, times and minutes only. Scan of this folder: 0 64-hex strings, no file contains "Control-Token"/"CHAIN_CONTROL_TOKEN". The token is never printed.
