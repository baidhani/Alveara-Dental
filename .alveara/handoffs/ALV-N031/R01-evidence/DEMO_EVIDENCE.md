# ALV-N031 R01: demo evidence

Real application (ChainHost under Test, `-DatabaseState SetUp`, disposable `AlveraWalk_*` database), Chromium, runner `scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.confirmation-reminders.config.ts -InjectedClockUtc 2030-01-14T13:30:00Z -ClockControl -ConfirmationReminderPollSeconds 3`, launched with `powershell -Command` and `Set-Location -LiteralPath`. Run **r4: 5/5 in 28.5 s** (`docs/design/evidence/ALV-N031/s4/walkthrough-r4/`). Serial, stops at the first failure. Runs r1-r3 are kept (`walkthrough-r1..r3*`); r3's CHECK 1 pass is not counted (it read only read notices).

Clock moves (`walkthrough-r4/clock-advances.jsonl`, no token): Mon 2030-01-14 07:30 Chicago -> +1475 min Tue 08:05 -> +2880 min Thu 08:05.

| Test | What it shows | Screenshot |
|---|---|---|
| SETUP | practice information, location, room, exam type, Dr. Rivera Mon-Fri 08-17, patients Ann and Bo; Ann Fri 2030-01-18 10:00, Bo Mon 2030-01-21 10:00 | - |
| CHECK 1 | paused message; another change moves the calendar to version 2, the admin's confirm of version 1 is refused with the reload prompt; Tue 08:05 passes unconfirmed: no confirmation notice (unread or read); reload, confirm version 2, paused message gone; nothing sent that day | `check1-a-stale-confirm-refused.png`, `check1-b-confirmed-version-2.png` |
| CHECK 2 | Thu 08:05: reminder (Open, Important, unread) for Ann and a summary (Sat 19 - Mon 21); banner "You have an important notification."; badge "Not yet confirmed" | `check2-banner-and-open-reminder.png` |
| CHECK 3 | Ann's visit moved to Confirmed: Important count 1 -> 0, item "Confirmed" without "Important:", banner gone | `check3-confirmed-not-important.png` |
| CHECK 4 | admin closes Mon 2030-01-21; the summary opened from the notification centre lands on `from=2030-01-19&to=2030-01-21` and lists Bo, "Not yet confirmed" | `check4-a-calendar-edited.png`, `check4-b-summary-full-range.png` |

Default path: `notifications-real-backend` without `-ClockControl`, **13/13**, runner line "Clock control: disabled (advance route answers 404)" (`s4/default-path-notifications.txt`).

All six screenshots were opened and checked: application screens only, no password, temporary password or token.
