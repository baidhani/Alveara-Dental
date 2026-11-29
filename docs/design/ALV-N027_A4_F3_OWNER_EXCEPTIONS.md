# ALV-N027 Amendment A4 R03, slice F3: owner-approved exceptions

Amendment A4 R03 converts form presentation and otherwise preserves what each form says and does. This file records each explicit owner decision in F3 that changes behaviour or wording, so that none of it is read as mechanical form reuse. No API, permission, validation or scheduling-rule change was authorized or made.

## F3-EX-1: booking wording on the shared booking form (owner, 2026-11-29)

**Context.** F3a makes the Schedule page book through the Calendar's own form (`NewAppointmentPanel`) instead of its second booking form (A4 row 26). Comparing the two showed three places where the Schedule form's wording was clearer. The owner approved applying that wording to the one shared form, so the Calendar changes too.

| Case | Before (Calendar) | Before (Schedule) | Now (both screens) |
|---|---|---|---|
| 403 on a new booking | "Your role is not allowed to change appointments." | "Your role is not allowed to book appointments." | "Your role is not allowed to book appointments." (a change to an existing appointment keeps "change appointments") |
| `idempotency_key_reused` on a new booking | the server's message | "That request was already used for a different appointment. Reload the page and try again." | "That request was already used for a different appointment. Close the form, open it again and try again." + "Nothing was booked." |
| No response at all | "... The calendar shows what is actually booked." | "... The schedule below shows what is actually booked." | "... The schedule shows what is currently booked." (valid on both screens) |

Code: `src/alveara-client/src/pages/calendar/explainRefusal.ts` (booking action only) and `NewAppointmentPanel.tsx`. Proof: `explainRefusal.test.ts`.

## F3-EX-2: the Schedule page keeps its fast-repeat choices (owner, 2026-11-29)

**Context.** Opening the shared form in a panel would otherwise reset every choice after each booking. The owner ruled that losing the retained selections would be a regression in an intentional front-desk workflow.

After a successful Schedule booking: the panel closes; the confirmation is shown on the page; the day list moves to the booked date and the new row is marked "Just saved"; the patient is cleared (and a `?patient=` preset is dropped from the address); provider, operatory, appointment type, date and time are kept and restored when "Book an appointment" is opened again in the same page session. A reload or a fresh visit starts again at tomorrow 09:00. A patient preset from the address is a plain choice, never labelled as rebooking.

Amended by the owner on 2026-11-29 (after F4): the duration currently displayed is kept as well, a manually entered one included (it stays protected from a later type change, OD-21). The patient, the linked treatment-plan procedures and the appointment note are cleared. (This replaces the earlier disclosure that the duration was not kept.)

Code: `src/alveara-client/src/pages/scheduling/SchedulePage.tsx`, `NewAppointmentPanel.tsx` (`BookingStart`). Proof: `Schedule.test.tsx` (fast repeat; address preset).

## Other F3a changes the owner accepted as recommended (same date)

The Schedule page gains the shared form's treatment-plan procedure linking and appointment note, its field order (Type before Provider) and its "fill in everything" wording; the panel's discard question replaces the page's own unsaved-change rule; the confirmation moves from inside the form to the page; the day list has its own Day field and jumps to the booked day.

## Row 52: the temporary password, in the same panel (owner, 2026-11-29)

The owner did not accept the F3c deviation (the password opening in a second panel after the creating panel closed). Per A4 D-5 the panel that created the login now turns in place into the one-time temporary-password step: "Add staff member" (the shared configuration panel, through its `afterCreate` step) and "Create a login for this legacy staff record". "Done, hide the password" closes the panel; the staff list is refreshed after that. Code: `src/alveara-client/src/components/ConfigEntityPanel.tsx`, `pages/configuration/PeopleTabs.tsx`, `pages/configuration/StaffMemberDialogs.tsx`. Proof: `pages/AccountBootstrap.test.tsx` (one dialog, the form gone, refresh after Done).
