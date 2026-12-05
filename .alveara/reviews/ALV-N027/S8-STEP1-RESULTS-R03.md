# ALV-N027 slice 8 Step 1 results — review R03

- Date: 2026-12-04
- Tree under test: local `main` at `1a3ab27`, uncommitted Step 1 code
- Decision: **APPROVED for one local Step 1 commit, with the exact documentation and comment corrections below. Step 2, push and checkpoint are not approved.**

## Evidence reviewed

The original migration run failed 1/2 at the CHECK-text comparison and remains saved. Its diagnostic rerun exposed SQL Server's rewriting of `IN` to an `OR` chain and also remains saved. Under diagnostic review R02, the final test compares the migration's frozen CHECK and live model expression directly, pins the installed SQL Server definition separately, and retains the direct-SQL behaviour proof. The resumed migration class passed 2/2, service/API class 15/15, inventory 5/5 (pin 45), six existing classes 54/54, and the EF model check reported no pending changes. The resumed segment took 8 minutes 12 seconds against its 15-minute cap. The 15 saved output files and their reported SHA-256 values were checked against the files; no result file was overwritten. The leftover-database count remained 1 0 0.

## Commit conditions

1. Correct the approved amendment's two `PUT /api/configuration/practice/date-format` references and its `GET /api/configuration/practice` reference to the actual `/api/config/...` paths. Correct the implementation plan's write path as well. Record this as the narrow route correction authorized by Step 1 code review R01, preserving the earlier reviewed hashes in document history.
2. State the approved no-op ordering in the amendment and plan: after code validation and practice-row lookup, an unchanged value returns the current view without a write or audit even if its row version is stale or absent; a changed value still needs the current version. This was authorized by Step 1 code review R01.
3. Correct the two product comments that still imply one textual three-way CHECK comparison. They should say that migration and model expressions are compared directly, the installed form is pinned separately, and direct SQL checks behaviour. This is comment-only.
4. In the Step 1 evidence note, retain both failed runs and the diagnostic, name the R01/R02 rulings, distinguish the two exact text pins from the behavioural proof, and use committed-blob hashes as primary. Include the three immutable Step 1 review records and a PROGRESS entry.

These narrow document and comment corrections do not require rerunning tests. If any other product logic, migration SQL or test assertion changes, stop for review before committing. After the commit, report its changed-file list and committed hashes. ALV-N027 remains open.
