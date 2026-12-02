# Independent Review — ALV-N027 Slice 5 Addendum 03

- **Reviewed document:** `docs/design/ALV-N027_S5_ADDENDUM_03_REVERSIBLE_NOTIFICATION_VISIBILITY.md`
- **Reviewed revision:** 1
- **Document commit:** `943c464`
- **Review date:** 2026-12-01
- **Decision:** **CHANGES REQUIRED**

## Blocking finding

The proposed `Down` behavior is not justified and would make rollback depend on application audit history. An earlier unhide does not make the original trigger unsafe to restore: the original trigger constrains future updates and does not require every currently visible row to have never been hidden. A row whose `DeletedAtUtc` is currently null is valid under the original schema regardless of its historical transitions.

Revise §3 and the migration tests so `Down` deterministically restores the original trigger without querying `NotificationUnhidden` audit rows and without refusing because an unhide occurred. Rolling back the corresponding application version removes the Unhide operation; the restored trigger then prevents future non-null-to-null transitions as before.

## Required revision

1. Remove the audit-dependent Down refusal and its test.
2. State that Down recreates the original trigger text unconditionally and leaves notification rows and audit history untouched.
3. Retain the Up rules, physical-delete trigger, owner scoping, transactional audit writes, idempotency cases, hidden-list contract, and Clear history confirmation as proposed.

No implementation is authorized until revision 2 is reviewed.

