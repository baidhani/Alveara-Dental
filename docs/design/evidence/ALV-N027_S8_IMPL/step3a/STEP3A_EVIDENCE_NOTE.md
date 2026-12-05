# ALV-N027 slice 8 step 3a: evidence note

- **Session:** CC-20261123-q4vn. **Date:** 2026-12-05.
- **Plan:** `ALV-N027_S8_IMPLEMENTATION_PLAN.md` revision 3, step 3 sub-step 3a (calendar, appointment, schedule and flow display sites).
- **Reviews (committed byte-unchanged in `.alveara/reviews/ALV-N027/`):** step 2 commit review R05 (`S8-STEP2-COMMIT-R05.md`, `0a0a4680…edda34`), 3a code review R01 (`S8-STEP3A-CODE-R01.md`, `a31193a5…`), correction review R02 (`S8-STEP3A-CORRECTION-R02.md`, `9ea529e3…`), failure review R03 (`S8-STEP3A-FAILURE-R03.md`, `5acfdc71…`), second gap review R04 (`S8-STEP3A-SECOND-GAP-R04.md`, `33997bcf…`), flow assertion review R05 (`S8-STEP3A-FLOW-ASSERTION-R05.md`, `178ba260…`), results review R06 (`S8-STEP3A-RESULTS-R06.md`, `1be156cf…`).
- **Hashes:** committed-blob SHA-256 (`git show <commit>:<path>`) is primary.
- **Scope of this evidence:** focused 3a runs only. **The full client suite has not run for 3a.**

## What 3a changes (display only; ISO data, keys, URLs, comparisons and date inputs unchanged)

- `calendarLayout.dayLabel`: weekday + the date in the practice format. Reaches the calendar day heading, the day-view column subtitles, "No working hours … on", "Next working day (…)", "Day calendar for …" and the flow board heading.
- `CalendarPage`: "Week of {from} to {to}"; the booking announcement now keeps the booked appointment in state and formats it at render (code review R01), so a format change re-renders it.
- `CalendarGrid`: the week grid's label; **the week-column date (line 59, inventory gap 1)**.
- `AppointmentHistory` (`when`), `AppointmentPanel` (step note, drawer "When"), `VisitCardView` ("Carried over from"), `SchedulePage` (booking confirmation; **"Appointments on {day}" (line 153, inventory gap 2)**).
- `useDateFormat()` added to `SchedulePage`, `CalendarGrid`, `CalendarPage`, `VisitCardView` (the hook check then reports 121 rendering components, 0 findings).

## Inventory gaps found during 3a (group C; not in proposal Appendix A)

1. `CalendarGrid.tsx:59` - the week view's column date (`subtitle: d`, raw ISO). Found by the S3a-K6 failure; fixed under failure review R03 (`subtitle: formatDateOnly(d)`; `key` and `day` stay ISO). The assertion at `Calendar.test.tsx:129` was already correct and stayed unchanged.
2. `SchedulePage.tsx:153` - the heading "Appointments on {day}" (raw ISO). Found by the search R03 asked for; fixed under second gap review R04 (`formatDateOnly(day)`; state and the date input stay ISO); its test `Schedule.test.tsx:153` now expects "Appointments on 01/15/2030".

Both slipped past the step 3 inventory because they display a plain day variable, not a `.startLocal`-style field.

## Runs, in order (each output kept)

