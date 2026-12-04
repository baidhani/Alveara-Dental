# ALV-N027 slice 7 (reports and measurement): verify-first proposal

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-04
- **Status:** proposal for the owner and the reviewer. **Read-only:** no code, test or database was changed or run to write it.
- **Tree read:** `a195543` (slice 6 closed). `origin/main` is `0c849dc`; 28 local commits are unpushed. Push and checkpoint are separate decisions.
- **Scope:** brief §7 and §10, slice 7:
  - N27-S7-01: F-216, baseline uniqueness;
  - N27-S7-02: F-217, the overlap wording;
  - N27-S7-03: F-157, permission-call latency;
  - N27-S7-04: Q-5ce, the clinical-notes metric;
  - N27-S7-05: case 12.02, report reconciliation.

## 1. What verify-first found

| # | Finding | Evidence | Consequence |
|---|---|---|---|
| V1 | **Guard-number conflict.** The brief's backstop `THROW 51312` is already used by slice 5 (`IndexRecallPlanAudit`, its DATALENGTH preflight). `51313` (the same migration) and `51314` (`CodeProviderSpecialties`) are also used. The highest number in use is 51314. | search of `src/Alveara.Api/Migrations` for `THROW 513nn` | Use **51315**. Reusing 51312 would make two different refusals look the same to support. Needs a brief amendment (decision S7-D1). |
| V2 | **No upgrade runner exists to host the "upgrade preflight".** At startup the app only detects pending migrations: `StartupMode` reports `UpgradeRequired`, and the setup endpoint answers `503 upgrade_required`. Migrations are applied today by `scripts/Initialize-DevDatabase.ps1` and the test runners. The installer and upgrader belong to ALV-N013, which is paused. | `StartupMode.cs:69`, `SetupController.cs:35`; no `MigrateAsync` in the product | The brief's preflight has no host to attach to (decision S7-D2). The migration backstop alone still guarantees nothing changes. |
| V3 | **Duplicates today.** `MeasurementBaselineService` is idempotent per Idempotency-Key only. Two saves with fresh keys make two identical baselines (F-216 confirmed). | `MeasurementBaselineService.cs:30-73`; the only unique index is on `IdempotencyKey` | As the brief says |
| V4 | **The table is append-only.** `TR_ReportBaselines_Guard` and `TR_ReportBaselineMetrics_Guard` are AFTER UPDATE/DELETE triggers (51270–51273). Adding a persisted computed column is DDL, which should not fire them. | `20261029043602_AddReportBaselines.cs:94-105` | To be **proven** by owner test 1 on a populated clone, not assumed. |
| V5 | **The name rules.** The name is at most 100 characters and is required. A CHECK rule refuses an empty or blank name. | `ReportBaseline.cs:5`, `ReportBaselineModel.cs:19,29` | `NameKey` = `UPPER(LTRIM(RTRIM([Name])))` fits within `nvarchar(100)`; an index key of 100 + 3 + 3 bytes is well under the limit. |
| V6 | **The service's existing race handling.** A `DbUpdateException` on save re-reads by key, so the loser of two identical requests returns the winner's baseline. | `MeasurementBaselineService.cs:61-69` | The new 2601/2627 translation to `409 baseline_exists` must run **after** that key check. A same-key replay still returns the original; only a different key with the same name and period becomes 409. |
| V7 | **The F-217 text.** The overlap reason reads "The baseline period does not end before this period starts, so the two overlap or are the wrong way round." | `MeasurementComparisonService.cs:22` | Replace it with the brief's sentence |
| V8 | **The Q-5ce metric.** Only notes at least 7 days old count (`NoteGraceDays = 7`). The description already says "at least 7 days old", but the screen shows "0 of 0" or "Not available" with no reason. | `MetricDefinitions.cs:29-45`; `reportFormat.ts:48` | Fix the label and the "Not available" explanation on the client (C) |
| V9 | **Case 12.02.** ALV-N024 added `BillingReconciliationTests` (1 test). The financial report totals (`FinancialReportsTests`) are not yet reconciled with their transactions over one fixed seeded period. | survey row "case 12.02: NOT YET CHECKED" | A new U test over a fixed seeded period. Its exact report set is listed in §4. |
| V10 | **F-157.** About 4,000 ms permission calls were recorded once in the manual pass and not reproduced since. | survey row F-157 | Re-measure in the reports walkthrough. A budget test is added only if the slowness reproduces (decision S7-D4). |

