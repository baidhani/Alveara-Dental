# ALV-N027 slice 8 Step 3a FlowBoard assertions — review R05

- Date: 2026-12-05
- Decision: **GO for the two test-only assertion updates and the proposed focused resume from K7.** Commit, push and checkpoint remain separate decisions.

`FlowBoardPage.tsx:268` renders its day heading through `dayLabel`, which now formats the date under the practice setting. The two failing `FlowBoard.test.tsx` assertions at lines 447 and 460 still query that same heading with `/2030-01-15/`. Change each query to `/01\/15\/2030/`. Retain the heading role, the day, and all loading and patient-isolation assertions. This is an expected assertion update for the listed Step 3a site, not a product change.

Retain the failed `S3aR-K7` output. Run K7, `AppointmentReasonSteps`, and `PatientFlow` separately under new output names, with saved full output and the existing stop rules. The earlier resumed type check, guard and hook check, renderer list, and K6 pass remain part of the segment evidence. Record their output hashes with the final results.

Carry the newly identified regex sites forward for Step 3b/3c review. In particular, inspect the `ReportsHubPage` record-day button labels and `BillingStatementsPanel` completed-procedure date before changing later displays. Do not fold those sites into Step 3a without review. This approval does not include a full suite, commit, push or checkpoint.