| Run | Output | Result | Time | SHA-256 (committed blob) |
|---|---|---|---|---|
| S3a-0-typecheck | `S3a-0-typecheck.txt` | exit 0 | 10 s | `0f0acac3bc842c16a82b2720f44a35588c37819fce5b25b5fb1fc2b79ce30b1c` |
| S3a-1-guard | `S3a-1-guard.txt` | 10/10 | 8 s | `96d27fe2cafe0988d4fc5639bd8d153e80c4765f0123b44de544f2120c2a0d4e` |
| (list) | `S3a-1-hook-renderers.txt` | 121 components, 59 formatting functions, 0 findings | - | `3ff95daa54897c6e9ca4fc0ba06f8916d0074f21df4cb4e6d48bfb9080bdd991` |
| S3a-K6 | `S3a-K6.txt` | **97/98, failed** - inventory gap 1 | 33 s | `80e47990db9d610801c03466d0571e36ebff554975f1e098d91f02520b3ba241` |
| S3aR-0-typecheck | `S3aR-0-typecheck.txt` | exit 0 | 11 s | `121aebc5b985c6e9925b8c8dcff3c01a3c997a99a93a651274347bf263045476` |
| S3aR-1-guard | `S3aR-1-guard.txt` | 10/10 | 10 s | `49078a25e2d5ac145b685226ff2881408d5de778c185adc2385d76e47807924f` |
| (list) | `S3aR-1-hook-renderers.txt` | 121 components, 0 findings (identical to S3a-1) | - | `3ff95daa54897c6e9ca4fc0ba06f8916d0074f21df4cb4e6d48bfb9080bdd991` |
| S3aR-K6 | `S3aR-K6.txt` | 98/98 | 32 s | `d48b73dc3aff04c189c386bca741a8206c7027d69d2b1ac096d07822348d313e` |
| S3aR-K7 | `S3aR-K7.txt` | **28/30, failed** - two FlowBoard regex assertions | 26 s | `e5140b75bebe6dc7ec4d75a4e653c04758895c47f5f0f4fa3909a9bbacc2f89e` |
| S3aR2-K7 | `S3aR2-K7.txt` | 30/30 | 15 s | `3975fed36221897700493cad7a58c4640872753e13644a31f392757d75b50baf` |
| S3aR2-AppointmentReasonSteps | `S3aR2-AppointmentReasonSteps.txt` | 14/14 | 15 s | `5dae20682cf1923db069444ccef70eb11318ea0eac3276605ced656361afc145` |
| S3aR2-PatientFlow | `S3aR2-PatientFlow.txt` | 17/17 | 16 s | `76f90b9287a29b38c5cef687dd5d1060a5104276a033128961e7e7c615bda012` |

K6 = `calendarLayout.test.ts`, `AppointmentHistory.test.tsx`, `Calendar.test.tsx`, `Schedule.test.tsx`; K7 = `FlowBoard.test.tsx`.

## The three stops and their fixes

1. **Code review R01 (before any run):** the booking announcement stored pre-formatted text. Fixed as above, with a new `Calendar.test.tsx` test that books through the real form, changes MDY to DMY on the open page, and checks the same status element now reads "…, 14/01/2030 10:00–11:00." (time unchanged) and the heading "Monday 14/01/2030".
2. **S3a-K6 97/98:** inventory gap 1 (above).
3. **S3aR-K7 28/30:** `FlowBoard.test.tsx:447` and `:460` waited for the day heading with `{ name: /2030-01-15/ }`, a regex my assertion search missed. Updated to `/01\/15\/2030/` under flow assertion review R05 (same heading, the converted `dayLabel`); their other assertions unchanged.

## Assertion changes (each tied to its display site; same element and date, ISO -> MDY)

- Day-heading waits `/\d{4}-\d{2}-\d{2}/` -> `/\d{2}\/\d{2}\/\d{4}/`: `Calendar.test.tsx:31`, `:218`; `AppointmentReasonSteps.test.tsx:39`; `PatientFlow.test.tsx:37` (`dayLabel`).
- `Calendar.test.tsx`: day headings (54, 102, 105, 212, 228), "Week of" (126), week subtitles (129, `CalendarGrid:59`), "No working hours" (226), "Next working day" (227), drawer "When" (307, 429), history (436), step note (470).
- `AppointmentHistory.test.tsx:35`, `:42`; `calendarLayout.test.ts:35`, `:36`; `Schedule.test.tsx:104`, `:153`; `FlowBoard.test.tsx:112` (`formatDateOnly(earlier)`), `:447`, `:460`.

## Carried forward

- **Step 3c:** `ScheduleView.tsx:59` (the reports' day rows: `<th>{d.date}</th>` and the "show the records: …" button labels, raw ISO) is another missing site; its tests are `ReportsHubPage.test.tsx:198`, `:210`, `:220`. To be included in the 3c review.
- **U-094 (open scope question):** the billing timeline's "Completed procedure performed 2030-01-01" is a sentence built whole by the server (`BillingService.Timeline.cs:39`); it stays ISO after slice 8. Recorded in `docs/stabilization/UNASSIGNED_FINDINGS.md` for the owner's decision.
