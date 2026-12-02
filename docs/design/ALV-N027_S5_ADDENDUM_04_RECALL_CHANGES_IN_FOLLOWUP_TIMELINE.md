# ALV-N027 Slice 5 – Addendum 04: Recall changes in the follow-up timeline

- **Story:** ALV-N027, slice 5 Part D. Item N27-S5-11 (F-136): recall-plan changes are shown in the patient's Follow-ups timeline, read from the existing recall audit rows.
- **Revision:** 3 (supersedes the migration design approved in review R02, `.alveara/reviews/ALV-N027/ALV-N027_S5_ADDENDUM_04_REVIEW_R02.md`: the approved key columns were found to be `nvarchar(max)`, which SQL Server cannot use as index keys; see §4 and §8)
- **Status:** PROPOSED for independent review R03. **No F-136 (Part D2) implementation before approval.** Part D1 (F-132, F-135 reason handling, S5-12, the completion bell signal) proceeds separately by owner direction of 2026-12-02 and does not touch this addendum's scope.
- **Session:** CC-20261123-q4vn
- **Base:** `main` at 5c7877f
- **Migration:** **one** (§4): it constrains `AuditLogEntries.EntityType` and `EventType` from `nvarchar(max)` to `nvarchar(100)`, behind a preflight, and then creates the index approved in R02. This is an exception to the brief's "no migration", proposed because the verify-first report found no bounded way to read the audit table per patient.
- **Permission change:** none

## 1. What exists

- Recall plan changes are audited by `RecallAdminService`. Each record has:
  - `EventType` `RecallPlanChanged` (`SetPatientAsync`) or `RecallPlanReset` (`ResetPatientAsync`)
  - `EntityType = "PatientRecallPlan"`
  - entity id `TargetUserAccountId` = the **patient id**
  - `PerformedByUserAccountId` = the actor, and `TimestampUtc`
- **Today's `Details` text carries values and the patient id**, for example "Recall plan set for patient {id}: interval 180, opted out True."
- The Follow-ups timeline (`FollowUpService.TimelineAsync`, `FollowUpService.WorkQueue.cs`) reads follow-up task events only. It returns `IReadOnlyList<TimelineEntry>` with `TimelineEntry(Guid TaskId, string TaskTitle, string TaskKind, string TaskStatus, string EventKind, Guid? ActorUserId, string? ActorName, DateTimeOffset OccurredAtUtc, string? Detail)`. At most 200 entries, newest first.
- `GET api/patients/{id}/follow-ups/timeline` requires **ViewFollowUps**. So does `GET api/patients/{id}/recall`, which returns the plan itself (interval, opt-out, reason).
- `AuditLogEntries` has **no index besides its primary key**.

## 2. Timeline entry shape (additive, one response)

`TimelineEntry` gains nullable task fields and one new field. Every existing task entry keeps exactly the values it has today.

```csharp
public sealed record TimelineEntry(Guid? TaskId, string? TaskTitle, string? TaskKind, string? TaskStatus, string EventKind, Guid? ActorUserId, string? ActorName,
    DateTimeOffset OccurredAtUtc, string? Detail, IReadOnlyList<string>? ChangedFields = null);
```

A **recall entry** looks like this:
- `TaskId`, `TaskTitle`, `TaskKind` and `TaskStatus` are **null**.
- `EventKind` is `RecallPlanChanged` or `RecallPlanReset`. These new event-kind values never collide with task event kinds.
- `ActorUserId` / `ActorName` name the person, by the shared actor-name rule.
- `OccurredAtUtc` is the audit `TimestampUtc`.
- `Detail` is **always null**. The audit `Details` text is never returned.
- `ChangedFields`:
  - for a `RecallPlanChanged` row written after this change: the approved field names in fixed order (§5)
  - for a legacy row, or a `RecallPlanReset`: **null**, and the client shows the generic text

