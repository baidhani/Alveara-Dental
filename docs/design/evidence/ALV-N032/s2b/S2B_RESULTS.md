# ALV-N032 S2b - S2 completion step: focused results

Session CC-20261123-q4vn, 2026-12-11. Base f855b89 (S2). Push on hold. Owner Go 2026-12-11 (session ID kept; S2b before S3).

## Scope delivered
- **Shared no-show write** (brief section 13, deviation b): `Architecture/Scheduling/NoShowWriter.cs` stages the no-show state, its history event and its audit entry; used by `AppointmentManager.MarkNoShowAsync` (manual) and `LateNoShowService` (automatic). Eligibility, locking, transactions and saves stay with each caller (owner instruction).
- **Skipped counts split** (deviation d): `LateNoShowPassResult` now has `ConflictsSkipped` (a concurrent change failed an attempt and the re-read then skipped it), `NotEligibleSkipped` (the first read found it no longer eligible), `SwitchedOffSkipped` (the first read found the switch off or the start before the cutoff); `Skipped` is their sum. The hosted-service log names `conflicts_skipped`, `not_eligible_skipped`, `switched_off_skipped`. `fees_posted` comes with the fee in S3.
- **Recipient logs** (brief section 6, deviation a): `late_notice provider_no_account` and `late_notice no_recipients`, appointment id only (optional `ILogger<LateNoShowService>`, resolved by the existing DI registration).
- **Tests**: new `LateNoShowJobCoverageTests` (12 tests, 466 lines; `LateNoShowJobTests` left unchanged at 523 lines).

## Runs (full logs in this folder)
| Log | Group | Result | Start-end (UTC) |
|---|---|---|---|
| group1-late-no-show-job.log | LateNoShowJobTests + LateNoShowJobCoverageTests | 35/37 - 2 test-setup defects: the no-login provider fixture created a provider without an account, which StaffProviderService refuses | 19:23:08-19:26:16 |
| group1b-rerun-two-recipient-tests.log | the 2 recipient tests, fixture now disables the provider's Dentist account | 2/2 | -19:27:27 |
| final-group1-late-no-show-job.log | LateNoShowJobTests + LateNoShowJobCoverageTests, final tree | **37/37** | 19:27:35-19:30:45 |
| group2-appointment-lifecycle.log | AppointmentLifecycleTests (manual no-show path after the extraction) | **25/25** | 19:30:45-19:32:56 |
| group3-patient-flow-lifecycle.log | PatientFlowLifecycleTests | **13/13** | 19:32:56-19:34:17 |

No assertion was loosened; the one fix corrected the test fixture. Log secret scan clean. Builds: Alveara.Api and Alveara.Api.Tests, 0 errors.

## Coverage added (brief rev2 section 10)
- **T-2**: spring-forward 2030-03-10 (01:45 CST start, 60 min, spans 02:00->03:00) and fall-back 2030-11-03 (00:50 CDT start, 90 min, spans 02:00->01:00) through the job: no notice at +9, notices at +10, no no-show at 03:14 CDT (89 wall minutes, 29 elapsed), no-show at +30 elapsed; fall-back marks at 01:05 CST (15 wall minutes, 75 elapsed); one notice set, one automatic no-show each. Bookings written straight to the table (Sunday night is outside every working-hours window the scheduler accepts; the job reads only the row) - disclosed.
- **T-6**: check-in held by an interceptor after its read while the job commits -> check-in fails with a conflict, one automatic no-show, no CheckedIn event; the desk's reload-and-retry gets 409 `terminal_state`. Check-in held after its write (row locks held) -> the job waits, its save then fails on the row version, retry re-reads, skipped as `ConflictsSkipped` = 1; the check-in records "(31 minutes late)".
- **T-7**: check-in +12, undo +20, passes +21/+31/+50 -> no notice, no no-show; detail "(12 minutes late)" (**AC-3** minutes late).
- **T-8 job wins**: manual request started while the job holds its uncommitted no-show -> waits, then conflicts; the user's retry returns the NoShow view; one event, automatic, actor null; no manual no-show audit. Manual-wins (event actor = the user, not automatic) stays covered by S2's `A_manual_no_show_that_commits_first_keeps_the_staff_member_as_its_actor`. Fee behaviour of both orders: S3.
- **T-11**: OfficeManager signed in and signed out (gets it), booked Dentist never signed in (gets it), another Dentist signed in but not booked (nothing), Billing signed in (nothing), provider whose account is switched off (nothing; `provider_no_account` logged), FrontDesk signing in at +15 gets the still-late ones at the next pass and nothing for a checked-in one; an appointment with nobody to tell -> 0 notices, `no_recipients` logged, pass outcome Ran.
- **T-13**: a replaced (ALV-N036) original stays Cancelled with no notice and no no-show; its replacement gets its own notices and one automatic no-show.
- **T-16**: switch off, three days, passes at +12/+31/+120 -> notices each day, never marked, nothing skipped.
- **T-19 (fee part S3)**: patient "Zebulon Quixotte"; notices, the no-show event, the automatic audit entry and the captured job log contain neither name; notices have no patient link.
- **Counts**: switch off before the attempt -> `SwitchedOffSkipped`; check-in committed before the attempt -> `NotEligibleSkipped`; an appointment before a moved cutoff is never attempted.

## Still open after S2b
- Deviation c (`IsLate(appointment, settings, nowUtc)` and the views-agree test) lands with the Late flag; the Late flag, `LateNoticeState` and the "No-show (automatic)" history label are placed by owner decision 2 (server S3/S3b, display S4).
- T-19 fee text, T-9 with fee on, fee parts of T-3/T-4/T-8, the fee-enabled disable-wins repeat: S3.
- Not run: any wider regression (deferred to ALV-N028).
