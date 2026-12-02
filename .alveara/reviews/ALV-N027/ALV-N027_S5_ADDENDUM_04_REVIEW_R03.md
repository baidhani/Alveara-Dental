# Independent Review — ALV-N027 Slice 5 Addendum 04 R03

- **Reviewed document:** `docs/design/ALV-N027_S5_ADDENDUM_04_RECALL_CHANGES_IN_FOLLOWUP_TIMELINE.md`
- **Reviewed revision:** 3
- **Document commit:** `d3d435e`
- **Prior review:** `ALV-N027_S5_ADDENDUM_04_REVIEW_R02.md` — APPROVED FOR IMPLEMENTATION, superseded after the approved key columns were discovered to be `nvarchar(max)`
- **Review date:** 2026-12-02
- **Decision:** **CHANGES REQUIRED**

## Accepted revision-3 scope

Constraining `AuditLogEntries.EntityType` and `EventType` to `nvarchar(100)` behind a `DATALENGTH` preflight is an acceptable way to make the approved index possible. The Up/Down ordering, error-before-change behavior, 100-code-unit boundary, key-size calculation, value-preservation tests, index metadata tests, size-of-data disclosure, offline-upgrade requirement, backup point, and unconditional widening Down are otherwise suitable.

## Blocking finding: collation is not installation-invariant

Revision 3 says it preserves each column's collation but hardcodes `SQL_Latin1_General_CP1_CI_AS` in both Up and Down. The application and test database creation statements use `CREATE DATABASE` without a `COLLATE` clause, and the original audit columns were created without an explicit property collation. Their collation therefore follows the database/server default and is not guaranteed to be the development database's collation on every installation.

As written, the migration could silently change audit-column collation on another supported installation. That exceeds the approved “preserve collation” boundary.

## Required revision 4

1. Remove the hardcoded development collation from both Up and Down. Use an alteration strategy that preserves the installation's existing column collation.
2. Keep `HasMaxLength(100)` without imposing a new EF property collation.
3. Read and compare `sys.columns.collation_name` before Up, after Up, and after Down; each column must retain its original value exactly.
4. Add a migration test on a disposable database whose default collation differs from `SQL_Latin1_General_CP1_CI_AS`, proving the alternate collation survives Up → Down → Up.
5. Keep the existing byte-preservation, length-boundary, preflight-refusal, metadata, index, and row-content tests.
6. Add a stop condition: any installation whose column collation cannot be preserved without a broader migration design returns for review.

No Part D2/F-136 implementation is authorized until revision 4 is independently reviewed. Part D1 is outside this addendum and is not affected by this decision.

