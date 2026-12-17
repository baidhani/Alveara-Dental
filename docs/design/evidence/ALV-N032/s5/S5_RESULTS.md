# ALV-N032 S5 - negative controls, listings, evidence scan (session CC-20261123-q4vn, 2026-12-11)

Status: focused evidence complete; all 12 controls caught (NC7 by nc07d; section 2.2 corrects my first account of NC7). Push on hold.

## 1. Panel classification (owner 2026-12-11)

- `LateNoShowSettingsPanel.tsx` classified **INL "settings"**: new inventory row **47c** in `docs/design/ALV-N027_FORM_INVENTORY.md` (precedent row 47b, `DateFormatPanel`), allowlist entry in `src/alveara-client/src/test/formPresentationAllowlist.json`.
- Targeted guard rerun `a-guards-after-47c.log`: 16 passed, 2 failed; the panel is no longer listed. The remaining items are all earlier-story forms (U-110, U-113), assigned to the ALV-N028 preflight.
- **The full-client result of record stays 2,951 passed / 2 failed** (`s4/g2-client-full.log`, the final S4 tree). The targeted guard rerun above is a separate check and does not replace it.

## 2. Negative controls (brief section 10)

Each control: temporary edit, build, focused test group, restore with `git checkout`, `git diff` confirmed empty (last line of each log). Every log starts with the exact temporary diff. Durations were 44-244 s per run.

