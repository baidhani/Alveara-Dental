# ALV-N031 Pre-implementation brief: Front-desk confirmation reminders (rev2)

Status: DRAFT rev2 for independent review R02 (R01 CHANGES_REQUIRED: summary range link, state precedence, versioned calendar confirmation; owner chose D-7 option 1). No code has been written. Base: `2bfe02e` (ALV-N036 closed locally). Push on hold.

Sources: OD-34 (`docs/design/ALV-N021_OWNER_DECISION_RECORD.md`, line 63 and addendum 2026-12-10), plan item 65c (`docs/design/ALV-N021_PLAN_CHANGE_PROPOSAL.md`), Part B section 6 of `docs/design/PRE_ALV-N028_COMBINED_BRIEF.md` (decision D-6, owner safeguard 2026-12-10). Where this brief is more precise than those sources it says so; it changes none of their decisions.

## 0. Summary

Front-desk accounts get two kinds of in-app reminder about appointments that are not yet confirmed:

- **a daily summary** (Normal) at the practice's opening time, listing the unconfirmed appointments due N + M business days ahead; and
- **an individual reminder** (Important) for each unconfirmed appointment due N business days ahead.

"Business day" comes from a new, explicit **practice calendar** (open weekdays with an opening time, plus closure dates). Upgrade defaults prefill it (Mon-Fri 08:00) but it starts **unconfirmed**, and **nothing is sent until an authorized administrator confirms it**.

## 1. What exists today (surveyed at 2bfe02e)

