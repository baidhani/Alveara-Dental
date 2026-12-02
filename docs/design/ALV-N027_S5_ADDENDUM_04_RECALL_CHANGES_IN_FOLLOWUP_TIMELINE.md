# ALV-N027 Slice 5 – Addendum 04: Recall changes in the follow-up timeline

- **Story:** ALV-N027, slice 5 Part D. Item N27-S5-11 (F-136): recall-plan changes are shown in the patient's Follow-ups timeline, read from the existing recall audit rows.
- **Revision:** 1
- **Status:** PROPOSED for independent review. **No F-136 implementation before approval.** The rest of Part D (F-132, F-135, S5-12) is approved without an addendum.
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

```
AuditLogEntries WHERE EntityType = 'PatientRecallPlan' AND TargetUserAccountId = @patientId AND EventType IN ('RecallPlanChanged', 'RecallPlanReset')
ORDER BY TimestampUtc DESC, Id  →  TOP (200)
```

- It runs inside `TimelineAsync`, behind the existing **ViewFollowUps** route, after the existing "patient exists" check.
- It reads only these columns: `EventType`, `PerformedByUserAccountId`, `TimestampUtc`, `Details` (Details only for the §5 format check, which happens on the server; it is never projected to the client).
- The caller never queries the audit log. **No audit-log permission is used, granted or widened.** `ViewAuditLog` and the audit endpoints are untouched.
- **What a reader learns:** only that the plan changed or was reset, who did it and when, plus the changed field names for new rows. Every ViewFollowUps holder can already read the current plan, so nothing is newly disclosed.
- **Merge:** task entries and recall entries are merged in memory, sorted by `OccurredAtUtc` descending then by id, and cut to the existing limit of 200.

## 4. The index (migration `IndexRecallPlanAudit`)

```sql
CREATE NONCLUSTERED INDEX [IX_AuditLogEntries_EntityType_Target_Time]
ON [AuditLogEntries] ([EntityType], [TargetUserAccountId], [TimestampUtc] DESC)
INCLUDE ([EventType], [PerformedByUserAccountId]);
```

- The query becomes a bounded seek per patient, instead of a full scan of the audit table on every timeline load.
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
- **Migration:** the index exists after Up and is gone after Down. The query plan uses it (checked with an actual-plan assertion, or documented with a SHOWPLAN capture).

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
