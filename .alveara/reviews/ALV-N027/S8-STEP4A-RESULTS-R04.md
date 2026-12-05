# ALV-N027 Slice 8 Step 4a results review R04

Status: APPROVED for a local Step 4a commit only. Slice 8 remains open.

## Checks

- The saved migration-test output reports 5/5 passed, zero skipped, exit 0, and test-database residue `1 0 0` before and after. Clone A now executes the old-row, refusal, Down and second Up checks beyond the diagnostic pin assertion.
- The saved migration-inventory output reports 5/5 passed, zero skipped, exit 0, and residue `1 0 0` before and after. The inventory pin is 46.
- The saved EF output reports no pending model changes, exit 0.
- The three stored-definition pins in `PrintIssueVersionsMigrationTests.cs` match the earlier diagnostic output. The migration keeps its frozen predicates; the live model uses matching predicates. The migration changes only the three issue-table CHECKs and refuses Down with 51316 before schema changes when a new-version row exists.
- The Step 4a evidence note retains the failed build and intentional diagnostic failure and identifies the unreviewed missing-import repair as a process deviation.
- Git status shows the two unrelated files (`GPT Docs/Alveara_Dental_Execution_Plan_v4.md` and `docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md`). Neither is in Step 4a scope.

## Decision and commit boundary

Make one local Step 4a commit containing the migration and Designer, snapshot, three CHECK model files, shared check constants, the migration test class, the two inventory files, all Step 4a outputs including both failed outputs, a final evidence note, unchanged review records R01–R04, and a tagged PROGRESS entry. Use explicit paths so the two unrelated files and every Step 4b stash path remain outside the commit.

Before committing, make committed-blob hashes primary in the evidence note and verify them against the staged blobs. Record the failed build, expected diagnostic failure and process deviation without calling the whole sequence a clean first run. After committing, verify the committed file list, evidence hashes, stash SHA `b5a018f4c995c7761448753ace6bbf01d930f6cd`, and the unrelated files' unchanged status. Report any mismatch and stop.

This review does not authorize restoring or dropping the Step 4b stash, starting Step 4b work, pushing, or making a checkpoint. Those need separate review after the Step 4a commit is verified.