| # | Control | Log | Result | Tests that failed |
|---|---|---|---|---|
| 1 | Ignore `AutoNoShowEnabled` | nc01 | **Caught** | `With_the_switch_off_the_job_only_sends_late_notices` (T-16), `..._appointments_past_thirty_minutes_on_several_days_get_notices_and_are_never_marked`, `Disabling_while_a_job_attempt_is_held_wins...`, `A_disable_committed_between_attempts_is_seen_by_the_retry`, skip-count test |
| 2 | Ignore `AutoNoShowEnabledAtUtc` | nc02 | **Caught** | `An_appointment_starting_before_the_cutoff_is_not_marked` (T-16b), `Re_enabling_during_an_attempt_moves_the_cutoff...`, skip-count test |
| 3 | Drop notice-state row 1 (Rescheduled) | nc03 | **Caught** | `A_rescheduled_appointments_old_notice_is_resolved...` (T-12), `Moving_back_to_the_original_start_is_refused...` (T-12b) |
| 4 | Retry without the re-read (no `ChangeTracker.Clear`) | nc04 | **Caught** | `A_conflict_on_the_first_attempt_is_retried_after_a_re_read` (T-F11 job side), `Exhausted_retries_...`, two fee-job retry tests |
| 5 | Drop the same-patient trigger branch | nc05 | **Caught** | `LateNoShowSchemaTests.A_no_show_fee_names_its_own_patients_appointment_once_ever...` (T-F13, 51327) |
| 6 | `>` instead of `>=` at the thresholds | nc06 | **Caught** | `The_late_notice_starts_at_ten_minutes_and_the_no_show_at_thirty_inclusive` (T-1), cutoff test, three clock-change tests |
| 7 | Drop the row-version check from the job save | nc07, nc07b, nc07c, **nc07d** | **Caught (nc07d, control of record; see 2.2 - corrected account)** | nc07 (model edit) was invalid: EF reported pending model changes and the template DB was not built (all tests failed in 1 ms). nc07b (job-scoped: the save's original row version is replaced by the current one) - **no test failed** |
| 8 | Drop the "never checked in" rule | nc08, nc08b | **Caught (both sites)** | nc08 removed only the attempt-level check: **no test failed**, because the candidate query (`WaitingToday`, `LateNoShowService.cs:128`) holds the same rule. nc08b removed both: `An_undone_check_in_is_left_for_staff` (T-7), `A_check_in_at_twelve_undone_at_twenty...`, and the new S4 test `An_undone_check_in_shows_Late_again_but_the_job_posts_no_notice_no_show_or_fee_for_it` |
| 9 | Post a fee on a manual no-show | nc09 | **Caught** | `A_manual_no_show_that_wins_posts_no_fee_and_one_the_job_wins_posts_exactly_one` (T-8) |
| 10 | Drop the one-fee index and the fee-exists check | nc10, nc10b | **Caught** | nc10 (model + snapshot edit) invalid: the migration Designer still held the index, template DB not built. nc10b (index dropped in the database after Up; Down's drop skipped; the job's `NoShowFeeExistsAsync` check removed): `A_no_show_fee_names_its_own_patients_appointment_once_ever...`. The fee-job idempotency tests (T-3/T-4) stay green under nc10b because a marked appointment is no longer a candidate; the index is the last line and is what the schema test proves |
| 11 | Count the fee as production (mapped to the Charges line) | nc11 | **Caught** | `The_fee_has_its_own_ledger_lines_is_never_production...` (T-F7), the drill-down test |
| 12 | Drop the signed-in-today filter | nc12 | **Caught** | `Late_notices_go_to_enabled_desk_staff_signed_in_today...` (T-11), recipients coverage test, no-recipients test |

### 2.1 Notes
- NC8: the rule exists in two layers on purpose (the candidate query and the re-check inside the attempt's transaction). No test removes only the re-check, which matters only when a check-in and its undo both happen between candidate selection and the attempt. Disclosed, not a failure of the rule.
- NC10: the first try's invalid run is kept as evidence; nc10b is the control of record.

### 2.2 NC7 - the job's own row-version check (corrected account)
**Correction (made before packaging).** The first account of NC7 that I gave the owner was wrong. I said that no test changed the appointment between the job's read and its save. In fact `LateNoShowJobTests.A_check_in_that_commits_between_the_attempts_read_and_save_fails_the_save_and_the_retry_skips` does exactly that (fee off): an EF interceptor commits a check-in inside the job's `SaveChangesAsync`, before its SQL. NC7b survived because of **where the control sat**, not because coverage was missing. NC7b overwrote the original row version before `SaveChangesAsync` began, so the interceptor's check-in still landed after the overwrite, and the save still met a stale version.

What was done, in order (all logs kept):
- `nc07-no-row-version-check.log` - invalid: a model edit; EF reported pending model changes and the template DB was not built.
- `nc07b-job-save-ignores-row-version.log` - survived. A badly placed control, as explained above.
- **Owner decision 2026-12-11** (given on my first account): add a direct fee-on test and rerun the control. `LateNoShowService` gains an internal `BeforeSaveForTests` hook (after the attempt's reads and checks, just before its save), beside `BeforeAttemptForTests` and `BeforeCommitForTests`. The new test `LateNoShowFeeJobTests.A_check_in_committed_between_the_jobs_read_and_save_fails_the_save_on_its_row_version_and_the_retry_skips_with_no_no_show_or_fee` (fees on, $25) commits a check-in in that hook on attempt 1 and asserts:
  - only attempt 1 reached its save;
  - the save raised `DbUpdateConcurrencyException` (recorded by an interceptor on `ThrowingConcurrencyExceptionAsync`);
  - `(AutoNoShows, FeesPosted, Retries, NotEligibleSkipped, ConflictsSkipped) = (0, 0, 1, 0, 1)`;
  - the status is Scheduled with 0 no-show events;
  - there is no fee and no billing entry;
  - the flow state is CheckedIn.

  Runs: `d-nc7-test-run1-recorder-defect.log` failed: my recorder listened only to `SaveChangesFailedAsync`, which EF does not call for a row-version conflict. `d-nc7-test-run2.log` failed: I had expected a NotEligible skip, but the S2b owner rule counts a conflict whose re-read finds the appointment ineligible as `ConflictsSkipped`; the product was right and I corrected the expectation. `d-nc7-test-run3.log` **passed**.
- `nc07c-job-save-ignores-row-version-after-hook.log` and `nc07c-failure-reason.log`: the NC7b override placed after the new hook. The fee-job group ran 9 passed and 1 failed; the failure is the new test, at `Assert.NotEmpty(failures.Errors)` (no conflict raised, so the stale save went through). nc07c is placed the same way as NC7b, so it says nothing about the interceptor-based test.
- **`nc07d-client-wins-on-conflict.log` - the control of record.** The job's save no longer refuses a row-version conflict: it takes the database values as its originals and saves again ("client wins"), whatever the timing. Results:
  - LateNoShowJobTests: 22 passed, 3 failed: the existing between-read-and-save test, `A_conflict_on_the_first_attempt_is_retried_after_a_re_read` and `A_disable_committed_between_attempts_is_seen_by_the_retry`.
  - LateNoShowFeeJobTests: 9 passed, 1 failed: the new test.

  The file was restored byte for byte to the S5 hook version (checked in the log).

Result: the job's row-version check is proven by **two** tests: the existing fee-off test through the interceptor, and the new fee-on test through the hook. The new test adds the proof the owner asked for: no fee is posted, and the no-show and fee roll back together.

### 2.3 Focused regression on the final S5 tree
- `e1-jobs.log`: LateNoShowJob + LateNoShowFeeJob **47/47** (245 s).
- `e2-views-schema-ledger.log`: LateNoShowViews + Schema + FeeLedger + Settings **36/36** (175 s).
- No broad regression run (owner: not needed).

## 3. Playwright listings
- Dedicated config `playwright.late-no-show.config.ts`: `b-playwright-list-late-no-show.txt` - 5 tests in 1 file.
- Mocked default config: `b-playwright-list-mocked-BEFORE-exclusion.txt` showed **262 tests in 20 files, including the 5 real-backend checks on two projects (10 entries)** - an S4 defect: the new spec was not in `REAL_BACKEND_SPECS`. Fixed in S5 (`playwright.config.ts`, the ALV-N031 S5 precedent); `b-playwright-list-mocked.txt` now shows **252 tests in 19 files**, none from the late/no-show spec. The listing also shows `server-states-real-backend.spec.ts` (4 entries) in the mocked run; that predates ALV-N032 and is unchanged.

## 4. Credentials and clock-token scan
- All 112 files under `docs/design/evidence/ALV-N032/` (14 screenshots): no 64-hex strings, and no control-token, `CHAIN_CONTROL_TOKEN`, password, bearer, secret or connection-string text.
- All 7 walkthrough-r5 screenshots were checked by eye (the r4 set shows the same screens): synthetic patients and generated test users only, the injected 2030 date, no tokens or credentials.
- Rescanned after the r6-r8 walkthroughs (143 files): no 64-hex strings. The only text hits are the search terms named in this file and, in the r6 log, the spec source line that sends the header from a variable.
- Screenshot observation **U-114** (aging $25.00 after the reversal): **closed, not a defect.** The aging panel reloads when the account version changes and keeps its earlier values only while that request is pending; the S4 r5 screenshot caught that interval. Check 4 now records whether the table is on screen at screenshot a, asserts the server's aging has 0 open charges (`"0.00"`), waits until the table is gone, and saves `walkthrough-r8/check4-b-aging-settled.png` (the settled state; no $25). In r8 the panel had already settled by screenshot a (`evidence.json`, u114 block: 0, 0, 0).

## 5. Carried from S4 for the handoff
- New S4 server test: `LateNoShowViewsTests.An_undone_check_in_shows_Late_again_but_the_job_posts_no_notice_no_show_or_fee_for_it` - passed in S4 (views 6/6) and is one of the tests that catch NC8b.
- Real-backend walkthrough: S4 final run r5 **5/5** in 52.4 s (`s4/walkthrough-r5`). S5 reruns after the check-4 change, kept in order: `walkthrough-r6-failed-relative-outputdir` (my invocation error: a relative `-OutputDir`; the host could not write its clock log there, so the clock advance answered 500 in CHECK 1); `walkthrough-r7-failed-aging-assertion` (test defect in the new assertion: the API returns `"0.00"`, not 0); **`walkthrough-r8` 5/5 in 51.3 s (78 s including the build) - the final walkthrough.**
- **Disclosed weakness:** the walkthrough's reversal-without-reason step is weak: it does not prove that the server refuses a reversal with no reason. The direct proof is `BillingLedgerServiceTests.A_reversal_cannot_be_reversed_an_entry_is_reversed_once_and_a_missing_entry_or_reason_is_refused` (`BillingLedgerServiceTests.cs:195`: a blank reason and a missing reason are both refused with a `reason` field error). Rerun in S5: `c-reversal-reason-direct-test.log`, 1/1 passed. The reason check in `ReverseEntryAsync` runs before anything that depends on the entry's kind, so it covers a no-show fee.