| Area | Fact | Where |
|---|---|---|
| Notifications | Append-only; `TR_Notifications_Guard` forbids changing priority. Unique filtered index `(RecipientUserId, SourceKey)` where SourceKey is not null = one notification per source event per person. | `Data/NotificationModel.cs` |
| Kinds / shape | `CK_Notifications_Kind` lists `NotificationKinds.All`; `CK_Notifications_Shape` has one OR branch per kind; SourceKey chars `A-Za-z0-9:._-`, max 100. | same; `NotificationEntities.cs` |
| Kind migration pattern | ALV-N020 `AddStaffInactivationFailedNotification`, ALV-N026 `AddBackupAlerts`: drop and re-add both constraints. | `Migrations/` |
| Bell / banner | `SummaryAsync` counts unread by stored priority; the banner (the app's pop-up) shows Important and Urgent. | `NotificationService.cs:29-38` |
| Scheduled job pattern | `FollowUpReminderHostedService`: poll interval from config (0 = off, tests drive passes), capped back-off, logs error class only. | `Architecture/FollowUps/` |
| Clock | `IPracticeClock`: practice time zone, `FromPracticeLocal` (rejects DST gap/overlap by default), `StartOfPracticeDayUtc`. | `Architecture/Time/` |
| Appointment state | `Status` Scheduled/Cancelled/NoShow; `FlowState` Scheduled, Confirmed, CheckedIn... (meaningful only while Status is Scheduled); ALV-N036 `Replaced` history event; `PracticeSettings.ConfirmationRequired`. | `Architecture/Scheduling/Appointment.cs` |
| Practice settings | Singleton `PracticeSettings` row; `ManagePracticeConfiguration` permission; audited changes (date format, ALV-N027 S8). | `Architecture/Configuration/` |
| Practice calendar | **Does not exist** (gap D-6). Only per-provider availability and blocked time. | - |
| Per-user pop-up style | **Does not exist.** Item 65c says "shown with that user's chosen pop-up style"; there is one banner behaviour for everyone. See D-7. | `alveara-client/src/components/NotificationBell.tsx` |

## 2. Settings (on `PracticeSettings`, one migration)

| Column | Default | Rule |
|---|---|---|
| `ConfirmRemindersEnabled` (master switch) | true | - |
| `ConfirmReminderIndividualEnabled` | true | - |
| `ConfirmReminderIndividualDays` (N) | 1 | 1 <= N |
| `ConfirmReminderSummaryEnabled` | true | - |
| `ConfirmReminderSummaryDays` (M, before the individual reminder) | 1 | 1 <= M, N + M <= 10 |
| `PracticeCalendarConfirmedAtUtc`, `PracticeCalendarConfirmedByUserId` | null | set once by "Confirm practice calendar"; never cleared |

- Numbers are checked by the service (400 with field errors) **and** by a CHECK constraint (`N >= 1 AND M >= 1 AND N + M <= 10`). Switching a reminder off keeps N and M. The summary still sits N + M days ahead when the individual reminder is off.
- `PUT /api/config/practice/confirmation-reminders`: `ManagePracticeConfiguration`, row-version guarded, audited (`ConfirmationReminderSettingsChanged`, old -> new values, no PHI).
- The screen states the result in words: "Summary 2 business days before, reminder 1 business day before", "Reminders are off", and, when the calendar is unconfirmed, **"Reminders are paused until the practice calendar is confirmed"** (shown whatever the switches say).

**Upgrade-default note.** The master switch defaults to On (as in item 65c), so an upgraded practice has reminders on and the calendar unconfirmed. That is exactly the case the safeguard covers: zero sends until confirmation (AC-7, test T-1).

## 3. Practice calendar (D-6)

- **`PracticeOpeningDays`**: 7 rows, `DayOfWeek` (0-6, PK), `IsOpen`, `OpensAt` (`time(0)`, required when open, null when closed; CHECK). Seeded by the migration: Mon-Fri open 08:00, Sat and Sun closed.
- **`PracticeClosureDates`**: `Date` (`date`, PK = one row per date), `Label` (nullable, <= 80 chars, trimmed, staff wording, no PHI), `CreatedAtUtc`, `CreatedByUserId`. Add and remove only. Seeded empty.
- Endpoints under `/api/config/practice/calendar` (GET; PUT weekly; POST and DELETE closure; POST `confirm`), all `ManagePracticeConfiguration`, all audited (`PracticeCalendarChanged`, `PracticeClosureAdded/Removed`, `PracticeCalendarConfirmed` with actor and time). GET is also allowed to FrontDesk (read-only) so the reminder screen can show the paused state.
- At least one open weekday is required (400 otherwise): with none, "business day" never occurs.
- **Confirmation is pinned to the reviewed version (R01 item 3).** Every calendar change (weekly edit, closure added or removed) increments `PracticeSettings.PracticeCalendarVersion` (int, starts at 1) in the same transaction, under the settings row lock. GET returns the version with the days and closures. `POST confirm` must carry `{ "calendarVersion": n }`; the service locks the settings row (`UPDLOCK, HOLDLOCK`) and confirms only if the current version equals n. Otherwise it returns **409 `calendar_changed`** ("The practice calendar changed since you reviewed it. Review it again before confirming."), writes no confirmation, and reminders stay paused. The audit entry records the confirmed version.
- Confirming is idempotent: a second confirm (any version) of an already confirmed calendar returns 200 with the original actor, time and version and writes no second audit entry. Later edits keep it confirmed (and still increment the version). There is no un-confirm.
- An opening time inside the practice zone's DST spring-forward gap on some date is resolved for that date to the first minute that exists (the `StartOfPracticeDayUtc` rule); an ambiguous (fall-back) opening time uses the earlier instant. Stated so the job never throws on a valid calendar.

## 4. Business-day arithmetic (one pure, unit-tested class)

`BusinessCalendar` built from the two tables (snapshot per pass):

- `IsBusinessDay(d)` = weekday open AND `d` not a closure date.
- `AddBusinessDays(d, k)` for k >= 1: the k-th business day after `d` (searches at most 366 days; a calendar with no business day in a year throws a typed error, logged, pass skipped).
- The appointment's practice-local date is `clock.ToPracticeLocal(StartUtc).Date`.
- On business day D the job targets: individual = appointments on `AddBusinessDays(D, N)`; summary = appointments on `AddBusinessDays(D, N + M)`.
- **Appointments on a closed day.** An appointment may be booked on a closed weekday or closure date (the practice calendar does not restrict booking). Rule: **the target T(D,k) covers every calendar date in the half-open range (AddBusinessDays(D, k-1), AddBusinessDays(D, k)]**, with AddBusinessDays(D, 0) = D. So a Saturday appointment is reminded on the same business day as the following Monday's, and none is skipped or doubled. Tested (T-9).

## 5. The job

`ConfirmationReminderHostedService` on the `FollowUpReminderHostedService` pattern: `ConfirmationReminders:PollSeconds` (default 120; 0 = off for tests), capped back-off, error class only in logs, one structured line per pass that did anything. Each pass calls `ConfirmationReminderService.RunPassAsync(ct)` with the injected `IPracticeClock`.

A pass:

1. Load settings. Stop (send nothing) if the calendar is unconfirmed, the master switch is off, or both kinds are off.
2. D = today's practice-local date. Stop if D is not a business day, or now < D's opening instant.
3. Stop if now < `PracticeCalendarConfirmedAtUtc`'s next business-day opening (AC-7: reminders start at the next business day's opening time **after** confirmation; confirming at 10:00 on an open day does not send that day).
4. Recipients: enabled accounts with Role FrontDesk (role, not permission: item 65c "FrontDesk role only"). None -> stop, log `no_recipients`.
5. Individual: for each appointment with `Status = Scheduled`, `FlowState = Scheduled` (not Confirmed or later), not replaced, starting in T(D, N): for each recipient insert `confirm.reminder:{appointmentId:N}:{D:yyyyMMdd}:{recipient:N}` (Important).
6. Summary: if the list for T(D, N + M) is non-empty, for each recipient insert `confirm.summary:{D:yyyyMMdd}:{recipient:N}` (Normal). Empty -> nothing.
7. Each insert is `INSERT ... WHERE NOT EXISTS` and relies on the unique `(RecipientUserId, SourceKey)` index; a unique-key violation (2601/2627) on that index counts as "already sent" and is not an error. Inserts are batched per recipient in one transaction; a failure rolls back only that batch and the next pass retries it.

