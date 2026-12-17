# ALV-N032 S4 results (2026-12-11)

Session CC-20261123-q4vn. Scope (owner, 2026-12-11): the remaining labels, the calendar and board badges, the settings panel, the notification states, and a real-backend walkthrough of the opt-in safeguard, late arrival, automatic no-show, fee posting and reversal, and a consistent ledger after reversal. Also: keep the Late badge on an undone check-in, with a focused test for the job's distinction, disclosed as intentional. The S3b failed runs and their corrections stay in `../s3b/`. The push stays on hold.

## Owner decision recorded: undone check-in (intentional)

When a check-in is undone and the appointment is waiting again past the late threshold, the calendar and board show **Late**, so staff see it needs attention. The job never sends a late notice for it, never marks it a no-show and never charges a fee, even with both switches on. The job leaves any appointment that was ever checked in to staff (S2 rule: an undone check-in keeps its CheckedIn event).

Proof:
- Server test `LateNoShowViewsTests.An_undone_check_in_shows_Late_again_but_the_job_posts_no_notice_no_show_or_fee_for_it`, with auto no-show and the $25 fee on. At +31: Late is true on the calendar and the board; the pass result is 0 notices, 0 no-shows and 0 fees; the appointment is still Scheduled; there are no fee entries and no late notice.
- Client vitest "an undone check-in waiting again past the threshold shows Late too".

## What was built

| Area | Change |
|---|---|
| Ledger screen | Entry column "No-show fee"; details "No-show fee - appointment 01/14/2030 9:00 AM" (the practice's date format and the app's short time); "Paid $x, open $y" like a charge; Reverse for anyone who may change the account. The account entry gains `appointmentStartUtc` (server `BillingEntryView`, optional and additive). |
| Payments | A fee is open like a charge in the payment, apply and move forms (`isChargeable`), labelled "Entry n: No-show fee - appointment ...". |
| Reverse dialog | "Reverse no-show fee 1 ($25.00)" and "No-show fee 1 reversed. Balance owed is now $0.00." (previously the raw code would have shown). |
| Statements and receipts | Screen: the kind reads "No-show fee". Stored content: the open-charge and receipt-application rows of a fee carry the item "No-show fee" (a fee has no procedure). PDF: the frozen templates print the kind code and show an item only when it has a procedure code, so `FinancialDocumentPdf.PrintLabels` maps both for printing only. Stored content keeps the code `NoShowFee`. No document issued before ALV-N032 can contain a fee, so no existing document prints differently (pinned by `Print_labels_leave_content_without_a_fee_unchanged`). The CSV export keeps the code, as for every kind. |
| Reports | Lines "No-show fees" and "No-show fees reversed"; both the production and the collections reconciliation open them (the S3b drill); the drill's Kind column reads "No-show fee". |
| Calendar and board | `LateBadge`: a clock icon (aria-hidden) plus the word "Late", never colour alone; the calendar block's accessible name gains ", late"; the board card says "Late - The patient has not arrived." Both come only from the server's `late` flag. |
| History | The server's label is shown: "No-show (automatic)" with actor "System". |
| Notifications | A late notice reads "A patient is late for an appointment", with a state badge: "Not arrived yet" (Open), "Rescheduled" or "Resolved". Confirmation reminders keep their own words (`noticeState.ts`). |
| Settings panel | "Late arrivals and no-shows" on the Calendar and reminders tab: late minutes, the automatic no-show switch and minutes, the fee switch and amount. The effect is stated in words before saving; "On since ..." shows the cutoff; the server's rules are checked first and the server's field errors appear beside their boxes; a stale version shows the shared conflict banner. Both switches stay off until turned on. |
| Runner | `scripts/Invoke-RealBackendWalkthrough.ps1 -LateNoShowPollSeconds` (opt-in, this run only; mirrors `-ConfirmationReminderPollSeconds`). |

## Runs

| Log | Scope | Result | Time |
|---|---|---|---|
| `a-views-undone-check-in.log` | LateNoShowViewsTests with the new test | **5/6**, see the correction below | 1.06 min |
| `a2-views-rerun.log` | LateNoShowViewsTests | 6/6 | 1.10 min |
| `b-client-focused.log` | client: billing, reports, calendar, flow, notifications, configuration, plus 11 neighbouring files | 586/586 (45 files) | 32 s |
| `c-fee-ledger-views.log` | LateNoShowFeeLedgerTests + LateNoShowViewsTests (2 new document tests) | 14/14 | 101 s |
| `d1-statements-documents.log` | BillingStatementsApi, BillingDocumentService | 49/49 | 278 s |
| `d2-builder-templates-pdf.log` | BillingDocumentBuilder, FinancialDocumentTemplateVersion, PdfEngine, BillingReceiptConcurrency | 58/58 | 75 s |
| `e-billing-api-service.log` | BillingApiTests, BillingServiceTests | 52/52 | 274 s |
| `f-tsc.log` | `tsc -p tsconfig.app.json --noEmit` | clean | |
| `g-client-full.log` | full client suite | **2,950/2,953**, see below | 221 s |
| `h-vite-build.log` | `vite build` | built | |
| `g2-client-full-rerun.log` | full client suite, final tree | **2,951/2,953**, see below | 221 s |
| `walkthrough-r1` .. `r3` | real backend | failed, see the corrections below | |
| `walkthrough-r4` | real backend | **5/5** (52.6 s) | |
| `walkthrough-r5` | real backend, final tree | **5/5** (52.4 s; 1 min 23 s including the build) | |