## 2. Plan for N27-S7-01 (F-216), the owner's model as amended by S7-D1 and S7-D2

**Migration** `BaselineNameKeyUnique`, one transaction:
1. **Backstop:** if any key `(UPPER(LTRIM(RTRIM(Name))), PeriodFrom, PeriodTo)` has more than one row: `THROW 51315, 'Upgrade refused: duplicate report baselines exist (code report_baseline_duplicates). Nothing was changed. Run the duplicate report.', 1`. The message carries no name, id or count, so no data leaks through an error.
2. **Otherwise:** add `NameKey` as a persisted computed column, then the ordinary unique index `UX_ReportBaselines_NameKey_Period (NameKey, PeriodFrom, PeriodTo)`.
3. **What stays:** the time zone is not in the key; there is no legacy bypass; nothing is deleted, hidden or renamed.

**Preflight** (read-only; host per S7-D2):
- A pure query class, `ReportBaselineDuplicateCheck`. It returns the code `report_baseline_duplicates`, the total number of duplicate groups, and up to 20 groups, each with its key values and baseline ids. It changes nothing.

**Service:**
1. The existing key replay check comes first.
2. Then a `READCOMMITTEDLOCK` existence check inside a transaction.
3. A 2601/2627 error from `UX_ReportBaselines_NameKey_Period` (from a race or direct SQL) becomes `409 baseline_exists`, "A baseline with this name and period already exists." Any other `DbUpdateException` keeps today's 503.

**Dev-only cleanup script** `scripts/dev/ReportBaselineDuplicates.ps1`:
- report-only by default;
- `-Delete` works only with `-ConfirmDatabase` and the exact allowed names;
- the trigger is disabled and re-enabled inside one transaction (`try/finally`, with a check afterwards);
- it keeps the oldest row per key.

The agent never runs `-Delete` except against the disposable `AlveraTest_<32 hex>` databases that owner test 4 creates. **AlveraDev is never touched.**

**Rollback plan:**
- **Down:** drop the index, then the column. This works with or without data, because both are pure schema and the guard triggers do not fire on DDL (proved in test 1).
- **Recovery:** a failed Up rolls back entirely, inside its transaction. The pre-upgrade backup is the recovery point for an installation (as stated for the slice 5 migration). The application must not be in use while it runs: it takes a schema-modification lock on a small table.
- **Proof:** Up → Down → Up on a populated clone, with row counts, triggers and the existing indexes compared.

**The owner's five tests:**
- **Test 1 (a clean database upgrades):** test class `BaselineNameKeyMigrationTests`, real migrator on a clone. A populated clone with no duplicates upgrades. The column and index exist; both guard triggers are still enabled, with no trigger row written; row counts are unchanged; Up → Down → Up holds.
- **Test 2 (duplicates refuse, nothing changes):** same class. A clone with seeded duplicates fails with 51315. The schema (columns, indexes, triggers) and the row counts of both tables are identical before and after, and the migration history has no new row.
- **Test 3 (the diagnostic names keys and ids):** same class, through `ReportBaselineDuplicateCheck`. It returns the code, the exact total and groups with key values and ids. A boundary case has 21 groups: 20 are listed and the total says 21. A clean database returns none.
- **Test 4 (after cleanup, the upgrade succeeds):** same class. On the disposable clone, the cleanup script runs report-only (nothing changes), then with `-Delete -ConfirmDatabase <that clone>`. Afterwards the oldest row is kept, the trigger is enabled again, and the migration succeeds. Refusals are checked too: `AlveraDev` and a non-matching name are refused before connecting to delete.
- **Test 5 (the database refuses concurrent requests and direct SQL):** `MeasurementBaselineTests`, extended. Two simultaneous different-key requests produce one baseline and one 409 `baseline_exists`. A direct-SQL insert of a duplicate (name differing only in case and spaces) fails with 2601. The same-key replay still returns the original.