Key length: `confirm.reminder:` (17) + 32 + 1 + 8 + 1 + 32 = 91 characters, within the 100 limit and the allowed character set.

### 5.1 Restart and missed opening time (pinned)

- **Same business day, late:** any pass on business day D at or after the opening time sends D's reminders (once). A server down from 07:00 to 11:30 sends D's reminders at 11:30. Not "at the opening time or never".
- **Earlier days are never backfilled.** A pass only ever works for today's D. If the server was down all of business day D, D's reminders are never sent; the next business day sends its own (their targets are later appointments). Rationale: a reminder after its day is stale, and the next day's individual reminder for the same appointment would not exist anyway because the target window moved. Disclosed in the settings help text.
- **Restart mid-pass:** the source keys make the rerun complete what was missing and duplicate nothing.
- **Clock jumps / DST:** D and the opening instant are recomputed from the clock each pass; on the spring-forward day an 02:30 opening time is resolved per section 3.

### 5.2 Overlapping runs (pinned)

Two passes at once (two app instances, or a slow pass plus the next tick) are safe without a lock, because the unique index decides: one insert wins, the other gets "already sent". A pass additionally takes `sp_getapplock 'confirm-reminders'` in Exclusive mode with a 0 ms timeout and **skips** when another pass holds it (log `skipped_overlap`), which keeps work and logs quiet; correctness never depends on the lock. Tests prove both paths (T-4, T-5).

### 5.3 What the reminder knows

Shape (new `CK_Notifications_Shape` branches): `SourceKey` not null, `MessageId`, `RelatedPatientId`, documents null - PHI-free like `appointment.provider_reassigned`. New nullable column **`Notifications.RelatedAppointmentId`** (FK, Restrict, indexed) required for `confirm.reminder`, null for every other kind (CHECK). See D-2.

Notification text: time and a link only. The patient's name is resolved inside the app at read time, never stored.

## 6. Display after confirmation or cancellation (read time, nothing stored changes)

For `appointment.confirm_reminder` the API derives `ReminderState` from the appointment **now**:

| Appointment now | ReminderState | Shown as | Important count / banner |
|---|---|---|---|
| 1. Status Cancelled or NoShow, or replaced (ALV-N036), or start time already passed | `NoLongerDue` | Normal, "No longer due" | not counted |
| 2. otherwise FlowState Confirmed or later | `Confirmed` | Normal, "Confirmed" badge | not counted |
| 3. otherwise (Status Scheduled, FlowState Scheduled, start in the future) | `Open` | Important | counted |

**Precedence (R01 item 2):** the rows are evaluated in order 1, 2, 3 and the first match wins, so every appointment has exactly one state. A past appointment that is still Scheduled/Scheduled is `NoLongerDue`, never `Open`. The rule lives in one function (`ConfirmationReminderState.Of(appointment, replaced, nowUtc)`) with an equivalent query expression used by the list, the Important count and the banner newest time; a test asserts all three agree.

