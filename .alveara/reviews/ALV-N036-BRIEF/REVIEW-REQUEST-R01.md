# Review request R01: ALV-N036 pre-implementation brief (Replace appointment, OD-33)

- **Date:** 2026-12-11. **Session:** CC-20261123-q4vn. **Requested by:** the implementation agent, on the owner's Go of 2026-12-11 ("draft the ALV-N036 Replace Appointment brief from `71107bd` ... Submit the brief for independent review before writing code").
- **Brief (committed review snapshot):** `docs/design/ALV-N036_PRE_IMPLEMENTATION_BRIEF.md`, revision 1, committed in the local planning-only commit that also adds this request (parent `71107bd` = `origin/main`; not pushed). **SHA-256 of the committed blob bytes:** `7e50ca78f8bcbedbc7c6c9789d1dcfb932f31db4e10c767341ac91a9e80371e7` (LF line endings). Verify with `git show <commit>:docs/design/ALV-N036_PRE_IMPLEMENTATION_BRIEF.md`, hashed as raw bytes.
- **Relation to the combined brief:** carries section 5 of `docs/design/PRE_ALV-N028_COMBINED_BRIEF.md` (Part B, no separate review decision yet) forward for ALV-N036 and makes it testable; D-4 and D-5 (owner answers 2026-12-10) are applied unchanged. The combined brief is not changed.

## The owner's constraints (Go of 2026-12-11) and where they are met

| Constraint | Brief |
|---|---|
| Scheduled and Confirmed appointments only | sections 0, 4 step 4 (`Status = Scheduled`, visit state Scheduled or Confirmed); acceptance 6 |
| Existing `ReassignAppointmentProvider` | sections 0, 3 (checked in the service so the refusal is audited); acceptance 3 |
| Required reason | sections 3, 4 step 2; acceptance 3 |
| Reuse the original slot and room, other conflicts still checked | section 4 step 9 (`excludeAppointmentId` = the original only, the reschedule rule); acceptance 2 |
| Cancellation and replacement commit together | section 4 steps 7-11 (one transaction, one save); acceptance 1 |
| Refused or retried request leaves a consistent result | section 5 (table of every refusal, save failure, replay, key reuse and race); acceptance 1 and 5 |

## Points found by the code survey that differ from the earlier wording

1. **"Confirmed" is a visit state, not an appointment status** (`VisitStates.Confirmed`; status stays Scheduled). Replaceable = `Status = Scheduled` and visit state in {Scheduled, Confirmed}.
2. **A permission refusal is not audited today** (`RequirePermission` writes no audit row; `SchedulingRecorder` audits only conflicts and unavailability). The brief checks the permission in the service and adds an `AppointmentReplaceRefused` audit row.
3. **The audit log keeps staff-typed reasons out by convention** (ALV-N021 A2). Combined-brief acceptance 3 says the audit records the reason; Q-3 proposes the reason text in both history events and `CancelReason`, the audit recording that a reason was given.
4. **Booked plan-item links (ALV-N023) stop being live when an appointment is cancelled.** Without carrying them, a replacement silently "unschedules" the procedures (Q-2).
5. **Six report services count `Status = Cancelled`.** Section 6 lists each one with its change.
6. **`AlveraDbContext.cs` is 787 lines.** The appointment configuration is moved to `Data/AppointmentModel.cs` before anything is added (no size exception needed).

## Points for the reviewer

Section 9, Q-1 to Q-7, each with a recommendation. Any answer that changes scope goes to the owner.

## Requested decision

`APPROVED_FOR_IMPLEMENTATION`, or `CHANGES_REQUIRED` with numbered findings, recorded in `.alveara/reviews/ALV-N036-BRIEF/R01.md`.
