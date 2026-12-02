# ALV-N027 slice 5, Part D2: recall changes in the Follow-ups timeline (F-136) - evidence

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-02
- **Design:** Addendum 04 revision 4 (`docs/design/ALV-N027_S5_ADDENDUM_04_RECALL_CHANGES_IN_FOLLOWUP_TIMELINE.md`), approved in review R04 (`.alveara/reviews/ALV-N027/ALV-N027_S5_ADDENDUM_04_REVIEW_R04.md`)
- **Base:** 12a9271
- **Item:** N27-S5-11 (F-136)
- **Also in this commit:** U-085 (an unexplained intermittent failure of the existing `REMINDER` walkthrough scenario during this part's baseline), recorded only, by owner direction (`docs/design/ALV-N027_S5_U085_RUNS.md`)

## 0. Checks before code (development database; read-only or in a rolled-back transaction)

- **Dependencies:** `AuditLogEntries` has no check constraints, default constraints, dependent objects or views. One auto-created statistics object exists on `EventType`.
- **Dry run:** the collation-preserving `ALTER COLUMN`s and the reviewed index succeeded in a transaction that was then rolled back (EventType: `SQL_Latin1_General_CP1_CI_AS`, 200 bytes). Afterwards the column was `nvarchar(max)` again.
- **Stop conditions:** neither R04 stop condition (a collation that cannot be preserved, or a dependency blocking the change) applied.

## 1. Changes

**Migration `20261202171401_IndexRecallPlanAudit`** (hand-written SQL in place of EF's generated `AlterColumn`/`CreateIndex`):
- **Up:**
  1. the `DATALENGTH` preflight (51312)
  2. the collation guard: each column's collation read from `sys.columns` and validated against `sys.fn_helpcollations()` (51313)
  3. both columns `nvarchar(100)`, each with exactly its own collation and its nullability
  4. the reviewed index
- **Down:** drop the index, then both columns `nvarchar(max)` with their current collation, unconditionally.
- **No collation is named** in the migration (a test checks the source).
- **Model:** `HasMaxLength(100)` on `EntityType` and `EventType`, and the index (keys `EntityType`, `TargetUserAccountId`, `EventType`, `TimestampUtc` descending; included column `PerformedByUserAccountId`). No property collation. The snapshot changes only those lines.

**Server:**
- **`RecallAuditText`** (new, pure):
  - field computation in the fixed order `interval`, `opt-out`, `opt-out reason`
  - the value-free text "Recall plan changed. Fields: …." and "Recall plan reset to the practice default."
  - a strict reader: exact prefix, allowlisted names, fixed order, no duplicates; anything else gives `null`, and legacy text is never parsed
- **`RecallAdminService`:** writes only those texts. The patient id is gone from both; it remains the entry's id.
- **`TimelineEntry`:** nullable task fields and `ChangedFields` (additive).
- **`FollowUpTimeline`** (new):
  - **Sources:** today's task-event query, unchanged; plus two recall seeks, one per event type, `TOP (200)`, `ORDER BY TimestampUtc DESC, Id`.
  - **Order and limit:** a private sort key (time descending, then task before recall, then `SqlGuid` order of the source id) is applied before the combined limit of 200.
  - **What a recall entry returns:** no detail, no task fields, no audit or source id. `Details` is read only for the format check.
  - **Route:** the existing ViewFollowUps route; no permission change.
- `FollowUpService.TimelineAsync` keeps its "patient exists" check and delegates to `FollowUpTimeline`.

**Client:**
- `workQueueApi.ts`: nullable task fields and `changedFields`.
- `PatientFollowUpTimeline`:
  - "Recall plan changed (interval, opt-out)", "Recall plan changed" (legacy) and "Recall plan reset to the practice default"
  - no task title or link for a recall entry

## 2. Tests

**Backend:**
- **`IndexRecallPlanAuditMigrationTests`** (new, 5; clone rollback; inventory 41 → 42):
  - values byte-identical (a null, non-ASCII text, trailing spaces) before Up, after Up, after Down and after Up again; column type, length, nullability and collation equal the originals at every step; index metadata; Up → Down → Up
  - 100 code units survive; 101 refuses with 51312 and the fixed message, with the columns still `max` and no index
  - two columns with different collations keep their own
  - the migration's own collation guard, run against a stand-in table with non-character columns, refuses with 51313 and changes nothing
  - the source contains no collation literal
- **`AlternateCollationAuditMigrationTests`** (new, 1; empty-database group 2 → 3):
  - a disposable database created `COLLATE Latin1_General_100_CI_AS_SC` and migrated from empty
  - both columns carry that collation before Up, after Up, after Down and after Up again
  - a non-ASCII value is byte-identical throughout; the database is always dropped
- **`RecallAuditTextTests`** (new, 19): changed fields and order, the value-free text, the reader's acceptance of only the exact format, and its rejection of legacy text, empty, unknown, duplicated, reordered, malformed, extra space, missing full stop, wrong case and trailing text.
- **`RecallTimelineTests`** (new, 6):
  - **Interleaving and fields:** recall entries interleave with task events by time and name their fields.
  - **No values out:** no value (987, "SECRET-REASON-XYZ"), detail, task field or patient id in the response; the new audit texts are exact.
  - **Legacy and scope:** a legacy or malformed row is generic; another patient's rows and another entity's rows never appear.
  - **Limit:** 200 across both sources, newest first.
  - **Ties:** equal times put task events first, then SQL Server id order, identical over repeated calls (150 + 150 at one instant).
  - **Permission:** the route still needs ViewFollowUps (billing 403; the front desk, with no audit-log permission, sees it).
  - **Query shape:** each recall read is plain equalities on the three key columns, `ORDER BY [TimestampUtc] DESC, [Id]`, `TOP`, with no LIKE/OR/IN/CAST/CONVERT/UPPER/LOWER.
- **`RecallReasonAndClosedListTests`** (D1) extended: clearing a stale reason now writes "Recall plan changed. Fields: opt-out reason.".

**Client:** `WorkQueueScreens.test.tsx`, a new test: the recall entries' wording (fields, legacy, reset), no task title or link, nothing empty shown, axe.

**Walkthrough:** the "SLICE 5 PART D2" scenario in `follow-ups-real-backend.spec.ts`.
- **Hard before and after:** plan changes save and reset, and no value reaches the timeline, its screen or the audit.
- **Soft before, hard after:** the timeline entries (changes, reset, no task or detail, `["interval"]`), the newest audit text, and the screen wording.

**Negative controls** (planted, run, restored byte-identically; sha256 checked):

| Planted defect | Result |
|---|---|
| `EventType` an included column instead of a key | migration tests 4/5: the metadata test fails |
| A collation hardcoded in the resize | 3/6: the source check, the mixed-collation test and the alternate-collation test fail |
| A recall entry returns the audit detail | timeline tests 4/6: the no-value and legacy tests fail |
| The parser accepts a reordered list | audit-text tests 16/19: reordered, duplicated and the format guard fail |
| The tie-break uses .NET `Guid` order instead of SQL Server order | timeline tests 5/6: the tie test fails |

## 3. Supporting evidence: the actual plan (not a pass/fail test)

- **Database:** a disposable database migrated to D2, seeded with 20,000 audit rows using random test ids only. 400 of the rows belong to the test id `11111111-2222-3333-4444-555555555555`: 200 `RecallPlanChanged` rows of `PatientRecallPlan` and 200 `PatientViewed` rows of `Patient`. The rest have random ids and four event types. No patient data. The database was dropped afterwards.
- **Captured with:** `SET STATISTICS PROFILE ON` and `OPTION (RECOMPILE)`.
- **The recall read** (`RecallPlanChanged`) produced:

```
200 rows: Top(TOP EXPRESSION:((200)))
200 rows: Nested Loops(Inner Join, OUTER REFERENCES:([a].[Id], [Expr1001]) WITH ORDERED PREFETCH)
200 rows: Index Seek(OBJECT:([AuditLogEntries].[IX_AuditLogEntries_EntityType_Target_EventType_Time]), SEEK:([a].[EntityType]=N'PatientRecallPlan' AND [a].[TargetUserAccountId]={guid'11111111-2222-3333-4444-555555555555'} AND [a].[EventType]=N'RecallPlanChanged') ORDERED FORWARD)
200 rows: Clustered Index Seek(OBJECT:([AuditLogEntries].[PK_AuditLogEntries]), SEEK:([a].[Id]=[a].[Id]) LOOKUP ORDERED FORWARD)
```

- **How to read it:**
  - one seek on the new index, with all three equalities, already in time order (no Sort)
  - a key lookup only for the 200 rows returned (`Details`)
- Two capture attempts produced no plan, and their databases were dropped: a path error, then a SHOWPLAN of an `sp_executesql` wrapper, which shows only the outer call.

## 4. Runs (one at a time)

| Run | Tree | Result | Duration |
|---|---|---|---|
| 1. Baseline: `WorkQueueApiTests`, `RecallReasonAndClosedListTests`, `AuditLogApiTests`, `AuditLogImmutabilityTests`, `AuditSessionLifecycleTests`, `RealMigrationInventoryTests` | before | 44, 3, 4, 6, 8, 5 = 70/70 | 395 s |
| 2. `follow-ups` walkthrough with the D2 scenario | before | first attempt: the existing `REMINDER` scenario failed (U-085, unexplained; 1 passed, 1 failed, 8 not run); the owner-approved unchanged rerun with the API log and trace: 9 existing passed, D2 failed only its 6 soft checks, every hard check passed | 46 s, 85 s |
| 3a. `RecallAuditTextTests` | after | 19/19 | 5 s |
| 3b. `IndexRecallPlanAuditMigrationTests` | after | 3/5 (fixture fault: the test's metadata query concatenated catalog text with database text, a collation conflict; fixed with `COLLATE DATABASE_DEFAULT` in the test queries only), then 5/5 | 39 s, 40 s |
| 3c. `AlternateCollationAuditMigrationTests` | after | 1/1 | 17 s |
| 3d. `RecallTimelineTests` | after | 6/6 | 47 s |
| 3e-3j. Run 1's six classes | after | 70/70 | 386 s |
| 4. Client follow-up tests | after | 52/52 | ~10 s |
| 5. `follow-ups` walkthrough | after | 10/10 | 64 s |
| 5. `follow-ups` walkthrough with every D2 check hard | after | 10/10 | 74 s |
| 5. `work-queue` walkthrough | after | 8/8 | 68 s |
| 6. Full client unit run | after | **2689/2691**: the 2 failures are U-054 (`MfaEnrollmentRequired.test.tsx`). Not a green suite. | 223 s |
| 7. Build | after | ok | 9 s |
| 7. Mocked Playwright | after | 191 passed, 33 skipped | 26 s |
| Negative controls | planted | all five caught; files restored (sha256 equal); test build redone from the restored source | 58, 62, 56, 10, 60 s |
| Residue | | AlveraTest_ 1 (the 2026-11-16 leftover); no AlveraTest_coll_ or showplan database left; AlveraWalk_ 0 | |

**Stop conditions (R04):** not reached. There was no over-length value, the collation was read and preserved, and no dependency blocked the change. Only the two column constraints, the one index, the response widening and the audit-text change were made, with no permission change and no other schema change.

**Ledger:** `.alveara/PROGRAM_REGRESSION_LEDGER.md` row N27-S5D-1 (ALV-N028 obligation, including the timing on a populated copy).