- `SummaryAsync`'s Important count and banner newest time exclude reminders whose state is not `Open` (a join on `RelatedAppointmentId`, inside the existing index query plus one appointment lookup).
- The list sorts non-open reminders below open ones within the same day.
- The stored row (priority, created time) is unchanged; a test asserts the row bytes before and after confirmation.
- **Summary link covers the full target window (R01 item 1).** The summary stores the exact practice-local date range the job used, T(D, N + M) = (AddBusinessDays(D, N + M - 1), AddBusinessDays(D, N + M)], as two new nullable `date` columns `Notifications.RelatedRangeFromDate` / `RelatedRangeToDate` (inclusive dates; required for `confirm_summary`, null for every other kind, CHECK From <= To). Its link opens the confirmation list for that whole range, for example Saturday, Sunday (or a closure date) and Monday together, showing current states. A later calendar edit does not move a range already sent. The range is dates only, no PHI.
- An appointment confirmed **before** the pass never gets a reminder (step 5 filter).

## 7. Sign-in delivery (item 65c; D-7 decided)

A FrontDesk user signing in later in the day sees reminders already in their centre (they were created at the opening time for every FrontDesk account). **The existing notification banner shows unread `Open` reminders, the same for every user** (owner decision 2026-12-11, D-7 option 1). Item 65c's "shown with that user's chosen pop-up style" is read as "shown in the notification banner"; no per-user style is built. Any change to banner behaviour is a later, separate pass.

## 8. Migration (one, additive, reversible)

`AddConfirmationReminders`: the five settings columns + two confirmation columns on `PracticeSettings` with CHECK; `PracticeOpeningDays` (seeded) and `PracticeClosureDates`; `Notifications.RelatedAppointmentId` + FK + index + CHECK; `Notifications.RelatedRangeFromDate/ToDate` + CHECK; `PracticeSettings.PracticeCalendarVersion`; kinds `appointment.confirm_reminder` and `appointment.confirm_summary` in `CK_Notifications_Kind`; two shape branches. `Down` reverses all (refuses if rows of the new kinds exist, ALV-N020 pattern). The Windows upgrade path runs it like any other.

## 9. Acceptance criteria

AC-1..AC-7 are Part B section 6's, unchanged. This brief adds precision only:

- AC-4 includes the late-pass and no-backfill rules (5.1) and the overlap rules (5.2).
- AC-5 includes "No longer due" for cancelled, replaced and no-show appointments.
- AC-7 includes "starts on the next business day's opening time after confirmation".

## 10. Focused tests (all clock-injected; job driven directly with PollSeconds 0)

