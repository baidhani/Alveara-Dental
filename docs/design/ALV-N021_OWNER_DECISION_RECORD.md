# ALV-N021 owner decision record

- **Date:** 2026-11-13. **Prepared by:** the coding agent (session CC-20261109-8w3d) from the product owner's answers in the working session of 2026-11-12/13 and the owner's addenda 1-3 in `.alveara/reviews/ALV-N021/`.
- **Purpose:** answers review `BRIEFING-R02.md` blocking correction 2: each expanded item has an owner decision and an exact acceptance criterion, or is moved out of ALV-N021.
- **Owner approval of record revision 1 (package `da2db67`):** ☑ Approved as written ☐ Approved with the changes noted below — Product owner: __Firas Baidhani__ Date: _11/13/2026_
- **Record revision 2 (2026-11-13, answering review `BRIEFING-R03.md` and owner addendum 4):** OD-09 and OD-17 changed, OD-18 extended, A3 merged into A2 (one atomic change). Changed rows are marked *(rev. 2)*.
- **Owner approval of record revision 2:** ☑ Approved as written ☐ Approved with the changes noted below — Product owner: ___Firas Baidhani__ Date: _11/13/2026__

Ids: **OD-nn**. "Attempt" says where the item is built: **A1** PKG-04 date/time, **A2** PKG-05 workflow **and** checkout-readiness gate as one atomic change (rev. 2; earlier rows marked A3 are now part of A2), or **Deferred** (a separately proposed story, not built in ALV-N021).

## Visit workflow

| Id | Decision | Acceptance criterion | Attempt |
|---|---|---|---|
| OD-01 | Path `Scheduled -> Confirmed -> Checked in -> Ready -> Seated -> In treatment -> Ready for checkout -> Completed`. | The server refuses every other forward move with 409 `illegal_transition` and writes nothing. | A2 |
| OD-02 | No shortcuts: CheckedIn->InTreatment, CheckedIn->Completed, Seated->Completed, InTreatment->Completed are removed (addendum 2). | Each is refused by the server on every API path, including the legacy calendar endpoints. | A2 |
| OD-03 | **Confirm** is a practice setting, default **required**; when optional, check-in is allowed from Scheduled. Confirm is possible any time before check-in. | With the setting required, check-in from Scheduled is refused 409 `confirmation_required`; with it optional, allowed. Setting change needs `ManagePracticeConfiguration`, is audited (old/new, actor, time) and applies to the next move only. | A2 |
| OD-04 | **Mark ready** is a practice setting, default **required**; when optional, Seat is allowed from Checked in. | Same contract as OD-03 (`ready_required`). | A2 |
| OD-05 | **Seat patient** is always required (it takes the room). | Start treatment from any state other than Seated is refused. | A2 |
| OD-06 | Front desk (`UpdateVisitFlow`: FrontDesk, OfficeManager, Admin) confirms, checks in, undoes check-in, cancels, marks no-show and completes the visit. | 403 for every other role on these actions. | A2 |
| OD-07 | Chairside (`UpdateChairsideFlow`) marks ready and seats. Default holders Dentist, Hygienist, Assistant, Admin; **OfficeManager loses it by default** (office manager does front-office steps only); grantable. | Default-grant test; 403 for OfficeManager by default. | A2 |
| OD-08 | Only the appointment's **booked provider** starts treatment and performs **End treatment / ready for checkout**. No covering rule; another clinician needs a reassignment first (OD-12). | Cross-provider attempt refused 403 `not_visit_provider`, including for holders of `UpdateChairsideFlow` and Admin. | A2 |
| OD-09 *(rev. 2)* | Final `CheckedOut -> Completed` by either a front-desk actor or the treating clinician holding **`CompleteOwnStartedVisit`** (new, default **Dentist**, grantable **only to Dentist and Hygienist**, owner addendum 4). Effective only when the actor's role is Dentist or Hygienist, the account is linked to a provider record, and the server proves that same account recorded the visit's InTreatment event (addendum 1). Assistant and every other role are always denied on this permission, even if granted. One transition, one policy, one history format. | Dentist or granted hygienist who did not start treatment refused 403; ungranted hygienist 403; assistant with the permission forced into data 403; granting it to any role other than Dentist/Hygienist refused 400 and reported by policy-health; concurrent completion by both actors: exactly one succeeds, one history/audit row. | A2 |
| OD-10 | Wording: CheckedOut is shown as "Ready for checkout"; the next-actor text is "Ready for checkout — front desk or [clinician name] may complete the visit." or "Ready for checkout — awaiting front desk completion." (addendum 1); the text names the actual blocker when a checkout item is open (addendum 3). | Calendar and Board render the server's text; never "Check out" for the clinical step. | A2 |
| OD-11 | Undo check-in: from Checked in or Ready, before seating, back to the state held before check-in (Scheduled or Confirmed); reason required; front desk. | Original check-in event unchanged; new undo event with actor, from, to, reason, time; refused after Seated. | A2 |
| OD-12 | Check-in only on the appointment's practice-local day; no early or late exception. A late check-in (after the start time) is logged with the minutes late. | Refused the day before and the day after, at midnight boundaries and across DST; history shows "checked in N minutes late". | A2 |

