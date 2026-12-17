# ALV-N032 Pre-implementation brief: Late arrival, automatic no-show and no-show fee (rev2)

Status: DRAFT rev2 for independent review R02. Review R01 (`.alveara/reviews/ALV-N032-BRIEF/R01.md`) was CHANGES_REQUIRED: (1) D-1 owner decision, (2) bind each late notice to the start that triggered it, (3) how the fee posts alongside other ledger writes. **Owner decision 2026-12-11 (D-1): automatic no-show is an explicit opt-in, off on upgrade** (sections 2, 5, 12). No code has been written. Base: `c646ccd`; rev1 at `d31e4a7`. Push on hold.

Sources: OD-35 (`docs/design/ALV-N021_OWNER_DECISION_RECORD.md`, line 64 and addendum 2026-12-10), plan item 65d (`docs/design/ALV-N021_PLAN_CHANGE_PROPOSAL.md`; execution plan v4 item 65d), Part B section 7 of `docs/design/PRE_ALV-N028_COMBINED_BRIEF.md` (decisions D-7 and D-7b), owner instruction of 2026-12-11. Where this brief is more precise than those sources it says so; it changes none of their decisions. No Manual E2E finding is assigned to this story, so no raw-log entry is reproduced.

## 0. Summary

A background job watches today's appointments:

- **Late** at start + 10 minutes (setting): the appointment shows a Late flag on Calendar and Board, and one **Important** notification goes to each front-desk and office-manager user signed in that day and to the appointment's provider.
- **Automatic no-show** at start + 30 minutes (setting, greater than the late threshold): **opt-in, off on upgrade (owner decision D-1)**; once an administrator enables it, the appointment becomes No-show by the system, freeing provider and room. Appointments that had already started when it was enabled are left for staff. The manual "Mark no-show" button stays. A no-show is final.
- Late flags and notices work whether or not automatic no-show is on.
- **No-show fee** (setting, **off by default**; amount when on): when on, an **automatic** no-show posts one `NoShowFee` ledger entry, at most once per appointment, ever. A manual no-show never posts a fee (D-7b). A `ManageBilling` holder can reverse it with a reason. It is never clinical production.

The owner asked the brief to focus on four things; each has its own section: check-in racing the job (5.3), restart and retry (5.4), notification recipients (6), and the fee through balances, statements, reports and ledger verification (8).

## 1. What exists today (surveyed at c646ccd)

