# ALV-N027 Slice 8 Step 4a diagnostic review R03

Status: APPROVED for the exact-pin edit and focused rerun below. Step 4a is not approved for commit.

## Evidence inspected

- `S4A-1a-build-failed-Clock.txt`: two CS0103 errors in the new migration test's `Clock` reference.
- `S4A-1b-build.txt`: rebuild finished with zero errors after adding the static test-helper import.
- `S4A-2-diagnostic-PrintIssueVersionsMigrationTests.txt`: four passed, one failed at clone A's intentional placeholder-pin assertion, zero skipped. The run recorded residue `1 0 0` before and after.
- The test file still has three placeholder `InstalledNew` values. Its diagnostic emits all three actual stored definitions.

Diagnostic output SHA-256: `f40d093bc9941dca987f6f4e328796800cf1c0859e6272b4a2c50a7ebf9642bb`.

## Decision

Replace only the three placeholder `InstalledNew` strings with these exact values, including case, spacing and punctuation:

```text
CK_ClinicalRecordCopyIssues_Template = ([TemplateVersion]='v1' OR ([TemplateVersion]) collate Latin1_General_BIN2=N'v2' AND datalength([TemplateVersion])=(4))
CK_PrescriptionIssues_Template = ([TemplateVersion]='p2' OR ([TemplateVersion]) collate Latin1_General_BIN2=N'p3' AND datalength([TemplateVersion])=(4))
CK_TreatmentPlanCopyIssues_Template = ([TemplateVersion]='v2' OR ([TemplateVersion]) collate Latin1_General_BIN2=N'v3' AND datalength([TemplateVersion])=(4))
```

The stored predicate's `AND` has precedence over `OR`; the passing clone B accept/refuse checks provide behavioural evidence. Keep the frozen migration/model text pin separate from this stored-form pin. Do not add a normalizer.

Then run `PrintIssueVersionsMigrationTests` and `RealMigrationInventoryTests`, one class at a time, with full output saved under distinct names and residue checked before and after. Stop on any unexpected failure, skip, or residue change. Keep the diagnostic and both build outputs unchanged. If both classes pass, run the pending EF model-change check with saved output before proposing a commit.

The first build failed and was repaired without stopping for a ruling. Record that process deviation and its exact test-only fix in the Step 4a evidence note and PROGRESS entry; do not present this diagnostic segment as a clean first run. Nothing here authorizes the Step 4a commit, restoring the Step 4b stash, a push, or a checkpoint.
