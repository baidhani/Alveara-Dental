# Review request R03: ALV-N036 pre-implementation brief, revision 3

- **Date:** 2026-12-11. **Session:** CC-20261123-q4vn. Answers review R02 (`.alveara/reviews/ALV-N036-BRIEF/R02.md`).
- **Brief:** `docs/design/ALV-N036_PRE_IMPLEMENTATION_BRIEF.md` rev3, committed in the local planning-only commit that adds this request (parent `91eade6`; not pushed). **SHA-256 of the committed blob bytes:** `9a734020d26a36c65fe060595cbb9ea58c91a52faa69db68dc8569cf1ffbe731`. Rev1, rev2 and requests R01, R02 are unchanged in git.

| R02 point | Rev3 |
|---|---|
| 1. Replay survives default changes | Section 3.1: fingerprint over the submitted fields with `omitted` markers (start as practice-local text); defaults resolved once on the first save and stored on the replacement; section 5 table row; section 11 default-change tests (type default length, original's note) |
| 2. Waiting plan edits made stale; manual link to the original | Section 5.4: the replacement `Touch`es each affected plan in the same save (rowversion advances), one test per eligibility-changing edit path proving it saves with the caller's version; `LinkAppointmentAsync` takes the patient scheduling lock and re-reads the appointment (shared-component change); lock order; section 5 table rows; section 11 race tests (manual link both orders, waiting plan edit) and negative controls |

## Owner decisions still needed before implementation
- **Q-7** and **E-1** (reviewer R02 recommends approving both).

## Requested decision
`APPROVED_FOR_IMPLEMENTATION`, or `CHANGES_REQUIRED` with numbered findings, recorded in `.alveara/reviews/ALV-N036-BRIEF/R03.md`.