| Area | Fact | Where |
|---|---|---|
| Appointment state | `Status` Scheduled / Cancelled / NoShow; `FlowState` Scheduled, Confirmed (before arrival), CheckedIn and later (arrived). Flow exists only while Status is Scheduled (`CK_Appointments_FlowNeedsScheduled`). `RowVersion` optimistic token. `StatusChangedByUserId` is nullable. | `Architecture/Scheduling/Appointment.cs`, `Data/AppointmentModel.cs` |
| Check-in | `AppointmentFlowService.TransitionCoreAsync`: refuses unless Status is Scheduled (`terminal_state`), checks the row version, refuses on another practice day (`check_in_wrong_day`), records "(N minutes late)" in the event detail, takes the provider lock and saves through `ConcurrencySaveGuard` (409 on a concurrent change). | `AppointmentFlowService.cs:65-130` |
| Undo check-in | Moves the flow back to the state before check-in, with a reason; the CheckedIn event stays. | `AppointmentFlowService.cs:140-195` |
| Manual no-show | `AppointmentManager.MarkNoShowAsync`: `ManageAppointments`, idempotent if already NoShow, row-version checked, refuses after arrival (`appointment_in_progress`) and before the start (`no_show_too_early`); writes the NoShow event and audit `SchedulingAuditEvents.NoShow`. | `AppointmentManager.cs:163-187` |
| Sign-in record | `AuditSessions` (UserId, IssuedAtUtc, ExpiresAtUtc, EndedAtUtc), one row per sign-in, written after `LoginSucceeded`. | `Architecture/Auditing/PatientAccessEntities.cs`, `AuditSessionStore.cs` |
| Provider to user | `Appointment.ProviderProfileId` -> `ProviderProfile.StaffProfileId` -> `StaffProfile.UserAccountId` (nullable: a provider may have no login). | `Architecture/Identity/IdentityEntities.cs` |
| Roles | `Role` enum: Dentist, Hygienist, Assistant, FrontDesk, Billing, OfficeManager, Admin, Unassigned. `ManageBilling` default holders: Billing, OfficeManager (and Admin). | `Role.cs`, `PermissionMatrix.cs` |
| Notifications | ALV-N031 added `RelatedAppointmentId` (FK), the source-key unique index `(RecipientUserId, SourceKey)`, conditional insert plus 2601/2627 fallback, the read-time state pattern (`ConfirmationReminderState`). | `Architecture/ConfirmationReminders/`, `Data/NotificationModel.cs` |
| Hosted job pattern | `ConfirmationReminderHostedService` / `FollowUpReminderHostedService`: poll seconds from config (0 = off), capped back-off, error class only in logs, `sp_getapplock` skip on overlap. | same |
| Ledger kinds | `BillingKinds.All` = Charge, Payment, Adjustment, Reversal, Refund. Append-only (`TR_BillingEntries_Immutable`). `Kind` max length 10. Checks: `CK_BillingEntries_Kind`, `_Sign`, `_ChargeSource` (a Charge needs a plan item, code, description; every other kind none), `_Reason`, `_Method`, `_Reverses`, `_PaymentOnly`, `_Refunds`, `_Replaces`. Unique `(AccountId, IdempotencyKey)`. `RecordedByUserId` is **NOT NULL** and has no foreign key. | `Data/BillingModel.cs`, `Architecture/Billing/BillingAccount.cs` |
| Allocations | Payments allocate only to `Charge` entries: `BillingService.Ledger.cs:94`, `BillingLedgerMath` (`OpenCharges`, `Paid`, verification line 141), and the trigger `TR_BillingAllocations_Links` (checks `c.Kind = 'Charge'`). A paid Charge cannot be reversed (`BillingService.Ledger.cs:182`, `TR_BillingEntries_Reversals`). | Billing, migrations `AddBillingLedger`, `AddRefundsReleasesAndDocuments` |
| Reversal | `POST /api/patients/{id}/billing/reversals`, `ManageBilling`, CSRF, reason required, idempotency key, a reversal is never reversed. | `BillingController.cs:124-128` |
| Kind consumers | Ledger math and verification; `FinancialLedger` (report lines by kind); `ProductionReportService` (Charges with a plan item only); `CheckoutEvaluator` / `CheckoutRecorder`; `FinancialDocumentBuilder`; `ImportCommitEngine` (opening balances as Adjustments); `CompletedProcedureService.Reconciliation`. | listed |

## 2. Settings (on `PracticeSettings`, one migration)

| Column | Default | Rule |
|---|---|---|
| `LateThresholdMinutes` | 10 | 1 to 120 |
| `NoShowThresholdMinutes` | 30 | greater than the late threshold, at most 240 |
| `NoShowFeeEnabled` | false | - |
| `NoShowFeeAmount` | null | required and 0.01 to `BillingLimits.AmountMax` when the fee is on; kept (not cleared) when it is switched off |
| `AutoNoShowEnabled` | **false** (owner decision D-1, also on upgrade) | an administrator turns it on |
| `AutoNoShowEnabledAtUtc`, `AutoNoShowEnabledByUserId` | null | set by the service each time the switch goes from off to on (never by the caller); CHECK: both set when enabled |

- Checked by the service (400 with field errors) **and** by CHECK constraints (late 1-120; no-show > late and <= 240; fee on requires an amount > 0).
- `PUT /api/config/practice/late-and-no-show`: `ManagePracticeConfiguration`, row-version guarded, CSRF, audited (`LateNoShowSettingsChanged`, old -> new values; the amount is a practice setting, not PHI).
- The screen states the result in words: "Late after 10 minutes; no-show after 30 minutes; no fee" / "... fee 25.00 on automatic no-shows only".
- The fee switch is independent of the automatic no-show switch, but it only ever acts through an automatic no-show, so with automatic no-show off no fee can post; the screen says "No fee is charged while automatic no-show is off".
- Switching automatic no-show on records the instant; only appointments that **start at or after** that instant can be no-showed automatically. Switching off and on again moves the instant forward (appointments that started while it was off stay for staff). Audited as part of `LateNoShowSettingsChanged`.
- A threshold change applies from the next pass. Notifications and no-shows already made are never revisited.

## 3. Late flag (read time, nothing stored on the appointment)

The Late flag is **derived when the Calendar and Board are read**: Status Scheduled, FlowState Scheduled or Confirmed, practice-local day of the start is today, and now >= start + late threshold. It disappears on check-in, cancellation or no-show.