**Client wording:**
- "Recall plan changed" with " (interval, opt-out)" when `ChangedFields` is present
- "Recall plan changed" alone for a legacy row
- "Recall plan reset to the practice default"

`TaskId` and `TaskTitle` become optional in the client type, and the client never builds a task link for a recall entry.

## 3. The query (patient-scoped, bounded, no audit-log permission)

Two queries, one per event type, each a seek on the §4 index with all three key predicates as plain equalities:

```
for @eventType in ('RecallPlanChanged', 'RecallPlanReset'):
  SELECT TOP (200) Id, EventType, PerformedByUserAccountId, TimestampUtc, Details
  FROM AuditLogEntries
  WHERE EntityType = 'PatientRecallPlan' AND TargetUserAccountId = @patientId AND EventType = @eventType
  ORDER BY TimestampUtc DESC, Id ASC
```

The two results (at most 200 each) are merged with the task events by the ordering in §3.1 before the combined limit of 200 is applied. Two equality seeks are used rather than one `IN` predicate, so each read is a single ordered range on the index.

- It runs inside `TimelineAsync`, behind the existing **ViewFollowUps** route, after the existing "patient exists" check.
- It reads only these columns: `EventType`, `PerformedByUserAccountId`, `TimestampUtc`, `Details` (Details only for the §5 format check, which happens on the server; it is never projected to the client).
- The caller never queries the audit log. **No audit-log permission is used, granted or widened.** `ViewAuditLog` and the audit endpoints are untouched.
- **What a reader learns:** only that the plan changed or was reset, who did it and when, plus the changed field names for new rows. Every ViewFollowUps holder can already read the current plan, so nothing is newly disclosed.
### 3.1 One deterministic order across both sources

Every candidate entry gets an **internal** sort key. It is never sent to the client, and no audit id is exposed. The key is compared field by field:

1. `OccurredAtUtc`, descending (the task event's `OccurredAtUtc`; the audit row's `TimestampUtc`)
2. `SourceRank`, ascending: task events = 0, recall audit rows = 1 (on an exact time tie a task event comes first)
3. `SourceId`, ascending, compared in **SQL Server `uniqueidentifier` order**: the `FollowUpTaskEvents.Id` or the `AuditLogEntries.Id`. In memory this uses `System.Data.SqlTypes.SqlGuid` comparison, which matches SQL Server's order. The .NET `Guid` order differs, so it is not used.

