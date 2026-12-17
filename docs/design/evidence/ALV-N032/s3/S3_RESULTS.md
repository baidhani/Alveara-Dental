# ALV-N032 S3 - no-show fee and ledger consumers: focused results

Session CC-20261123-q4vn, 2026-12-11. Base 03ec914 (S2b). Push on hold. Owner Go 2026-12-11 ("S3 under the approved brief"; priorities: atomic no-show + fee, payment race, disable-wins and manual-wins with fees on; then allocation, reversal, ledger consistency, not production).

## Scope delivered
- **Posting** (brief 8.2, D-7): `BillingService.StageNoShowFeeAsync` (new `BillingService.NoShowFee.cs`) stages the fee in the job's attempt context; `LateNoShowService.OneAttemptAsync` stages it after the no-show, in the SAME save and transaction, only while `NoShowFeeEnabled` is true at that attempt (read under the settings lock). Account loaded tracked and touched through the existing `Open` helper (row version checked at save), number from `NextNumberAsync`, first account opened with creator null. Kind `NoShowFee`, amount snapshot, `AppointmentId`, key `noshowfee:{id:N}`, correlation = the no-show event id (the shared `NoShowWriter` now returns the event), recorder null. Audits `BillingNoShowFeePosted` (amount + appointment id) and, for a new account, `BillingAccountOpenedByNoShowFee`. A fee already on the appointment -> skip. Pass result `FeesPosted`; hosted log `fees_posted`; exhausted retries log `fee_conflict_retry_exhausted` (fee on) or `retry_exhausted`.
- **Chargeable (D-5)**: `BillingKinds.IsChargeable` (from S1) now used by open items, verification, allocation choice, reverse-while-paid, correction targets and the account view's paid/open standing. Verification adds "No-show fee N has no appointment" and "An appointment has N no-show fees". `LedgerEntry` gains optional `AppointmentId`.
- **Display data**: timeline "No-show fee - appointment 14 Jan 2030 09:00"; recorder "System (automatic no-show)" on the timeline and the account view.
- **Reports**: new `FinancialLines.NoShowFees` and `NoShowFeeReversals` (not in Production, not in Collections); production report unchanged.
- **Reversal refusal audit (D-8)**: `[AuditReversalRefusal]` on the reversal route only, runs before `RequirePermission(ManageBilling)` and records `BillingReversalRefused` on a 403 (actor, account, entry number; no amount, no name). Global filter unchanged.
- **Findings list**: U-111 and U-112 set to `ASSIGNED -> ALV-N028 preflight` (owner, 2026-12-11).

## Runs (full logs in this folder)
| Log | Group | Result | Start-end (UTC) |
|---|---|---|---|
| a_fee_tests.log | LateNoShowFee* (15) | 14/15 - T-F8 failed: a fee adds the "financial" checkout item to a later visit (finding S3-D1 below, not a test defect) | 20:06:08-20:07:54 |
| b_late_no_show_all.log | all LateNoShow* (74, incl. T-F8 rewritten to the true behaviour) | **74/74** | 20:09:13-20:14:47 |
| c_ledger.log | BillingLedgerMath/Service/Api/ReadConsistency, BillingTimelineAging | **76/76** | 20:14:47-20:19:51 |
| d1_billing_service_refunds.log | BillingServiceTests, BillingRefundMath, BillingRefundService | **64/64** | 20:19:51-20:24:35 |
| d2_billing_api_reports.log | BillingApi, FinancialReports(+Api), Metrics, ReportReconciliation | 44/47 - 3 tests pin the old 10-line report contract | 20:24:35-20:28:58 |
| e_statements_documents.log | BillingStatementsApi, BillingDocumentService | **49/49** | 20:28:58-20:33:28 |
| f_builder_templates_checkout.log | BillingDocumentBuilder, FinancialDocumentTemplateVersion, CheckoutTests | **63/63** | 20:33:28-20:35:31 |
| d2b_billing_api_reports_rerun.log | d2 group + LateNoShowFeeLedgerTests, after updating the 3 tests to 12 lines | **52/52** | 20:35:59-20:40:54 |

