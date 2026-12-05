# ALV-N027 slice 8 print amendment 02 — review R01

- Date: 2026-12-05
- Drafts reviewed: amendment 02 revision 1 (`c89a08ea3a83c45a4de4b3e52318d284baf0bb10eccc0b86645ea7b6b1aa454b`) and implementation plan revision 4 (`cff856715b58b14e669463df1b44ed215ed2f6c4e7fed4e6994f006db200dab9`)
- Decision: **CHANGES REQUIRED before approval or Step 4a code.**

The three historical CHECK constraints and model definitions are verified. The proposed old predicate OR exact new code preserves legacy values admitted by the database collation, including variants in append-only issue tables. The proposed 51316 is unused in the migration sources I checked. Splitting Step 4 into migration 4a and print 4b is the right boundary; financial version 5 remains a content-version change with no financial migration.

One test sequence in amendment A6 and plan Step 4a cannot run as written. A6 item 3 inserts exact new-version rows. Item 4 then requires a successful Down “with no new-version rows” on the same populated clone. The issue tables are append-only, so those inserted rows cannot be deleted or normalised. Separate the proof into disposable clones or independent reset states:

1. A populated old-version clone proves Up preserves exact and legacy-variant rows, then Down succeeds before any new-version insert, then Up again.
2. A separate clone proves each new-version insert and refusal case, then a Down with a new-version row refuses with 51316 before any schema change.
3. A separate pre-Up clone proves the injected fault rolls back all three CHECK changes and leaves migration history untouched.

State which clone owns each check, and require cleanup of every clone and a residue count. For the fault test, inspect the schema and history after the explicit transaction is rolled back, preferably from a fresh connection. Keep the installed-definition capture as a diagnostic first run reviewed before pinning, with no silent pass from an unreviewed stored form. No Step 4a code, build, test, commit, push or checkpoint is approved by this review.