## 3. Plan for the other items

| Id | Change | Proof |
|---|---|---|
| N27-S7-02 (F-217) | The overlap reason becomes exactly "Your baseline period must end before the period you are comparing it to." The status code is unchanged. | U (`MeasurementBaselineTests`, exact sentence) |
| N27-S7-03 (F-157) | No product change unless it reproduces. The reports walkthrough records the duration of every `GET /api/auth/permissions` call as soft evidence. | W, plus a budget test only on reproduction (S7-D4) |
| N27-S7-04 (Q-5ce) | The metric label says "notes at least 7 days old". "Not available" gets a visible reason, for example "No notes in this period are 7 or more days old yet." | C (`MeasurementView.test.tsx`) |
| N27-S7-05 (case 12.02) | No product change expected. A reconciliation test over a fixed seeded period: the financial report's charges, payments and adjustments equal the sum of the period's ledger transactions, and a transaction just outside the period is excluded. | U (new `ReportReconciliationTests`, built on `CompletionTestBase`) |

## 4. Measured run estimates (from recorded runs)

| Run | Measured | Source |
|---|---|---|
| `MeasurementBaselineTests` | 11/11, 64 s | slice 6 Part B fixture runs |
| `MetricsTests` | 6/6, 54 s | the same |
| `FinancialReportsTests` | 12/12, 83 s | the same |
| `ClinicalReportsTests` | 10/10, 70 s | the same |
| `BillingReconciliationTests` | 1/1, 30 s | the same |
| `RealMigrationInventoryTests` | 5/5, 3–5 s | slice 6 campaign |
| New `BaselineNameKeyMigrationTests` (about 8 cases, clone-based) | not measured; estimated ~120 s | comparable to `CodeProviderSpecialtiesMigrationTests`, 25 cases in 114 s |
| New `ReportReconciliationTests` (2–3 cases) | not measured; estimated ~45 s | comparable to `BillingReconciliationTests` |
| Reports walkthrough (7 tests) | 35–37 s, plus about 1 min with a build | measured-durations record |
| Client report tests (5 files) | not measured as a group; estimated ~15 s | report files are small (~3 s each) |
| tsc, vite build | ~10 s, ~12 s | slice 6 campaign |

- **Baseline before code:** about 6 minutes, all measured. The four existing classes, the reports walkthrough and the client report files.
- **After code:** about 10 minutes, including the new classes; each run alone, none over 5 minutes.
- **Negative controls:** about 5 minutes.
- **Total:** about **20–25 minutes**, all in runs of 5 minutes or less.
- **Migration inventory:** the new class joins the clone group, so its pin moves from 43 to 44.
- **Not here:** the chain and the broad regressions are not in slice 7. The final slice 7 campaign is proposed separately, like slice 6's.

## 5. Decisions needed before code

- **S7-D1:** the backstop guard number is 51315, not 51312 (V1). Record it as a brief amendment. Recommended: yes.
- **S7-D2: the preflight host** (V2):
  - **(a) recommended:** ship the read-only `ReportBaselineDuplicateCheck`, with tests, plus the report-only mode of the dev script, which uses the same query. Record its wiring into the real upgrader as a requirement for ALV-N013. The migration backstop (51315) guarantees refusal on every path meanwhile.
  - **(b):** also call it from `Initialize-DevDatabase.ps1` before migrating. That is shared infrastructure, so it needs your approval.
- **S7-D3:** confirm the agent may run the cleanup script's `-Delete` path only on the disposable `AlveraTest_` clones that test 4 creates, never on AlveraDev or any other database.
- **S7-D4:** the F-157 reproduction threshold, for example any permissions call slower than 1,000 ms in the walkthrough. Below it, nothing is added.
- **S7-D5:** the exact Q-5ce wording for the label and the "Not available" reason (the §3 proposal or yours).