Why not store it: writing a flag to the appointment would change its `RowVersion`, so a front-desk user holding the calendar would get a 409 on the check-in they are trying to do for exactly that late patient. The flag therefore never touches the appointment row. It is calculated with the injected clock in `LateArrival.IsLate(appointment, settings, nowUtc)`, one function used by the calendar view, the board view and the job (a test asserts they agree).

## 4. Thresholds and time

- Elapsed minutes are measured between UTC instants (`now - StartUtc`), so a DST change during the 30 minutes never shortens or lengthens them.
- "Today" is the practice-local day from `IPracticeClock` (`StartOfPracticeDayUtc`); an appointment is considered only on its own practice-local day.
- Boundaries: late at exactly start + 10:00 (>=), not at 9:59; no-show at exactly start + 30:00 (>=). Tests pin both sides.

## 5. The job

`LateNoShowHostedService` on the existing pattern: `LateNoShow:PollSeconds` (default 60; 0 = off for tests), capped back-off, error class only in logs, one structured line per pass that did anything. Each pass calls `LateNoShowService.RunPassAsync(ct)`.

A pass:

1. Load settings. Take `sp_getapplock 'late-no-show'` (Exclusive, 0 ms); if held, log `skipped_overlap` and stop. Correctness never depends on the lock (5.5).
2. Candidates: Status Scheduled, FlowState Scheduled or Confirmed, start on today's practice-local day, start + late threshold <= now, **no CheckedIn event ever recorded** (5.3), not created as cancelled/replaced (a replaced original is Cancelled, so excluded).
3. **Late notices** for candidates where now < start + no-show threshold: for each recipient (section 6) insert `appt.late:{appointmentId:N}:{startUtc:yyyyMMddHHmm}:{recipient:N}` (Important, `RelatedAppointmentId` set). Including the start in the key means a rescheduled appointment can be late once at its new time, and never twice at the same time.
4. **Automatic no-shows**, only if `AutoNoShowEnabled`, for candidates where now >= start + no-show threshold **and start >= `AutoNoShowEnabledAtUtc`**: one appointment per transaction (5.3), fee in the same transaction (8.2). With the switch off, late notices still go out and nothing else happens.
5. Log counts: `late_notices`, `auto_no_shows`, `fees_posted`, `conflicts_skipped`.

Key length: `appt.late:` (10) + 32 + 1 + 12 + 1 + 32 = 88 characters, within 100 and the allowed character set.

### 5.1 What a late notice says

Shape as `appointment.confirm_reminder` (ALV-N031): new kind `appointment.late`, `RelatedAppointmentId` required, new nullable column **`Notifications.RelatedAppointmentStartUtc`** required for `appointment.late` and null for every other kind (CHECK) - the start that triggered the notice, equal to the start in its source key, `RelatedPatientId` and documents null, text "An appointment at 09:00 is running late" plus a link to that day's Board. No patient name stored (T-19 pattern). Read-time state (`LateNoticeState.Of(appointment, notice, nowUtc)`), first match wins:

| Appointment now | State |
|---|---|
| 1. `StartUtc` differs from the notice's `RelatedAppointmentStartUtc` (rescheduled) | `Resolved` ("Rescheduled") |
| 2. Status Cancelled or NoShow, or arrived (CheckedIn or later) | `Resolved` |
| 3. otherwise | `Open` (Important) |

**Review R01 item 2:** row 1 binds a notice to the start that triggered it, so an old notice can never become Open again when the rescheduled slot runs late; only the new notice (new key, new start) is Open. One function with an equivalent query expression is used by the list, the Important count and the banner newest time; a test asserts all three agree. `Resolved` is shown Normal and not counted. The stored row never changes.

### 5.2 Automatic no-show write

Inside one `ReadCommitted` transaction per appointment:

1. Re-read the appointment **with its row version**; re-check every candidate rule (Status Scheduled, before arrival, never checked in, threshold passed).
2. Set Status NoShow, FlowState Scheduled, `StatusChangedAtUtc = now`, `StatusChangedByUserId = null` (system actor); add event `NoShow` with actor null and detail "Marked as a no-show automatically (30 minutes after the start)." plus new nullable column `AppointmentEvents.Automatic = 1`; audit `SchedulingAuditEvents.NoShowAutomatic` with performer null.
3. Fee if on (8.2).
4. Save through `ConcurrencySaveGuard`; commit.

