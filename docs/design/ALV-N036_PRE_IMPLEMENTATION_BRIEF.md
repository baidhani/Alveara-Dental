# ALV-N036 Pre-Implementation Brief: Replace Appointment (OD-33)

- **Story:** `ALV-N036` (execution plan item 65b), New Production, no parent course story. **Date:** 2026-12-11. **Session:** CC-20261123-q4vn. **Status:** rev3, submitted for independent review (`.alveara/reviews/ALV-N036-BRIEF/REVIEW-REQUEST-R03.md`). Rev1 (`9279fad`, `7e50ca78...0371e7`) received R01 CHANGES_REQUIRED; rev2 (`91eade6`, `acda628e...243ad3`) received **R02 CHANGES_REQUIRED** (`.alveara/reviews/ALV-N036-BRIEF/R02.md`: two race/retry corrections; reviewer recommends approving Q-7 and E-1). Earlier revisions and requests are kept unchanged in git.
- **Drafted from:** `main` = `origin/main` = `71107bd` (the published, cleaned history).
- **Authority:** OD-33 (`docs/design/ALV-N021_OWNER_DECISION_RECORD.md`; addendum 2026-12-10 names it ALV-N036); `docs/design/ALV-N021_PLAN_CHANGE_PROPOSAL.md` item 65b (the detailed specification); `docs/design/PRE_ALV-N028_COMBINED_BRIEF.md` section 5 (design and acceptance) and section 9 (D-4, D-5); owner Go of 2026-12-11 (this brief: Scheduled and Confirmed, `ReassignAppointmentProvider`, required reason, reuse of the original slot and room with every other conflict still checked, one atomic commit, consistent result on refusal or retry).
- **No implementation code before this brief is approved and the two owner decisions (section 9: Q-7, and the file-size exception E-1 in section 14) are answered.**

### Changes from revision 2 (review R02)

| R02 point | Rev3 |
|---|---|
| 1. Replay must survive changes to defaults (fingerprint was taken after defaults were resolved) | Section 3.1: the fingerprint covers the **submitted** fields, with an explicit `omitted` marker for each optional field; defaults are resolved once, on the first save, and stored on the replacement; a replay never resolves defaults again. Test: omit the duration, change the type's default length, retry -> 200 (section 11) |
| 2. Plan locks alone do not make a waiting plan edit stale; manual link racing the replacement | Section 5.4: the replacement **advances each affected plan's row version** (`Touch` in the same save), so a waiting edit fails its own row-version check and re-reads; **manual linking** (`TreatmentPlanService.LinkAppointmentAsync`) takes the patient's scheduling lock and re-reads the appointment under it (shared-component change); race tests incl. a manual link to the original during the replacement (section 11) |
| Q-7 and E-1 | Reviewer R02 recommends approving both; **owner approval still required** before implementation (sections 9 and 14) |

### Changes from revision 1 (review R01)

| R01 point | Rev2 |
|---|---|
| 1. Replay bound to the normalized request incl. reason and notes; replay rechecked under the locks before refusing a stale or already-replaced original | Request fingerprint stored on the replacement (section 2, 3.1); replay checked before the locks **and again first thing under them** (section 4 steps 1 and 8); new tests (section 11) for concurrent identical requests, reuse with a changed reason or notes, retry after the replacement was edited |
| 2. Availability rechecked under the locks; plan eligibility and links protected through commit; race tests proving a refusal leaves the original and its links intact | Section 4 step 9 (availability under the locks), section 5.4 rewritten (plan rows held with `UPDLOCK, HOLDLOCK`, eligibility re-read under them, link sequence uniqueness), race tests in section 11 |
| 3. Q-7 wording conflict on past start times | Resolved in sections 3, 4 and 9: the **replacement** must start in the future; whether a still-eligible original whose start has passed may be replaced is **flagged for the owner** (reviewer recommends allowing it) |
| 4. 600-line rule | Section 14: narrow extraction of the two mappings into `Data/AppointmentModel.cs` as its own step with a model-unchanged proof; result about 722 lines; reaching 600 would need moving unrelated mappings, so a **one-time ALV-N036 exception (E-1) is brought to the owner** |
| Q-1 to Q-6 | Unchanged |

---

## 0. Rulings carried in (not reopened)

