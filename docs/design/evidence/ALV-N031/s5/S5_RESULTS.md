# ALV-N031 S5 - negative controls, T-5b, mocked-run exclusion

Date 2026-12-11, session CC-20261123-q4vn. Owner Go for S5 and for option A (NC-5).

| Run | Result | Time (UTC) | File |
|---|---|---|---|
| Baseline: all control filters on the clean tree | 10/10 | 14:46:55-14:48:28 | nc_baseline_run.txt, nc/baseline.log |
| NC-1..NC-7 | 6 caught, **NC-5 NOT CAUGHT** | 14:48:31-14:54:50 | nc_run.txt, nc/NC-*.log, nc/NC-5_original_not_caught.log |
| T-5 + new T-5b (hook) | 2/2 | | t5_t5b_green.log |
| NC-5 revised (T-5 + T-5b) | **caught** by T-5b | 15:00:58-15:01:53 | nc5_rerun.txt, nc/NC-5.log |
| Focused group (Display, Job, BusinessCalendar, NotificationApi, NotificationVisibility*, FollowUpReminder*) | **83/83** (5m42s) | 15:02:16-15:08:25 | final_group.log (filter recorded; matches more classes than S3's 66) |
| NC-1, NC-4 re-run on the final job file | caught | | nc1_nc4_rerun.txt |

Each control failed on its intended assertion (lines in each nc/NC-*.log under "failing assertions"): NC-1 outcome Ran instead of Paused (T-1); NC-2 no
calendar_changed thrown (3 T-20 tests); NC-3 "Open" instead of "NoLongerDue" (rule test + T-13b list test); NC-4 stored range (02-12, 02-12) instead of
(02-09, 02-12) in the job and the link (T-21); NC-5 T-5b: SqlException "Cannot insert duplicate key row ... IX_Notifications_RecipientUserId_SourceKey" escapes the
pass; NC-6 reminders 4 instead of 2 (T-14); NC-7 state null instead of "Open" (T-13). Every file restored and its SHA-256 compared with the copy taken
before the break; `git status` shows no product change afterwards.

## Why the original NC-5 passed
Duplicates are prevented twice: (1) the insert is conditional, `WHERE NOT EXISTS (... WITH (UPDLOCK, HOLDLOCK))`, so a concurrent pass waits on the key range
and then inserts nothing; (2) the unique index (RecipientUserId, SourceKey), with errors 2601/2627 treated as already sent. Layer 1 always wins, so the
duplicate-key error never happens and removing its handling changes nothing T-5 can observe. The brief's "T-5 must fail" assumed the index decides.

## Option A (owner decision)
- `ConfirmationReminderService.SkipExistenceCheckForTests` (internal, init-only, no configuration reads it) drops only the WHERE NOT EXISTS clause; production
  always uses the conditional insert. `DuplicateKeysTreatedAsSent` counts index refusals.
- T-5 unchanged: concurrent passes on the normal path, no duplicates.
- T-5b: pass 1 (hook on) sends 6; pass 2 (hook on) re-inserts the same keys, SQL Server refuses each (real 2601), the pass counts 6 treated as sent, finishes Ran,
  creates nothing; rows unchanged and unique.

## Mocked-run exclusion (gap found in S5)
playwright.config.ts REAL_BACKEND_SPECS did not list confirmation-reminders-real-backend.spec.ts; added. list_mocked.txt: 252 tests in 19 files, 0 lines of
the spec; list_confirmation_reminders_config.txt: 5 tests in 1 file (mocked_discovery.txt).