## Reassignment, blocked time, cancel, no-show

| Id | Decision | Acceptance criterion | Attempt |
|---|---|---|---|
| OD-13 | New permission **`ReassignAppointmentProvider`**, default OfficeManager and Admin, grantable by an admin to any role (for example FrontDesk). Allowed before treatment starts (Scheduled to Seated). Changes the **booking** (provider and optionally room); the board's separate "Seen by" is retired (existing rows kept read-only). | 403 without the permission; refused from InTreatment on. | A2 |
| OD-14 | Reassignment only to an available provider and room (working at that time, not blocked, not double-booked, room free), through the shared booking guards. A **reason is always required** for a provider change. | Each unavailable case refused with the conflict payload; missing reason 400. | A2 |
| OD-15 | Both providers (old and new) receive an **Urgent** in-app notification, PHI-free (time and link). | Exactly two notifications per reassignment; none extra on retry. Needs migration M2 (new notification kind). | A2 |
| OD-16 | Room-only change: allowed to reassignment holders and chairside holders, room must be free, reason optional. | Occupied room refused; history row with old/new room and actor. | A2 |
| OD-17 | Blocked time over existing appointments (F-053), **option 2**: the user (holder of `ManagePracticeConfiguration`) sees the list of affected appointments and must confirm and give a reason; the block is then saved and every affected appointment that has not started is flagged "Provider unavailable — needs attention" on Calendar, Board and the provider's day. *(rev. 2)* A block overlapping an active visit (Checked in, Ready, Seated, In treatment, Ready for checkout) is **refused** and nothing is written, even with confirmation; confirm-and-flag applies only to future Scheduled/Confirmed appointments. Completed visits are never touched. | Block without confirmation over a Scheduled/Confirmed appointment refused 409 `block_overlaps_appointments` with the list; with confirmation saved, audited, flags visible. Block over any active visit refused 409 `block_overlaps_active_visit` with or without confirmation, no block or audit row written; a check-in racing the block never leaves a saved block over an active visit. | A2 |
| OD-18 | Handling a flagged appointment: **Reschedule** (normal checks), **Reassign** (OD-13), **Cancel** (category office/provider), or **Keep** (provider will see the patient anyway; reason required). Each clears the flag and is recorded in history. *(rev. 2)* While flagged, check-in is refused. | Flag cleared only by one of the four; each writes an event with actor and reason where required; check-in of a flagged appointment refused 409 `block_flag_unresolved`. | A2 |
| OD-19 | Cancel: required controlled category (patient, office, provider, weather, other) plus optional note; "short notice" derived when cancelled under 24 hours before start; Rebook and Open patient offered. Cancellations report shows category and short notice; earlier cancellations show "Not categorised". | Missing category 400; report test. Needs migration M1 (category column). | A2 |
| OD-20 | No-show: the manual **Mark no-show** button stays (after start time). **No no-show correction**: a no-show is final and the patient is rebooked as a new appointment; Rebook and Open patient offered (F-073 answered). | No correction endpoint exists; Rebook available on no-show. | A2 |
| OD-21 | Blank duration (F-044b) is prefilled from the appointment type's length, shown and editable. | Booking with no typed duration uses the type length, visible in the form. | A2 |

## Checkout-readiness gate (addendum 3)

