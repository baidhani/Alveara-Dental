# ALV-N027 slice 8 Step 1 migration-test failure — review R01

- Date: 2026-12-04
- Reviewed tree: local `main` at `1a3ab27`, uncommitted Step 1 code
- Reviewed output: `S1-1-PracticeDateFormatMigrationTests.txt`, failed 1/2 at the first CHECK-text comparison
- Decision: **GO for the narrow test-only diagnosis and repair below, then a resumed Step 1 set from S1-1. Preserve the failed output. Do not commit until the resumed results are reviewed.**

The failure is consistent with SQL Server's stored formatting: the saved output shows an extra parenthesis around `[DateFormat]` at the first difference. The preceding direct-SQL assertions passed: 12 refusals with 547 and three accepted codes stored byte-exactly. The backfill and Up–Down–Up test passed. This supports a test-normaliser fault, but the remainder of the installed expression has not yet been seen in full.

## Authorized sequence

1. Change only `PracticeDateFormatMigrationTests.cs` to print the complete frozen, installed and normalised CHECK texts on assertion failure. Run S1-1 once as a diagnostic, saving its full output under a new name. Keep the original S1-1 file unchanged.
2. Inspect that output. If the difference is only SQL Server's wrappers around a single bracketed column name, extend the normaliser narrowly for `([name])` and add a pure test of that rule. Replace the guessed stored-form fixture with the actual installed text. Keep all existing negative predicates and Boolean-grouping tests.
3. Run the resumed Step 1 set from S1-1 onward, each class alone with new output names. The resumed set has a 15-minute cap; the original per-run, residue and tree stop rules still apply. If the installed text needs a rule that could change Boolean grouping, or any other unexplained difference remains, stop and return for review before the next run.

Only test code is authorized by this repair. No product-code change, push or checkpoint is authorized.