| Ruling | Source |
|---|---|
| Replace = cancel the original with category **Replaced** and create a linked new appointment for the same patient, in **one transaction**; the new one may change type, length and/or provider and defaults to the original slot and room | OD-33; 65b; combined brief 5 |
| Permission: the existing **`ReassignAppointmentProvider`** (no new permission) | D-4 |
| Replaceable: **Scheduled and Confirmed only**; a refused replacement leaves the original intact (tested) | D-5 |
| A **reason is required** | 65b; combined brief 5 acceptance 2 |
| The new appointment passes the **shared scheduling guards** (provider working, not blocked, not double-booked, room free, patient not double-booked) | 65b |
| A retry with the same request cannot create two replacements | 65b; combined brief 5 acceptance 4 |
| Reports count a replacement neither as a patient cancellation nor as a no-show | 65b; combined brief 5 acceptance 5 |
| Route: focused proof; `fullRegression: DEFERRED_TO_ALV-N028`; `releaseCertified: false`; broad-regression rows added to the ledger at closure | combined brief 1.2 (owner amendment 2026-12-10) |
| Test-run limit: focused groups up to 10 minutes without asking | owner order 2026-12-10 |

## 1. What exists (code survey at `71107bd`)

| Area | Today | Reused how |
|---|---|---|
| `Appointment` (`Architecture/Scheduling/Appointment.cs`) | `Status` Scheduled / Cancelled / NoShow (only Scheduled holds time); `FlowState` (visit state, `VisitStates`: Scheduled, **Confirmed**, CheckedIn, ...); `ScheduleKey` = unique Idempotency-Key of the creating request; `CancelCategory` + `CancelReason`; `RowVersion` | New column for the link (section 2); "Confirmed" is a **visit state**, not a status |
| Booking (`AppointmentScheduler.ScheduleAsync`) | Idempotency-Key 8-100 chars, early replay by `ScheduleKey`, start in the future, active patient/type/operatory, provider availability (`SchedulingConfiguration.CheckProviderAvailabilityAsync`: inactive, outside hours, blocked time, DST), then one transaction: `SchedulingGuards.AcquireLocksAsync` (sorted app locks on provider, operatory, patient) + `ThrowIfConflictAsync` + insert + event + audit; unique-key race resolved to the winner | Same checks, same guard functions, same replay pattern |
| Conflicts (`SchedulingGuards.ThrowIfConflictAsync`) | Provider, then operatory, then patient, over Scheduled appointments only; takes `excludeAppointmentId` (used by reschedule so an appointment never conflicts with itself) | **The mechanism for reusing the original slot and room** (section 4) |
| Cancel (`AppointmentManager.CancelAsync`) | Category from `AppointmentCancelCategories.All` (patient, office, provider, weather, other) required, note optional (400 chars), row version, refuses arrived visits (`VisitStates.HasArrived`), sets `FlowState` back to Scheduled, event + audit in one save | The original's cancellation is written the same way, with the system category `replaced` |
| Permission | `ReassignAppointmentProvider` (ALV-N021 A2, OD-13), default for **Office Manager** (Admin holds every permission); grantable through the permission policy. Checked today by `VisitMovePolicy` for provider reassignment; a refusal there is a 403 `SchedulingException` that is **not** audited (`SchedulingRecorder.IsSchedulingDecision` covers only conflicts and unavailability) | D-4; the refusal audit is new (section 3) |
| Plan-item links (`TreatmentPlanItemAppointmentLink`, ALV-N023) | Append-only Linked/Unlinked rows; a link is **live** only while its appointment is Scheduled | Section 5.4 (carry live links to the replacement) |
| History (`AppointmentEvent`) | Append-only; `Reason`, `Category`, previous and new place (M4 columns) | New event types `Replaced` / `Replaces` |
| Reports | Cancellation report and drill (by category, short notice), schedule report, metrics (no-show rate), patient-flow, provider-activity report and drill all count `Status = Cancelled` | Section 6 |
| Calendar (`AppointmentPanel.tsx`, 428 lines; `GET /api/appointments/{id}/actions`) | Drawer with the actions the server says are allowed | New "Replace appointment" action and the link display |
| `AlveraDbContext.cs` | 787 lines, over the 600-line ceiling; the Appointment/AppointmentEvent configuration is inline (lines 455-520) | Section 14 |
| Plan edits (`TreatmentPlanService.Items/States`) | Every item add, withdrawal and state change updates the plan row (`Touch`, row version) | Section 5.4 holds the plan rows to protect eligibility |
| Blocked time (`BlockedTimeGuard`) | Takes the provider's scheduling lock | Availability recheck under the locks (step 9) sees every committed block |

## 2. Data model (one migration, additive)

