# ALV-N032 R01: next-story impact

- **ALV-N028:**
  - rows N32-1 to N32-6 in `.alveara/PROGRAM_REGRESSION_LEDGER.md`;
  - run the new spec with its own config: `-InjectedClockUtc 2030-01-14T13:30:00Z -ClockControl -LateNoShowPollSeconds 3` and an **absolute** `-OutputDir`;
  - the preflight also owes U-111, U-112 and U-113 (assigned by the owner).
- **Any new appointment state or replacement path** must keep `LateArrival.IsWaiting`/`IsLate`, `LateNoticeState.Of` and its `Waiting` query, and the job's `WaitingToday` in step: one rule, its query form, and the job's candidate query.
- **Any new billing kind** must decide where it stands relative to `BillingKinds.IsChargeable`, the financial ledger lines (`FinancialLines`) and the two ledger triggers that now accept `NoShowFee` wherever they accept `Charge`. A drifted trigger stops the migration with 51328.
- **Any new notification kind** must re-create the guard trigger and the kind and shape checks, as `AddLateArrivalAndNoShow` did.
- **Statements and receipts:** the frozen templates print the kind code. A new kind needs a print label in `FinancialDocumentPdf.PrintLabels`, or a new template version.
- **Walkthroughs that need time to pass:** use `-ClockControl`, and a session-day arrangement when recipients depend on "signed in today", because sign-in stamps the real clock.
