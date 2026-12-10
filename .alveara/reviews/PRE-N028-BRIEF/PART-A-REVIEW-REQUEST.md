# Review request: combined pre-ALV-N028 brief, Part A (ALV-N034 Guided Practice Setup wizard)

- **Date:** 2026-12-10. **Session:** CC-20261123-q4vn. **Requested by:** the implementation agent, on the owner's Go of 2026-12-10.
- **Brief (committed review snapshot):** `docs/design/PRE_ALV-N028_COMBINED_BRIEF.md`, rev3, committed in the local planning-only commit that also adds this request (parent `f8cf523`; not pushed). **SHA-256 of the committed blob bytes:** `9dcfc02ed91ccf1a9d076a8e93b13ebbd7d9bbbcd14d443d9bb72a2677ee9754`, taken from the staged index blob (LF line endings) because Git may normalize line endings in a working copy. Verify with `git show <commit>:docs/design/PRE_ALV-N028_COMBINED_BRIEF.md`, hashed as raw bytes; a working-copy hash may differ if line endings are converted. The review applies to exactly these bytes.
- **Scope:** Part A is for the **ALV-N034 wizard only**. No wizard code is written before an independent approval is recorded.
- **Decision to record:** `.alveara/reviews/PRE-N028-BRIEF/PART-A-R01.md`. Part B (sections 4 to 8, ALV-N035, ALV-N036, ALV-N031, ALV-N032) is **not** in this review; it gets its own separate decision (`PART-B-R01.md`). One decision must not cover both.

## What to review (Part A)

1. **Section 1:** the ground rules shared by all five stories (one record per story, deferred-regression route with mandatory focused proof, reuse before building, idempotency, no PHI in notifications, test-run rule).
2. **Section 2:** the order ALV-N034 → ALV-N035 → ALV-N036 → ALV-N031 → ALV-N032 → ALV-N028; the dependency table (ALV-N034 depends on ALV-N030, ALV-N030-C01, ALV-N027, ALV-N029; no ALV-N035 Stage 1); the estimate (wizard in week 1; 16 to 20 working days for all five; 11 to 14 a stretch target only); the use of review gaps for ALV-N028 preflight only, with no ALV-N035 code before the wizard closes.
3. **Section 3, ALV-N034:** the seven steps over the existing configuration components and APIs (no new write path); the two new pieces (practice-level setup progress record with its two CSRF-protected, owner-only routes; the entry point after first sign-in and password change, dashboard card, reopen after dismissal without losing progress); authorization, audit and failure paths; acceptance criteria 1 to 6; the focused proof.
4. **Section 9, rows D-1, D-2, D-3, D-9, D-10, D-11:** the owner's answers that govern Part A.

## Owner decisions already made (not for re-decision; check that the brief reflects them)

- The wizard launches with the existing staff profile; ALV-N035 starts after the wizard closes; overlap only with explicit owner approval.
- All five stories stay before ALV-N028; any change to the release order goes back to the owner.
- The wizard is the week-one target; 16 to 20 working days is the recorded estimate for all five.

## Planning records committed with this brief (same local commit; for consistency checking)

`GPT Docs/Alveara_Dental_Execution_Plan_v4.md` (items 65, 65a NEXT, 65f, 65e, 65b, 65c, 65d, later-stories table), `.alveara/EXECUTION_STATUS.json` (records 65.2 to 65.6 and 68.1 to 68.9; ALV-N028 dependencies and notes), `.alveara/PROGRAM_REGRESSION_LEDGER.md` (pre-ALV-N028 section), `.alveara/BUILD_STATE.md`, `docs/stabilization/UNASSIGNED_FINDINGS.md` (U-048, U-018, U-019), `docs/design/ALV-N027_OWNER_DECISION_RECORD.md` and `docs/design/ALV-N021_OWNER_DECISION_RECORD.md` (addenda 2026-12-10), `docs/stabilization/BACKLOG_RECONCILIATION_2026-12-10.md` (section 11), `PROGRESS.md`.

## Requested decision

`APPROVED_FOR_IMPLEMENTATION` (Part A only), or `CHANGES_REQUIRED` with numbered findings. No implementation code is written for ALV-N034 before an approval is recorded.
