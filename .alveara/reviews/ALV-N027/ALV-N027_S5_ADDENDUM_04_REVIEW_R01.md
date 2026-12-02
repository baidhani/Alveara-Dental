# Independent Review — ALV-N027 Slice 5 Addendum 04

- **Reviewed document:** `docs/design/ALV-N027_S5_ADDENDUM_04_RECALL_CHANGES_IN_FOLLOWUP_TIMELINE.md`
- **Reviewed revision:** 1
- **Document commit:** `943c464`
- **Review date:** 2026-12-01
- **Decision:** **CHANGES REQUIRED**

## Blocking findings

### 1. The proposed index does not key the event-type filter

The query selects only `RecallPlanChanged` and `RecallPlanReset`, but `EventType` is merely included in the proposed index. SQL Server may therefore scan every audit row for the patient before finding the requested event types. Revise the index so `EventType` is a key column, for example `(EntityType, TargetUserAccountId, EventType, TimestampUtc DESC)`, with the remaining projected columns included as appropriate. Explain the resulting two-event-type ordering/merge behavior.

### 2. Cross-source tie ordering is underspecified

The addendum says task and recall entries are ordered by time and then id, but the public timeline DTO has no source id and the two sources use different ids. Define an internal deterministic sort key and direction for equal timestamps, without exposing audit ids unless explicitly reviewed. The same ordering must be used before applying the combined 200-entry limit.

### 3. Query-plan proof must not depend on an optimizer choice

An automated assertion that SQL Server uses a particular execution plan is unstable on small test databases. Require migration/index metadata tests and a sargable query-shape test. A representative SHOWPLAN capture may be retained as review evidence, but must not be the sole pass/fail correctness test.

## Non-blocking scope accepted

The nullable task fields, recall event kind, patient-scoped `ViewFollowUps` read, generic legacy presentation, value-free future audit text, fixed field-name allowlist, and prohibition on parsing legacy value-bearing details are otherwise acceptable.

No F-136 implementation is authorized until revision 2 is reviewed.

