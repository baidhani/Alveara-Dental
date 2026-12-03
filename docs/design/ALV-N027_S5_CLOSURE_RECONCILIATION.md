# ALV-N027 slice 5 (messaging, notifications and follow-ups): closure reconciliation

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-02
- **Product tree verified:** `a55c3f8` (origin/main at the time of the final verification). This wrap-up adds documents only.
- **Final verification manifest:** `docs/design/ALV-N027_S5_FINAL_VERIFICATION_MANIFEST.md`, frozen before the first run at SHA-256 `470d11a9eda4a033a44cb13df1de91b6ca050f3498edb247f1b9e653a6a7a272` (confirmed by the owner) and committed unchanged.
- **Authority:** the pre-implementation brief (`ALV-N027_PRE_IMPLEMENTATION_BRIEF.md`, slice 5 and §11) is **not modified**. Where slice 5 departs from it, Addenda 02–04 are the authoritative amendments, with their independent review rounds (§4), cited here by document, round and commit.
- **Status:** awaiting independent acceptance. Not a story completion; nothing here marks ALV-N027 complete.

## 1. Proof-type legend

These are the brief's proof codes (§ "Proof codes"):

| Code | Meaning |
|---|---|
| **U** | a server test |
| **C** | a client component test |
| **B** | a real-browser check |
| **W** | a walkthrough recheck |
| **none** | no test proof is required: the item is answered by a recorded decision |

"Required" is the brief's tag for the item. "Delivered" is what the closing part actually added or rechecked.

## 2. Items

| Id | Finding | Required | Part, commit | Outcome | Delivered | Evidence |
|---|---|---|---|---|---|---|
| N27-S5-01 | F-134, Q-5bv: the count and banner lag after Mark all read | C | B, `5c7877f` | Done: a data-free change signal after each successful notification action; the bell refreshes on it; a late, older answer never replaces a newer count | C, W | `ALV-N027_S5_PARTB_EVIDENCE.md` |
| N27-S5-02 | F-169: Hide is one-way (owner ruling N27-2) | U + C | B, `5c7877f` | Done: Hidden view with Show again; hide and show again audited with ids only; Clear history asks first | U, C, W | Part B evidence; Addendum 03 |
| N27-S5-03 | F-140: Reply does not pre-fill the sender | C | A, `2a7c385` | Done: Reply pre-fills the original sender unless the message is one's own | U, C, W | `ALV-N027_S5_PARTA_EVIDENCE.md`; Addendum 02 |
| N27-S5-04 | F-141: the thread does not read as a conversation | C + B | A, `2a7c385` | Done: conversation layout with sender ("You") and time | C, B (real-browser walkthrough scenario) | Part A evidence |
| N27-S5-05 | F-142: Sent shows "to 1, read by 0" (owner ruling) | U + C | A, `2a7c385` | Done: the Sent row names the recipients and who has read it | U, C, W | Part A evidence; Addendum 02 |
| N27-S5-06 | Q-5bw: an empty subject is accepted | U | A, `2a7c385` | Done, tests only: an empty or whitespace subject is stored as null | U | Part A evidence |
| N27-S5-07 | Q-5by: does a message create a notice? | U | A, `2a7c385` | Done, tests only: exactly one notice per recipient, none for the sender | U | Part A evidence |
| N27-S5-08 | F-143: "by Unknown staff member" on import/export | U | C, `1f6dabe` | Done: the shared actor-name rule in import and export histories; `AuthController` unchanged by owner-approved brief correction (`ALV-N027_OWNER_DECISION_RECORD.md`, addendum 11) | U, W | PROGRESS.md entry for Part C |
| N27-S5-09 | F-132: system-closed tasks missing under Closed | U + C | D1, `e946556` | **Not reproduced in code**; no product change, by owner ruling. The Closed filter is `Status != Open`; proven by tests | U | `ALV-N027_S5_PARTD1_EVIDENCE.md` |
| N27-S5-10 | F-135: a stale opt-out reason stays | U + C | D1, `e946556` | Done: the reason is kept and shown only while the plan is opted out | U, C, W | Part D1 evidence |
| N27-S5-11 | F-136: recall changes missing from the Follow-ups timeline | U + C | D2, `0fc630a` | Done: recall-plan changes in the timeline, field names only (Addendum 04 rev 4) | U, C, W; SHOWPLAN supporting evidence | `ALV-N027_S5_PARTD2_EVIDENCE.md`; Addendum 04 |
| N27-S5-12 | Q-5bo: the due notice is not read on completion (owner ruling N27-4) | U | D1, `e946556` | Done: completion reads the task's own in-app due notices by exact key, in the completion's transaction | U, C, W | Part D1 evidence; U-084 |
| N27-S5-13 | Q-5bx: does a due follow-up re-notify? | C | B, `5c7877f` | Done: help text, one notice per task and due time | C | Part B evidence |
| N27-S5-14 | Q-5br: lab history says "Edited" but not what | U | E, `ade5918`, `992b988`, `a55c3f8` | Done: the history names the changed fields from a fixed allowlist, never a value; party-only edit repaired; every field proven alone on the real database | U, C, W | `ALV-N027_S5_PARTE_EVIDENCE.md` |
| N27-S5-15 | Q-5bt: remake dates | W | E, `ade5918` | Rechecked: already correct; the walkthrough proves it after a reload | W | Part E evidence |
| N27-S5-16 | Q-5bu: is the session fixed? | none | E, `ade5918` | Recorded: fixed by design; a sliding session is out of scope | none | Part E evidence |