| Id | Case | Expect |
|---|---|---|
| T-1 | **Upgrade defaults only (with T-20):** migrated DB, calendar unconfirmed, switches on, unconfirmed appointments due; run passes at opening time on 5 consecutive business days | **0 notifications**; paused state reported; then confirm, run the next business day's pass -> reminders and summary begin |
| T-2 | Confirm at 10:00 on an open day, run passes that day | 0 that day; sent next business day |
| T-3 | Rerun same pass 3 times | each key exactly once |
| T-4 | Two passes started together (barrier), lock held by one | second logs `skipped_overlap`, no duplicates |
| T-5 | Two passes with the app lock bypassed (test hook) | unique index wins; no duplicates; no error logged |
| T-6 | Restart mid-pass (fault injected after first recipient batch) | next pass completes the rest; no duplicates |
| T-7 | Server down until 11:30 on D | 11:30 pass sends D's reminders |
| T-8 | Server down all of D | D never sent; D+1 sends only D+1's targets |
| T-9 | Business-day math: closed weekend, closure date, appointment on a closed day, N + M = 10, year boundary | targets as section 4 |
| T-10 | DST spring-forward and fall-back days with opening times in the gap/overlap | sends once at the resolved instant |
| T-11 | Recipients: FrontDesk only; disabled FrontDesk excluded; OfficeManager/Admin/Dentist get nothing | exact set |
| T-12 | Empty summary | none sent |
| T-13 | Confirm, then cancel, then replace an appointment after its reminder | states Confirmed / NoLongerDue; Important count drops; stored row unchanged |
| T-13b | Reminder for an appointment never confirmed whose start has passed (still Scheduled/Scheduled) | `NoLongerDue` in the list; excluded from the Important count and banner; all three agree |
| T-13c | A Confirmed appointment that is later cancelled | `NoLongerDue` (precedence row 1 beats row 2) |
| T-21 | Summary spanning a closure: Friday business day, Saturday/Sunday closed, Monday a closure date, Tuesday open; appointments Sat, Sun, Mon, Tue | the summary's stored range covers Sat..Tue; opening its link lists all four appointments and nothing outside the range |
| T-14 | Appointment confirmed before the pass | no individual reminder |
| T-15 | Master off / individual off / summary off (summary still at N + M) | correct kinds only; saved N, M kept |
| T-16 | Settings validation (N=0, M=0, N+M=11), authorization (FrontDesk 403, no CSRF 400), audit | as stated |
| T-17 | Calendar: no open day refused; every change increments the version; confirm idempotent; FrontDesk cannot confirm (403); edits after confirm keep it confirmed; audits | as stated |
| T-18 | Schema: constraints accept the two new kinds' shape, reject a reminder without appointment, reject `RelatedAppointmentId` on other kinds, reject a summary without its range or with From > To, reject a range on other kinds; migration Down/Up | as stated |
| T-20 | **Stale confirmation race (next to T-1):** upgrade defaults, administrator A reads version 1; administrator B adds a closure (version 2) and commits first; A confirms with version 1 | 409 `calendar_changed`; not confirmed; passes on the following business days send **0 notifications**; A re-reads, confirms version 2 -> reminders begin the next business day. Second variant: B's edit held mid-transaction while A confirms (row lock), proving the check and the confirm are atomic |
| T-19 | No PHI in notification rows and audit details (patient name never stored) | scan |
| Client | vitest: paused message, words of the settings result, Confirmed / No longer due badges, sort; one real-backend walkthrough: paused -> confirm -> next day reminder in banner -> confirm appointment -> badge | pass |

Negative controls (after green): remove the calendar-confirmed check (T-1 must fail); remove the version comparison (T-20 must fail); evaluate Open before NoLongerDue (T-13b must fail); store only the end date of the range (T-21 must fail); remove the unique-violation handling (T-5 must fail); drop the FlowState filter (T-14); drop the read-time state (T-13). Expected durations: focused backend group about 6-8 minutes (within the 10-minute standing approval); walkthrough about 3 minutes.

## 11. Out of scope

Email/SMS to patients; per-provider calendars; changing booking to respect closures; closing times; ALV-N032 (late / no-show); full regression (DEFERRED_TO_ALV-N028 as before).

## 12. Decisions for the reviewer

| Id | Question | Proposal |
|---|---|---|
| D-1 | Missed opening time | Late same-day send yes; no backfill of earlier days (5.1). |
| D-2 | How the display knows the appointment | New nullable `RelatedAppointmentId` column (queryable, FK-safe) instead of parsing the source key. |
| D-3 | Overlap | Unique index is the guarantee; app lock only to skip quietly (5.2). |
| D-4 | Appointments on closed days | Covered by the window rule in section 4, never skipped. |
| D-5 | Reminders start after confirmation | Next business day's opening, not the same day. |
| D-6 | Recipients | Role FrontDesk (not a permission), enabled accounts only. |
| D-7 | "User's chosen pop-up style" (item 65c) | **Decided by the owner 2026-12-11 (option 1):** the existing banner for everyone; no per-user style; banner behaviour may change in a later separate pass. |
| D-8 | Summary range storage (R01 item 1) | Two nullable date columns on Notifications, not recomputed later. |
| D-9 | Calendar version (R01 item 3) | Integer version on PracticeSettings, compared under the row lock; 409 on mismatch. |

## 13. Files expected to change (estimate)

Server: `Architecture/Configuration/` (settings, calendar entities and service, ~3 new files), new `Architecture/ConfirmationReminders/` (service, hosted service, business calendar, ~4 files), `NotificationEntities.cs`, `NotificationModel.cs`, `NotificationService.cs` (summary/list state), one migration, Program registration. Client: practice settings screen sections, notification list badges and sort. Tests: as section 10. All files <= 600 lines.

## 14. Process

Independent brief review -> owner Go -> slices S1 schema and calendar, S2 job, S3 display, S4 client and walkthrough, S5 negative controls and handoff. Push on hold throughout.
