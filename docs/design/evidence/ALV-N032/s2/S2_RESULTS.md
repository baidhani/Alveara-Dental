# ALV-N032 S2 - late-arrival and automatic no-show job: focused results

Session CC-20261123-q4vn, 2026-12-11. Base aed3fd1 (S1). Push on hold.

## Scope delivered
- `LateArrival` (pure rules: waiting, late, due for no-show in UTC elapsed time, per-appointment/start/recipient notice key).
- `LateNoShowService` - one pass for today only: late notices (desk staff signed in today + booked provider, idempotent conditional insert); automatic no-show per appointment in its own transaction that re-reads the switch and cutoff `WITH (UPDLOCK, HOLDLOCK)` on every attempt and retry (review R02 condition), saves with the appointment row version, retries conflict/deadlock/duplicate key up to 3 attempts (100/200/400 ms), then leaves it for the next pass. Overlap guarded by app lock `alveara:late-no-show`.
- `LateNoShowHostedService` (`LateNoShow:PollSeconds`, default 60, 0 = off; capped back-off; logs error class and counts only). Audit event `AppointmentNoShowAutomatic` (performer null = System, D-3).
- Not in S2: fee posting (S3, including the disable-wins repeat with the fee enabled proving no ledger entry); late-notice read-time state / counts / banner (T-12, later slice).

## Runs (full logs in this folder)
| Log | Group | Result | Start-end (UTC) |
|---|---|---|---|
| a_job_tests.log | LateNoShowJobTests | 0/25 - test helper sent null thresholds, settings service refused (setup defect) | 17:34:36-17:35:30 |
| b_job_tests_rerun.log | same, helper passes current thresholds | 21/25 - 3 test defects: GUID ordering SQL vs .NET (2), pooled connection kept the app lock after Close (1), audit count not scoped to the appointment (1) | 17:35:43-17:38:04 |
| c_job_tests_rerun2.log | same, after fixes (sort in .NET, explicit sp_releaseapplock, audit scoped by entity id) | **25/25** | 17:38:28-17:40:47 |
| d_neighbours_settings_lifecycle.log | LateNoShowSettings, LateNoShowSchema, AppointmentLifecycle | **47/47** | 17:43:22-17:46:52 |
| e_neighbours_flow.log | PatientFlowApi/Lifecycle/Rules, CheckInDstDayRule | **48/48** | 17:46:52-17:49:18 |

No assertion was loosened; each fix corrected the test's own mechanics. Log secret scan clean.

## Coverage map
- Thresholds 9:59/10:00/29:59/30:00 inclusive (T-1); DST elapsed time (T-2); reruns (T-3); overlap lock skip + two lock-less concurrent passes (T-4); restart mid-pass (T-5).
- Check-in race, both orders (T-6): check-in commits before the attempt reads -> skip; check-in commits between read and save -> row-version conflict, rollback, retry re-reads, skip; job holds an uncommitted no-show -> check-in blocks, then fails with a conflict, no CheckedIn event.
- Retries: conflict then success; exhausted after 3 attempts (delays 1,2) leaves the appointment unchanged and the next pass marks it; non-retryable failure propagates, appointment unchanged; retryable classes.
- R02 disable-wins: job attempt held, disable committed, job released -> appointment unchanged (Scheduled, no NoShow event, no audit); disable between attempts seen by the retry; disable+re-enable moves the cutoff past the start -> skip; a disable saved while an attempt holds the settings waits for it.
- Undone check-in left for staff (T-7); manual no-show first keeps its staff actor (T-8); server down until +45 -> one no-show, no notice (T-9); earlier day untouched (T-10); recipients (T-11); cancelled/arrived excluded (T-13); switch off = notices only, cutoff (T-16); notices PHI-free (T-19).

## Carried
- S1 record unchanged: stopped run c1 and neighbouring 319 passed / 3 failed stay as recorded; the 3 baseline failures are U-112 for the ALV-N028 preflight.

## Correction (2026-12-11, S2b) - the original text above is kept unchanged
Cold-start audits after S2 found the coverage map above overstates several brief tests; S2 covered them only in part:
- T-2 had only a pure-function fall-back check (no spring-forward, nothing through the job); T-16 one day only; T-19 checked only RelatedPatientId and the source key;
- T-6 held the job, not the check-in (outcomes proven, not the brief's mechanism); T-7 used +5/at-once instead of +12/+20/+31; T-8 tested only manual-first;
- T-11 lacked OfficeManager signed out, Dentist not signed in, provider without login, Billing, FrontDesk signing in at +15; T-13 lacked Replaced appointments;
- AC-3 "a late check-in records the minutes late" was not asserted.
Code deviations from the brief also found: `provider_no_account` / `no_recipients` logs missing; the no-show write duplicated instead of shared; the log said `skipped` for what the brief calls `conflicts_skipped`.
All of these except the fee parts are closed in S2b: see `../s2b/S2B_RESULTS.md`. The S2 run results (25/25, 47/47, 48/48) stand as recorded.
