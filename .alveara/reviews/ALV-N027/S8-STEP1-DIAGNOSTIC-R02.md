# ALV-N027 slice 8 Step 1 CHECK-text diagnostic — review R02

- Date: 2026-12-04
- Reviewed output: `S1-1-diagnostic-PracticeDateFormatMigrationTests.txt`, 1/2; the original failed S1-1 output remains retained
- Tree: local `main` at `1a3ab27`, uncommitted Step 1 code and diagnostic assertion
- Decision: **GO for option (a), test-only, then resume Step 1 from S1-1. No product CHECK change is authorized.**

SQL Server's installed definition rewrites the migration's `IN (MDY, YMD, DMY)` into an `OR` chain of equality checks in reverse order, with additional parentheses. A text normaliser that equates these forms risks hiding a logic or grouping change. The direct-SQL checks already passed all 12 refused values and all three accepted values on the installed constraint.

## Authorized test change

1. Compare the migration's frozen `CheckSql` and the live model's expression **directly**, without a normaliser.
2. Pin the exact installed `sys.check_constraints.definition` captured in the diagnostic as a separate expected string, and compare it **directly**, without a normaliser. Keep the direct-SQL behaviour checks and Up–Down–Up proof. A different stored form fails loudly for review.
3. Remove the unused normaliser and its tests, or retain them only as non-authoritative diagnostics. Do not report a normalised three-way equality after this change. Update the Step 1 evidence to describe the two exact pins and the behavioural proof, citing this review as the narrow replacement for the plan's three-way text comparison.

Resume the Step 1 set at S1-1, one run at a time, with new output names and a 15-minute resumed-segment cap. The original failure and diagnostic outputs stay unchanged. All earlier per-run, residue and tree stop rules apply. Stop if the exact stored pin fails, any direct-SQL case fails, or another unexplained failure occurs. Do not commit Step 1 before its results are reviewed. No push or checkpoint is authorized.