Every required proof code is delivered. The finding survey (`ALV-N027_FINDING_SURVEY.md`) now carries each item's outcome with its part and commit. Before this wrap-up, only F-132 and the Part E rows had one.

## 3. Contract changes

**Addendum 02 (Part A):** response fields only; no new endpoint.
- `MessageView` gains `SenderUserId`.
- `MessageListItem` gains `Recipients`, filled for Sent rows only; the server returns `[]` for the Inbox.

**Addendum 03 (Part B):**
- The existing notification list route accepts `status=hidden`.
- New endpoint `POST /api/notifications/{id}/unhide`.
- New audit event types `NotificationHidden` and `NotificationUnhidden`, ids only. The brief's §11 lists "notification unhidden".

**Addendum 04 (Part D2):** the existing follow-up timeline response is widened, with no new endpoint.
- `TimelineEntry`'s task fields become nullable.
- `TimelineEntry` gains `ChangedFields`.
- The `RecallPlanChanged` audit text becomes value-free field names (`RecallAuditText`).

**Parts C, D1 and E:** no contract change.
- Part D1 changes only the stored and shown recall reason, which is cleared when the opt-out is removed.
- Part E writes a note into the existing `Edited` event field.

## 4. Departures from the brief, and their authority

| Departure | Brief | Authority |
|---|---|---|
| Migration `20261202124524_ReversibleNotificationVisibility` | §11: "Slices 2, 4 and 5 have none" | Addendum 03 (`ALV-N027_S5_ADDENDUM_03_REVERSIBLE_NOTIFICATION_VISIBILITY.md`): R01 CHANGES REQUIRED; revision 2 (`8b1e780`); R02 APPROVED FOR IMPLEMENTATION (`5bc3896`) |
| Migration `20261202171401_IndexRecallPlanAudit` (audit type columns `nvarchar(100)`, preserving each installation's collation, plus one index) | §10, F-136: "with no migration"; §11 as above | Addendum 04 (`ALV-N027_S5_ADDENDUM_04_RECALL_CHANGES_IN_FOLLOWUP_TIMELINE.md`): R01 CHANGES REQUIRED; revision 2, R02 APPROVED (`5bc3896`); revision 3 (`d3d435e`), R03 CHANGES REQUIRED (`91ac9a1`); revision 4 (`54812e1`), R04 APPROVED FOR IMPLEMENTATION (`12a9271`) |
| New endpoint `POST /api/notifications/{id}/unhide` | §11 new-endpoint list | Addendum 03, R02 |
| Response fields `SenderUserId` and Sent-row `Recipients` | §11 changed-response list | Addendum 02 (`943c464`): R01 APPROVED FOR IMPLEMENTATION (`83a2b5f`) |
| Widened timeline response | §11 | Addendum 04, R04 |
| F-143: `AuthController` left unchanged | F-143 suggestion ("all three places") | `ALV-N027_OWNER_DECISION_RECORD.md`, addendum 11 |

**Review records** (`.alveara/reviews/ALV-N027/`, committed unchanged; SHA-256 prefix):

| Review | Decision | SHA-256 prefix |
|---|---|---|
| Addendum 02 R01 | APPROVED FOR IMPLEMENTATION | `ca05de6f56dd` |
| Addendum 03 R01 | CHANGES REQUIRED | `1be14a97c075` |
| Addendum 03 R02 | APPROVED FOR IMPLEMENTATION | `add0190091c8` |
| Addendum 04 R01 | CHANGES REQUIRED | `7a8da0916ab7` |
| Addendum 04 R02 | APPROVED FOR IMPLEMENTATION | `9eae5d2d58f6` |
| Addendum 04 R03 | CHANGES REQUIRED | `70f5b4b25012` |
| Addendum 04 R04 | APPROVED FOR IMPLEMENTATION | `ce1f547530d7` |

## 5. Final verification (frozen manifest, one run each)

- **Tree:** `a55c3f8`.
- **Run time:** 2026-12-02, 17:11 to 18:02 (−06:00): 51 minutes against the 51-minute estimate. No stop rule was triggered.

**Backend:**
- **Build:** succeeded, 17 s.
- **Filter:** each class ran alone with `FullyQualifiedName~Alveara.Api.Tests.<Class>.`.

| # | Class | Result | Duration |
|---|---|---|---|
| 1 | `ExportHistoryServiceTests` | 6/6 | 53 s |
| 2 | `ImportIntakeServiceTests` | 10/10 | 56 s |
| 3 | `ClinicalNamesTests` | 2/2 | 3 s |
| 4 | `NotificationApiTests` | 24/24 | 126 s |
| 5 | `MessageUnreadFilterTests` | 6/6 | 48 s |
| 6 | `NotificationPermissionTests` | 6/6 | 3 s |
| 7 | `MessageReadContractTests` | 8/8 | 55 s |
| 8 | `NotificationSchemaTests` | 56/56 | 249 s |
| 9 | `NotificationVisibilityTests` | 8/8 | 57 s |
| 10 | `ReversibleNotificationVisibilityMigrationTests` | 3/3 | 33 s |
| 11 | `RealMigrationInventoryTests` | 5/5 | 4 s |
| 12 | `WorkQueueApiTests` | 44/44 | 220 s |
| 13 | `FollowUpApiTests` | 27/27 | 143 s |
| 14 | `FollowUpReminderTests` | 16/16 | 84 s |
| 15 | `FollowUpReminderJobTests` | 15/15 | 79 s |
| 16 | `FollowUpValidationTests` | 12/12 | 3 s |
| 17 | `FollowUpPermissionTests` | 11/11 | 2 s |
| 18 | `FollowUpCompletionNoticeTests` | 9/9 | 57 s |
| 19 | `RecallReasonAndClosedListTests` | 3/3 | 30 s |
| 20 | `ExternalCaseTaskJobTests` | 14/14 | 78 s |
| 21 | `UnscheduledTreatmentJobTests` | 26/26 | 130 s |
| 22 | `AuditLogApiTests` | 4/4 | 39 s |
| 23 | `AuditLogImmutabilityTests` | 6/6 | 41 s |
| 24 | `AuditSessionLifecycleTests` | 8/8 | 50 s |
| 25 | `RecallAuditTextTests` | 19/19 | 3 s |
| 26 | `IndexRecallPlanAuditMigrationTests` | 5/5 | 39 s |
| 27 | `AlternateCollationAuditMigrationTests` | 1/1 | 17 s |
| 28 | `RecallTimelineTests` | 6/6 | 50 s |
| 29 | `ExternalCaseApiTests` | 14/14 | 87 s |
| 30 | `ExternalCaseServiceTests` | 25/25 | 116 s |
| 31 | `ExternalCaseSchemaTests` | 15/15 | 92 s |
| 32 | `ExternalCaseRulesTests` | 39/39 | 3 s |
| 33 | `ExternalCaseControllerPermissionTests` | 2/2 | 29 s |
| 34 | `ExternalCaseChangedFieldsTests` | 19/19 | 92 s |
| | **Backend total** | **474/474**, 0 skipped | 36.5 min |

**Walkthroughs:** one at a time, no injected clock, no trace and no API log.

| # | Config | Result | Duration |
|---|---|---|---|
| W1 | `notifications` | 13/13 | 75 s |
| W2 | `slice2-matrix` | 10/10 | 127 s |
| W3 | `follow-ups` | 10/10 (`REMINDER` passed; U-085 did not recur) | 74 s |
| W4 | `work-queue` | 8/8 | 69 s |
| W5 | `external-cases` | 10/10 | 73 s |
| W6 | `bulk-import` | 14/14 | 98 s |
| W7 | `patient-export-package` | 10/10 | 43 s |
| | **Walkthrough total** | **75/75** | 9.3 min |

**Client:**

| # | Check | Result | Duration |
|---|---|---|---|
| K1 | `tsc --noEmit -p tsconfig.app.json` | clean (no output) | 14 s |
| K2 | Full client unit suite | **2690/2692. Not a green suite.** The 2 failures are the known U-054 and U-072 (below). 198 of 200 files passed. | 224 s |
| K3 | Build | ok | 12 s |
| K4 | Mocked Playwright | 191 passed, 33 skipped | 26 s |
| R | Leftover test databases | `AlveraTest_` 1 (the 2026-11-16 leftover, `AlveraTest_b62446e8…`); `AlveraWalk_` 0 | — |

**K2's two failures**, each matched to its recorded signature before the campaign continued:
- **U-054:** `src/app/MfaEnrollmentRequired.test.tsx`, "after confirming, the notice is gone and Continue opens the app". `TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Set up an authenticator app"` (line 89).
- **U-072:** `src/pages/BackupRecoveryPage.test.tsx`, "makes notification delivery testable and shows a broken channel as a failure". `TestingLibraryElementError: Found multiple elements with the text: /could NOT be delivered/` (line 127).

**Not part of this verification:**
- The once-only full frontend regression (BR-7, after slice 8).
- The broad backend regression (deferred to ALV-N028).

## 6. Findings carried out of slice 5

| Id | What | Status |
|---|---|---|
| U-083 | Two migrator-calling ALV-N027 test classes were missing from the migration inventory | DONE (`666c4b2`); the inventory test passed 5/5 above |
| U-084 | A reminder's delivery record keeps only the first recipient | OPEN, record only (owner) |
| U-085 | An unexplained intermittent `REMINDER` walkthrough failure (one occurrence; `ALV-N027_S5_U085_RUNS.md`) | OPEN. It did not recur in W3. Capture only on recurrence, by owner ruling |
| U-086 | **New, observability (unassigned).** In the U-085 run 2 API log, 7 of 74 browser-cancelled requests (status 499) were logged at `fail` as `SqlException error_class=SqlError sql_error=0`; the other 67 were logged at `info` as `ClientAborted`. No 500s. Cause not proven | UNASSIGNED |
| U-054, U-072 | Known flaky client tests | Unchanged; both recurred with their recorded signatures (§5) |
| F-132 | The walkthrough observation was not reproduced in code | Documented. Any recurrence goes on the final walkthrough's new findings list (owner) |

**Note on U-086's precision:** `ALV-N027_S5_U085_RUNS.md` summarised this as "fail entries ... next to `ClientAborted`". The U-086 row gives the measured split (7 `fail` / 67 `info`) and replaces that summary as the record.

## 7. Cross-checks

- **Form inventory:** row 76c, the Clear history confirmation, is present in `ALV-N027_FORM_INVENTORY.md`. No other slice 5 change added a form, so no other inventory row is affected.
- **Migration inventory:**
  - Slice 5's two migrations are covered, under the group counts recorded in D2: 42 clone-rollback and 3 empty-database.
  - `RealMigrationInventoryTests` passed 5/5 on the final tree.
  - The `[RealMigrations]` classes of slice 5 ran in §5: rows 10, 26 and 27.
- **Survey:** the 13 rows without an outcome were updated (§2). F-132 and the Part E rows already had theirs.
- **Commits:** every slice 5 code commit has a PROGRESS.md entry tagged `CC-20261123-q4vn`. Every review record is committed unchanged.

## 8. After acceptance

On independent acceptance, the owner directed:
- A checkpoint at the exact accepted SHA:
  - a verified Git bundle with a test clone
  - a SHA-256 manifest
  - OneDrive synchronization confirmed
  - a remote checkpoint branch at the same SHA
- The checkpoint does not replace pushing `main`. Pushing this closure commit is authorized only after its review.