**Fetching and limiting:**
- Each source is fetched with the same order inside the source (`ORDER BY time DESC, Id ASC` in SQL, where `Id ASC` is SQL Server's own `uniqueidentifier` order), limited to 200: today's task query, and the two recall queries.
- The union of those at most 600 rows is sorted by the full key, and the first 200 are returned.
- Each source's own first 200 under this order is a prefix of that source in the combined order, so the combined first 200 is exactly the first 200 of all entries. The result is identical across calls and machines.

The task query today orders `OccurredAtUtc DESC, Id`; it keeps that order. Only the in-memory merge is new.

## 4. The migration (`IndexRecallPlanAudit`): constrain two columns, then the index

### 4.0 Why the columns change (new in revision 3)

`AuditLogEntries.EntityType` and `EventType` are `nvarchar(max)`. SQL Server refuses an `nvarchar(max)` column as an index key (error 1919, "is of a type that is invalid for use as a key column in an index"). This was confirmed on 2026-12-02 on a development database inside a rolled-back transaction. The index approved in R02 therefore cannot be created as written. Both columns are constrained to `nvarchar(100)` in the same migration, before the index.

Current facts (development database, 899 rows): the longest `EntityType` is 27 characters, the longest `EventType` is 34. Every `EventType` and `EntityType` constant in the code is far below 100 characters.

| Column | Today | After Up |
|---|---|---|
| `EntityType` | `nvarchar(max) NULL`, `SQL_Latin1_General_CP1_CI_AS` | `nvarchar(100) NULL`, same collation |
| `EventType` | `nvarchar(max) NOT NULL`, `SQL_Latin1_General_CP1_CI_AS` | `nvarchar(100) NOT NULL`, same collation |

Nullability, collation and every stored value are preserved. The EF model gets `HasMaxLength(100)` for both properties, so the snapshot matches the database.

### 4.1 Up, in this order

1. **Preflight** (refuses before any schema change). It uses `DATALENGTH`, not `LEN` (`LEN` ignores trailing spaces; `DATALENGTH` counts the stored bytes, 2 per UTF-16 code unit, so 200 bytes = 100 code units):

```sql
IF EXISTS (SELECT 1 FROM [AuditLogEntries] WHERE DATALENGTH([EntityType]) > 200 OR DATALENGTH([EventType]) > 200)
    THROW 51312, 'Upgrade refused: an audit entry has an EntityType or EventType longer than 100 characters. Nothing was changed. Contact support before upgrading.', 1;
```

   - **Error 51312** is a new, stable number (the next free one after 51311), with the fixed message above. The upgrade tooling and support can recognise it.
   - The migration runs in EF Core's migration transaction, so when the preflight refuses, no column is altered and no index is created.
2. **Constrain the columns**, explicitly stating nullability and collation so neither can drift:

```sql
ALTER TABLE [AuditLogEntries] ALTER COLUMN [EntityType] nvarchar(100) COLLATE SQL_Latin1_General_CP1_CI_AS NULL;
ALTER TABLE [AuditLogEntries] ALTER COLUMN [EventType] nvarchar(100) COLLATE SQL_Latin1_General_CP1_CI_AS NOT NULL;
```

3. **Create the index** (unchanged from R02):

```sql
CREATE NONCLUSTERED INDEX [IX_AuditLogEntries_EntityType_Target_EventType_Time]
ON [AuditLogEntries] ([EntityType], [TargetUserAccountId], [EventType], [TimestampUtc] DESC)
INCLUDE ([PerformedByUserAccountId]);
```

- **`EventType` is a key column** (third), so each of the two §3 queries is one equality seek on `(EntityType, TargetUserAccountId, EventType)`. It reads only the requested event type's rows for that patient, already in `TimestampUtc DESC` order. The other audit rows for the same entity are not read.
- **Two event types:** the two seeks return two time-ordered ranges. They are merged with the task events by §3.1. No sort over the audit table is needed.
- `Details` is not included in the index (it is long text). For the at most 200 rows per seek, it is read by key lookup and used only for the server-side format check in §5.
- The query becomes a bounded seek per patient and event type, instead of a full scan of the audit table on every timeline load.
- It is general enough to serve any later per-entity audit read. It is not used to widen access.
- It is created with the default options (SQL Express has no online index builds).
- **Key size:** the largest possible key is `EntityType` 200 bytes + `TargetUserAccountId` 16 + `EventType` 200 + `TimestampUtc` (`datetimeoffset(7)`) 10 = **426 bytes**, well below SQL Server's 1,700-byte limit for a nonclustered index key. No warning about key size can occur.

### 4.2 Down, in this order (unconditional)

1. Drop the index.
2. Restore both columns to `nvarchar(max)`, with the same nullability and collation:

```sql
ALTER TABLE [AuditLogEntries] ALTER COLUMN [EntityType] nvarchar(max) COLLATE SQL_Latin1_General_CP1_CI_AS NULL;
ALTER TABLE [AuditLogEntries] ALTER COLUMN [EventType] nvarchar(max) COLLATE SQL_Latin1_General_CP1_CI_AS NOT NULL;
```

Down has no preflight and no condition: widening can never lose data, and it changes no value.

### 4.3 Operational risk (new in revision 3)

- **Size-of-data operation.** Changing a column from `nvarchar(max)` to `nvarchar(100)` makes SQL Server read and check every row, and may rewrite the rows. Down (back to `max`) is metadata-heavy as well. Both take time proportional to the size of `AuditLogEntries`.
- **Locking and downtime.** Each `ALTER COLUMN` takes a schema-modification lock on `AuditLogEntries` for its whole duration. Every audited action in the application writes to that table, so **the application must not be in use while the upgrade runs**. This matches the existing upgrade procedure, which stops the service before migrating. On SQL Express there are no online operations. Expected time on a small practice database (thousands to low hundreds of thousands of audit rows) is seconds to a few minutes; it is measured on a populated copy as an ALV-N028 obligation.
- **Required backup and preflight point.** The upgrade's existing pre-upgrade backup must complete before this migration runs. The 51312 preflight is the first statement of the migration, so a refusal leaves the database exactly as it was, and the backup is the recovery point for any other failure.
- **Ledger:** the migration and its tests go into the ALV-N028 regression ledger, including the timing on a populated copy.
- **Rejected alternative:** a bounded query without an index (for example TOP over a time window). It still scans the table and cannot be made bounded by patient.

## 5. Future recall audit text: field names only

`RecallAdminService.SetPatientAsync` writes a new fixed `Details` format. **It contains no values and no patient id**; the patient is the entity id.

```
Recall plan changed. Fields: <comma-separated allowlisted names in fixed order>.
```

**Allowed field names, in stable order:**
1. `interval`: the patient's own interval (`IntervalDays`)
2. `opt-out`: whether the patient is opted out (`OptedOut`)
3. `opt-out reason`: the reason (`Reason`), which after F-135 exists only while opted out

**Rules:**
- A field is named only when its stored value actually changed. This is computed by comparing the old and new plan in the service.
- A plan created for the first time names the fields that are set (interval and/or opt-out, plus the reason if any).
- `RecallPlanReset` keeps a fixed, value-free text: "Recall plan reset to the practice default." Its current text also carries the patient id; the id is removed.
- **Reading:** `ChangedFields` is filled only when `Details` matches the exact new format and every token is in the allowlist. Anything else counts as a legacy row and shows the generic text. **Old value-bearing text is never parsed.** The new format is recognised by its exact prefix, which legacy rows cannot have, because they start "Recall plan set for patient".

## 6. Tests

**Backend:**
- **Order and limit:** task entries and recall entries interleave by time; the 200 limit holds across both.
- **Patient scope:** another patient's recall rows never appear. A row with another `EntityType` and the same id never appears.
- **Permission:** without ViewFollowUps → 403 (existing matrix unchanged). `ViewAuditLog` is not needed. An audit-only role does not gain the timeline.
- **No values out:** a plan changed with distinctive values (interval 987, reason "SECRET-REASON-XYZ") produces a response containing neither value, and a new audit row containing neither.
- **Field-name text:** only the allowlist appears, in fixed order, and only for fields that changed. An unchanged save writes no audit row (existing quiet replay).
- **Legacy rows:** a seeded old-format row shows as generic with `ChangedFields = null`.
- **Reset:** entry shape correct; no patient id in the new text.
- **Index metadata (pass/fail):** after Up, `sys.indexes` / `sys.index_columns` show `IX_AuditLogEntries_EntityType_Target_EventType_Time` as non-unique, non-clustered, with key columns in order `EntityType`, `TargetUserAccountId`, `EventType`, `TimestampUtc` (the last descending) and included column `PerformedByUserAccountId`. After Down it is absent.
- **Migration tests (new in revision 3, pass/fail; one class, in the migration inventory):**
  - **Values preserved byte for byte:** seeded audit rows (including a null `EntityType`, non-ASCII text and trailing spaces) are read as `varbinary` before Up, after Up and after Down, and are identical each time.
  - **Exactly 100 UTF-16 code units** in each column passes the preflight and survives Up and Down unchanged.
  - **Over the limit:** a value of 101 code units makes Up fail with 51312 and the fixed message, and afterwards the column types are still `nvarchar(max)` and the index does not exist (no schema change).
  - **Column metadata after Up and after Down:** type, `max_length` (200 bytes, then -1), nullability and collation, read from `sys.columns`.
  - **Index metadata:** as above.
  - **Up → Down → Up** succeeds, and the final state equals the first Up.
  - **Row counts and audit contents unchanged** across the whole cycle (every row compared column by column).
- **Query shape (pass/fail):** the generated SQL of each recall query (EF `ToQueryString()`) has plain equality predicates on `EntityType`, `TargetUserAccountId` and `EventType`, with no function or conversion applied to those columns (sargable). It has `ORDER BY [TimestampUtc] DESC, [Id]` and `TOP`. It has no `OR`/`IN` across event types and no leading-wildcard `LIKE`.
- **Tie-breaker:** task and recall entries with identical timestamps come out in the §3.1 order. A fixture with more than 200 entries and ties at the cut-off returns exactly the expected first 200, the same on repeated calls.
- **Supporting evidence only:** a representative SHOWPLAN capture on a seeded database, kept with the slice evidence. It is not an automated pass/fail test, because the optimizer's choice on small test databases is not a correctness signal.

**Client:**
- recall entries render without a task link, with field names or the generic text
- legacy and reset wording

**Walkthrough** (`follow-ups`):
- change the interval, opt out, then reset
- each appears in the timeline, without values

## 7. Stop conditions

- More than the two column constraints, the one index, the `TimelineEntry` widening, and the `RecallAdminService` audit text change.
- Any stored audit value would need to change, or the preflight would need to truncate or rewrite data.
- Any permission change.
- Any audit `Details` or value would reach the client.
- Parsing of legacy text would be needed.

## 8. History

**Revision 1** (943c464), reviewed in R01, CHANGES REQUIRED, with three blocking findings:
1. `EventType` was only an included column of the index.
2. The ordering of equal timestamps across task and recall entries was underspecified.
3. A plan assertion was proposed as a test.

**Revision 2** applies them:
1. `EventType` is a key column, and the query is two equality seeks (§3, §4).
2. The internal sort key is time descending, then source rank, then SQL-order id, applied before the combined 200 limit (§3.1).
3. Index-metadata and sargable query-shape tests are pass/fail; SHOWPLAN is supporting evidence only (§6).

The non-blocking scope accepted in R01 is unchanged: nullable task fields, the recall event kinds, the patient-scoped ViewFollowUps read, generic legacy wording, value-free future audit text, the fixed field-name allowlist, and no parsing of legacy text.

**Revision 2** was approved in R02 (APPROVED FOR IMPLEMENTATION).

**Revision 3** (2026-12-02) supersedes R02's migration design. At the start of implementation the approved index could not be created: `EntityType` and `EventType` are `nvarchar(max)`, which SQL Server refuses as index keys (error 1919, confirmed on a development database inside a rolled-back transaction). No D2 code was written. By owner decision (option 1 of three: constrain the columns; the alternatives were persisted computed copies, or keying the index on the patient id only, which is not bounded per patient), revision 3:
- constrains both columns to `nvarchar(100)` in the same migration, preserving nullability, collation and every value, with `HasMaxLength(100)` in the EF model (§4.0);
- adds a `DATALENGTH` preflight with the stable error 51312 that refuses before any schema change (§4.1);
- fixes the Up order (preflight, columns, index) and the unconditional Down order (index, then columns back to `nvarchar(max)`) (§4.1, §4.2);
- documents the key size (426 bytes, under 1,700), the size-of-data rewrite, the locking and downtime risk, and the backup and preflight point (§4.1, §4.3);
- adds the migration tests for values, the 100-unit boundary, the refusal, column and index metadata, Up → Down → Up and unchanged audit contents (§6), and two stop conditions (§7).

Everything else is as approved in R02: the index definition, the two equality seeks, the cross-source order and limit, the response widening, the audit-text change, the permission and scope rules, and the remaining tests.
