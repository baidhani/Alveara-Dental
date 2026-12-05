# ALV-N027 slice 8 Step 3a failure — review R03

- Date: 2026-12-05
- Decision: **Approve the narrow code correction and inventory-gap record; review the changed code before resuming tests.**

The retained K6 failure is explained by `CalendarGrid.tsx`: in week view, `days.map` sets the visible column `subtitle` to raw ISO `d`, and the component renders that subtitle in the header and accessibility label. `Calendar.test.tsx:129` correctly expects the MDY text. The existing `useDateFormat()` subscription covers a render-time conversion. Keep `key` and `day` as ISO data, and change only the subtitle to `formatDateOnly(d)`. Keep the current assertion unchanged and identify line 59 as a group C inventory gap in the Step 3a evidence.

Search `CalendarGrid`, `CalendarPage` and `FlowBoardPage` for other directly rendered raw day values as proposed. Report the result and show the narrow code diff before any resumed run. The original failed K6 output remains part of the evidence. If the search finds another display site, include it in the review before running.

The proposed resume order is appropriate after that code review: type check, hard guard and hook check with renderer list, K6, K7, `AppointmentReasonSteps`, `PatientFlow`, with each output saved separately and failure stopping the segment. This review does not approve the resume runs, commit, push or checkpoint yet.
