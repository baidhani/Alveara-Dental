# ALV-N027 brief, §7 and slice 7: Amendment 01 (baseline uniqueness contract)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-04
- **Status:** DRAFT, revision 2, after review R01 (CHANGES REQUIRED; review file SHA-256 `cc6793e4…7e3b84`), for independent review. Nothing in slice 7 changes before this is approved: no product code, test, migration, database, or cleanup run.
- **Basis:**
  - `ALV-N027_S7_VERIFY_FIRST_PROPOSAL.md` (SHA-256 `5a73f701…4e82e8`);
  - the owner's review `ALV-N027_S7_VERIFY_FIRST_REVIEW_R01.md` (SHA-256 `bb6c9e51…ef0eae`), which approves the direction subject to this amendment.
- **What it amends:** brief §7 (F-216, the owner's model) and slice 7 (§10). Every part of §7 not named below stands unchanged.

## A1. Guard number (replaces "THROW 51312" in §7)

- **Why:** repository migrations already use 51312 and 51313 (`IndexRecallPlanAudit`, slice 5) and 51314 (`CodeProviderSpecialties`, slice 6). A reused number would make two different refusals look the same.
- **Change:** the migration backstop uses **51315**.
- **Frozen refusal text, exactly:**

  `THROW 51315, 'Upgrade refused: duplicate report baselines exist (code report_baseline_duplicates). Nothing was changed. Run the duplicate report.', 1;`

- **No data in the message:** it carries no baseline name, id or count.
- **Order:** the backstop is the first statement of `Up`, inside the migration's transaction, before any schema change.

## A2. The upgrade preflight (replaces the "Preflight (upgrade)" bullet in §7)

- **Disclosed gap:** no current upgrade runner invokes a separate preflight.
  - At startup the application only detects pending migrations: `StartupMode` reports `UpgradeRequired`, and `GET /api/setup` answers `503 upgrade_required`.
  - Migrations are applied by the dev and test scripts.
  - The installer and upgrader belong to ALV-N013, which is paused.
- **Slice 7 therefore does not claim that a separate upgrade preflight is operational today.**
- **What slice 7 builds:**
  - **A read-only diagnostic.** It reports the stable code `report_baseline_duplicates` and the exact total number of duplicate groups. It lists up to 20 groups, each with its key values (`NameKey`, `PeriodFrom`, `PeriodTo`) and baseline ids, and it changes nothing.
  - **The cleanup script's report-only mode** (its default), using the same query.
- **What guarantees refusal today:** the migration backstop (A1). On every path that applies the migration, a database with duplicates is refused with no schema change.
- **Recorded requirement for ALV-N013:** the real upgrader must call the diagnostic before applying migrations and stop on `report_baseline_duplicates`.
- **Not changed in this slice:** `scripts/Initialize-DevDatabase.ps1`.
- **Where names and ids may appear:** only in the diagnostic's own output, which is shown to an authorised operator. Never in the migration error and never in ordinary logs. Ordinary logs carry the code and the count only.

## A3. The cleanup procedure and its narrow test exception (replaces the cleanup-script bullets in §7)

This amendment is the authority for these rules. Where brief §7 allowed more (it let `-Delete` run on `AlveraDev` and `AlveraManual*` databases), the narrower rule here wins.

### A3.1 What the script does with `-Delete`

**Which row survives.** For each duplicate key `(NameKey, PeriodFrom, PeriodTo)`, the retained row is the first in the order `ORDER BY [SetAtUtc] ASC, [Id] ASC`, using SQL Server's own `uniqueidentifier` ordering, computed in the database. This makes a `SetAtUtc` tie deterministic. The retained baseline keeps all its metrics. Every other row of the group is deleted together with its own metrics.

**One transaction, in this order:**
1. `BEGIN TRANSACTION`.
2. Disable **both** append-only triggers: `TR_ReportBaselineMetrics_Guard` and `TR_ReportBaselines_Guard`.
3. Delete the metrics of the rows to be removed (`ReportBaselineMetrics`), then those baselines (`ReportBaselines`).
4. Enable **both** triggers again.
5. `COMMIT`.

**On any failure** (`TRY`/`CATCH` in SQL, plus `try`/`finally` in the script):
- the whole transaction rolls back, so the trigger disables are undone with it;
- nothing is deleted;
- the script reports the error class and exits non-zero.

**After commit or rollback**, the script reads `sys.triggers.is_disabled` for both triggers:
- it requires both to be enabled;
- if either is not, it fails loudly with a distinct exit code and the trigger's name.

The triggers are never disabled outside that transaction.

### A3.2 Who may run `-Delete`

**Refusals in the `-Delete` path.** Each check runs before any delete statement. The script may connect first to read the connected database's actual name. It refuses when:
1. `-ConfirmDatabase` is missing;
2. `-ConfirmDatabase` does not equal the connected database's name exactly;
3. the connected name is not `AlveraTest_<32 lowercase hex>`. This refuses `AlveraDev`, every `AlveraManual*` name and every other name.

**The agent may run `-Delete` only inside the automated test for owner test 4**, and only when all of these hold:
1. **The database:** the test itself has just created the clone, named `AlveraTest_<32 lowercase hex>`, and owns it. It is never an existing database.
2. **Report-only first:** the test runs the report-only mode first and asserts the expected groups. It proves nothing changed by comparing the row counts of both tables.
3. **Success path:** after `-Delete`, the test proves that:
   - exactly the A3.1 survivor of each group is kept, including a group with a `SetAtUtc` tie;
   - the survivor's metrics are intact;
   - the other rows and their metrics are gone;
   - both triggers are enabled;
   - the migration then succeeds.
4. **Failure path:** a test-only fault switch, `-InjectFault AfterDisable`, raises an error after both triggers are disabled and before commit. It is refused unless the connected name matches the clone pattern. The test proves:
   - the script exits non-zero;
   - nothing was deleted (row counts of both tables unchanged);
   - both triggers are enabled.
5. **Cleanup:** the test disposes of the clone afterwards, whether it passed or failed.

**Refusals tested in the same class** (no delete statement runs, row counts unchanged):
- a missing `-ConfirmDatabase`;
- a mismatched `-ConfirmDatabase`;
- a connected name outside the clone pattern. The test renames nothing; it checks the name rule on `AlveraDev` and `AlveraManualX` with the script's pure name check, never by connecting to those databases.

**Unchanged:** apart from this test, the agent never runs `-Delete`. `AlveraDev` is reviewed and cleaned only by the owner. The script's default stays report-only.

## A4. Service translation (clarifies the "Service" bullet in §7)

1. **The same-key replay comes first:** a repeated Idempotency-Key with the same request returns the original baseline; a different request is refused `409 key_reused`.
2. **Then the new check:** an existence check on `(NameKey, PeriodFrom, PeriodTo)`, inside the save's transaction, under `READCOMMITTEDLOCK`.
3. **A unique-index violation:** a SQL 2601/2627 error becomes `409 baseline_exists`, "A baseline with this name and period already exists.", **only when the violation names `UX_ReportBaselines_NameKey_Period`**. Every other save failure keeps today's behaviour, including the existing re-read on a same-key race and the 503 `save_failed`.

## A5. F-157 timing rule (N27-S7-03)

**Recording.** The reports walkthrough records every `GET /api/auth/permissions` response, with its duration, in the evidence file, in order.
- **Startup call:** the first permissions call of the run, made when the signed-out page first loads or at sign-in.
- **Post-startup calls:** every later one.
- No call is discarded.

**Forcing a post-startup call.** After its first report page has loaded, the walkthrough reloads the page once. A reload re-runs the identity call, so every run contains at least one post-startup call.
- The run fails as a check if no post-startup call is recorded, so a run that measures only startup never counts.
- The reload is part of the unchanged walkthrough, so the rerun includes it too.

**Trigger.** Any call over 1,000 ms, startup or post-startup, triggers one unchanged rerun for diagnosis. That rerun needs no new approval when it is within the per-run rules.

**Reproduced.** F-157 counts as reproduced only if a **post-startup** call is over 1,000 ms on that rerun. Then the agent stops and proposes a budget test and its measurement boundary before implementing it.

**Slow startup calls alone.** Two slow startup calls (one in each run) with no slow post-startup call do **not** count as F-157 reproduced. They are recorded as an open startup-latency observation: logged as the next free unassigned finding with both durations, and reported to the owner. They are not silently closed.

**Otherwise:** nothing is added beyond the recorded measurements.

## A6. Q-5ce wording (N27-S7-04)

- **Label:** `Clinical notes not finalized (notes at least 7 days old)`
- **Zero denominator, shown instead of a bare "Not available":** `Not available: No clinical encounters in this period were at least 7 days old when this metric was computed.`
- **Why:** this stays true when there are no encounters at all, and it does not imply that recent notes exist.

## A7. Tests (the owner's five, as amended)

| # | Test | Class | Changed by |
|---|---|---|---|
| 1 | A clean, populated clone upgrades: the column and index exist, both guard triggers stay enabled, no trigger fires, row counts are unchanged, and Up → Down → Up holds | new `BaselineNameKeyMigrationTests` (real migrator, clone) | — |
| 2 | Duplicates refuse with 51315 and the frozen text. Schema (columns, indexes, triggers), row counts and the migration history are identical before and after | the same | A1 |
| 3 | The diagnostic gives the code, the exact total and up to 20 groups with keys and ids: 21 groups lists 20 and totals 21, and a clean database gives none. The migration error and the logs carry no name or id | the same | A2 |
| 4 | Cleanup under exactly the A3 rules: report-only first; the success path keeps the A3.1 survivor (including a `SetAtUtc` tie) with its metrics, enables both triggers again, and the upgrade then succeeds; the failure path (`-InjectFault AfterDisable`) deletes nothing and leaves both triggers enabled; the name refusals | the same | A3 |
| 5 | Two simultaneous different-key requests give one baseline and one `409 baseline_exists`; a direct-SQL duplicate (differing only in case and spaces) fails with 2601 naming the index; the same-key replay still returns the original | `MeasurementBaselineTests` (extended) | A4 |

**Migration inventory:** the new class joins the clone group, and the pin moves from 43 to 44.

## A8. After approval

- **Allowed:** baseline reads and the measured runs from the proposal (§4), under the existing per-run stop rules (5 minutes; stop on an unexplained failure).
- **Not authorised:** push and checkpoint.
