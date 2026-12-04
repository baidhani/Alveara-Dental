# ALV-N027 slice 6 wrap-up review R01

- Decision: **CHANGES REQUIRED** before freezing the manifest or starting the final campaign.
- Reviewed tree: `5dd675f` (2026-12-04).
- Closure draft SHA-256: `68f95f092fe9940a3261cb99ad53da9ec93798dcbc10dad8d6be4a37f7ec1778`.
- Manifest draft SHA-256: `78ae5e899795eca3e05e12ad280c9f8a18c43d88cccf3a5c9dd0c059b4360d60`.

## Proof decisions

1. **N27-S6-10 (C + U): accepted without a new server test.** Name the existing `PatientMergeServiceTests.A_field_conflict_needs_an_answer_and_each_answer_is_applied_and_recorded_with_the_value_it_replaced` as the U proof. It sends fixed choices and asserts the stored and returned results. It passed 20/20 before and after Part D. The component test pins the request from the new table. State this combined proof explicitly in the closure record.
2. **N27-S6-03 (U + C): accepted using the existing server test, provided it is included in the final campaign.** Add `CalendarBlockedTimeApiTests` to the backend manifest. Its tests cover ViewSchedule authorization, the label and local times, and omission of the private reason. Cite it by name in the closure record; no duplicate new server test is needed.
3. **Provider fixture scope:** accept one representative `CompletionTestBase` class in the final campaign. The other 35 classes passed when the fixture changed, and the three fixture files have not changed since then.
4. **Chain:** keep the unfiltered chain in the campaign. Its last green run predates Parts C–F.

## Required manifest and reconciliation corrections

- Correct `origin/main` to `0c849dc`. At the reviewed tree, `HEAD` is 21 commits ahead, not 30. Recheck both values when the manifest is frozen.
- A final-run presentation difference is a failure even if a walkthrough reports it as a soft check and Playwright exits 0. Require zero unmet slice 6 presentation checks, and stop/report if any is unmet. No test-tree edit is necessary if the evidence output can be checked directly.
- Resolve the pre-run working-tree rule: both draft files are currently new and uncommitted, while the rule allows only the two standing user files. Commit a clearly marked draft reconciliation and frozen manifest before the campaign, or explicitly account for the draft reconciliation in the rule. Results and closure status still wait until after the campaign.
- Add `CalendarBlockedTimeApiTests` with a stated estimate and stop rule. Recalculate the total with the chain; the proposed 60-minute cap may remain if the new total fits.
- In the closure table, identify the existing U tests by name rather than saying only “no new U.”

The earlier failed runs and process faults remain in the closure record. This review does not authorize the final campaign or close slice 6.
