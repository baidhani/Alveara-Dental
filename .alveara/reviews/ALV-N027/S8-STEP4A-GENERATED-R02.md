# ALV-N027 slice 8 Step 4a generated code — review R02

- Date: 2026-12-05
- Decision: **GO for one diagnostic run of `PrintIssueVersionsMigrationTests` after the capture assertion is made complete.** No passing rerun or commit yet.

I inspected the final migration and the scaffolded copy. EF scaffolded only drops and adds for the three intended CHECKs; the model snapshot diff likewise changes only those three predicates. The final migration uses the frozen Up/Down batches, keeps the old predicate in each widened CHECK, and puts the 51316 refusal before Down's schema changes. The Step 4b stash remains isolated; the active tree has only Step 4a paths and the two unrelated files. The clone C fault now runs and checks transaction state on one open connection, then reads schema and history through new contexts. Clone B now walks the exception chain for the SQL number and message.

One diagnostic-capture defect remains: clone A compares installed definitions in a `foreach` with `Assert.True` and stops on its first mismatch. With all three pins still placeholders, that run will print only the first installed definition, not all three. Before running, make the expected diagnostic failure report the raw stored definitions for **all three named CHECKs** in one saved output (for example, collect all mismatches and fail once with their names and complete texts). Do not normalise or infer a stored definition. Also assert exactly one `SqlOperation` for Up and Down before checking `SuppressTransaction`, so the transaction proof is not vacuous.

After those test-only edits, run `PrintIssueVersionsMigrationTests` alone as an explicitly expected pin diagnostic, with full output and residue 1 0 0 before and after. Report every test result and distinguish the expected placeholder-pin failure from any other failure. If any setup, migration, Down, fault or refusal assertion fails, stop and report it as an unknown failure. Do not run `RealMigrationInventoryTests` yet. Bring the three captured definitions back for review before replacing the placeholders or running a passing set.

No other database target, broad run, Step 4a commit, Step 4b work, push or checkpoint is approved.
