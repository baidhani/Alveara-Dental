# Review request R02: combined pre-ALV-N028 brief, Part A (ALV-N034 Guided Practice Setup wizard)

- **Date:** 2026-12-10. **Session:** CC-20261123-q4vn. **Requested by:** the implementation agent, on the owner's Go of 2026-12-10.
- **Previous round:** R01 CHANGES_REQUIRED on revision 3 (commit `aae0a1d`, unchanged), recorded in `.alveara/reviews/PRE-N028-BRIEF/PART-A-R01.md` (commit `ce5c98d`).
- **Brief (committed review snapshot):** `docs/design/PRE_ALV-N028_COMBINED_BRIEF.md`, **revision 4**, committed in the local planning-only commit that also adds this request (parent `ce5c98d`; not pushed). **SHA-256 of the committed blob bytes:** `1bcb15d0f13ec537e6a710a73c1ffa86f64b4f1191a569b0d9c7e8bf1c7a8219`, taken from the staged index blob (LF line endings). Verify with `git show <commit>:docs/design/PRE_ALV-N028_COMBINED_BRIEF.md` hashed as raw bytes; a working-copy hash may differ if line endings are converted.
- **Scope:** Part A only, the **ALV-N034 wizard**. Part B (sections 4 to 8) gets its own separate decision (`PART-B-R01.md`). No wizard code is written before an independent approval is recorded in `PART-A-R02.md`.

## How revision 4 answers R01

| R01 finding | Revision 4 |
|---|---|
| 1. Lost response after a successful save; staff route | Section 3, new "Save-outcome reconciliation": every save is classified (2xx, refused, unknown, name-taken / provider-exists, stale row version or revision); unknown outcomes reload before any retry; reload-and-compare distinguishes a **confirmed save** (every submitted field equals the server's) from a **same-name conflict** (any field differs; never shown as saved; nothing written until the owner chooses); staff retries reuse the same `Idempotency-Key`, `already_created` is a confirmed save with reset-password guidance because the temporary password was lost. Covers **provider creation** (`provider_exists`) and **stale PUT retries** (practice, visit workflow, record edits, availability revision). Acceptance 7 and 8 added; focused proof adds real-backend lost-response tests (`route.fetch()` then `route.abort()`) for location, operatory, appointment type, provider and staff, same-name conflict tests per create kind, stale-PUT confirmed-save and changed-elsewhere conflict tests, and client classifier tests. Staff route corrected to `POST /api/config/staff-members`. No server write path changes. |
| 2. Handoff schema eligibility | Owner amendment of 2026-12-10 for ALV-N034, ALV-N035, ALV-N036, ALV-N031 and ALV-N032, **broad regression only**: execution plan line 148 exception (new amendment paragraph; each item's Required coverage line), `.alveara/HANDOFF_SCHEMA.md` (eligibility list and route paragraph), `.alveara/PROGRAM_REGRESSION_LEDGER.md` (authority line and pre-ALV-N028 section). Brief section 1 rule 2 cites it. |

Also corrected in revision 4: section 2 no longer calls the planning edits "uncommitted" (they are in `aae0a1d`).

## What to review

Sections 1, 2 and 3 of revision 4 and section 9 rows D-1, D-2, D-3, D-9, D-10 and D-11, plus the amendment text in the three control files above, as committed together with this request.

## Requested decision

`APPROVED_FOR_IMPLEMENTATION` (Part A only), or `CHANGES_REQUIRED` with numbered findings, recorded in `.alveara/reviews/PRE-N028-BRIEF/PART-A-R02.md`.