The no-show frees the provider and room exactly as the manual one does (only a Scheduled appointment blocks time).

### 5.3 Check-in racing the job (pinned)

Both sides change the same row under its `RowVersion`, so exactly one wins:

| Order | Outcome |
|---|---|
| Check-in commits first | The job's save fails with a concurrency conflict; it rolls back (no fee), re-reads, sees FlowState CheckedIn, skips (`conflicts_skipped`). Patient checked in; the event records the minutes late. |
| Job commits first | The front-desk check-in gets 409 `terminal_state` ("the appointment is marked as a no-show"). Final, per OD-35: the patient is rebooked as a new appointment. The calendar refreshes and shows No-show. |
| Both at the same instant | SQL Server serialises the two row updates; the second sees a changed row version: one of the two rows above. |

A patient who arrives at minute 29 is checked in normally (late). At minute 30 or later the appointment is already final unless check-in got there first. The settings help text says so.

**Undo check-in does not reopen the race.** A patient checked in and then "undone" goes back to Scheduled or Confirmed; the job must never then no-show them. Rule 2 excludes any appointment with a CheckedIn event, so an undone check-in is left for a person to decide (manual no-show, no fee). Test T-7.

**Manual and automatic no-show together:** the manual action is idempotent on NoShow, so whichever commits second sees NoShow: the manual call returns the view; the job skips. A manual no-show that wins posts no fee (D-7b). Test T-8.

### 5.4 Restart, retry and missed passes (pinned)

- **Restart mid-pass:** each appointment is its own transaction, notices are keyed, so a rerun completes what was missing and duplicates nothing.
- **Transient failure** (SQL timeout, deadlock 1205): that appointment's transaction rolls back; the next pass (60 s) retries; capped back-off on repeated pass failures (existing pattern). A conflict is not a failure.
- **Server down past the threshold, same day:** the next pass on that day no-shows every still-eligible appointment of the day, and posts their fees. Late notices are sent only while the appointment is between the two thresholds; an appointment already past 30 minutes gets no late notice, only the no-show.
- **Server down over midnight:** earlier days are **never** processed automatically (rule 2, today only). Yesterday's still-Scheduled appointments stay for a person to resolve (manual no-show, no fee). Rationale: an automatic decision and a fee hours later, on a day nobody watched, are the riskiest outcome. D-2.
- **Clock jump backwards:** nothing is undone; forward-only decisions.

### 5.5 Overlapping runs

Two app instances or a slow pass plus the next tick: notices are protected by the unique index (2601/2627 counted as already sent, ALV-N031 T-5b pattern); the no-show by the row version (one wins, the other skips); the fee by the unique indexes in 8.2. The app lock only keeps work and logs quiet.

## 6. Notification recipients (pinned)

For each late appointment, the recipient set at the moment of the pass is the union of:

1. **Front desk and office manager signed in that day:** enabled accounts with Role FrontDesk or OfficeManager that have an `AuditSessions` row with `IssuedAtUtc` on today's practice-local day (signed out later still counts: "signed in that day"). Roles, not permissions, as in item 65d.
2. **The appointment's provider:** the booked provider's `StaffProfile.UserAccountId` if the account is enabled, whether signed in or not. A provider with no login gets nothing (logged `provider_no_account`). If the visit provider was changed (`VisitProviderProfileId`), the booked provider is used: before arrival nothing has changed the visit provider in practice; D-4.

- A front-desk user who signs in later that day receives notices for appointments that are **still** late at the next pass (their key is new); never for ones already resolved. Test T-11.
- A user who is both (an office manager who is the provider) gets one notice: the key is per recipient.
- Disabled, Unassigned and other roles receive nothing. An empty set is logged `no_recipients` and is not an error.

## 7. Display

- Calendar and Board: a "Late" badge (text plus icon, not colour alone) from section 3. No-show shows as today.
- An automatic no-show shows "No-show (automatic)" in the appointment history, actor "System".
- Notification centre: the new kind, Open or Resolved (5.1).

## 8. The no-show fee and the ledger (pinned)

### 8.1 Schema (one migration, additive)

