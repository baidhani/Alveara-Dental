# Combined pre-implementation brief: ALV-N034, ALV-N035, ALV-N036, ALV-N031, ALV-N032

- **Date:** 2026-12-10. **Session:** CC-20261123-q4vn. **Status:** rev4. Section 9 records the owner's answers, confirmed by the owner's Go of 2026-12-10. Part A rev3 (commit `aae0a1d`) was reviewed: **R01 CHANGES_REQUIRED** (`.alveara/reviews/PRE-N028-BRIEF/PART-A-R01.md`). Rev4 answers both findings: save-outcome reconciliation in section 3 (finding 1) and the owner regression amendment of 2026-12-10 for all five stories (finding 2). **Part A rev4 resubmitted for independent review** (request: `.alveara/reviews/PRE-N028-BRIEF/PART-A-REVIEW-REQUEST-R02.md`). Part B gets its own, separate review decision. **Approval in two parts:** part A (sections 1, 2 and 3, the wizard) goes to independent review first so the week-1 target is not held up; part B (sections 4 to 8) follows.
- **Owner instruction (2026-12-10):** one combined brief; the wizard uses the existing staff profile; all five approved scopes stay before ALV-N028; wizard in week 1, all five in 11 to 14 working days; review gaps used for preparation and ALV-N028 preflight evidence; separate acceptance and closure records per story; any decision that changes scope, implementation overlap or release order goes to the owner.
- **Sources:** `docs/design/ALV-N027_OWNER_DECISION_RECORD.md` (Sequence item 3; addenda 2026-11-26 and 2026-12-10); `docs/design/ALV-N027_PD-04_ACCOUNT_OWNER_AND_SETUP_ARCHITECTURE.md` (lines 35 to 62); `docs/design/ALV-N021_OWNER_DECISION_RECORD.md` (OD-33 to OD-37); `docs/design/ALV-N021_PLAN_CHANGE_PROPOSAL.md` (items 65b to 65d, which stay the detailed specification for the three appointment stories); `docs/stabilization/UNASSIGNED_FINDINGS.md` U-048; `docs/stabilization/BACKLOG_RECONCILIATION_2026-12-10.md`.
- **No implementation code before this brief is approved.** Nothing in it is decided until the owner answers section 9 and the reviewer approves.

---

## 1. Ground rules shared by all five stories

1. **One story, one record.** Each story has its own acceptance list (below), its own handoff, ZIP, independent review and closure commit, and its own status record. Nothing is closed as a group.
2. **Regression route:** post-Gate-E deferred route under the **owner amendment of 2026-12-10** (execution plan, line 148 exception; `.alveara/HANDOFF_SCHEMA.md` eligibility list; regression-ledger authority), which places ALV-N034, ALV-N035, ALV-N036, ALV-N031 and ALV-N032 under the exception and defers **only their broad regression**. `fullRegression: DEFERRED_TO_ALV-N028`, `releaseCertified: false`. Focused proof is mandatory for every story: happy path, failure paths, authorization denial, idempotency, audit, and a real-backend walkthrough of the affected flow. Each story adds its broad-regression rows to `.alveara/PROGRAM_REGRESSION_LEDGER.md` at closure.
3. **Reuse before building.** Existing services, permission checks, scheduling guards, notification pipeline (source-key idempotency), hosted-service pattern (`FollowUpReminderHostedService`), injected practice clock and ledger rules are reused. A new table, permission or ledger kind is named in this brief or it is not built.
4. **Every side effect is idempotent** (source keys, idempotency keys, row versions). Every background job has bounded retries, logs failures with an error class, and never swallows an error.
5. **No PHI in notifications:** time and a link only; patient names only inside the app.
6. **Test-run rule:** focused groups up to 5 minutes run without asking; longer runs need the owner's approval first.

---

## 2. Order, dependencies and the schedule

**Revised estimate (rev2).** The 11 to 14 days are now a stretch target only. Two answers add work: explicit practice opening days, times and closure dates (D-6, about 2 days in ALV-N031), and no overlap between the wizard and staff profiles (D-9, about 1 day). The fee (D-7) touches more than estimated: the ledger kind and its database checks, balance math and checkout gate, the billing timeline and statements, four financial reports (balances, financial drill, production, financial ledger), the ledger verification, the import engine's kind handling and the client ledger screen (about 16 server files). **Realistic: 16 to 20 working days; wizard still in week 1.**