- `Appointments.ReplacesAppointmentId` (`uniqueidentifier NULL`, FK to `Appointments.Id`, no cascade). Set only on a replacement, never changed afterwards.
- **Unique filtered index** `UX_Appointments_ReplacesAppointmentId` (`WHERE ReplacesAppointmentId IS NOT NULL`): an original can be replaced **at most once**, enforced by the database whatever the code does.
- `CK_Appointments_CancelCategory` widened to accept `replaced` (still only when `Status = 'Cancelled'`).
- New check `CK_Appointments_ReplacesNotSelf`: `ReplacesAppointmentId IS NULL OR ReplacesAppointmentId <> Id`.
- `Appointments.ReplaceRequestSha256` (`char(64) NULL`): the fingerprint of the normalized replace request (section 3.1), written with the replacement and never changed. Check `CK_Appointments_ReplaceRequest`: it is set exactly when `ReplacesAppointmentId` is set. It binds the Idempotency-Key to the request that used it, independently of later edits to either appointment.
- The "Replaced by" direction is not stored: it is the appointment whose `ReplacesAppointmentId` is the original (one indexed lookup).
- **Down path:** refused once a replacement exists (pattern of ALV-N023's 51293), so rolling back never loses a link; allowed on a database with none.
- Code: `AppointmentCancelCategories.Replaced = "replaced"` is a **system category**: it is **not** in `All` (the list a person may choose when cancelling, so `POST /cancel` keeps refusing it) and is added to a new `Stored` list used by the check constraint and the reports.

## 3. The request

`POST /api/appointments/{id}/replace`, header `Idempotency-Key` (8-100 chars, same rule as booking), `[RequirePermission(Permission.ViewSchedule)]` at the route. **The permission `ReassignAppointmentProvider` is checked in the service** (through `VisitMovePolicy`'s permission lookup), because a route-attribute refusal is not audited anywhere today (survey: `RequirePermission` writes no audit row, and `SchedulingRecorder` audits only conflict and availability refusals). A caller without it gets 403 `replace_not_permitted` and **one audit row `AppointmentReplaceRefused`** (actor, original id, code; nothing else written). The available-actions list uses the same check, so it never offers an action the route refuses.

```json
{ "rowVersion": "...", "appointmentTypeId": "...", "durationMinutes": 45, "providerId": "...",
  "operatoryId": null, "startLocal": null, "reason": "Exam became a crown prep", "notes": null }
```

| Field | Rule |
|---|---|
| `rowVersion` | Required; the original's version as read (shared 409 concurrency conflict if stale) |
| `appointmentTypeId` | Required (may equal the original's) |
| `durationMinutes` | Optional; default the **new type's** default length; validated as in booking |
| `providerId` | Required (may equal the original's) |
| `operatoryId`, `startLocal` | Optional; **default the original's room and start**. The replacement's start must be in the future: if the original's start has passed (only possible if the owner allows it, Q-7), `startLocal` is required |
| `reason` | Required, trimmed, 1-400 characters (fits `CancelReason`); stored on both history events and as the original's `CancelReason` |
| `notes` | Optional; default: the original's working note is copied |
| Plan-item links | Not in the request: the original's live links move to the replacement (5.4) |

At least one of type, length or provider must differ from the original (otherwise 400 `replacement_unchanged`, "Nothing would change. Use Reschedule to move an appointment."). A different slot or room alongside such a change is allowed (rev1 recommendation, section 9 Q-5).

### 3.1 Normalized request and fingerprint (submitted fields, not resolved defaults)
The fingerprint covers what the caller **sent**, so a later change to any default (a type's default length, the original's room or start, its note) can never turn an identical retry into a refusal:

| Part | Normalized form |
|---|---|
| original id (route), appointment type id, provider id | lower-case GUID |
| `durationMinutes`, `operatoryId` | the value, or `omitted` when absent or null |
| `startLocal` | the practice-local date-time as submitted, normalized to `yyyy-MM-ddTHH:mm` (no UTC conversion, so a time-zone setting change cannot alter it), or `omitted` |
| `reason` | trimmed, CRLF -> LF |
| `notes` | `omitted` (absent or null: the original's note is copied) or `text:<trimmed, CRLF -> LF>` (blank text = no note) |

The parts are joined in that fixed order with a separator that cannot occur in them (unit-tested) and hashed with SHA-256 into `ReplaceRequestSha256`. **Defaults are resolved once, on the first save,** from the original and the type as they are then, and the result (duration, room, start, note) is stored on the replacement itself. A replay compares only the fingerprint and returns what was stored; it never resolves defaults again. The reason and notes text are hashed, never logged.

A replay returns the **current** views of both appointments with `created: false`, even if the replacement was edited (rescheduled, note changed, confirmed) after it was created; it never re-applies anything.

**Response 201** (or **200** on a replay): `{ "original": AppointmentView, "replacement": AppointmentView, "created": true|false }`. Both views carry the link (`replacedByAppointmentId` / `replacesAppointmentId`).

## 4. Checks, in order, and how the original slot and room are reused

Before the transaction (cheap; nothing written):
0. **Permission** (section 3): refused -> audited 403, nothing else written. Checked on every request, replays included.
1. Idempotency-Key present (400 `idempotency_key_required`); reason present and at most 400 characters (400 `reason_required` / `reason_too_long`); the submitted fields normalized and fingerprinted (3.1). Defaults (duration from the type; room, start and note from the original) are resolved for validation from untracked reads, and again from the tracked original under the locks (step 9) for the values that are written.
2. **Early replay:** an appointment with this `ScheduleKey` exists -> if its `ReplacesAppointmentId` is this original and its `ReplaceRequestSha256` equals the fingerprint, return the replay (200); otherwise 409 `idempotency_key_reused` (also when the key was used by a plain booking). Nothing written.
3. Original exists (404); type, provider and room exist and are active, patient active; duration valid; the **replacement's start is a real practice-local time in the future** (400 `start_in_past`); not unchanged (section 3). These depend only on the request and reference data.
4. Provider availability for the new provider and period (fast refusal; repeated under the locks in step 9).

In **one** `ReadCommitted` transaction:
5. **Scheduling locks:** the union of {original provider, original operatory, new provider, new operatory, patient}, sorted, one acquisition each (`SchedulingGuards.AcquireLocksAsync` extended to take a set). Sorting keeps the no-deadlock guarantee with booking, reschedule, blocked time and check-in, which take subsets of the same names.
6. **Plan rows:** the plans of the original's live plan-item links, read `WITH (UPDLOCK, HOLDLOCK)` in plan-id order (section 5.4).
7. Re-read the original (tracked) under the locks.
8. **Replay again, first:** an appointment with this `ScheduleKey` now exists (an identical request committed while this one waited) -> same rule as step 2: replay (200) or 409 `idempotency_key_reused`. This comes **before** any stale or already-replaced refusal, so two identical concurrent requests both succeed with one replacement.
9. Then, in this order: row version current (409 concurrency); **replaceable**: `Status = Scheduled` and visit state Scheduled or Confirmed (409 `appointment_not_replaceable`, which covers already replaced, cancelled, no-show and arrived); the original's start rule (Q-7, owner decision); the lock set still covers the original's provider and room (a reschedule that committed meanwhile changes the row version, so this is already refused above); **provider availability rechecked** (inactive, outside hours, blocked time, DST) - blocked time is written under the same provider lock, so no block can appear between this check and commit; plan-item eligibility re-read (5.4).
10. **Conflicts:** `ThrowIfConflictAsync(newProvider, newOperatory, patient, newStart, newEnd, excludeAppointmentId: original.Id)`. Excluding **only the original** lets the replacement take the original's own slot and room (and the patient overlap with themselves), while **every other** Scheduled appointment still refuses it (`provider_double_booked`, `operatory_conflict`, `patient_double_booked`). This is the reschedule rule.
11. Write in **one save**: the original cancelled (`Status = Cancelled`, `CancelCategory = replaced`, `CancelReason = reason`, `StatusChangedAtUtc/ByUserId`, `FlowState = Scheduled`); the replacement (`Status = Scheduled`, `FlowState = Scheduled`, `ScheduleKey`, `ReplacesAppointmentId`, `ReplaceRequestSha256`, notes); history `Replaced` (original) and `Replaces` (replacement) with reason and the M4 previous/new place columns; plan-item links and a `Touch` of each affected plan (5.4); audit `AppointmentReplaced` and `AppointmentScheduled` (PHI-free, Q-3).
12. Commit. On a unique-index violation (`ScheduleKey`, `ReplacesAppointmentId`, link `(ItemId, Sequence)`): roll back, clear the tracker, and resolve - replay if a replacement with this key and fingerprint now exists, else 409 `idempotency_key_reused`, `appointment_not_replaceable` or `plan_item_conflict`. Nothing partial is ever committed.

**Known limit shared with booking and reschedule:** weekly working hours are edited without the provider lock (they use their own revision check), so an hours edit committing between step 9 and commit is not seen. Unchanged from booking today; recorded, not widened here.

## 5. Atomicity, refusal and retry: the consistent results

| Situation | Result |
|---|---|
| Any refusal in steps 0-10 (permission, validation, state, start, availability, any guard, plan eligibility) | Nothing written: the original is exactly as before (status, visit state, category, row version, notes) and so are its plan-item links; no replacement exists. Availability and guard refusals are audited and measured through `SchedulingRecorder.RecordRejectionAsync`; the permission refusal has its own audit row |
| Failure during the save (database error, audit write failure) | Rolled back: same as a refusal. Logged with its error class |
| Same key, same normalized request, after success (lost response) | 200, current views, `created: false`, nothing written |
| Same key, same request, **after the replacement was edited** (rescheduled, note changed, confirmed) | Still the replay (200) with the current views; the edit is not undone and nothing is written |
| Same key, different reason, notes or any other field | 409 `idempotency_key_reused`; nothing written |
| Two **identical** requests (same key) at once | One commits; the other waits on the locks, finds the replacement at step 8 and returns the replay (200). Never 409, never two |
| Two requests with **different** keys for one original at once | One commits; the other is refused at step 9 (row version / already replaced), and the unique `ReplacesAppointmentId` index refuses it even if the re-read were skipped |
| Replace racing a check-in, cancel, reschedule or another visit move of the original | First commit wins; the other sees the changed row version or state; never both |
| Replace racing a booking into the target slot, or a blocked time for the new provider | Serialized by the shared locks; the second is refused (guard code or `provider_unavailable`) |
| Replace racing a plan edit (withdrawal, completion, plan status change) | Edit first: the replacement re-reads under the plan-row lock and is refused 409 `plan_item_conflict` with nothing written. Replacement first: the edit waits on the plan row, then fails its row-version check (the replacement touched the plan) and must re-read |
| Replace racing a manual **link to the original** | Link first: the replacement carries it. Replacement first: the link waits on the patient lock, re-reads the original as Cancelled, 409 `appointment_not_active`. Never a live link to a cancelled original |
| Replace racing a manual unlink of a carried item | Unique `(ItemId, Sequence)`: one save fails and rolls back; if it is the replacement, 409 `plan_item_conflict`, original and links intact |
| Same identical request retried after a **default changed** (type's default length, original's note) | Replay (200): the fingerprint covers the submitted fields with `omitted` markers, not the resolved defaults |

### 5.4 Treatment-plan links, protected through commit
- **What is carried:** each plan item whose current link is a Linked row to the original gets a new **Linked** row to the replacement (next sequence per item), with plan event `AppointmentLinked` and a PHI-free audit row, as `BookingTreatmentLinks.StageAsync` writes. The original's rows are never changed (append-only); the original becomes Cancelled, so its link stops being live; each item ends with exactly one live link.
- **Eligibility** (item not withdrawn, accepted, not completed, plan Proposed, current link still to the original): read before the transaction for a fast refusal, and **re-read under the locks** (step 9) after the plan rows are held.
- **Held through commit, and made stale for anyone who read before:** step 6 reads each affected `TreatmentPlans` row `WITH (UPDLOCK, HOLDLOCK)`, and step 11 **touches** each of those plans in the same save (`UpdatedAtUtc`/`UpdatedByUserId` set, the existing `Touch` rule, which advances the SQL Server `rowversion`). Every plan edit that can change eligibility (item add and withdrawal, acceptance and completion states, plan status changes) saves the plan row with the row version its caller read. Such an edit that read before the replacement therefore waits on the row lock and, after the replacement commits, **fails its own row-version check** (409 concurrency) and must re-read - it now sees the new links. One that reads after the commit sees them directly. The plan's "last changed" then names the person who replaced the appointment, which is true: its links changed. The implementation verifies, with one test per edit path, that each path really saves the plan row with the caller's version; any path that does not is a finding to fix in this story before relying on this rule.
- **Manual link and unlink (shared-component change, `TreatmentPlanService.Links.cs`, ALV-N023):** today `LinkAppointmentAsync` checks the target appointment's status from an untracked read, takes no lock and checks no plan version, so a manual link to the **original** could read it as Scheduled, wait, and commit a Linked row to an appointment that the replacement has just cancelled (the item would silently lose its booking). Rev3 changes `LinkAppointmentAsync` to open a transaction, take the **patient's scheduling lock** (`appointment:patient:<id>`, the name booking, reschedule and replacement already take), and **re-read the appointment under it** before writing. A manual link racing the replacement is then either first (committed; the replacement then reads it under its own locks and carries it) or second (waits, re-reads, sees Cancelled, 409 `appointment_not_active` - the existing refusal). `UnlinkAppointmentAsync` keeps relying on the unique `(ItemId, Sequence)` index: if it races the carry, one save fails and that transaction rolls back (for the replacement: 409 `plan_item_conflict`, original and links intact).
- **Lock order:** scheduling app locks (sorted), then plan rows by id. The changed manual link takes one scheduling lock and no plan row lock, and plan edits take no scheduling lock, so no cycle is introduced.
- If any carried item is no longer eligible, the **whole replacement is refused** (Q-2); the front desk can unlink it and retry.

## 6. Reports

A replaced original is not a visit that was lost: the patient still has the replacement. Rule: **rows with `CancelCategory = replaced` are excluded from every report's appointment, cancelled and no-show counts and rates**, and the replacement is counted as the normal appointment it is.

| Report | Change |
|---|---|
| Cancellation report | Excluded from Booked, Cancelled, rates, lead-time buckets and categories; one separate line "Replaced (not counted as cancellations): N" so the excluded rows stay visible; reconciliation totals unchanged in meaning |
| Cancellation drill | `replaced` is not a filter category; replaced rows never appear under Cancelled; a separate drill value `Replaced` lists them |
| Schedule report, metrics (no-show and cancellation rates), patient-flow report, provider-activity report and drill | Excluded from their appointment, cancelled and no-show counts |

Each listed service gets a focused test with a replaced original and its replacement in range (expected counts written in the test).

## 7. Client

- **Calendar drawer (`AppointmentPanel`):** a "Replace appointment" action, shown when `GET /actions` says `replace` is allowed (permission + replaceable state). It opens a dialog (shared `ModalDialog`, A4 form rules): type, length (defaults to the type's length), provider, room and date/time **prefilled with the original's** (date and time left empty and required when the original's start has passed, Q-7), reason (required), confirmation line naming what changes. Errors in plain words inside the dialog; the original stays unchanged on any refusal ("Nothing was changed.").
- **Link display:** the original shows "Replaced by <type> on <date time> with <provider>" (link opens the replacement); the replacement shows "Replaces <type> on <date time>" (link opens the original). Both history lists show the `Replaced` / `Replaces` entries with actor and reason.
- **Calendar tile:** a replaced original keeps the cancelled styling with the label "Replaced" (not "Cancelled").
- **Size (client):** `AppointmentPanel.tsx` is 428 lines; the dialog is a new component (`ReplaceAppointmentDialog.tsx`) and the link display a small one, so the panel grows by a few lines only. Server: new `AppointmentReplacementService.cs` (not added to the 233-line `AppointmentManager`); the controller action is a few lines (185 -> about 200).

## 8. Interaction with the next stories

- **ALV-N031 (reminders):** a replaced original is Cancelled, so it gets no reminder; the replacement is Scheduled and unconfirmed (Q-1), so it is reminded like any new booking.
- **ALV-N032 (late, no-show):** never marks a replaced original (not Scheduled).

## 9. Points for the reviewer (rev1 recommendation first)

| # | Question | Recommendation | Why |
|---|---|---|---|
| Q-1 | Does a **Confirmed** original's confirmation carry to the replacement? | **No:** the replacement starts unconfirmed (visit state Scheduled); the original's history keeps its Confirmed event | The patient confirmed a different appointment (type, length or provider changed); the 65b text allows carrying a visit state only if the reviewer approves |
| Q-2 | Carry the original's live treatment-plan links to the replacement? | **Yes,** in the same save (5.4) | Otherwise the procedures silently become "unscheduled" and re-appear in the recall/unscheduled lists |
| Q-3 | Combined brief acceptance 3 says the audit records the **reason**. Existing convention (ALV-N021 A2) keeps staff-typed reasons out of the audit log | Audit records actor, both ids, the link and that a reason was given; the **reason text lives in both history events** and `CancelReason` | Keeps the audit PHI-free by the same rule as every other reason; acceptance 3 is reworded accordingly (section 10) |
| Q-4 | Reports (section 6) | Exclude replaced originals from counts; show a separate "Replaced" line in the cancellation report | Counting them as booked would double-count the visit |
| Q-5 | May the replacement also change the **slot or room**? | **Yes,** defaults are the original's; at least one of type, length or provider must change | "Defaulting to the original slot and room" implies they may be changed; a pure move stays a Reschedule |
| Q-6 | Original "kept despite block": carried? | **No:** the replacement must pass the full availability rule | A replacement is a new booking; keeping a block is a separate, reasoned decision |
| Q-7 | **OWNER DECISION before implementation** (reviewer R02 recommends approving). May a still-eligible original (Status Scheduled, visit state Scheduled or Confirmed, not arrived) whose start time **has passed** be replaced into a **future** slot? | **Reviewer recommends: allow it.** Rev1 refused it; that is withdrawn. Either way the replacement itself must start in the future, and the dialog then requires a new date and time instead of prefilling a past one | Allowing it keeps a late-running day fixable (for example a patient who called to change the visit type before arriving). ALV-N032's automatic no-show will later act only on Scheduled originals, so a replaced original is never marked |

Q-1 to Q-6 stand as proposed in rev1 (reviewer R01: no change).

## 10. Acceptance (ALV-N036; combined brief section 5, made testable)

1. A replacement creates the new appointment and cancels the original as "Replaced" (`CancelCategory = replaced`) in **one transaction**, with the original's live plan-item links moved (Q-2). If any check refuses - provider inactive, outside hours or blocked; provider, room or patient double-booked by **another** appointment; invalid type, duration or time; start in the past; stale row version - **the original is unchanged** (status, visit state, category, row version, links) and no replacement exists.
2. The replacement may reuse the original's own slot and room (the original never conflicts with its replacement), while every other conflict is still refused.
3. A reason is required (missing or over 400 characters refused, nothing written); `ReassignAppointmentProvider` is enforced in the service (a caller without it gets 403 `replace_not_permitted` and exactly one `AppointmentReplaceRefused` audit row; nothing else written); the manual cancel endpoint still refuses the `replaced` category.
4. Both appointments show the link in the calendar drawer and in their history (actor and reason); the audit records the actor, both appointment ids and the link (reason text per Q-3).
5. Retrying with the same Idempotency-Key and the same normalized request (3.1) returns the current views of the two appointments and writes nothing - also after the replacement was edited; the same key with a changed reason, notes or any other field is refused 409; two identical concurrent requests both return the one replacement; the same key with a different body is refused; two concurrent requests with different keys for one original create exactly one replacement (the other is refused, the database's unique index holds).
6. Only Scheduled appointments in visit state Scheduled or Confirmed can be replaced; Cancelled, NoShow, already-replaced and checked-in (or later) appointments are refused with a message; the replacement starts in visit state Scheduled (Q-1).
7. The cancellation report and drill, schedule report, metrics, patient-flow and provider-activity reports do not count a replaced original as a cancellation, a no-show or a booked appointment; the cancellation report shows the replaced count separately.
8. Availability, plan-item eligibility and links are protected through commit: a block, booking, plan edit or link change racing the replacement either wins (and the replacement is refused with the original and its links intact) or waits; never a partial result.
9. The replacement's start must be in the future; an eligible original whose own start has passed is handled as the owner decides on Q-7.
10. The migration adds the link and fingerprint columns, the unique index and the widened checks without changing any existing row; its down path is refused once a replacement exists.

## 11. Focused proof (each group 10 minutes or less)

- **Server (xUnit, real SQL Server):** `AppointmentReplacementServiceTests` - happy path (same slot and room reused; changed slot); each refusal path with the original **and its plan-item links** unchanged (one test per guard code, availability reason, state, stale row version, unchanged request, replacement start in the past, plan-item conflict); save-failure rollback (test hook, the ALV-N035 pattern); `ReplaceRequestFingerprintTests` (normalization, separator, copy vs text notes).
- **Replay tests:** same key and request after success (200, nothing written); **default changed:** first request omits `durationMinutes`, the appointment type's default length is then changed, the identical request is retried -> 200 with the stored duration, nothing written (likewise the original's note changed after a `notes`-omitted request); same key with a changed **reason**, changed **notes** (and notes `copy` vs explicit text) -> 409, nothing written; same key after the replacement was **rescheduled** and after its **note was edited** -> 200 with the current views, edit kept; key first used by a plain booking -> 409; **two identical concurrent requests** -> both 200, one replacement, one set of history and audit rows.
- **Race tests** (two real connections, ordering forced with the existing test hooks or an app lock held by the test; each asserts the loser's outcome and that the original's status, visit state, row version and plan-item links are unchanged when the replacement loses): replacement vs blocked time for the new provider (block first -> `provider_unavailable`); vs a booking into the target slot; vs a check-in, a cancel and a reschedule of the original; vs a second replacement with a different key; vs a plan-item withdrawal and a plan status change (plan edit first -> `plan_item_conflict`; replacement first -> the plan edit waits, then its stale row version is refused); vs a manual unlink of a carried item (unique sequence -> `plan_item_conflict`); **vs a manual link to the original** in both orders (link first -> carried to the replacement; replacement first -> the link is refused `appointment_not_active`, no live link to the cancelled original); **plan edit waiting on the replacement** -> refused by its row-version check after the replacement commits; one test per eligibility-changing plan edit path proving it saves the plan row with the caller's version.
- **API and migration:** `AppointmentReplacementApiTests` - permission denial audited (one row), 201/200 shapes, `/cancel` refuses `replaced`, `/actions`; `AppointmentReplacementMigrationTests` - existing rows unchanged, unique index, checks (incl. fingerprint set exactly with the link), down refused with a replacement; report tests for each service in section 6; `RealMigrationInventoryTests` count updated.
- **Model-unchanged proof for the extraction** (section 14), before any schema change.
- **Negative controls:** without `excludeAppointmentId` the same-slot test fails; without the step-8 replay the identical-concurrency test returns a 409 for the second request; without the plan-row lock the withdrawal race can commit a link to a withdrawn item; without the plan `Touch` a waiting withdrawal commits against the stale view; without the manual-link lock a link to the cancelled original commits - each recorded.
- **Client (vitest):** dialog (prefill, reason required, errors inside, nothing changed message), link display both ways, action shown only when allowed; form-presentation guard.
- **Real backend:** new `e2e/replace-appointment-real-backend.spec.ts` with its own config, listed in `REAL_BACKEND_SPECS`: Office Manager replaces a Confirmed exam with a longer crown prep for another provider in the same slot and room; link and history on both; a refused replacement (room taken by another booking) leaves the original intact; Front Desk without the permission sees no action and gets 403; cancellation report shows the replaced line. Screenshots checked; no password panel is ever captured.
- **Mocked discovery:** `playwright test --list` shows the new spec absent from mocked desktop and tablet and present in its config.
- **Ledger rows** (added at closure, owed to ALV-N028): full backend suite incl. the new classes and reports; migration upgrade/down on a populated copy; full client run, build, lint and mocked Playwright; the accumulated real-backend chain including the new spec.

## 12. Failure behaviour

- External calls: none (database only). Database calls use the existing command timeout; app locks wait at most 10 seconds, then 503 `schedule_busy` with nothing written; the client shows "The schedule is busy. Nothing was changed; try again."
- Retries: none inside the server; the client may retry with the **same** Idempotency-Key (safe by section 5).
- Every caught exception is logged with its error class; no empty catch.

## 13. Out of scope

Replacing an appointment after check-in (refused, Q-1, D-5); changing the patient; replacing several appointments at once; a new permission; reminders (ALV-N031) and late/no-show handling (ALV-N032); the already-published ALV-N030 screenshots (separate owner decision).

## 14. File size: `AlveraDbContext.cs` (600-line rule)

**Assessment.** The appointment and appointment-event mappings are one contiguous block, lines 455-520 at `71107bd` (66 lines: the comment, `Entity<Appointment>` and `Entity<AppointmentEvent>`). They reference only `Appointment`, `AppointmentEvent`, `Patient`, `ProviderProfile`, `Operatory`, `AppointmentType`, `AppointmentStatuses`, `PatientFlowStates`, `AppointmentCancelCategories`, `MoveDestination` and `PrescriptionModel.In` - all reachable from a new `internal static class AppointmentModel` in `Alveara.Api.Data`, the pattern of `StaffProfileModel` (ALV-N035). The extraction is straightforward.

**Proposed split (step S0, its own commit, before any replacement code):** move lines 455-520 verbatim into `Data/AppointmentModel.cs` (`Configure(ModelBuilder)`), replaced by one line `AppointmentModel.Configure(modelBuilder);   // ALV-N036: moved to Data/AppointmentModel.cs` at the same position (configuration order kept). No other line changes.

**Proof that the extraction alone leaves the EF model unchanged** (recorded in the evidence, run before and after S0 on the same tree otherwise):
1. `dotnet ef migrations has-pending-model-changes` -> "No changes" both before and after.
2. `dotnet ef dbcontext script` (full create script) before and after -> byte-identical (`diff` empty; SHA-256 of both recorded).
3. `context.Model.ToDebugString(MetadataDebugStringOptions.LongDefault)` written by a throwaway test-run before and after -> identical.
4. `Migrations/AlveraDbContextModelSnapshot.cs` untouched by S0 (git shows no change).
5. The existing appointment tests (scheduler, manager, flow, migration inventory) pass unchanged.
Only after S0 is proven do the replacement's schema changes go into `AppointmentModel.cs` (none into `AlveraDbContext.cs`).

**Resulting size:** 787 - 66 + 1 = **about 722 lines**. Reaching 600 would need moving about 122 more lines of unrelated mappings (for example the forms or encounter blocks), which is outside this story and is not proposed (crossing 800 is no reason for a broader refactor).

**E-1 - one-time ALV-N036 exception (OWNER DECISION before implementation; reviewer R02 recommends approving).** `AlveraDbContext.cs` stays above 600 lines after ALV-N036: it goes **from 787 to about 722**, with exactly **one added line** (the `AppointmentModel.Configure(modelBuilder);` call) and the 66 moved lines removed; **no other addition** to the file in ALV-N036. All new mapping (link column, fingerprint column, unique index, the widened and new checks) is written in `AppointmentModel.cs` (expected about 80 lines). Recommendation: approve. The exact final count is recorded in the handoff, and every new mapping stays in `AppointmentModel.cs`.