- New kind `NoShowFee` (9 characters) in `BillingKinds.All` and `CK_BillingEntries_Kind`.
- New nullable column `BillingEntries.AppointmentId` (FK Appointments, Restrict). CHECK `CK_BillingEntries_NoShowFee`: Kind = 'NoShowFee' requires AppointmentId, Amount > 0, Reason null, no plan item / code / description / method / payer / refund / replace links; every other kind requires AppointmentId null.
- Filtered unique index `UX_BillingEntries_NoShowFee_Appointment` on `AppointmentId` where Kind = 'NoShowFee': **one fee per appointment, ever** (a reversed fee is never re-posted).
- `CK_BillingEntries_Sign`: add `NoShowFee` to the positive kinds. `CK_BillingEntries_ChargeSource`, `_Reason`, `_Method`, `_Replaces`: the existing "not a Charge" branches already accept it; pinned by tests.
- `RecordedByUserId`: D-3 (system posting). The same applies to `BillingAccounts.CreatedByUserId` (NOT NULL today) when the fee opens a patient's first account: nullable, with the account's opening audit naming the automatic no-show.
- **Same patient (R01 item 3):** `TR_BillingEntries_Links` is extended so a `NoShowFee` row is refused unless `Appointments.PatientId` of its `AppointmentId` equals the entry's `PatientId`, which already must equal the account's patient. The service checks the same before staging (no reliance on the trigger alone).
- Allocations: D-5. If allocatable, `TR_BillingAllocations_Links` and `TR_BillingEntries_Reversals` are re-created to accept `NoShowFee` wherever they accept `Charge` (drop/create in the migration, reversed in `Down`).
- `Down` refuses (error 51324) once a `NoShowFee` row exists, ALV-N020 pattern.

### 8.2 Posting

In the automatic no-show transaction (5.2), only when `NoShowFeeEnabled` is true at that moment:

- **Account and number under the billing account's concurrency rule (R01 item 3).** The account is loaded by the appointment's `PatientId` and tracked; the existing `Open` helper marks `UpdatedAtUtc` modified so the account's `RowVersion` must still match at save, exactly as for every other entry. The entry number comes from the existing `NextNumberAsync` (max + 1), guarded by the unique `(AccountId, EntryNumber)` index and by that row-version check. No new numbering path. A first account is created through the same helper, guarded by the unique `PatientId` index.
- `Kind = NoShowFee`, `PatientId` = the appointment's patient, `Amount = NoShowFeeAmount` (snapshot), `AppointmentId`, `IdempotencyKey = noshowfee:{appointmentId:N}`, `CorrelationId` = the no-show event id, audit `BillingAuditEvents.NoShowFeePosted` (amount and appointment id, no PHI).
- Two guards against a second fee: the unique `(AccountId, IdempotencyKey)` and the filtered unique index on `AppointmentId`.
- **After any failure the whole transaction rolls back - the no-show and the fee together** (never one without the other). Then the job clears its tracked state and **re-reads the appointment and the ledger** before deciding:

| Re-read shows | Decision |
|---|---|
| Appointment no longer eligible (NoShow, arrived, cancelled, rescheduled out of the window) | skip; log `conflicts_skipped` |
| A `NoShowFee` already exists for the appointment | skip (another pass did it, with its no-show) |
| Still eligible, no fee (the failure was an account row-version conflict, an entry-number collision 2601/2627 on `(AccountId, EntryNumber)`, or deadlock 1205 from a concurrent payment or other entry) | retry the whole transaction, at most 3 attempts in this pass with 100/200/400 ms delays; then leave it for the next pass and log `fee_conflict_retry_exhausted` |

  A duplicate on the fee's own unique indexes always falls in the first two rows on re-read. Any other error is logged with its class and the appointment is retried by the next pass (capped back-off).
- Concurrent user writes on the same account (payment, adjustment, reversal) keep their existing rule: if the job's fee committed first, the user's save carries a stale account version and gets the existing 409 conflict; the person reloads and sees the fee. Never a lost entry, never a gap or duplicate number.
- Fee switched on later: no fee for no-shows already made. Manual no-show: never (D-7b). Fee off: never (T-14).

### 8.3 Reversal

The existing reversal route, unchanged permission: `ManageBilling` (Billing, OfficeManager, Admin by default), reason required, CSRF, idempotency key, audited. Others get 403. **Gap found:** a 403 from `RequirePermission` is not audited today (the filter returns the refusal and writes nothing), but item 65d and Part B AC-5 require the refusal to be audited. Proposal D-8: the reversal route keeps its `ManageBilling` filter and gains a refusal audit `BillingReversalRefused` (actor, patient account id, entry number, no PHI) written by a route-specific filter that runs before the permission filter, for this route only; no change to the global filter. If payments are allocated to the fee (D-5), the existing rule applies: release them first, as for a paid Charge. A reversed fee is never re-posted (8.1 index).