| Id | Decision | Acceptance criterion | Attempt |
|---|---|---|---|
| OD-22 | `CheckedOut -> Completed` requires every applicable checkout item to have a recorded outcome; a shared server evaluator runs in the same transaction as the completion. | Completion with any open item refused 409 `checkout_incomplete` with safe item codes and next-action text; no event or audit written. | A2 |
| OD-23 | Items: **Treatment ended** (always; the provider's End-treatment event); **Patient departed** (always; front desk records "Patient has left" with time); **Follow-up** (always); **Financial** (when applicable, OD-25). | Each item's open/resolved state is in the readiness response. | A2 |
| OD-24 | Follow-up outcomes: **booked** (detected automatically from a real future appointment for the patient), **not clinically required** (treating provider only), **patient declined** or **deferred with reason** (front desk). | Booked cannot be chosen by hand; it resolves only when a future Scheduled/Confirmed appointment exists. | A2 |
| OD-25 | Financial item applies when the patient's account **balance due is above zero**, or this visit has a **completed procedure not yet charged**. A credit balance does not trigger it. | Applicability test per case. | A2 |
| OD-26 | Financial outcomes: **Payment recorded** (only if a real payment was posted to the account on the visit's practice day), **Waived** (only if a real adjustment by a `ManageBilling` holder exists that day), **Payment plan**, **Insurance to bill**, **Send statement** (patient leaves without paying; the practice sends a bill), recorded as decisions with actor and time. **Waiver requested — sent to billing** is recorded but does **not** resolve the item. No payment, charge, claim, waiver or ledger row is ever created by the checkout itself. | "Payment recorded"/"Waived" refused when no matching ledger entry exists; ledger row count unchanged by every checkout action. | A2 |
| OD-27 | New narrow permission **`CollectPayments`**, default **FrontDesk** (Billing, OfficeManager, Admin already hold `ManageBilling`): record a payment and apply it to open charges, see the balance and receipt. It does **not** allow posting charges, reversals, adjustments, waivers, refunds or payment-method changes; a mistaken payment is reversed by a `ManageBilling` holder. Insurance-claim permission is a later, separate decision. | Payment endpoints accept `CollectPayments` or `ManageBilling`; every other billing write still needs `ManageBilling` (403 test per endpoint). | A2 |
| OD-28 | Financial decisions (payment plan, insurance to bill, send statement, waiver requested) may be recorded by `UpdateVisitFlow` or `ManageBilling` holders; never inferred from a clinical permission. | 403 for clinical-only roles. | A2 |
| OD-29 | The treating clinician's completion (OD-09) also needs every item resolved; it never bypasses front-desk or financial work. | Dentist or hygienist completion refused with open items. | A2 |
| OD-30 | Visits already in Ready for checkout when A2 ships go through the same gate (no grandfathering). | Legacy CheckedOut visit cannot complete until resolved. | A2 |
| OD-31 | Checkout outcomes are append-only: a correction is a new outcome superseding the earlier one, never an edit. | Original row unchanged after a correction. Needs migration M3. | A2 |
| OD-32 | Front desk sees one **checkout panel** listing every item with its state and the action to resolve it; **Complete visit** is enabled only when all are resolved. | Browser: panel, live-region announcement, axe-clean; Calendar/Board parity. | A2 |

## Not built in ALV-N021 (separate proposals in `ALV-N021_PLAN_CHANGE_PROPOSAL.md`)

| Id | Decision |
|---|---|
| OD-33 | ALV-N030 Replace appointment (linked cancel-and-rebook instead of changing the type in place). |
| OD-34 | ALV-N031 Front-desk confirmation reminders (summary and per-appointment, business days, settings). |
| OD-35 | ALV-N032 Late arrival and automatic no-show with optional no-show fee (late at 10 min, no-show at 30 min, fee off by default; late notification Important to signed-in front desk and office manager users and to the provider; a new no-show fee charge type in the ledger; a wrong fee reversed by Billing/office manager with a reason). |
| OD-36 | Place all three after ALV-N029 and before ALV-N028; the reviewer enters them, the agent does not. |
| OD-37 | PD-06 (hygienist authority over allergies and medications) is not changed in ALV-N021 and stays escalated. |

## Addendum 2026-12-10: OD-33 to OD-36 entered into the plan (owner)
- OD-33 Replace appointment is **ALV-N036** (plan item 65b); its provisional id ALV-N030 was reused by the account story.
- OD-34 is **ALV-N031** (plan item 65c) and OD-35 is **ALV-N032** (plan item 65d), as proposed.
- OD-36 placement kept: after ALV-N029 and before ALV-N028, now after ALV-N034 and ALV-N035 (ALV-N027 owner decision record, addendum 2026-12-10).
- OD-36 gave plan entry to the reviewer; it was never done. The owner reassigned it on 2026-12-10: the agent writes the entries, the reviewer checks them.
