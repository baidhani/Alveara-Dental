# ALV-N031 R02 - review R01 items 1 and 2

Date 2026-12-11, session CC-20261123-q4vn. Review `.alveara/reviews/ALV-N031/R01.md`.

| Run | Result | File |
|---|---|---|
| `tsc -p tsconfig.app.json --noEmit`; vitest `ConfirmationReminders.test.tsx` | clean; **11/11** (adds the confirmed-then-edited test) | client.txt |
| Control: old Confirm condition restored temporarily | new test **fails** ("expected false to be true" on `disabled`); file restored, SHA-256 identical | nc-confirm-button.txt |
| T-19 | **1/1** | t19-run1.log |
| Control: job appends the patient's last name to the reminder key | T-19 **fails** (`Assert.DoesNotContain() Failure: Filter matched in collection`); job file restored, SHA-256 identical | nc_t19.py, nc-t19.log |
| `ConfirmationReminderJobTests` (whole class) | **12/12**, 1m10s | job-class.log |

## Item 1: T-19
`ConfirmationReminderJobTests.T19_the_reminder_and_summary_the_job_writes_hold_no_patient_name_or_patient_link`: synthetic patient "Zephyrine Quixbottle"
(the test first proves the name is stored on the patient row) with one appointment in the reminder window and one in the summary window; the pass creates
2 reminders and 2 summaries (two FrontDesk accounts). Asserted: every confirmation notification has `RelatedPatientId` null; no string field of any
confirmation notification contains either name part (case-insensitive); the same for every string field of the reminder-related audit entries (the five
ALV-N031 events, including the calendar confirmation, plus every audit row written during the pass).

## Item 2: Confirm button
`PracticeCalendarPanel.tsx`: Confirm is disabled whenever `calendar.confirmed` (was: only while `confirmedVersion === version`). Vitest
"keeps the confirmation and a disabled Confirm button after a confirmed calendar is edited": loaded confirmed at version 2, Saturday opened and saved
(server answers version 3, still confirmed at 2): "Confirmed (version 2)" shown, "Showing version 3.", Confirm disabled before and after, no paused message,
no confirm request sent.