### 8.4 Where the fee flows

| Consumer | Change | Proof |
|---|---|---|
| Balance (`BillingLedgerMath.Balance`, `RunningBalances`) | none: sums every entry | T-F2 |
| Open items (`OpenCharges`, `Paid`, allocations) | D-5: treat `NoShowFee` as chargeable (one predicate `BillingKinds.IsChargeable`) | T-F3, property test of the identity open items - unapplied + adjustments = balance |
| Ledger verification (`BillingLedgerMath` verification, `BillingService.Ledger`) | accept NoShowFee wherever Charge is accepted for allocations; new finding "No-show fee N has no appointment" / "appointment has two fees" | T-F4: verification Consistent after posting, after a payment applied, after release + reversal |
| Billing timeline and ledger screen (`BillingService.Timeline`, `BillingLedger.tsx`, `billingApi.ts`) | label "No-show fee - appointment 05 Feb 2030 09:00"; Reverse action for `ManageBilling` | vitest + walkthrough |
| Statements and documents (`FinancialDocumentBuilder`) | a line "No-show fee" with date and amount; included in the statement balance | T-F5 |
| Balances report and drill (`BalancesReportService`, `BalancesDrillService`) | none: entry sums; drill shows the kind label | T-F6 |
| Financial ledger report (`FinancialLedger`) | new lines `NoShowFees` and `NoShowFeeReversals` (today an unknown kind falls through the chain) | T-F6 |
| Financial drill (`FinancialDrillService`) | the two new lines drill to the entries | T-F6 |
| **Production** (`ProductionReportService`) | **none, and pinned**: counts only Charges with a plan item; a fee is never production | T-F7 (report unchanged before/after a fee) |
| Collections | a payment applied to a fee is a collection like any other payment | T-F6 |
| Checkout gate (`CheckoutEvaluator`, `CheckoutRecorder`) | none: a no-show never reaches checkout; a fee on another appointment does not block a later visit's checkout | T-F8 |
| Imports (`ImportCommitEngine`) | none: imports never create `NoShowFee`; opening balances stay Adjustments | T-F9 (import a ledger with a "NoShowFee" row: refused) |
| Procedure reconciliation | none: filters Charge | existing tests |

## 9. Acceptance criteria

1. **AC-1** Settings validate (no-show > late, ranges, fee amount when on), are authorized (`ManagePracticeConfiguration`; others 403) and audited; thresholds use elapsed UTC minutes and the practice-local day, including DST days.
2. **AC-2** Exactly one late notice per recipient, appointment and start time, and exactly one automatic no-show per appointment, across reruns, overlapping passes and restarts.
3. **AC-3** A check-in racing the automatic no-show ends with one outcome under the row version, never both and never a fee for a checked-in patient; a late check-in records the minutes late; an undone check-in is never automatically no-showed.
4. **AC-4** Recipients are exactly section 6; no PHI in notices or audit details; the Late flag shows on Calendar and Board and clears on check-in.
5. **AC-5** With the fee on, an automatic no-show posts exactly one `NoShowFee` (at most once per appointment, ever); it appears in the balance, ledger screen, statements and financial reports; the ledger verification is Consistent after posting and after a reversal.
6. **AC-6** A fee is reversed only by a `ManageBilling` holder with a reason; others are refused and audited.
7. **AC-7** With the fee off nothing is posted; a manual no-show never posts a fee; the fee is never counted as production.
8. **AC-8** Automatic no-show is off on upgrade and acts only after an administrator enables it, and only on appointments starting at or after that moment; late flags and notices work independently; the fee has its own switch and posts only through an automatic no-show (D-1).
9. **AC-9** A late notice is bound to the start that triggered it: after a reschedule the old notice is Resolved and only the new one counts toward the Important total and banner.
10. **AC-10** The fee posts under the billing account's concurrency rules (account row version, existing numbering), only for the appointment's own patient; after a conflict the job re-reads before retrying or skipping; the no-show and the fee commit or roll back together.

## 10. Focused tests (clock-injected; job driven directly with PollSeconds 0)