| Day | Work | Review gap used for |
|---|---|---|
| 1 | Part A of this brief (wizard): independent review | ALV-N028 preflight item 1: records reconciliation (stale rows, U-018/U-019 rows, assignments) |
| 2 to 4 | **ALV-N034** build, focused proof, walkthrough, handoff | Part B of this brief: independent review |
| 5 | ALV-N034 review and closure | ALV-N035 preparation (no code: test plan, migration dry analysis); preflight item 3: map the 22 OPEN blocking exceptions |
| 6 to 7 | **ALV-N035** | Preflight items 4 and 5: strict chain exit with negative control; C01-4 mocked exclusion |
| 8 to 9 | **ALV-N036** | Preflight item 7: U-003 synthetic reproduction |
| 10 to 13 | **ALV-N031** including the practice calendar settings | Preflight item 2: U-019 policy question to the owner |
| 14 to 18 | **ALV-N032** including the ledger kind and its reports | |
| 19 to 20 | Correction rounds; ALV-N028 preflight close-out and Stage 1 package | |

Schedule risks: each review correction round adds about a day; ALV-N032 is the most likely to slip; slow answers or reviews move the dates one for one. Any change to the release order is brought to the owner (D-10).

**Plan and dependency edits** (recorded 2026-12-10 on the owner's Go and committed in `aae0a1d`; the wizard uses the existing staff profile):

| Story | First entry (before the revision) | Recorded |
|---|---|---|
| ALV-N034 (65f) | depends on ALV-N030, ALV-N030-C01, ALV-N027, ALV-N035 (Stage 1) | depends on ALV-N030, ALV-N030-C01, ALV-N027, ALV-N029; **first** in the order |
| ALV-N035 (65e) | depends on ALV-N029; Stage 1 before the wizard, Stage 2 after | depends on ALV-N034; **no stages**; built after the wizard |
| ALV-N036 (65b) | depends on ALV-N029, ALV-N035 | depends on ALV-N035 (order only; no code dependency) |
| ALV-N031 (65c) | depends on ALV-N036 | unchanged |
| ALV-N032 (65d) | depends on ALV-N031 | unchanged |
| ALV-N028 (65) | depends on all five | unchanged |
| Order | N035 Stage 1 → N034 → N035 Stage 2 → N036 → N031 → N032 → N028 | **N034 → N035 → N036 → N031 → N032 → N028** |

The plan text (items 65e and 65f, ALV-N029 NEXT, the status notes, BUILD_STATE line, decision-record addendum and reconciliation sheet section 11) was updated to match on 2026-12-10, together with the estimate (wizard in week 1; 16 to 20 working days for all five). ALV-N029's NEXT becomes item 65f.

---

## 3. ALV-N034: Guided Practice Setup wizard (plan item 65f)

**Scope.** A guided sequence over the existing Practice Configuration for the designated Practice Owner (PD-04 lines 35 to 62). Staff are added with the **existing** combined staff-profile-and-account form; no new staff fields.

**Steps** (each step renders the existing configuration component and calls the existing API; no new write path):

| Step | Existing component and API |
|---|---|
| 1. Practice information, locations, visit workflow | `PracticeTab`, `VisitWorkflowPanel`; `PUT /api/config/practice`, `/locations`, `/visit-workflow` |
| 2. Staff members | `StaffTab` with `StaffMemberDialogs`; `POST /api/config/staff-members` (profile and account as one pair, temporary password, `Idempotency-Key` header) |
| 3. Providers from eligible staff | `ProvidersTab`; `/api/config/providers` |
| 4. Operatories | `OperatoriesTab`; `/api/config/operatories` |
| 5. Appointment types | `AppointmentTypesTab`; `/api/config/appointment-types` |
| 6. Availability | `AvailabilityTab`; `/api/config/providers/{id}/availability` |
| 7. Review and confirmation | read-only summary (counts and names per step, with "Go back to step" links) and **Finish setup** |

**New pieces (the only ones):**
- **Setup progress record** (decision D-2): one practice-level record with state `NotStarted | InProgress | Completed | Dismissed`, the last step visited, and who/when for each change. One additive migration. Server routes: `GET /api/setup-wizard` and `PUT /api/setup-wizard` (step visited, finish, dismiss, resume), CSRF-protected, allowed only for the current Practice Owner's account.
- **Entry point** (decision D-1): after the Practice Owner's first sign-in and forced password change, the app opens the wizard once; afterwards a dashboard card "Continue practice setup" stays until setup is Completed or Dismissed. **After a dismissal**, the owner can reopen the wizard from Practice Configuration ("Open guided setup") and continues where they left off; dismissing never discards progress. The Deployment Administrator notice and `PracticeOwnerNotice.tsx` wording "when it becomes available" changes to point to the wizard.
- **Unsaved changes:** leaving a step with unsaved edits uses the existing dirty-change guard (`onDirtyChange`).

**Save-outcome reconciliation (review R01, finding 1).** The wizard reuses the existing APIs unchanged. Only staff creation takes an idempotency key; locations, operatories, appointment types and providers are protected by uniqueness instead (`location_name_taken`, `operatory_name_taken` per location, `appointment_type_name_taken`, `provider_exists` per staff member, all 409), and every replace (PUT) carries the record's row version (availability: its revision), so a retry of a PUT that already succeeded is normally answered as stale (409); a route that writes nothing when the values already match (visit workflow, date format) answers 200 with the current row version instead, so it cannot overwrite either (correction 2026-12-10, found by the ALV-N034 real-backend run W-1). The wizard never sends that retry: it reloads first. The wizard therefore classifies every save:

| Outcome of a save | Meaning | What the wizard does |
|---|---|---|
| 2xx | saved | show it saved; adopt the returned row version |
| 400, 403, 404, or 409 other than those below | refused; nothing written | show the existing message; no reconcile |
| **unknown**: timeout, dropped connection, 5xx, no response | may or may not be saved | **reload before any retry** (below) |
| create answered `*_name_taken` or `provider_exists` | a record with that key exists | reload and compare (below) |
| PUT answered stale row version / revision | the record changed since it was read | reload and compare (below) |

**Reload and compare.** The wizard keeps the pending submission (all fields it sent) until the outcome is definite, reloads that step's data with the existing GET routes, and finds the record by its natural key (location name; operatory location and name; appointment type name; provider's staff member; for a PUT, the record id). Then:
- **Confirmed save:** the record exists and **every submitted field equals** the server's value. Shown as saved; no retry is offered; nothing more is written. (A record that already existed with identical values is treated the same way; no duplicate can arise.)
- **Same-name conflict:** a record with that key exists but **any field differs** (for example an operatory "Room 1" created earlier with another location's settings, or a practice record changed by another administrator). It is **never** shown as saved and **nothing is written**. The wizard shows "A <record> named X already exists with different details" (for a PUT: "This was changed elsewhere") with the server's current values next to the wizard's, and the owner chooses: keep the existing record, edit it (a normal PUT on the reloaded row version), or change the name.
- **Not found** (create only): the first save did not happen; the wizard offers the retry, which is then the first real write.
- **Staff members:** the dialog's `Idempotency-Key` is generated once per submission and reused for every retry until a definite answer. A replay answer (200 `already_created`) is a confirmed save: exactly one profile and one login exist. Because the temporary password is returned only in the first 201 body, the wizard then says the account was created but its temporary password was not received, and offers the existing reset-password action. A `username_taken` answer for another person is a same-name conflict.
- The reconcile is client logic over existing GET routes; **no server write path changes**. Every reconcile outcome other than "saved" is logged with an error class.

**Authorization.** Only the account holding the active Practice Owner designation can open, advance, finish or dismiss the wizard (server-enforced; 403 otherwise, audited). Every step's writes go through the existing permission checks unchanged; the wizard grants nothing. Manual configuration stays available to everyone who has it today.

**Audit.** Wizard started, finished, dismissed and resumed (actor, time); step writes are audited by the existing services.

**Failure paths.** A refused or failed step save leaves the wizard on that step with the existing error message and no partial state; a lost connection resumes at the last visited step; an ownership transfer mid-setup moves the wizard to the new owner and the old owner is refused.

**Acceptance (ALV-N034):**
1. The Practice Owner is taken to the wizard after first sign-in and password change; nobody else is offered it, and a direct call by any other account is refused and audited.
2. Steps 1 to 6 create and edit through the existing APIs and permission checks; repeating a step or reloading it creates no duplicate records.
3. Leaving and returning (including sign-out and sign-in) resumes at the last visited step; completed data is shown, not re-entered.
4. The review step shows what was configured and links back to each step; Finish marks setup Completed once, and a repeated Finish is a no-op.
5. Dismiss is possible at any step; manual configuration remains available; the dashboard card disappears after Completed or Dismissed; after a dismissal the owner can reopen the wizard from Practice Configuration and resumes at the last visited step with progress intact.
6. Refused or failed saves leave no partial state and show the existing message; the wizard's own routes are CSRF-protected and audited.
7. After a save whose response is lost, resuming the wizard reloads before any retry and creates **no duplicate**: for locations, operatories, appointment types, providers and staff members, exactly one record exists and is shown as saved (a **confirmed save**).
8. A same-name record with different details (create) or a record changed elsewhere (PUT, stale row version or revision) is shown as a **conflict**, never as saved; nothing is written until the owner chooses; a stale retry of a PUT that had in fact succeeded is shown as a confirmed save, not as a conflict.

**Focused proof:** server tests for the progress routes (owner, non-owner, Deployment Administrator, transfer mid-setup, repeat finish, concurrent updates); client tests for step navigation, dirty guard and resume; one real-backend walkthrough from a fresh practice through Finish. **Save-outcome tests (acceptance 7 and 8):**
- **Lost response, real backend:** a real-backend Playwright test lets each request reach the server (`route.fetch()`) and then drops the response (`route.abort()`), for a location, an operatory, an appointment type, a provider and a staff member; the wizard is resumed; the test asserts through the API that **exactly one** record exists and the screen shows it saved; for staff, the retry carries the same `Idempotency-Key`, receives `already_created`, and the reset-password guidance appears.
- **Same-name conflict:** for each create kind, a record with the same key but different details is created first through the API; the wizard's save is shown as a conflict, nothing new is written (record count and values unchanged), and nothing is shown as saved; staff: `username_taken` for another person is a conflict.
- **Stale PUT retries:** practice information, visit workflow, a location edit and provider availability: (a) the first PUT succeeds with its response dropped, the wizard reloads instead of retrying, sends no second PUT, and shows a **confirmed save** (where the route has no-write-on-equal behaviour, a direct probe with the old row version answers 200 with the same row version); (b) another administrator changes the record between read and save, and the wizard shows a **conflict** with both values and overwrites nothing.
- **Client unit tests** of the classifier and the compare rule (each outcome row, field-by-field equality, natural-key matching).

---

## 4. ALV-N035: Staff profiles, U-048 (plan item 65e)

**Scope.** Expanded staff profile fields (owner decisions 2026-11-25 and 2026-11-26): first name and last name required (optional middle initial); phone required; email optional; optional emergency contact (name, relationship, phone); date of birth; a staff photo shown on the profile. **No identification numbers.** Display name is derived from first and last name.

**Not in scope unless the owner adds them (decision D-8):** address, preferred name, hire and termination dates, clinician licence number, state and expiry.

**Design.**
- Additive, nullable columns on `StaffProfile` plus an emergency-contact owned type; one migration. **Existing display names are preserved exactly** (no rewrite). Legacy profiles keep working with the new fields empty: they can sign in, be scheduled and be selected as before, and the profile shows "to complete" for each missing required field. The required-field rule applies to new profiles and to any edit of a profile; a legacy profile is never blocked from use. Repeat migration is a no-op. Display name is derived from first and last name only for profiles created or completed after the migration.
- The photo is stored through the existing document storage controls (size and type limits, no EXIF kept), served only to signed-in staff.
- Who can see and edit: users with Manage staff see and edit all fields; every staff member can see their own profile; date of birth, emergency contact and phone are hidden from other staff. **Enforced on the server** (the API omits restricted fields from responses for unauthorized callers), not only in the screen.
- The existing "Add staff member" form (and therefore the wizard's staff step) gains the required fields after ALV-N034 closes.

**Acceptance (ALV-N035):**
1. Authorized users create and edit the approved fields with validation (required fields, phone and email format, date of birth not in the future).
2. Unauthorized users cannot read restricted fields or edit any field; refusals are audited.
3. Existing staff migrate without loss; display names are byte-for-byte unchanged; legacy profiles with missing required fields keep working until completed; a second migration run changes nothing.
4. The photo uploads, displays and is replaced through the existing storage; oversized or wrong-type files are refused with a message.
5. No identification number can be stored (no field, and the API rejects unknown fields).
6. Changes are audited without the sensitive values themselves.

**Focused proof:** migration tests for 0, 1 and many existing staff; authorization per field; validation and photo failure paths; client tests of the form; one walkthrough of adding and editing a staff member (also through the wizard's staff step).

---

## 5. ALV-N036: Replace appointment, OD-33 (plan item 65b)

**Scope.** As specified in the proposal (item 65b): in one transaction the original appointment is cancelled with the new category **"Replaced"** and a new appointment is created for the same patient with a changed type, length and/or provider, defaulting to the original slot and room; the two are linked ("Replaced by" / "Replaces"); a reason is required.

**Design.** A new cancel category `replaced` in `AppointmentCancelCategories` (reports must count it neither as a patient cancellation nor as a no-show); a link column on the new appointment pointing to the original; a `Replaced` appointment event on both; booking through the shared scheduling guards; idempotency key per request.

**Decisions for the owner:** permission (D-4) and which states can be replaced (D-5).

**Acceptance (ALV-N036):**
1. A replacement creates the new appointment and cancels the original as "Replaced" in one transaction; if any scheduling guard refuses (provider not working, blocked, double-booked, room taken, patient double-booked), the original is unchanged.
2. A reason is required; the permission (D-4) is enforced and a refusal is audited.
3. Both appointments show the link in the calendar drawer and history; audit records actor, reason and link.
4. Retrying the same request (same idempotency key) or two concurrent requests create exactly one replacement.
5. Cancellation and no-show reports do not count a replacement as a patient cancellation or a no-show.
6. Only the states allowed by D-5 can be replaced; others are refused with a message.

**Focused proof:** atomicity on each refused guard, idempotent retry and concurrency, authorization denial, report counts, history and audit; one calendar walkthrough.

---

## 6. ALV-N031: Front-desk confirmation reminders, OD-34 (plan item 65c)

**Scope.** As specified in the proposal (item 65c): settings (master switch; individual reminder N business days before, default 1; summary M business days before the individual reminder, default 1; N, M ≥ 1, N + M ≤ 10); a daily summary (Normal) and one individual reminder (Important) per unconfirmed appointment (`FlowState` Scheduled, not Confirmed); recipients are FrontDesk accounts only; confirmed reminders display as Normal with a "Confirmed" status; one notification per recipient, appointment, kind and day.

**Gap found in the code (decision D-6, scope-affecting):** the proposal counts **practice business days** (open days, closed days and closures skipped) and sends at **the practice's opening time**. The system today has **no practice opening days, opening time or closure days**; only per-provider weekly availability and provider blocked time exist.

**Practice calendar (D-6, owner answer: explicit settings, kept small).** Under Practice settings, Admin/`ManagePracticeConfiguration` only, audited:
- **Opening days and times:** for each weekday, open or closed, and an opening time (one time per day; closing time is not needed by this story).
- **Closure dates:** a list of single practice-local dates (for example public holidays), each with an optional label; add and remove only.
- Defaults on upgrade: Monday to Friday open at 08:00, no closures, shown to the administrator as "please review".
- **Calendar confirmation before any reminder (owner, 2026-12-10):** the calendar starts **unconfirmed**. An authorized administrator must review it and press "Confirm practice calendar" (audited, actor and time recorded). Until then the reminder job sends **nothing**, whatever the reminder switches say, and the reminder settings screen states "Reminders are paused until the practice calendar is confirmed". The upgrade defaults alone never send a reminder. Once confirmed, later edits to the calendar keep it confirmed (they are audited); there is no automatic un-confirm.
- Storage: a small weekly table and a closure-date table; one additive migration. Used only by the reminders in this story; provider availability is unchanged and independent.

**Design.** A hosted service on the existing pattern runs every few minutes with the injected clock; a business day is an open weekday that is not a closure date; it sends at that day's opening time; source keys `confirm.summary:{date}:{recipient}` and `confirm.reminder:{appointment}:{date}:{recipient}`; two new notification kinds need one additive migration of the notification kind constraint (ALV-N020 pattern); settings stored on the practice record, Admin only, audited.

**Acceptance (ALV-N031):**
1. Settings validate (N ≥ 1, M ≥ 1, N + M ≤ 10), are Admin-only, audited, and the screen states the result in words.
2. Business-day arithmetic uses the practice calendar (open weekdays minus closure dates), across closed weekdays, closure dates, the practice time zone and DST; the calendar settings validate, are restricted and audited.
3. Only FrontDesk accounts receive reminders; each gets one summary per business day (none when empty) and one individual reminder per unconfirmed appointment.
4. A rerun, restart or overlapping job run sends nothing twice.
5. Confirming or cancelling an appointment shows its reminder as "Confirmed" (or no longer due), removed from the Important count and pop-ups; the stored record is unchanged.
6. Switching reminders off stops new reminders and keeps the saved days; notifications contain no PHI.
7. Until an authorized administrator confirms the practice calendar, no summary or reminder is sent; **the upgrade defaults alone send nothing**, even with reminders switched on and unconfirmed appointments due; the screen says reminders are paused; confirming is restricted and audited, and reminders start on the next business day's opening time after confirmation.

**Focused proof:** clock-injected job tests for each business-day case, idempotency and recipients; **a test that runs the job over several business days on the upgrade defaults only (unconfirmed calendar, reminders on, unconfirmed appointments due) and asserts zero notifications, then confirms the calendar and asserts reminders begin**; a refused confirmation by an unauthorized user; settings authorization and validation; a browser check of the pop-up, the paused message and the confirmed display.

---

## 7. ALV-N032: Late arrival, automatic no-show and no-show fee, OD-35 (plan item 65d)

**Scope.** As specified in the proposal (item 65d): a job watches today's appointments in practice time; **Late** at start + 10 minutes (setting) flags the appointment on Calendar and Board and sends one Important notification to the front-desk and office-manager users signed in that day and to the appointment's provider; **automatic No-show** at start + 30 minutes (setting, greater than the late threshold) by a system actor, freeing provider and room; the manual button stays; a no-show is final; optional **no-show fee** (off by default; amount when on).

**Gap found in the code (decision D-7, financial schema).** The ledger only allows the kinds Charge, Payment, Adjustment (`CK_BillingEntries_Kind`), and a Charge must name a completed plan procedure with its code and fee (`CK_BillingEntries_ChargeSource`). A no-show fee therefore needs a **ledger schema change**: recommended a new kind `NoShowFee` with its own check (appointment id required, no plan item), included in balance, statements, financial reports and the ledger verification; reversed with the existing Reversal by a `ManageBilling` holder with a reason. **Owner answer D-7b: the fee applies to automatic no-shows only in this release**; a manually marked no-show never posts a fee (a fee on manual no-shows is a separate billing decision for later).

**What the fee touches (confirmed in code, 2026-12-10):** `BillingKinds` and the `CK_BillingEntries_Kind` / `CK_BillingEntries_ChargeSource` checks (`Data/BillingModel.cs`, one migration); balance math (`BillingLedgerMath`); the checkout gate (`CheckoutEvaluator`, `CheckoutRecorder`); billing timeline and queries; financial documents and statements (`FinancialDocumentBuilder`); reports (`BalancesReportService`, `BalancesDrillService`, `FinancialDrillService`, `FinancialLedger`, `ProductionReportService`, which must not count a fee as production); the ledger verification (`BillingRules`, `BillingService.Ledger`); the import engine's kind handling (`ImportCommitEngine`, which must refuse importing the new kind unless decided otherwise); the client ledger screen (`BillingLedger.tsx`, `billingApi.ts`).

**Acceptance (ALV-N032):**
1. Late and no-show thresholds are evaluated in practice time, including DST; settings validate (no-show > late) and are audited.
2. Exactly one Late notification per recipient and appointment, and exactly one automatic no-show per appointment, across reruns and restarts.
3. A check-in racing the automatic no-show resolves to one outcome under the row version; a late check-in records the minutes late.
4. With the fee on, one fee is posted per no-show at most (idempotency key on the appointment); it appears in the balance, statements and financial reports; the ledger verification passes after posting and after a reversal.
5. A wrong fee is reversed only by a `ManageBilling` holder with a reason; others are refused and audited.
6. With the fee off, no fee is ever posted; a manually marked no-show never posts a fee; the fee is not counted as production; notifications contain no PHI; the Late flag shows on Calendar and Board.

**Focused proof:** clock-injected job tests (thresholds, DST, reruns, race with check-in); ledger tests (post, duplicate refusal, reversal, verification); report and statement tests; authorization; browser check of the Late flag and notification.

---

## 8. Overlap between the stories

| Overlap | Handling |
|---|---|
| ALV-N034 and ALV-N035 both touch the staff form | ALV-N034 uses the form unchanged. **No ALV-N035 code until ALV-N034 is closed** (D-9); the wizard review window is used only for ALV-N035 preparation without code and for ALV-N028 preflight. Overlap needs the owner's explicit approval. |
| ALV-N036 creates a cancelled "Replaced" appointment | ALV-N031 sends no reminder for it; ALV-N032 never marks it late or no-show (it is not Scheduled). Tested in ALV-N031 and ALV-N032. |
| ALV-N031 and ALV-N032 both add notification kinds and hosted jobs | Separate migrations, separate jobs, separate source-key prefixes; the second migration is written against the first. |
| ALV-N032 changes the billing ledger | Isolated to the new kind; existing kinds and their checks are unchanged; ledger verification and financial reports re-run in ALV-N032's focused proof. |

---

## 9. Decisions (owner answers 2026-12-10, from the reviewer's recommendations)

Status: **confirmed by the owner's Go, 2026-12-10**; D-6 additionally requires calendar confirmation before any reminder is sent (section 6, acceptance 7). Rev1 recommendations are kept in the last column for the record.

| # | Decision | Answer | Rev1 recommendation |
|---|---|---|---|
| D-1 | How the wizard is offered | Opens once after first sign-in and password change; then a dashboard card until Completed or Dismissed; after a dismissal it can be reopened from Practice Configuration without losing progress | Same, without the reopen path |
| D-2 | Setup progress | One practice-level record (one migration) | Same |
| D-3 | Wizard steps | The seven approved PD-04 steps only | Same |
| D-4 | Replace permission | Existing `ReassignAppointmentProvider` | Same |
| D-5 | Replaceable states | Scheduled and Confirmed only; a refused replacement leaves the original intact (tested) | Same |
| D-6 | Business days | **Explicit practice opening days, opening times and closure dates** (small settings; about 2 extra days) | Derived from provider availability (changed: a provider roster can differ from the practice calendar) |
| D-7 | Fee in the ledger | Dedicated, reversible `NoShowFee` kind, off by default | Same |
| D-7b | Fee on manual no-shows | **No: automatic no-shows only** in this release; manual is a separate billing decision | Automatic and manual (changed) |
| D-8 | Staff profile fields and visibility | Approved fields only; visibility enforced on the server; existing display names preserved exactly; legacy profiles with missing required fields keep working until completed | Approved fields only (extended) |
| D-9 | Wizard and staff-profile overlap | **No overlap:** the wizard review window is used for staff-profile preparation without code and for ALV-N028 preflight; staff-profile coding starts after the wizard closes unless the owner explicitly approves overlap | Build during the wizard review (changed) |
| D-10 | If the schedule slips | All five stay before ALV-N028; any proposed change to the release order comes back to the owner | Same |
| D-11 | Schedule | 11 to 14 days is a stretch target; realistic 16 to 20 working days (section 2); wizard in week 1 | 11 to 14 days |

## 10. What closes each story

Each story is complete only when its own acceptance list (sections 3 to 7) passes on focused proof, its handoff and ZIP are independently reviewed and approved, and its own closure commit records it COMPLETE. The agent never marks a story COMPLETE on its own. ALV-N028 starts only after all five are COMPLETE and its preflight is done.