Secret scan of this folder: no 64-hex string, no token header or secret text. Each clock advance is in the run's `clock-advances.jsonl` (run id, times and minutes only).

### Corrections (failed runs kept)

- **a, 5/6.** A test-setup defect: the new test called check-in straight from Scheduled, which the product refuses ("A visit cannot go from scheduled to checked in"). It now uses the shared `WalkAsync`. a2 passed 6/6.
- **Full client run g, 3 failures.**
  - `BackupRecoveryPage` notification test: the known flaky U-072, not touched. It passed in g2.
  - `dateFormatGuard`: four of the seven components it flagged were mine - the new panel, plus the payment, apply and move forms, which now show a fee's appointment date through the open-charge label. **Fixed** by calling `useDateFormat()` in each.
  - The rest predate this work and are recorded as **U-113**:
    - `dateFormatGuard`: three components from ALV-N031 and ALV-N036.
    - `formPresentationGuard`: the U-110 forms, the ALV-N031 and ALV-N036 forms, and the new `LateNoShowSettingsPanel`. The allowlist was not edited (owner 2026-12-10: classification happens in the ALV-N028 preflight); the new panel follows its sibling `ReminderSettingsPanel`, an inline form on the same tab.
  - g2 on the final tree: 2,951/2,953, and the only failures are exactly the U-110 and U-113 items.
- **walkthrough-r1:** the setup tried to move the desk's session onto the injected day with an UPDATE. The audit table guard 51301 refuses that (a session's identity never changes), and that guard is correct. Replaced by an INSERT (see the arrangement below).
- **walkthrough-r2 and r3:** spec timing. The clock jumped from 07:30 straight to Ann +35, but late notices go out only between +10 and +30 (past +30 an appointment is a no-show candidate, not a late notice). The spec now stops at 08:15 for the notice, then goes to 08:35. r3 only added full output capture, to look for the cause.

### Walkthrough arrangement (disclosed)

A sign-in stamps its session with the **real** clock (2026). The job counts front-desk staff "signed in on the practice's today" on the **injected** clock (2030-01-14). In production both are the real clock. The spec therefore **adds** one `AuditSessions` row for the desk on the injected day: the record a 07:30 sign-in would make there. Nothing existing is changed and the guard is respected. The `/notifications` screen and the bell then read the desk's real notices.

## Walkthrough checks (r5)

1. **Opt-in safeguard.** With both switches off: at 08:15 the desk has one Open, Important late notice for Ann; at 08:35 (+35) Ann is still Scheduled and has no account entries. The admin turns automatic no-show and a $25.00 fee on in the panel. "On since 01/14/2030 ... 8:35" is shown, and the server returns a cutoff of 2030-01-14T14:35Z. At 08:40 Ann, who started before the cutoff, is still Scheduled with no fee.
2. **Late arrival.** At 09:10: Bo's calendar block shows the Late badge and its accessible name includes ", late"; Bo's board card shows Late and "The patient has not arrived."; the desk has two Open notices (Ann and Bo) and an Important count of 2; the notification page shows "Not arrived yet".
3. **Automatic no-show and fee.** At 09:31: Bo is NoShow. The history row "No-show (automatic)" shows "System" as the actor. Bo's notice is Resolved and Ann's stays Open (Important count 1). Bo's ledger row reads "No-show fee - appointment 01/14/2030 9:00 AM", $25.00, recorded by "System (automatic no-show)"; balance 25. Ann is still Scheduled.
4. **Reversal and consistent ledger.** The admin opens "Reverse no-show fee 1 ($25.00)". With a reason the screen says "No-show fee 1 reversed. Balance owed is now $0.00." and the Reverse button disappears. Server: entries NoShowFee and Reversal, balance 0, `billing/verification` consistent. Production report: NoShowFees 25, NoShowFeeReversals -25, reconciled, net production 0. The drill of NoShowFees gives 1 entry, $25.

## Deviations and limits

1. **Label format.** The brief's example "05 Feb 2030 09:00" is shown in the app's own format ("01/14/2030 9:00 AM", following the practice's date-format setting). The server's billing timeline (S3) keeps its own "dd MMM yyyy HH:mm" text, so the timeline and the ledger word the time differently.
2. **No verification panel in the client.** The brief's "verification panel Consistent" is checked through the server's `billing/verification` result, as the other billing walkthroughs do. The client has no such panel.
3. **Report lines in the browser.** The walkthrough checks the report lines and the drill through the API; their screen wording and drill links are covered by vitest.
4. **Reason required: not proven by this walkthrough.** The spec's step "submit without a reason" only asserts that some text containing "reason" is visible in the dialog. That is too weak to prove the refusal, so it is not counted. The rule is unchanged existing behaviour (the reversal route, D-8 brief 8.3) and is covered by the existing billing tests.
5. **Late notice content.** The notice carries no patient or appointment link (S2 design: ids only, no patient details), so the notification page shows the kind, the state and the time.

## Not in S4 (S5)

Negative controls, the handoff package and the review.
