# Independent Review — ALV-N027 Slice 5 Addendum 03 R02

- **Reviewed document:** `docs/design/ALV-N027_S5_ADDENDUM_03_REVERSIBLE_NOTIFICATION_VISIBILITY.md`
- **Reviewed revision:** 2
- **Document commit:** `8b1e780`
- **Prior review:** `ALV-N027_S5_ADDENDUM_03_REVIEW_R01.md` — CHANGES REQUIRED
- **Review date:** 2026-12-01
- **Decision:** **APPROVED FOR IMPLEMENTATION**

## Resolution of R01

Revision 2 removes the audit-dependent rollback refusal. Down now restores the original `TR_Notifications_Guard` definition unconditionally, does not inspect notification or audit history, and leaves all rows untouched. The proposed tests verify the restored definition, unchanged data, the restored future-update restriction, and continued physical-delete refusal.

## Approved scope

The approval covers the trigger-only migration; `status=hidden`; the additive `HiddenAtUtc` response field; the owner-scoped, CSRF-protected Unhide endpoint; identifier-only Hide and Unhide audits written transactionally only on an actual state change; the existing bulk soft-hide behavior of Clear history; its shared confirmation dialog; and the specified ownership, idempotency, concurrency, retention, and no-content audit tests.

No permission, physical-delete rule, notification content contract, or unread-hide rule may change. Stop and return for review if implementation needs any schema change beyond the trigger body or cannot preserve the stated transaction and audit boundaries.

