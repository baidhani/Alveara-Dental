# Review request R02: ALV-N035 pre-implementation brief, revision 2 (staff profiles, U-048)

- **Date:** 2026-12-10. **Session:** CC-20261123-q4vn. **Requested by:** the implementation agent, on the owner's second Go of 2026-12-10 ("revise the brief and submit it for independent review. Hold implementation and push.").
- **Brief (committed review snapshot):** `docs/design/ALV-N035_PRE_IMPLEMENTATION_BRIEF.md`, revision 2, committed in the local documents-only commit that also adds this request (parent `20669f6`; not pushed). **SHA-256 of the committed blob bytes:** recorded in the commit body and in the agent's report. Verify with `git show <commit>:docs/design/ALV-N035_PRE_IMPLEMENTATION_BRIEF.md`, hashed as raw bytes.
- **Revision 1** (`20669f6`, request R01) received no review decision and is superseded. `REVIEW-REQUEST-R01.md` is kept unchanged as history.

## What changed, by owner decision

| Owner decision (2026-12-10, second Go) | Brief |
|---|---|
| Allow duplicate names; preserve legacy display names; document which lookups must use the staff id; keep username conflicts and idempotent retries distinct | section 3.2 (conflict table; every lookup by display name, with file and line, and its change; unique index made non-unique, section 2.2); section 3.3 (display-only qualifier in lists and pickers); acceptance 4 and 8 |
| Private fields need `ManagePracticeConfiguration` and `ManageUsers`; phone stays required at creation; ordinary edits need no private fields and never clear them | sections 2.1 (field classes), 4 (optional private group; absent keeps stored values; present without `ManageUsers` is 403), 5 (private properties omitted, not masked); acceptance 2 |
| Proof for duplicate-name selection, private-field omission and refusal, failed photo replacement | section 6.1 (order of operations and failure table); acceptance 4, 5; section 11 G1, C1, W2 |
| D-N35-1, 3, 4, 6, 7, 8 accepted; required fields on creation and profile-details edits only | section 9 |

## Points for the reviewer

1. **D-N35-9:** the brief reads the photo as an ordinary field (`ManagePracticeConfiguration` only), because the owner's list of private fields does not include it. Confirm or require otherwise.
2. **Phone on a details edit without `ManageUsers`:** names can be completed, and the profile stays "To complete: phone" until a caller with both permissions adds it (section 4).
3. **Migration `Down`** restores the unique index, so it fails (atomically, naming the duplicates) once duplicates exist (section 2.2).
4. **Historical printed names** of two same-name staff are not disambiguated; listed as out of scope (section 13).
5. Two more real-backend specs (`owner-transfer-recovery`, `mfa-admin-reset`) change and are deferred to ALV-N028 (N35-4).

## Requested decision

`APPROVED_FOR_IMPLEMENTATION`, or `CHANGES_REQUIRED` with numbered findings, recorded in `.alveara/reviews/ALV-N035-BRIEF/R02.md`.
