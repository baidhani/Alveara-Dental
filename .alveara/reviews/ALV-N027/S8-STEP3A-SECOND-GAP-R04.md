# ALV-N027 slice 8 Step 3a second inventory gap — review R04

- Date: 2026-12-05
- Decision: **GO for the one-line Schedule heading and assertion changes, then the proposed focused resume runs.** Commit, push and checkpoint remain separate decisions.

The correction approved by R03 is present: `CalendarGrid.tsx` formats only the visible week-column subtitle; its key and day remain ISO. A read-only scan of the calendar, flow and scheduling renderers confirms another raw date display at `SchedulePage.tsx:153`: `Appointments on {day}`. The page already subscribes through `useDateFormat()` and imports `formatDateOnly`. Change that heading to `Appointments on {formatDateOnly(day)}`. In `Schedule.test.tsx:153`, retain the same heading and date, changing only its expected text to `Appointments on 01/15/2030`. Keep state and date input values ISO.

Record both `CalendarGrid.tsx:59` and `SchedulePage.tsx:153` as group C inventory gaps in Step 3a evidence. Retain the failed `S3a-K6` output and do not overwrite it. After the exact changes above, run the type check, hard guard and hook check with renderer list, K6, K7, `AppointmentReasonSteps`, and `PatientFlow` separately with saved output. Stop on any failure or unexplained result. This review does not approve a full suite, commit, push or checkpoint.