| Id | Case | Expect |
|---|---|---|
| T-1 | Boundaries: passes at +9:59, +10:00, +29:59, +30:00 | late at 10:00, no-show at 30:00, nothing earlier |
| T-2 | DST spring-forward and fall-back days with an appointment spanning the change | elapsed minutes in UTC; one notice, one no-show |
| T-3 | Rerun the same pass 3 times | each notice once, one no-show, one fee |
| T-4 | Two passes together with the app lock bypassed (test hook) | unique index and row version decide; no duplicates; no job error |
| T-5 | Restart: fault injected after the first appointment's commit | next pass completes the rest; no duplicates |
| T-6 | **Race:** check-in held mid-transaction (interceptor after its read) while the job runs, both orders | one outcome; job logs `conflicts_skipped` or check-in gets 409 `terminal_state`; no fee for the checked-in patient |
| T-7 | Check in at +12, undo at +20, pass at +31 | not no-showed |
| T-8 | Manual no-show at +31 racing the job | one NoShow, event actor the user, **no fee** |
| T-9 | Server down until +45, same day | no late notice, one no-show (+ fee if on) |
| T-10 | Server down over midnight | yesterday's appointment untouched |
| T-11 | Recipients: FrontDesk signed in today, FrontDesk signed in yesterday only, OfficeManager signed in and signed out, disabled FrontDesk, Dentist provider not signed in, provider without login, Billing role; a FrontDesk signing in at +15 | exact set; the late signer gets it at the next pass while still late |
| T-12 | Late at 09:10 (notice A), rescheduled to 11:00, late again at 11:10 (notice B) | A Resolved "Rescheduled" from the reschedule on and still Resolved at 11:10; B Open; the Important count and banner count **only B** (list, count and banner agree); stored rows unchanged |
| T-12b | Rescheduled back to the original 09:00 start after notice A | A's start matches again: stated rule - A shows Open only while that slot is late; no second notice for the same start (same key) |
| T-13 | Replaced (ALV-N036), cancelled, already-arrived appointments | never late, never no-showed |
| T-14 | Fee off / fee on then off / amount change between no-shows | no fee / no fee / each fee keeps its own amount |
| T-15 | Settings validation, authorization (FrontDesk 403, missing CSRF 400), audit old -> new | as stated |
| T-16 | Upgrade defaults: `AutoNoShowEnabled` false; appointments run past +30 on several days | late notices and flags as usual; **no** automatic no-show, no fee |
| T-16b | Enable at 10:05: appointments at 09:30 (already started) and 10:30 | 09:30 never no-showed automatically (left for staff); 10:30 no-showed at 11:00; switch off and on at 12:00 moves the instant |
| T-16c | Fee on, automatic no-show off | no fee ever; screen text as section 2 |
| T-17 | Schema: the new CHECKs accept a fee and reject one without appointment, with a plan item, negative, a second fee for the same appointment (also after reversal); `AppointmentId` on other kinds; migration Up/Down; Down refused with a fee present | as stated |
| T-19 | Privacy: patient with a distinctive name, late notice + no-show + fee; scan notification and audit text fields | name absent; notices have no patient link |
| T-F1 | Post: one fee entry, amount snapshot, idempotency key, correlation to the event, audit | as stated |
| T-F2 | Balance before/after fee and after reversal | +amount, then back |
| T-F3 | Pay the fee (allocate, D-5), partial and full; reverse refused while paid; release then reverse | as existing Charge rules |
| T-F4 | Ledger verification after post, payment, release, reversal | Consistent each time |
| T-F5 | Statement shows the fee line and balance | as stated |
| T-F6 | Balances report and drill, financial ledger lines and drill, collections | fee counted once in the right line |
| T-F7 | Production report before/after a fee and its reversal | identical |
| T-F8 | Later visit for the same patient: checkout not blocked by the fee | as stated |
| T-F9 | Import containing a NoShowFee row | refused |
| T-F11 | **Fee racing a payment on the same account:** payment held mid-transaction (interceptor after its version read) while the job posts the fee, both orders | one of: payment commits, job re-reads and retries, fee and no-show commit together; or fee commits first and the payment gets 409; entry numbers contiguous, no duplicates, verification Consistent; never a no-show without its fee (fee on) or a fee without its no-show |
| T-F12 | Retries exhausted (conflict injected 3 times) | transaction rolled back each time (appointment still Scheduled, no fee); next pass commits both |
| T-F13 | Insert a NoShowFee whose appointment belongs to another patient (direct SQL and service) | refused by the trigger and by the service |
| T-F14 | Patient with no account: fee opens the account | account created by the system (creator null, audit names the automatic no-show) |
| T-F10 | Reversal by FrontDesk / Dentist | 403, one `BillingReversalRefused` audit each, ledger unchanged; by Billing and OfficeManager: success |
| Client | vitest: settings words and validation, Late badge, notice state, fee label and Reverse action; one real-backend walkthrough with the injected clock and `-ClockControl` (ALV-N031 route): late badge + banner at +10, automatic no-show at +30, fee on the ledger, reverse with a reason, verification panel Consistent | pass |

