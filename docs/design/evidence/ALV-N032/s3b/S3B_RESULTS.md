# ALV-N032 S3b results (2026-12-11)

Session CC-20261123-q4vn. Scope (owner, 2026-12-11): the server-side Late flag, the late-notice state, the automatic history label, the drill-down for the two no-show fee report lines, and the definitionVersion check. Display and walkthrough are S4. The push stays on hold.

## Owner decisions recorded

- **S3-D1 is option (a).** An unpaid no-show fee raises the existing OD-25 "financial" checkout item at the patient's next visit, as any other balance does. Checkout can be completed without collecting the fee: the item is resolved by a financial decision such as `send_statement`. After that the visit is ready, the same as a visit with no fee. This is pinned by `LateNoShowFeeLedgerTests.A_fee_on_an_earlier_appointment_is_one_financial_decision_at_a_later_checkout_and_does_not_block_it`, and its comment now records the decision.
- **The definitionVersion stays the same.** `docs/REPORTING.md` says to raise it when the meaning of a number changes. S3 added two rows, NoShowFees and NoShowFeeReversals, to the ledger reconciliation (now 12 lines). For any data, no existing figure changes:
  - Production and collections still classify only their own kinds; the fee lines are in neither set.
  - The balances figure already counted every ledger entry.
  - The corrections metric counts only Charge, Payment, Refund and Adjustment entries and their reversals.
  - No fee could exist before S3.

  The change to the reconciliation is therefore additive: the line list got longer, and no number means something different. The line-count change was already covered by updating the 3 report tests in S3 (see the S3 d2 run).
- **The drill-down for NoShowFees and NoShowFeeReversals is built.** This removes the S3 deviation "fee lines not drillable". Both lines can be drilled from either report (production or collections), because they are whole-ledger rows of both reconciliations. Total and TotalAmount equal the reconciliation cell. Choosing a provider (report filter or criterion) or a payment method with a fee line returns `filter_not_supported` (400). An unknown line returns `invalid_line`, and that message now lists the fee lines.

## What was built

| Item | Where |
|---|---|
| One Late rule: waiting (Scheduled, not arrived), start on the practice-local today, at least the late threshold elapsed | `LateArrival.IsLate(Appointment, lateMinutes, IPracticeClock)` |
| The job selects notice candidates with that rule | `LateNoShowService.PassAsync` |
| `AppointmentView.Late`, used by the calendar, the board and every appointment view | `AppointmentViewBuilder.LateAsync` |
| History: an automatic no-show shows actor "System" and label "No-show (automatic)"; a manual one shows the person and no label | `AppointmentEventView.Automatic/Label`, `AppointmentHistoryLabels` |
| Late-notice state Open / Rescheduled / Resolved, computed when read, with a matching query | `LateNoticeState` (same pattern as `ConfirmationReminderState`) |
| Only an Open notice counts as Important in the bell count and the banner, and only Open notices sort first in the list; stored rows are not changed | `NotificationService` Summary / List / ReminderStates |
| Drill-down for the fee lines | `FinancialDrillService` |

## Deviations and limits (disclosed)

1. **IsLate signature.** The brief has `(appointment, settings, nowUtc)`. The implementation takes the late minutes and the practice clock instead, because "today" is defined in the practice time zone. The rule is the same.
2. **Undone check-in.** Brief section 3 gives the flag no "never checked in" condition. An appointment whose check-in was undone (waiting again) can therefore show Late in the views, while the job never sends a notice for it (S2 rule: never checked in). The agreement test covers never-checked-in, not-yet-late, checked-in and cancelled appointments. The undone case is the one known difference. Whether to show the flag there is left to S4 review.
3. **T-12b only at unit level.** A late notice exists only after the start has passed, and the product refuses a start in the past (`start_in_past`). So "rescheduled back to the original start" cannot happen through the product. The test proves the refusal, then pins the rule directly: a notice whose start matches again is Open, and the same start gives the same notice key, so no second notice is inserted.

## Runs (focused groups, each under 10 minutes)

| Log | Scope | Result | Time |
|---|---|---|---|
| `a-late-no-show-all.log` | all LateNoShow* classes | **78/80**, see the correction below | 5.96 min |
| `a2-views-and-fee-ledger-rerun.log` | LateNoShowViewsTests + LateNoShowFeeLedgerTests | **10/11**, see the correction below | 1.41 min |
| `a3-views-rerun.log` | LateNoShowViewsTests | 5/5 | 1.05 min |
| `b-notifications.log` | NotificationApi, NotificationVisibility, NotificationPermission, ConfirmationReminderDisplay | 42/42 | 197 s |
| `c-views.log` | VisitBoard, AppointmentLifecycle, AppointmentLifecycleApi, CalendarBlockedTimeApi | 82/82 | 368 s |
| `d-financial-reports.log` | FinancialReportsTests + FinancialReportsApiTests | 17/17 | 128 s |

Secret scan of all logs: clean.

### Corrections (failed runs kept)

- **Run a, 2 failures. Both were defects in the new tests' setup; no product code changed.**
  - The agreement test booked an 08:30 appointment for the same provider as the 09:00 one: "The provider already has an appointment during that time."
  - The T-12b test expected the first late notice to belong to the desk user, but a late notice goes to several recipients. It now builds the key from the notice's own recipient.
- **Run a2, 1 failure.** The rebooked slot (07:30) was before the provider's opening hours. It was moved to 08:00 on a free provider/operatory pair. Run a3 then passed 5/5, and the other 6 tests in a2 (the fee-ledger class, including the new drill test) passed.
- **Not rerun after the fix:** the 74 LateNoShow tests that passed in run a. The fix touched only `LateNoShowViewsTests`.

## Not in S3b (S4)

Client labels for the statement, ledger and report lines; the Late badge; the notice display (Open/Resolved/Rescheduled); the history label in the UI; the settings panel; vitest; the walkthrough.
