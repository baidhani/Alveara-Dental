# ALV-N027 slice 8: brief amendment 02, print-version migration (DRAFT for review)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-05
- **Status:** DRAFT revision 2, for independent review. Revision 1 (SHA-256 `c89a08ea…aa454b`) was reviewed in Amendment 02 review R01 (SHA-256 `070a676d67c45c0ddff56e6597d62ae15070fc599b536a5f5d4a384a6c3b8bd8`), which required the test proof to be split across disposable clones (A6), because new-version rows cannot be removed from the append-only tables. Nothing in it takes effect until it is approved. It authorises no code, migration, test run or commit.
- **Authority:** print migration blocker review R01 (SHA-256 `c013a2c04634866677f3c5885ac45fa27f480f02858f35b5ad752588c5ce0ba8`), which chose option 1.
- **Amends:** `ALV-N027_PRE_IMPLEMENTATION_BRIEF.md` §8 and §11 (slice 8 has one migration), `ALV-N027_S8_VERIFY_FIRST_PROPOSAL.md` revision 3 (step 1's `PracticeDateFormat` called the only slice 8 migration), and Amendment 01 A3/A4 (new print versions p3, v3 and v2). Historical migrations are not edited.

## Finding

Three issue tables pin their template version with a CHECK constraint installed by earlier migrations:

| Table | Constraint | Predicate today | Migration |
|---|---|---|---|
| `PrescriptionIssues` | `CK_PrescriptionIssues_Template` | `[TemplateVersion] = 'p2'` | `20261121235742_AddPrescriptionIssuesAndPrescriberDetails` |
| `TreatmentPlanCopyIssues` | `CK_TreatmentPlanCopyIssues_Template` | `[TemplateVersion] = 'v2'` | `20261122014701_AddTreatmentPlanCopyIssues` |
| `ClinicalRecordCopyIssues` | `CK_ClinicalRecordCopyIssues_Template` | `[TemplateVersion] = 'v1'` | `20261122025201_AddClinicalRecordCopyIssues` |

Each `TemplateVersion` column is `nvarchar(8) NOT NULL` with the database's default collation. Each table is **append-only**: a trigger refuses any UPDATE or DELETE (51305, 51307, 51309). A new issue made with p3, v3 or v2 would be refused at insert.

Financial documents are not affected. `FinancialDocuments` has no constraint on its version, and every version comparison in the code uses `>=`. Financial content version 5 stays the approved content-version change with **no** database migration (Amendment 01 A4).

## A1. One additional migration, narrowly scoped

- **Slice 8 has two migrations:** step 1's `PracticeDateFormat` and step 4's `PrintIssueVersions`.
- **`PrintIssueVersions` widens the three CHECK constraints so each accepts its existing version and its new one.** It changes nothing else: no column, row, trigger, index or other constraint.
- **The migration inventory pin moves 45 → 46.** The new migration test class joins the real-migration inventory.

## A2. The new predicates keep every value the old ones accepted

The old predicates compare with the database's collation, which is case-insensitive here (`SQL_Latin1_General_CP1_CI_AS`). SQL Server also ignores trailing spaces in `=`. So today's CHECK could have admitted variants such as `'P2'` or `'p2 '`.

- The application only ever writes its exact constants.
- The tables are append-only, so a legacy variant could not be normalised anyway.
- So the migration must not reject any row the old constraint accepted.

**Rule: the new predicate is the old predicate, kept verbatim, OR the new value matched exactly.**

| Constraint | New predicate (frozen in the migration) |
|---|---|
| `CK_PrescriptionIssues_Template` | `[TemplateVersion] = 'p2' OR ([TemplateVersion] COLLATE Latin1_General_BIN2 = N'p3' AND DATALENGTH([TemplateVersion]) = 4)` |
| `CK_TreatmentPlanCopyIssues_Template` | `[TemplateVersion] = 'v2' OR ([TemplateVersion] COLLATE Latin1_General_BIN2 = N'v3' AND DATALENGTH([TemplateVersion]) = 4)` |
| `CK_ClinicalRecordCopyIssues_Template` | `[TemplateVersion] = 'v1' OR ([TemplateVersion] COLLATE Latin1_General_BIN2 = N'v2' AND DATALENGTH([TemplateVersion]) = 4)` |

- **Why this is safe for existing rows:** the old predicate is one branch of the new one, so every value accepted before is accepted after, on any collation. Adding the widened CHECK cannot fail on existing data. The migration never reads, changes or reports row values.
- **Why the new value is exact:** the same reasoning as step 1's CHECK. A binary comparison and an exact byte length mean only the exact new code, as the application writes it, is accepted. `'P3'`, `'p3 '` and `' p3'` are refused.
- **The builders' choice of date style** uses the exact recorded value (ordinal): `"p3"`, `"v3"` and `"v2"` print the new form, and anything else keeps ISO. A legacy variant such as `'P2'` therefore stays ISO. This is unchanged behaviour: the template lookup for such a value was already case-sensitive before slice 8.

## A3. Atomic Up

- EF Core runs each migration in one transaction on SQL Server.
- `Up` is one frozen SQL batch: for each table, `DROP CONSTRAINT`, then `ADD CONSTRAINT … CHECK (new predicate)`, all three in order, wrapped in `SET XACT_ABORT ON`.
- **If any step fails, the whole migration rolls back:** all three original CHECKs remain, and the migration is not recorded in `__EFMigrationsHistory`. No state leaves a table without its CHECK.
- **Proof (test):** the test runs the frozen `Up` batch inside an explicit transaction, with a fault injected after the second table's ADD. A test-only `THROW` is spliced into the batch at a marked point; the product SQL contains no fault hook. It then asserts that all three constraints exist with their **original** definitions and that the history is unchanged. A separate assertion confirms EF applies this migration inside a transaction.

## A4. Down, including when new-version rows exist

- **No new-version rows:** `Down` restores the three original single-value CHECKs verbatim, in one batch, atomically as in A3.
- **New-version rows exist:** a row whose `TemplateVersion` equals a new code under the old collation-sensitive comparison, in any of the three tables.
  - The old CHECKs would reject such a row, and append-only rows cannot be changed.
  - So `Down` refuses **before any change** with `THROW 51316, 'Rollback refused: documents issued with the slice 8 print versions exist (code print_versions_in_use). Nothing was changed. Restore the pre-upgrade backup to roll back.', 1;`.
  - The constraints, rows and history all stay as they are.
  - This is the documented limit. The recovery point is the pre-upgrade backup, as for the slice 7 backstop.
- **The refusal names only a code:** no table row values, ids, names or counts.
- **51316 is the next free guard number.** A test pins that it occurs exactly once in the migrations.

## A5. Model and pins

- The live model's `HasCheckConstraint` for each table changes to its new predicate. The migration keeps **its own frozen copies** (R02 finding 1 of the step 1 plan), and so do the `Down` texts.
- **Pins:**
  1. each live model expression equals its frozen migration text exactly;
  2. each installed `sys.check_constraints.definition` equals SQL Server's stored form exactly, captured in the first test run, as in step 1 (diagnostic review R02). Their equivalence is proved by behaviour (A6), not by text.

## A6. Tests on populated, disposable clones (`PrintIssueVersionsMigrationTests`, real migrator)

The issue tables are append-only, so a new-version row can never be removed once inserted. The proof is therefore split across **three tests, each on its own disposable clone**: xUnit creates a new test-class instance per test, and each instance's fixture makes its own `AlveraTest_<32 hex>` clone. No test depends on another's state or order.

**Shared setup (each test, on its own clone):** migrate down to just before `PrintIssueVersions`; create each table's parent records with the existing test helpers; insert issue rows by direct SQL:
- one row per table with the exact old version (`p2`, `v2`, `v1`);
- one row per table with a legacy variant the old CHECK admits (`'P2'`, `'v2 '`, `'V1'`).

The test records the database collation and asserts it is case-insensitive.

**Test 1, clone A: Up -> Down -> Up with old rows only (no new-version row is ever inserted on this clone).**
1. Up succeeds on the populated data; all six rows remain byte-unchanged.
2. After Up, by direct SQL on each table: the exact old value and the legacy variants are accepted. `'P3'`/`'V3'`/`'V2'`, `'p3 '`, `' p3'`, `'p4'`, empty and `'x'` are refused with 547, and the table's row count is unchanged after each refusal. The exact new value is **not** inserted here.
3. Down succeeds and restores the three original definitions; every old-value row remains.
4. Up again succeeds; the installed definitions equal those after the first Up.

**Test 2, clone B: new-version inserts and the 51316 refusal.**
1. Up succeeds on the populated data.
2. By direct SQL on each table: the exact new value (`p3`, `v3`, `v2`) is accepted. The refusals in test 1 step 2 also hold here.
3. Down is refused with 51316 (`print_versions_in_use`). The three constraint definitions, every table's row count and `__EFMigrationsHistory` are unchanged.
4. The refusal's message carries only the code (no row value, id, name or count).

**Test 3, clone C: atomic Up under an injected fault.**
1. The frozen Up batch runs inside an explicit transaction, with a test-only `THROW` spliced in after the second table's ADD at a marked point. There is no fault hook in the product SQL.
2. After the failure: all three constraints exist with their **original** definitions, every row is unchanged, and `__EFMigrationsHistory` does not record `PrintIssueVersions`.
3. A separate assertion confirms EF applies this migration inside a transaction.

**In every test or a separate fast test:** the pins (A5), exactly one `THROW 51316` in the migrations, and the inventory pin 46.

**Cleanup and residue:**
- Each test's clone is dropped by its fixture's `DisposeAsync`, which also runs when the test fails. A clone half-created by a failed setup is removed by the fixture as well.
- No test writes to any other database. Nothing targets `AlveraDev`.
- The run set checks residue (`AlveraTest_`, `AlveraWalk_`, `AlveraChain` counts) before and after, expecting 1 0 0. Any extra database stops the step and is reported, not deleted.

## A7. Scope kept

- No other migration.
- No change to financial documents' storage.
- No server or API change for U-094 or U-095.
- The five template folders, the manifest entries and the project-file lines already prepared stay **uncommitted, unaccepted partial work** until the revised step 4 code plan (implementation plan revision 4) is approved.
