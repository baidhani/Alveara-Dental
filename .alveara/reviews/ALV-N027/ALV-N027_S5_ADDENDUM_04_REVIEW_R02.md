# Independent Review — ALV-N027 Slice 5 Addendum 04 R02

- **Reviewed document:** `docs/design/ALV-N027_S5_ADDENDUM_04_RECALL_CHANGES_IN_FOLLOWUP_TIMELINE.md`
- **Reviewed revision:** 2
- **Document commit:** `8b1e780`
- **Prior review:** `ALV-N027_S5_ADDENDUM_04_REVIEW_R01.md` — CHANGES REQUIRED
- **Review date:** 2026-12-01
- **Decision:** **APPROVED FOR IMPLEMENTATION**

## Resolution of R01

Revision 2 makes `EventType` the third index key and specifies two equality-seek queries. It defines a private, deterministic cross-source order—time descending, task before recall, then source id in SQL Server `uniqueidentifier` order—before the combined 200-entry limit. It replaces optimizer-choice assertions with index-metadata, sargable-query-shape, tie-boundary, and repeatability tests; SHOWPLAN is supporting evidence only.

## Approved scope

The approval covers the one index migration; nullable task fields and additive `ChangedFields`; patient-scoped reads under existing `ViewFollowUps`; the internal merge key; value-free future recall audit details using only the fixed field-name allowlist; generic treatment of legacy rows without parsing; reset wording; and the stated permission, scope, ordering, limit, migration, no-value, client, and walkthrough tests.

No audit-log permission may be added, no legacy value-bearing details may be parsed or returned, and no audit or source id may be exposed in the response. Stop and return for review if implementation requires more than the approved index, response widening, audit-text change, and bounded read projection.

