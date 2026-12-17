# ALV-N028 Stage 1: pre-freeze corrections C1-C3 to contract revision 2

- **Authority:** review STAGE1-CONTRACT-R02, APPROVED FOR FREEZE subject to C1-C3, and the owner's rulings of 2026-12-14 on the C2 finding and the stale migration tests (both recorded verbatim in `.alveara/reviews/ALV-N028/STAGE1-CONTRACT-R02.md`). No R03 review is required.
- **Session:** CC-20261123-q4vn. **No product code changed:** every change is in test code, test tooling, expectations or records. No migration, guard or service was touched.
- **Raw evidence** (outside git, kept, including every failed and aborted run): `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\` folders `r2-c3`, `r2-c2` (R-1/R-2 runs and the expectations they replaced), `recal-c2` (the new `--list-tests` and the previous `B.json`), `c2-batches` (every migration-class run log and `summary.txt`), `c2-cleanup` (`cleanup.log`), `c2-scan` and `c2-scan.json` (secret scan).

## C1: a missing theory case is caught even when a sibling case passed

- `stage2Checks.mjs`: `parseListCases` (every listed case, duplicates kept) and `checkCases`, a multiset comparison of trx results against the discovered cases:
  - a case listed with its arguments must have exactly its listed count of results;
  - a case listed by its bare name must appear as often as listed, unless its theory rows expand at run time, in which case the bare and expanded results together form a lower bound;
  - any other result is "a result for an undiscovered case".
- `checkTrx` uses it whenever the expectation carries cases; `Evaluate-Stage2.mjs` passes them; `BuildStage2Expectations.mjs list-tests` now writes `{ methods, listedEntries, cases }`.
- The frozen inventory is `expectations/B.json`: **7,623 cases, 4,731 methods** (7,614 / 4,722 at R02 plus C2's 9 tests; no case removed). The one duplicate display name (`StaffPhotoTests.A_refused_file_writes_nothing_and_leaves_the_current_photo(code: "photo_dimensions", input: [137, 80, 78, 71, 13, ···], name: "a.png")`, two InlineData rows truncated to one name) is listed, and expected, twice.
- **Negative control** (`stage2-evaluator.test.mjs`): the real G3b trx passes against its own cases; with one theory-case result removed it still passes the method-only check and fails the case check ("missing case (0 of 1 results)"). Further tests cover multiplicity, exact facts, run-time expansion, undiscovered cases and the frozen inventory itself.

## C3: integrated window provenance

- **Driver** `Invoke-Stage2Window.ps1`: after window 1 it checks that the first-window run passed, was not a dry run, is a window-1 run, and recorded the same candidate and the same plan sha256. After window 2 it also requires `-PreviousWindowFolder`, the run of the window just before, with the same four facts. Every refusal happens before the window folder exists.
- **Build identity** `RecordBuildIdentity.mjs`: an empty or missing test-assembly part now fails, as the chain host and client build already did.
- **Final check** `Evaluate-Stage2.mjs stage2 --plan <frozen plan> --windows <S1>,<S2>,<S3>` (pure `checkStage2`):
  - exactly windows 1, 2 and 3, in order and in time order;
  - each one passed, not a dry run and not stopped;
  - all on the same full candidate sha and the frozen plan's sha256;
  - exactly the 56 / 70 / 7 planned step records, in plan order, all PASS;
  - every window's build identity non-empty in all three parts and equal to window 1's.
- **Negative controls:**
  - `stage2-evaluator.test.mjs`: 12 broken-provenance cases, each refused for its own reason;
  - `stage2-driver-chaining.test.mjs`: 12 driver refusals, plus the accepted window-3 chain as a dry run.

## C2: exact migration-coverage claims

- **Section 4** now counts 35 section obligations (P01-P35) and adds section C of the coverage map: for each of the 24 S2-G rows, the parts the rehearsal proves and the exact postcondition names, and the complementary populated migration test methods. `build_stage1_coverage.py` fails on:
  - a postcondition that is not in the rehearsal SQL;
  - a method that is not in `B.json`;
  - a part with no proof, no carrier and no residual flag.
  
  A negative control (one misspelt postcondition and one misspelt method) exits 1 naming both.
- **Section 3.11** no longer claims whole rows:
  - L020's byte-for-byte restore is linked to `LoginBackgroundBackupRestoreTests.An_added_background_survives_a_backup_and_a_restore_byte_for_byte`.
  - The blanket wording "each guard is also proven individually in S2-B" is replaced by the exact methods.
- **Genuine missing proof found and fixed (owner Option A).** No test anywhere proved the refused rollbacks 51304 (`AddBackupAlerts`), 51306 (`AddPrescriptionIssuesAndPrescriberDetails`), 51308 (`AddTreatmentPlanCopyIssues`) or 51310 (`AddClinicalRecordCopyIssues`). The new class `N026MigrationRollbackGuardTests` (9 tests, listed in `RealMigrationInventory`, count 52 -> 53) proves:
  - each refusal, including both conditions of 51304 and of 51306, with:
    - the exact code;
    - the history ending at the refusing migration;
    - its table and triggers kept;
    - the causing row kept;
    - the upgrade back to head with nothing lost;
  - that the six L054 migrations roll back and reapply without their data;
  - the classification of the built-in document categories by the approved map, and a practice-added category becoming Clinical on upgrade;
  - that an appointment link that existed before `AddTreatmentPlanItemAppointmentLinksMergeScope` is moved by a merge after the upgrade and back by the undo.
  
  For 51308 and 51310 the rows use the template versions those migrations wrote. A copy issued by today's code is refused first by 51316, the later `PrintIssueVersions` guard; that is correct behaviour, not a product defect.
- **Residual parts flagged before the freeze** (coverage map section C, contract 3.11 and section 7):
  - "the dev database AlveraDev" (L042, L046, L050, L054, L059, L065, L084): never touched by Stage 2; the populated rehearsal copy stands in for it (D3).
  - L079's duration and lock time on a production-sized database: carried to ALV-N013.

## Stale migration tests found and corrected (test defects, no product defect)

None of these was in a recorded run, because the preflight backend runs were filtered groups. Each would have failed the window-3 S2-B run.

| Defect | Tests | Correction (no assertion weakened) |
|---|---|---|
| After a refused rollback, the whole history was compared. EF first undoes every LATER migration, each in its own transaction, so the history ends at the refusing migration. The comparison held only while that migration was the newest. | `PrintIssueVersionsMigrationTests.Clone_B_new_versions_are_accepted_after_Up_and_then_Down_is_refused_with_51316_changing_nothing`; `MfaRecoveryMigrationTests.Down_is_refused_with_51317_while_an_account_is_in_recovery_and_changes_nothing`, `.Down_is_refused_by_a_current_handoff_alone_without_the_flag`, `.Down_is_refused_by_the_flag_alone_without_a_handoff` | The history must equal exactly the prefix ending at the refusing migration. Then the upgrade to head must restore the full history, and the definitions, rows and state are compared again. Every refusal-code, message, data, schema and trigger assertion is kept. |
| While rolled back, today's data model was used to read or write. It names columns added by later migrations (`ReplaceRequestSha256`, `ReplacesAppointmentId`, `AppointmentEvents.Automatic`). | `RetiredRecordGuardTests.U015_the_restore_migration_puts_the_appointment_guard_back_and_its_rollback_takes_only_that_out`; `AppointmentMoveDestinationMigrationTests.M4_refuses_to_roll_back_over_a_recorded_destination`; `AppointmentMergeScopeMigrationTests.Before_M6_the_gap_is_real_and_M6_closes_it_again_after_a_roll_forward` | SQL naming only the columns of that schema, with the same values. U015 now also asserts that the reproduced row exists. M4 also checks the destination's operatory id, alongside its name. |
| After rollback and reapply, the audit table was compared whole. Reapplying re-runs `CodeProviderSpecialties`, whose count report appends one audit row per run while provider rows exist. | `IndexRecallPlanAuditMigrationTests.Up_constrains_both_columns_keeping_nullability_collation_and_every_byte_and_creates_the_index_and_Down_restores_them_and_Up_again_returns_the_first_Up`, `.A_value_of_exactly_100_code_units_survives_and_one_of_101_refuses_the_upgrade_with_51312_and_no_schema_change` | Every earlier row is unchanged, byte for byte. The only other rows are exactly one count report per upgrade run, each with its fixed event, entity, target, actor, reason and sentence shape. |
| A trigger count by name pattern (`TR_Prescription%` = 6) also matched `TR_PrescriptionIssues_Immutable`, added later. | `PrescriptionWorkflowSchemaTests.The_migration_rolls_back_and_forward_while_the_workflow_is_empty_and_refuses_to_roll_back_over_a_draft_a_detail_or_an_event` | The six workflow triggers are checked by exact name, on their own tables, and enabled. Their behaviour checks in the same test are unchanged. |

## Runs (all sequential; times are wall clock)

- **New class first run:** 7 passed, 2 failed. Both failures were test data (an invalid template version, and a copy refused first by 51316). Rerun 9/9, 1 min 55 s.
- **Inventory and neighbours:** 2 failures, the inventory count and the first stale test. This exposed the stale-test defect.
- **Sweep of the 54 other migration classes**, in 12 batches (`c2-batches\summary.txt`):
  - A first batch of 14 classes ran past 10 minutes and was **stopped** with no result. Its leftover database was dropped after verification.
  - Batches 6-12 and 13-15 printed all tests passed (82/82, 128/128) but were **aborted** by the 540 s / 560 s timeout during teardown. They are not counted as passes and were rerun.
  - Batches 18-21, 22-26, 27-31, 37-41 and 51-54 **failed** with the six tests above.
  - Batches 1-5, 16-17, 32-36, 42-46 and 47-50 passed with exit 0.
- **After the corrections, every class has a clean exit-0 run:**
  - the five corrected classes (23 + 68 + 8 tests);
  - the classes of the aborted batches, rerun singly or in pairs;
  - the other classes of the failed batches, rerun in batches of up to 4 (each 108-357 s);
  - `CodeProviderSpecialtiesMigrationTests`, `TreatmentPlanItemAppointmentLinkMergeTests`, `N026MigrationRollbackGuardTests` and `RealMigrationInventoryTests` together, 44/44;
  - `MfaRecoveryMigrationTests`, `PrintIssueVersionsMigrationTests` and `RealMigrationInventoryTests`, 15/15.
- **Discovery** (`dotnet test --no-build --list-tests`, 32 s): 7,623 entries. Rebuilt `B.json`: 7,623 cases, 4,731 methods, 9 added, none removed.
- **Self-tests R-2:** 155 tests, 154 passed and 1 named skip, exit 0. Re-frozen at 155 (150 + 3 C1 + 1 C3 evaluator + 1 C3 driver).
- **Repository checks:** R-1 58/58; R-3 clean; R-4 up to date; R-6 coverage current; R-7 plan current (133 steps).
- **Secret scan of the 24 changed files:** 1 hit, the known synthetic fixtures of `stage2-evaluator.test.mjs` reviewed in the R02 package; the change to that file adds counts and the C3 test only.
- **Leftover test databases:** three, all created by my own runs and each verified (create time inside that run's window, not in the leak baseline, no sessions):
  - `AlveraTest_1a1b38f0b507467ba15dcd23d4acd856`
  - `AlveraTest_63fb8a10ec9b4d83959e79c67ce5e9ee`
  - `AlveraTest_9ad1a050f5c04ecd821b285a13c83933`
  
  All three were dropped and their files confirmed gone. No database newer than 07:30 remains, and the recorded baseline was not touched.

## Environment pin after the corrections

The S2-E environment check on dce03d6 failed one rule: the changed files since `9e580f1` included `src/Alveara.Api.Tests/`, which was not an allowed prefix because no preflight change had touched it. The product-path rule (`git diff --quiet 9e580f1 <candidate> -- <productPaths>`) passed. `src/Alveara.Api.Tests/` is added to `allowedChangedPrefixes` in `expectations/environment.json` and to contract 1.1, rule 3. A product file under `src/Alveara.Api/` does not match that prefix, so it is still refused, and product paths are still checked byte for byte.
