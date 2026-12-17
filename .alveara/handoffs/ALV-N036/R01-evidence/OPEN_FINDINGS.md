# ALV-N036 R01: open findings and deferred work

- **F-1, F-2 (found and fixed in this story):** see `R01.md` "Findings"; shared ALV-N023 component, 25 lines; negative controls NC-6 and NC-7.
- **U-111 (new, OPEN - ALV-N028 preflight):** `TreatmentPlanCompleteAcceptedTests.Completed_care_stays_in_the_history_...` and `TreatmentPlanCompleteAcceptedApiTests.The_three_acceptance_criteria_hold_end_to_end` revise a fully completed plan without Revise anyway (PD-14); reproduced on `be49ccd`. Not changed here.
- **Stale conflict message (disclosed UI limitation, owner 2026-12-11):** an earlier refusal message in the replace step stays visible after the fields change, until the next submit.
- **AC-4 flag:** the `AppointmentReplaced` audit details text naming the replacement id is not asserted.
- **Deferred to ALV-N028:** rows N36-1 (full backend incl. U-111), N36-2 (migration on a populated copy), N36-3 (full client), N36-4 (the new spec and neighbours in the consolidated run), N36-5 (repository and leak checks).
- **Known limit (brief section 4):** weekly working hours are edited without the provider lock (shared with booking and reschedule).