Negative controls (after green): ignore `AutoNoShowEnabled` (T-16 must fail); ignore `AutoNoShowEnabledAtUtc` (T-16b); drop state row 1 (T-12 must fail); skip the re-read after a conflict and retry blindly (T-F11 must fail on a duplicate or orphan); drop the same-patient trigger branch (T-F13); compare `>` instead of `>=` at the threshold (T-1 must fail); drop the row-version check from the job save (T-6 must fail); drop the "never checked in" rule (T-7); post a fee on manual no-show (T-8); drop the filtered unique index and the idempotency key check (T-3/T-4 fee count must fail); count NoShowFee in production (T-F7); drop the sign-in-today filter (T-11). Expected durations: focused backend groups 4-8 minutes each (within the 10-minute standing approval); walkthrough about 4 minutes.

## 11. Out of scope

Fees on manual no-shows (D-7b, a later billing decision); late or no-show messages to patients; notices or fees on days other than today; per-provider thresholds; a no-show notification to staff; changing check-in rules; full regression (DEFERRED_TO_ALV-N028, `releaseCertified: false`).

## 12. Decisions for the reviewer

| Id | Question | Proposal |
|---|---|---|
| D-1 | Turning automatic no-show on | **Decided by the owner 2026-12-11 (review R01 item 1):** explicit opt-in, off on upgrade; an administrator enables it; appointments already started at activation are left for staff; late flags and notices independent; the fee keeps its own switch. |
| D-2 | Missed days | Today only; earlier days are left for a person (no automatic decision or fee after the day). |
| D-3 | Who "recorded" a system-posted fee (`RecordedByUserId` is NOT NULL, no FK) | Make the column nullable with CHECK `RecordedByUserId IS NOT NULL OR Kind = 'NoShowFee'`; the screen shows "System (automatic no-show)". Alternative: a reserved constant id, rejected because it looks like a person. |
| D-4 | Which provider gets the notice | The booked provider (before arrival the visit provider is not set). |
| D-5 | Can payments be applied to a fee | **Yes:** `NoShowFee` is chargeable wherever `Charge` is (math, verification, allocation trigger, reversal-when-paid trigger). Without it a payment for a fee would stay "unapplied" forever. Cost: two triggers re-created, verification and math predicates; covered by T-F3/T-F4. |
| D-6 | Where the Late flag lives | Derived at read time; never stored on the appointment (would break the front desk's row version). |
| D-7 | The fee and its no-show | One transaction: both or neither. |
| D-8 | Auditing a refused reversal (today's 403s are not audited) | A refusal audit on the reversal route only (8.3); the global permission filter is unchanged. |

## 13. Files expected to change (estimate)

Server: new `Architecture/LateNoShow/` (service, hosted service, `LateArrival`, notice state; ~4 files); `AppointmentManager` (shared no-show write, ~1 extraction); calendar and board views (Late flag); `NotificationEntities`/`NotificationModel`/`NotificationService` (kind, shape, state); `PracticeSettings` + settings service and controller; Billing: `BillingAccount.cs`, `BillingModel.cs`, `BillingLedgerMath.cs`, `BillingService.Ledger.cs`, `BillingService.Timeline.cs`, `FinancialDocumentBuilder.cs`; Reporting: `FinancialLedger.cs`, `FinancialDrillService.cs` (`ProductionReportService.cs` unchanged, pinned by test); one migration; Program registration. Client: settings section, calendar/board badge, notification state, `BillingLedger.tsx`, `billingApi.ts`. Tests as section 10. All files <= 600 lines (owner rule); `AlveraDbContext.cs` untouched if possible, otherwise an owner exception is requested first.

## 14. Process

Independent brief review -> owner Go -> slices S1 schema and settings, S2 job (late, no-show, race, restart), S3 fee and ledger consumers, S4 client and walkthrough, S5 negative controls and handoff. Push on hold throughout.
