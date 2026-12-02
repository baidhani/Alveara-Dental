# ALV-N027 slice 5, Part D1: completion reads its due notices, the recall reason is the opt-out's, closed system tasks - evidence

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-02
- **Items:** N27-S5-12 (Q-5bo, owner ruling N27-4), N27-S5-10 (F-135), N27-S5-09 (F-132), plus the successful-completion bell signal
- **Base:** d3d435e (Addendum 04 revision 3, documents only, awaiting R03) on 5c7877f
- **Split:** by owner direction (2026-12-02), Part D is split. D1 (this) has no schema change. D2 (F-136: the recall timeline, the value-free changed-field audit text, the index migration) waits for Addendum 04 revision 3 and its review R03. Its walkthrough checks are kept out of this commit.
- **Owner D1 clarifications (2026-12-02):** all applied; see §3.

## 1. Changes

**S5-12, completion reads the task's own due notices** (`FollowUpCompletionNotices.cs`, new):
- **Keys:**
  - The distinct keys `ReminderSourceKey(task, due time)` are generated only from this task's **in-app** delivery rows.
  - The update touches only notices where `Kind == "followup.due"`, `SourceKey` **exactly equals** one of those keys (an `IN` list), and `ReadAtUtc == null`.
  - No recipient constraint: a delivery row records only the first recipient (U-084), while a fallback or unassigned reminder reaches every office manager.
  - No LIKE, prefix or parsed key is used.
