# ALV-N032 R01: demo evidence

**Setup:**
- the real application (ChainHost under Test, `-DatabaseState SetUp`, a disposable `AlveraWalk_*` database) in Chromium;
- runner: `scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.late-no-show.config.ts -OutputVariable LATE_E2E_OUT -OutputDir <absolute path> -InjectedClockUtc 2030-01-14T13:30:00Z -ClockControl -LateNoShowPollSeconds 3`, launched through `powershell -Command` with `Set-Location -LiteralPath`;
- the checks run in order and stop at the first failure.

**Result of record: r8, 5/5 in 51.3 s (78 s including the build)**, in `docs/design/evidence/ALV-N032/s5/walkthrough-r8/`, on the final spec. The S4 runs are kept:
- r1-r3 failed: the guard refused an UPDATE of the session row, so the test switched to an INSERT; the spec jumped past the notice window;
- r4 and r5 passed 5/5.

The S5 runs are kept with their reasons:
- r6: my relative `-OutputDir`; the host could not write its clock log, so clock advances answered 500;
- r7: my new assertion expected the number 0, but the API returns `"0.00"`.

**Clock moves** (`walkthrough-r8/clock-advances.jsonl`: run id, times and minutes only, no token). Mon 2030-01-14, Chicago time: 07:30 -> +45 min 08:15 -> +20 min 08:35 -> +5 min 08:40 -> +30 min 09:10 -> +21 min 09:31.

**Arrangement:** the spec inserts one `AuditSessions` row for the desk user on the injected day. Sign-in stamps the real clock, so without this row the desk would not count as signed in today. Nothing that already exists is changed.

| Test | What it shows | Screenshot |
|---|---|---|
| SETUP | Practice, provider with weekday hours, and patients Ann (08:00) and Bo (09:00) on the injected day | - |
| CHECK 1 | At 08:15 Ann is late and the desk has an Open late notice while automatic no-show is off. At 08:35 nothing is marked. The admin turns on automatic no-show and the $25 fee (the panel states the effect in words, "On since ..."). At 08:40 Ann's appointment, which started before the cutoff, is never marked | `check1-settings-turned-on.png` |
| CHECK 2 | At 09:10 Bo shows the Late badge on the calendar and the visit board; the desk's bell counts Bo's notice as Important and Open ("Not arrived yet") | `check2-a-calendar-late.png`, `check2-b-board-late.png`, `check2-c-notices-open.png` |
| CHECK 3 | At 09:31 Bo is a no-show: the history says "No-show (automatic)" by System, Bo's notice is Resolved, and Bo's account has "No-show fee - appointment 01/14/2030 9:00 AM", $25.00, recorded by "System (automatic no-show)" | `check3-a-history-automatic.png` (shows the appointment panel with No-show and "No-show at 9:31"; the history rows are below the panel's fold, so the "No-show (automatic)" / System row is asserted by the spec in the page, not visible in the screenshot), `check3-b-fee-on-ledger.png` |
| CHECK 4 | The admin reverses the fee with a reason. Balance $0.00; ledger verification consistent; report lines NoShowFees 25 and NoShowFeeReversals -25, reconciled; net production 0; the drill-down opens 1 entry. **New in S5:** the server's aging has 0 open charges, and the page's aging panel is gone once its reload settles (U-114 closed) | `check4-a-fee-reversed.png`, `check4-b-aging-settled.png` |

**Disclosed weakness:** CHECK 4 first clicks Reverse with no reason and expects a "reason" text. That step does not prove the server refuses a reversal without a reason. The proof is the direct server test cited under AC-6.

**Screenshots checked:** all eight r8 screenshots and all seven of S4 r5 were opened. They show application screens with synthetic patients and generated test users only; no password, temporary password or token appears. The r4 screenshots (7, same screens as r5) and those of the failed run r7 (7) were covered by the text scan of the package only and were not opened.
