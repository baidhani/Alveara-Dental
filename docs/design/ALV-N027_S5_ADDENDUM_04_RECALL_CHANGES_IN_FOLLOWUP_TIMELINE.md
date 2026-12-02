# ALV-N027 Slice 5 – Addendum 04: Recall changes in the follow-up timeline

- **Story:** ALV-N027, slice 5 Part D. Item N27-S5-11 (F-136): recall-plan changes are shown in the patient's Follow-ups timeline, read from the existing recall audit rows.
- **Revision:** 2 (applies review R01, `.alveara/reviews/ALV-N027/ALV-N027_S5_ADDENDUM_04_REVIEW_R01.md`, CHANGES REQUIRED: the index keys EventType; a defined cross-source tie-breaker; metadata and query-shape tests instead of plan assertions; see §8)
- **Status:** PROPOSED for independent review (revision 2). **No F-136 implementation before approval.** The rest of Part D (F-132, F-135, S5-12) is approved without an addendum.
- **Session:** CC-20261123-q4vn
- **Base:** `main` at f28c20c
- **Migration:** **one, an index only** (§4). This is an exception to the brief's "no migration", proposed because the verify-first report found no bounded way to read the audit table per patient.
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

## 4. The index (migration `IndexRecallPlanAudit`)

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
- It is created with the default options (SQL Express has no online index builds). A one-off build on an existing database is expected to take seconds. The upgrade preflight is unaffected.
- **Down** drops the index. Nothing depends on it for correctness.
- **Ledger:** the migration and its Up/Down test go into the ALV-N028 regression ledger.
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

- More than the one index, the `TimelineEntry` widening, and the `RecallAdminService` audit text change.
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