- **Batching:** keys are applied in chunks of 500 (well under SQL Server's 2,100 parameters), inside the same transaction.
- **Read time:** the safe-time rule, never earlier than the notice's creation. Already-read and hidden notices keep their values.
- **Transactions:**
  - The helper refuses to run outside a transaction.
  - **The person's completion** (`FollowUpService.CompleteAsync`) opens its own explicit transaction around the notice update and the task save. A stale task, a refused save or an audit failure rolls both back.
  - **The system's completion** (`ExternalCaseTaskCloseJobHandler`, `UnscheduledTreatmentCloseJobHandler`) calls the helper only when `SystemTaskWriter.Close` completed the task, inside the background job runner's transaction.
- **Cancel:** neither path reads notices when a task is cancelled.

**F-135, the reason is the opt-out's only:**
- **Server** (`RecallAdminService`):
  - A reason is normalised to null unless the patient is opted out. This happens **before** the no-change comparison, so clearing a legacy stale reason is a real, persisted change, audited with today's text. The value-free changed-field text is D2.
  - A reason sent without the opt-out is dropped, not refused.
  - `GetPatientAsync` returns the reason only for an opted-out plan.
- **Client** (`PatientRecallCard`):
  - The reason field ("Reason for not recalling") appears only while "Do not recall this patient automatically" is ticked. Unticking it clears the field.
  - The request carries no reason without the opt-out, and the stale text is never carried into the field.
  - "Reason:" is shown only for an opted-out patient.

**F-132:** no product change, by owner ruling. Proof and documentation only:
- **Code:** the Closed filter is `Status != Open`, with no kind or owner filter.
- **Survey:** the row records NOT REPRODUCED IN CODE.

**Bell signal** (`FollowUpsPanel`, `WorkQueuePage`): after the completion response succeeds, the Part B data-free `signalNotificationsChanged()` is sent. Nothing is sent for a refused completion or a cancellation.

**U-084** is recorded in `docs/stabilization/UNASSIGNED_FINDINGS.md` (the delivery table's first-recipient-only limitation), for possible later schema correction. It does not block D1, and no schema change was made.

## 2. Tests

**Backend:**
- **`FollowUpCompletionNoticeTests`** (new, 9 tests; the fallback is delivered by the real reminder job):
  - **Fallback:** a fallback reminded at two due times records one delivery row per due time, both naming the first manager. Completion reads both managers' notices at both due times, at or after creation, still not hidden. A manager who was never told has nothing created.
  - **Kept values:** an already-read-and-hidden notice and an already-read notice keep their exact times. Another task with the same due time is untouched.
  - **Cancel** leaves every notice unread.
  - **Stale completion:** refused 409 `task_changed`. The task stays Open and every candidate notice stays unread (the update had run first and was rolled back).
  - **Audit failure:** a completion whose audit can't be written (test trigger) leaves the task Open and every notice unread. With the trigger dropped, the same completion succeeds and reads them.
  - **Chunking:** 507 keys (more than one chunk) are all read.
  - **Query shape:** the generated SQL is `[n].[Kind] = N'followup.due'`, `[n].[SourceKey] IN (...)`, `[n].[ReadAtUtc] IS NULL`, with no LIKE, CHARINDEX or SUBSTRING and no recipient predicate. The helper throws outside a transaction.
  - **The system's completion** (theory): a referral task closed as Completed reads both managers' notices. Closed as Cancelled, it leaves them unread.
- **`RecallReasonAndClosedListTests`** (new, 3):
  - F-135: the reason is kept while opted out and dropped when the opt-out is removed, even when an older client still sends it. Re-opting out starts with no reason. The value never reaches the audit.
  - F-135: a legacy stale reason is never shown. Clearing it is persisted and audited once; then a repeat is quiet.
  - F-132: system-closed recall tasks (completed and cancelled) are under Closed and All with `ClosedBySystem`, and never under Open.

**Client:**
- `WorkQueueScreens.test.tsx`:
  - **Adapted assertion** (F-135): the existing recall-card test typed a reason without the opt-out and expected it to be sent. It now asserts no reason field and `reason: null`.
  - New: the reason only with the opt-out (shown, kept, cleared, not carried over, not sent).
  - New: a stale reason is never shown or carried into the field.
  - New: the queue signals only after a successful completion, never for a refused one or a cancellation.
- `FollowUpScreens.test.tsx`: the panel signals only after a successful completion (a refused completion sends nothing).

**Walkthrough:** the "SLICE 5 PART D1" scenario in `follow-ups-real-backend.spec.ts`. It uses a disposable test patient.
- **Hard before and after:** tasks complete and cancel, Cancel leaves the due notice unread, recall changes save and reset, and no audit holds the reason.
- **Soft before, hard after:** completion reads the due notice; the reason is gone without the opt-out (response and stored row); the reason field appears only with the opt-out.
- The F-136 checks written for the first baseline (timeline entries, timeline text, the value-free audit text) were removed from the D1 scenario and are kept for D2.

**Negative controls** (planted, run, restored byte-identically; sha256 checked):

| Planted defect | Result |
|---|---|
| Cancel also reads the due notices | notice tests 8/9: the Cancel test fails |
| The notice update is committed before the task save | 7/9: the stale-completion and audit-failure tests fail |
| A textual prefix match instead of the exact keys | 7/9: the query-shape and other-task tests fail |
| The reason is kept after the opt-out is removed | recall tests 1/3: both F-135 tests fail |
| The panel signals before the completion succeeded | client 19/20: the signal test fails |

## 3. Owner clarifications applied

1. **One explicit transaction for the person's completion; the runner's transaction for the system's.** Every failure rolls the notices back. Proven by the stale and audit-failure tests and negative control 2.
2. **In-app channel only:** `Channel == InApp` filter. Keys only from that channel's delivery rows.
3. **Exact keys, no LIKE/prefix/parsing, no recipient constraint** (owner decision after U-084). Proven by the query-shape test and negative control 3. Missing notice rows are harmless.
4. **Safe read time:** `max(CreatedAtUtc, now)`. Read and hidden values preserved.
5. **One helper reused by the human and system paths.** Each caller owns its transaction; the helper refuses to run without one.
6. **Refused stale and failed (audit) completions roll back the task and every notice:** tested.
7. **System outcomes:** completed reads; cancelled closes without reading. Tested.
8. **F-135 normalisation before the comparison:** the legacy clear is persisted. With today's audit text the value is not exposed; the changed-field name is D2.
9. **Bell signal:** data-free, only after a successful completion response. Tested on both screens.
10. **Chunking:** chunks of 500 keys, never a broad match. Tested with 507.

## 4. Runs (one at a time)

| Run | Tree | Result | Duration |
|---|---|---|---|
| 1. Baseline: `WorkQueueApiTests`, `FollowUpApiTests`, `FollowUpReminderTests`, `FollowUpReminderJobTests`, `FollowUpValidationTests`, `FollowUpPermissionTests` | before | 44, 27, 16, 15, 12, 11 = 125/125 | 524 s |
| 2. `follow-ups` walkthrough with the Part D scenario | before | first attempt stopped on my setup (create answers 200, not 201); rerun: 8 existing passed, Part D failed only its 11 soft checks, every hard check passed | 58 s, 85 s |
| 3a. `FollowUpCompletionNoticeTests` | after | 4/9, then 8/9 (fixture faults: an open task needs an enabled assignee, so the assignee is disabled after assignment as in the existing reminder tests; a planted read time must not precede creation), then 9/9 | 58 s, 60 s, 63 s |
| 3b. `RecallReasonAndClosedListTests` | after | 2/3 (fixture fault: a system UnscheduledTreatment task needs a plan item; the test now uses system Recall tasks), then 3/3 | 32 s, 31 s |
| 3c-3h. The six baseline classes | after | 44, 27, 16, 15, 12, 11 = 125/125 | 218, 141, 81, 78, 3, 2 s |
| 3i. `ExternalCaseTaskJobTests` (added: its handler changed) | after | 14/14 | 76 s |
| 3j. `UnscheduledTreatmentJobTests` (added: its handler changed) | after | 26/26 | 127 s |
| 4. Client follow-up tests | after | 51/51 | ~10 s |
| 5. `follow-ups` walkthrough | after | 9/9 | 63 s |
| 5. `follow-ups` walkthrough with every D1 check hard | after | 9/9 | 64 s |
| 5. `work-queue` walkthrough | after | 8/8 | 69 s |
| 6. Full client unit run | after | **2689/2690**: the 1 failure is U-054 (`MfaEnrollmentRequired.test.tsx`; its second test passed this time, consistent with U-054's flakiness). Not a green suite. | 221 s |
| 7. Build | after | ok | 9 s |
| 7. Mocked Playwright | after | 191 passed, 33 skipped | 26 s |
| Negative controls | planted | all five caught; files restored (sha256 equal); test build redone from the restored source | 77, 67, 69, 43, 9 s |
| Residue | | AlveraTest_ 1 (the 2026-11-16 leftover); AlveraWalk_ 0; AlveraRestore_ 0 | |

**Not in D1:** no migration, no permission change, no audit-text change, no timeline change. The ledger gets no D1 row; D2 adds the migration row.