Test changes to existing files: `FinancialReportsTests` (2 assertions) and `FinancialReportsApiTests` (1) now expect the brief's 12 lines (two zero fee lines); nothing else loosened. Log secret scan clean.

## Coverage (brief rev2 section 10)
- **Owner priorities**: atomic no-show + fee and rollback together (T-F12: conflict injected on every save -> appointment Scheduled, no entry, no account; next pass commits both); payment race both orders (T-F11: payment commits inside the job's attempt -> job retries after re-read, entries Charge, Payment, NoShowFee contiguous, verification Consistent; payment held after its version read while the fee commits -> payment 409 `ConcurrencyConflictException`, reload and pay succeeds, Consistent); **disable-wins with fee on** -> no ledger entry, no account; **manual-wins with fee on** -> no fee, no entry (job-wins -> exactly one fee; a later manual request adds nothing); check-in first -> no fee.
- T-F1, T-F14, T-3 and T-9 with fee: one system fee at +45 with no notice, reruns post nothing; account opened by the system with its audit.
- T-14 (off / on-then-off / amount 30 then 40 each kept), T-16c (fee on, automatic off: none).
- T-F2/T-F3/T-F4: balance +25; partial and full payment applied to the fee; reverse refused while paid (`charge_has_payments`); payments reversed (released), then fee reversed; balance back to 0; Consistent at every step; a reversed fee is never re-posted. Verification findings for a fee without an appointment and two fees per appointment (unit).
- T-F5: statement preview has the fee line (kind NoShowFee, 25.00), balance 25.00 and the fee as an open item.
- T-F6/T-F7: production figures identical before, after payment and after reversal; `NoShowFees` 25, `NoShowFeeReversals` -25, Unclassified 0, reconciled; the payment of the fee counts in collections; balances report moves with fee and payment and reconciles.
- T-F10 (API): FrontDesk and Dentist 403, one `BillingReversalRefused` each, ledger unchanged, no amount or name in the audit; Billing and OfficeManager reverse (balance 0).
- T-19 fee part: distinctive name absent from fee entries, billing audits and job log.

## Findings, deviations and items for the owner
- **S3-D1 (owner decision)**: the brief (8.4, T-F8) expected no checkout change, but the existing rule OD-25 asks for a financial decision whenever the account owes anything. An unpaid fee therefore adds the `financial` item to the patient's next checkout. It is not a block (e.g. "send statement" resolves it without paying). Product left unchanged; T-F8 now pins that the fee adds only that item and that it resolves without payment. Options: (a) keep - the fee is a balance like any other (recommended); (b) exclude NoShowFee from the OD-25 trigger.
- **Drill (deviation)**: the fee lines appear in the reports' whole-ledger reconciliation; the existing drill serves production and collections lines only, so the fee lines are not drillable. Brief 8.4 said they would drill; not built (would be a new drill mode).
- **T-F9**: no import can create a fee by design - the only ledger import (opening balances) has no kind field and writes Adjustments. No test added.
- **T-F13 service side**: the fee is built from the appointment's own patient (account loaded by that patient, checked before staging); the trigger refusal is S1 `LateNoShowSchemaTests`.
- **Report contract**: two new lines change the line list (10 -> 12) while the report `definitionVersion` stays 1; the client labels for the two lines come in S4 (an unknown line currently falls back to its id).
- **Statement wording**: the statement line carries kind `NoShowFee`; the readable label "No-show fee" on the rendered document and the ledger screen is S4 (client).
- Not run: any wider regression (deferred to ALV-N028); client tests (S4).
- Still open for S3b (owner decision 2): server-side Late flag, `LateNoticeState`, "No-show (automatic)" history label, and deviation c (`IsLate` signature + views agree).
