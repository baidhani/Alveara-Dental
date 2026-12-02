# Independent Review — ALV-N027 Slice 5 Addendum 04 R04

- **Reviewed document:** `docs/design/ALV-N027_S5_ADDENDUM_04_RECALL_CHANGES_IN_FOLLOWUP_TIMELINE.md`
- **Reviewed revision:** 4
- **Document commit:** `54812e1`
- **Prior review:** `ALV-N027_S5_ADDENDUM_04_REVIEW_R03.md` — CHANGES REQUIRED
- **Review date:** 2026-12-02
- **Decision:** **APPROVED FOR IMPLEMENTATION**

## Review conclusion

Revision 4 resolves the R03 blocker without widening the approved product scope. The migration no longer assumes the development machine's collation. Up reads each audit type column's existing `sys.columns.collation_name`, validates it against SQL Server's collation catalog, and applies that exact collation while constraining the column. The two columns are handled independently, so installations where they differ are preserved. Down widens the same columns while retaining the collations preserved by Up.

The revised verification is sufficient: it compares column metadata before Up, after Up, and after Down; exercises an alternate-default-collation disposable database through Up → Down → Up; covers differing per-column collations; retains the byte-preservation, boundary, preflight, index, and row-content tests; and makes inability to preserve collation an explicit stop condition enforced before either column is altered.

## Authorization boundary

Part D2/F-136 may be implemented only within Addendum 04 revision 4:

- constrain only `AuditLogEntries.EntityType` and `EventType` to `nvarchar(100)`, preserving nullability, each column's collation, and every stored value;
- create only the reviewed index;
- apply the reviewed timeline response widening, patient-scoped reads, ordering and limit;
- use only the fixed, value-free recall field names in future audit text, never return audit `Details`, and never parse legacy text;
- make no permission change and no additional schema change.

The migration must stop and return for review if preflight finds an over-length value, a collation cannot be read and preserved, or a dependency prevents the reviewed column alteration. The migration, query-shape, authorization, legacy-row, value-nondisclosure, ordering, limit, and negative-control evidence specified in revision 4 remains required before D2 is accepted.

