# ALV-N027 Pre-Implementation Brief R02 — Independent Review

**Decision:** CHANGES_REQUIRED

**Reviewed document:** `docs/design/ALV-N027_PRE_IMPLEMENTATION_BRIEF.md` revision 2, dated 2026-11-27  
**Prior review:** `.alveara/reviews/ALV-N027/BRIEFING-R01.md`  
**Implementation authorization:** **NOT GRANTED**

Revision 2 materially resolves BR-1 through BR-8. The billing work is restored, U-023 now handles the actual content response, the patient-workspace layouts are frozen, baseline uniqueness has an enforceable database design, date formatting has a complete read/write architecture, and the global visual change has appropriate frontend breadth. The remaining corrections are narrow; the brief does not need another broad redesign.

## R01 correction disposition

| R01 item | R02 ruling |
|---|---|
| BR-1, billing | **Resolved.** D-09, D-10 and the F-193 residue have a dedicated slice. |
| BR-2, U-023 | **Resolved.** The actual authenticated content response is handled by the client, including the race between metadata/pre-check and content retrieval. |
| BR-3, workspace grouping | **Resolved.** Both `Grouped` and `All Tabs` layouts are fully specified, with permission filtering and role-by-layout proof. |
| BR-4, specialties | **Resolved.** The frozen catalogue contains the 12 specialties currently recognized by the National Commission/ADA, plus the separately coded General Dentistry, Dental Hygiene and Custom paths. The open source-confirmation question can be closed with an as-of date and source link. |
| BR-5, F-216 | **Resolved in principle.** Preflight refusal, migration backstop and the ordinary unique index are coherent. One cleanup-script safety boundary below still needs tightening. |
| BR-6, date format | **Resolved in architecture.** The read path, write permission, fallback, value classes and separate migration are defined. One fidelity sentence below conflicts with the controlling ALV-N026 decision. |
| BR-7, visual proof | **Resolved.** The final-tree mocked Playwright suite supplies breadth; the real-browser matrix supplies rendering evidence. |
| BR-8, observation rows | **Resolved.** Each row now has a fixed disposition and proof. |

## Required corrections

### BR2-1 — Remove the byte-identical reprint requirement

Slice 8 states that old document versions must still reprint “byte-identically.” This directly conflicts with the controlling owner decision in `docs/design/ALV-N026_PDF_OUTPUT_FIDELITY_REQUIREMENT_DECISION.md`, which supersedes older byte-equivalence language.

Revision 3 must replace that acceptance statement with the existing ALV-N026 rule:

- retain and use the recorded historical template version;
- reconstruct historically accurate values from controlled immutable/versioned source records;
- assert required values, calculations, dates, warnings and rendered text/layout;
- refuse with `integrity_mismatch` or the applicable explicit failure when historical source data cannot be reconstructed and verified; and
- do **not** compare PDF bytes or require a prior PDF hash to match.

The new date-format template versions may remain. A byte-only difference in an old regenerated PDF is not a failure.

### BR2-2 — Freeze D-05 before implementation starts

The proposed side-menu groups remain an open owner decision to be made in slice 3’s first implementation commit. Product navigation structure must be settled in the approved brief, not selected after implementation begins.

Present the proposed groups to the owner now. Revision 3 must either record those exact groups as approved or record the owner’s replacement. The approved labels, order and membership must then be the source for the table-driven per-role menu test.

No audit event is required for `workspaceTabLayout`: it is a self-only cosmetic preference containing no patient, clinical, financial or security-policy data. Close open question 2 on that basis.

### BR2-3 — Constrain the destructive cleanup script to disposable/development databases

The cleanup script currently accepts any database whose name merely starts with `Alvera`. That test could also match a future production database. Its delete path disables an append-only guard and deletes rows, so the boundary must be exact.

The script must refuse `-Delete` unless the database name is exactly `AlveraDev` or matches an explicitly documented disposable test/walkthrough naming pattern. It must retain all other protections already specified: report-only by default, `-Delete`, exact database-name confirmation, backup reminder, transaction, trigger restoration on every exit, and no automatic or agent-run deletion of `AlveraDev`.

### BR2-4 — Use MRN, never an internal patient identifier, in the guarantor view

N27-S4-03 says each dependent shows “name, account and balance.” Replace ambiguous “account” with an exact safe field. The view may show the dependent’s name, **MRN**, and balance. It must not expose a database GUID/internal patient id. Navigation may use the internal id only in the route as the application already does; it is not rendered as patient-facing text.

## Security note routed to the owner — U-047

The owner-selected `Word-Word-NN` temporary password has only about 26.6 bits of entropy, materially below revision 1’s 80-bit proposal. The 10-day expiry, forced first-use change, one-time display and online lockout make online guessing impractical, but lockout does not protect against offline guessing of a stolen password hash.

Because this is explicitly tagged as an owner choice, this review does not silently replace it. Before Revision 3 is approved, the owner should either:

1. explicitly accept the documented 26.6-bit temporary-password risk; or
2. choose a stronger readable format. The reviewer recommendation is at least `Word-Word-Word-NN` (about 36.6 bits) while keeping the same expiry and first-use controls.

Whichever format the owner selects, avoid a probabilistic “every word is reached by sampling” test. Prove the random-index mapping deterministically with an injectable/fake random source, and separately test generated values for format, policy compliance and absence from logs.

## Accepted additions and clarifications

- `UserPreferences` and the self-only layout endpoint are acceptable; the preference does not need an audit event.
- The specialty catalogue is accurate as of this review. Record the official source and remove it from open questions.
- D-10 may reuse `GuarantorSummaryView` after its least-privilege behavior is verified as specified.
- The F-216 preflight-and-refuse migration strategy is accepted; no legacy bypass column or permanent exception is needed.
- No full regression is required for this briefing correction. Broad backend regression remains assigned to ALV-N028.

## Route to approval

Submit Revision 3 with only the corrections above and an updated BR mapping. No implementation or test execution is authorized yet. No push is authorized by this review.

