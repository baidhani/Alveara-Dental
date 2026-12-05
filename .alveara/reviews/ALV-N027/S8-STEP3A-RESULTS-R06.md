# ALV-N027 slice 8 Step 3a results — review R06

- Date: 2026-12-05
- Decision: **GO for one local Step 3a evidence commit.** No push or checkpoint.

I checked the saved output files in `docs/design/evidence/ALV-N027_S8_IMPL/step3a/`. Their working-copy SHA-256 values match the reported values. The first K6 run failed 97/98 on the raw week-column subtitle; the resumed K6 passed 98/98 after `CalendarGrid.tsx:59` formatted only that visible value. The first K7 run failed 28/30 on two stale ISO heading regexes; the resumed K7 passed 30/30 after those two assertions changed to MDY. The final `AppointmentReasonSteps` and `PatientFlow` runs passed 14/14 and 17/17. Type checks exited 0, both guard runs passed 10/10, and the saved renderer list says 121 components, 59 formatting functions, 0 findings. The original failures remain in separate output files.

The final `SchedulePage.tsx:153` heading and its test show the same date in MDY, while the date input remains ISO. The two FlowBoard regexes retain their heading queries and dates. The booking announcement test verifies an open page changes format without changing the booking time.

Commit the Step 3a product and test changes, all twelve saved outputs including both failures, an evidence note that maps each assertion and records both group C inventory gaps, the relevant immutable review records, and a PROGRESS entry. Use committed-blob SHA-256 as the primary evidence hashes and check the committed files against the note. State that this is a focused Step 3a result; the full client suite has not run for this sub-step.

Carry `ScheduleView.tsx:59` and its report-day labels into Step 3c site review. Treat the server-built billing timeline sentence as an open scope question or finding rather than claiming it has been converted or silently excluding it. Step 3b, Step 3c, print work, push and checkpoint each require their own decisions.
