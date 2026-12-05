# ALV-N027 slice 8 Step 3a correction — review R02

- Date: 2026-12-04
- Tree reviewed: local main at `016ee81`, uncommitted Step 3a changes
- Decision: **GO for the proposed Step 3a focused run set only.** Commit, push and checkpoint are separate decisions.

The R01 blocking issue is corrected in `CalendarPage.tsx`: booking stores the raw `Appointment`, and the status text formats its date during render. `CalendarPage` subscribes through `useDateFormat()`, so a setting change rerenders both the announcement and day heading. The booking callback still keeps the ISO day for state and URL use.

The new `Calendar.test.tsx` case books through the form, checks the MDY announcement, changes the format to DMY on the mounted page, then checks the same status element and the day heading. It pins the same 10:00–11:00 time in both formats. The type check and plain-Node authoring check are reported clean but are not substitutes for the proposed saved test runs.

Run, separately with saved output: type check; hard date-format guard and hook check with renderer list; K6; K7; `AppointmentReasonSteps`; `PatientFlow`. Stop on any failure or unexplained result and retain the output. This approval does not extend to a full suite, commit, push or checkpoint.
