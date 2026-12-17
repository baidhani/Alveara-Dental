using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Alveara.Api.Architecture.Billing;
using Alveara.Api.Architecture.Reporting;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Architecture.Scheduling.Checkout;
using Alveara.Api.Data;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N032 S3: where a posted no-show fee flows (brief rev2 section 8.4). It is paid like a charge (D-5), reversed only once nothing is applied to it, leaves the ledger
/// verification Consistent at every step, shows on the statement, has its own lines in the financial ledger (never production, never collections), and does not block a
/// later visit's checkout. T-F2, T-F3, T-F4, T-F5, T-F6, T-F7, T-F8.
/// </summary>
public class LateNoShowFeeLedgerTests : LateNoShowFeeTestBase
{
    private async Task<(AppointmentView Appointment, int FeeNumber)> PostedFeeAsync()
    {
        var a = await BookAsync();
        Assert.Equal(1, (await NoShowPassAsync()).FeesPosted);
        return (a, (await FeesForAsync(a.Id)).Single().EntryNumber);
    }

    private Task<BillingAccountView> AccountAsync() => Fees(s => s.GetAccountAsync(Ann, default));

    // ---------- T-F2, T-F3, T-F4 ----------

    [Fact]
    public async Task The_fee_is_paid_like_a_charge_cannot_be_reversed_while_paid_and_the_ledger_stays_consistent_throughout()
    {
        var (_, fee) = await PostedFeeAsync();
        var account = await AccountAsync();
        Assert.Equal((Fee, Fee), (account.BalanceOwed, account.OpenChargeTotal));                        // T-F2: +amount; open like a charge
        await AssertConsistentAsync(Ann);

        account = await Fees(s => s.RecordPaymentAsync(Ann, new PaymentInput(10m, "Cash", null, account.RowVersion, "pay-part", [new AllocationInput(fee, 10m)]), S.Actor, default));
        Assert.Equal((15m, 15m), (account.BalanceOwed, account.Standing!.Single(x => x.EntryNumber == fee).OpenAmount));
        await AssertConsistentAsync(Ann);
        account = await Fees(s => s.RecordPaymentAsync(Ann, PaymentOf(15m, account.RowVersion!, "pay-rest"), S.Actor, default));   // oldest-open-first: the fee
        Assert.Equal((0m, 25m), (account.BalanceOwed, account.Standing!.Single(x => x.EntryNumber == fee).PaidAmount));
        await AssertConsistentAsync(Ann);

        var refused = await RefusedBilling(() => Fees(s => s.ReverseEntryAsync(Ann, new ReversalInput(fee, "Waived", account.RowVersion, "rev-fee-1"), S.Actor, default)));
        Assert.Equal("charge_has_payments", refused.Code);

        account = await Fees(s => s.ReverseEntryAsync(Ann, new ReversalInput(3, "Paid on the wrong visit", account.RowVersion, "rev-pay-2"), S.Actor, default));   // releases its 15
        account = await Fees(s => s.ReverseEntryAsync(Ann, new ReversalInput(2, "Paid on the wrong visit", account.RowVersion, "rev-pay-1"), S.Actor, default));   // releases its 10
        await AssertConsistentAsync(Ann);
        account = await Fees(s => s.ReverseEntryAsync(Ann, new ReversalInput(fee, "Waived by the office manager", account.RowVersion, "rev-fee-2"), S.Actor, default));
        Assert.Equal(0m, account.BalanceOwed);                                                        // T-F2: back
        Assert.True(account.Standing!.Single(x => x.EntryNumber == fee).IsReversed);
        await AssertConsistentAsync(Ann);
        Assert.Equal(0, (await NoShowPassAsync()).FeesPosted);                                         // a reversed fee is never re-posted
    }

    [Fact]
    public async Task Verification_reports_a_fee_without_an_appointment_and_two_fees_for_one_appointment()
    {
        var appointment = Guid.NewGuid();
        var findings = BillingLedgerMath.Verify(
            [new LedgerEntry(1, BillingKinds.NoShowFee, 25m, null), new LedgerEntry(2, BillingKinds.NoShowFee, 25m, null, AppointmentId: appointment),
             new LedgerEntry(3, BillingKinds.NoShowFee, 25m, null, AppointmentId: appointment)], []);
        Assert.Contains("No-show fee 1 has no appointment.", findings);
        Assert.Contains(findings, f => f.StartsWith("An appointment has 2 no-show fees (entries 2, 3)"));
        Assert.Empty(BillingLedgerMath.Verify([new LedgerEntry(1, BillingKinds.NoShowFee, 25m, null, AppointmentId: appointment), new LedgerEntry(2, BillingKinds.Payment, -25m, null)],
            [new LedgerAllocation(2, 1, 25m)]));                                                     // a payment applied to a fee is a valid allocation
    }

    // ---------- T-F5 statement ----------

    [Fact]
    public async Task The_statement_shows_the_fee_line_and_includes_it_in_the_balance_and_open_items()
    {
        var (_, fee) = await PostedFeeAsync();
        var preview = await Fees(s => s.PreviewDocumentAsync(Ann, new DocumentPreviewInput("Statement", null), default));
        var statement = preview.Statement!;
        var line = Assert.Single(statement.Lines);
        Assert.Equal((fee, BillingKinds.NoShowFee, "25.00"), (line.Number, line.Kind, line.Amount));
        Assert.Equal("25.00", statement.Balance);
        Assert.Contains(statement.OpenCharges, o => o.Number == fee);
    }

    [Fact]
    public async Task The_account_carries_the_fees_appointment_time_and_documents_name_the_fee_as_an_item_and_in_print()
    {
        // S4: the ledger screen's label needs the appointment start; the statement and receipt name the fee (no procedure); the frozen templates print it in words
        var (appointment, fee) = await PostedFeeAsync();
        var account = await AccountAsync();
        Assert.Equal(appointment.StartUtc, account.Entries.Single(e => e.EntryNumber == fee).AppointmentStartUtc);

        var statement = (await Fees(s => s.PreviewDocumentAsync(Ann, new DocumentPreviewInput("Statement", null), default))).Statement!;
        var open = Assert.Single(statement.OpenCharges);
        Assert.Equal(((string?)null, (string?)"No-show fee"), (open.ProcedureCode, open.ProcedureDescription));
        Assert.Equal(BillingKinds.NoShowFee, Assert.Single(statement.Lines).Kind);                   // stored content keeps the code
        var print = FinancialDocumentPdf.PrintLabels(statement);
        Assert.Equal("No-show fee", Assert.Single(print.Lines).Kind);
        Assert.Equal(("No-show fee", ""), (print.OpenCharges[0].ProcedureCode, print.OpenCharges[0].ProcedureDescription));

        account = await Fees(s => s.RecordPaymentAsync(Ann, PaymentOf(25m, account.RowVersion!, "pay-fee-doc"), S.Actor, default));
        var receipt = (await Fees(s => s.PreviewDocumentAsync(Ann, new DocumentPreviewInput("Receipt", 2), default))).Receipt!;
        var applied = Assert.Single(receipt.Applications);
        Assert.Equal((fee, (string?)"No-show fee"), (applied.ChargeNumber, applied.ProcedureDescription));
        Assert.Equal("No-show fee", Assert.Single(FinancialDocumentPdf.PrintLabels(receipt).Applications).ProcedureCode);
    }

    [Fact]
    public void Print_labels_leave_content_without_a_fee_unchanged()
    {
        var line = new DocumentLine(1, BillingKinds.Charge, "10.00", "10.00", "D0120", "Exam", null, null, "2030-01-14T15:00:00Z", null, null, null);
        var open = new DocumentOpenCharge(1, "D0120", "Exam", "10.00", "0.00", "10.00", "2030-01-14T15:00:00Z", 0, "Current");
        var party = new DocumentParty(Guid.Empty, "Ann Lee", true);
        var s = new StatementContent("Statement", 5, "2030-01-14T16:00:00Z", "USD", party, party, [line], [open], [], new DocumentAging("10.00", "0.00", "0.00", "0.00"), "10.00", "10.00", "0.00");
        var printed = FinancialDocumentPdf.PrintLabels(s);
        Assert.Equal(s.Lines, printed.Lines);
        Assert.Equal(s.OpenCharges, printed.OpenCharges);
    }

    // ---------- T-F6, T-F7 reports ----------

    private async Task<ReportFilter> TestDayAsync(AlveraDbContext db) =>
        await new ReportFilterResolver(db, JobClock, Options.Create(new ReportOptions())).ResolveAsync(new ReportFilterInput("2030-01-14", "2030-01-14", null, null), default);

    private async Task<(ProductionData Production, CollectionsData Collections, BalancesData Balances)> ReportsAsync()
    {
        await using var db = Fixture.CreateContext();
        var filter = await TestDayAsync(db);
        var production = (await new ProductionReportService(db, JobClock, Options.Create(new ReportOptions()), NullLogger<ProductionReportService>.Instance).RunAsync(filter, S.Actor, default)).Data;
        var collections = (await new CollectionsReportService(db, JobClock, NullLogger<CollectionsReportService>.Instance).RunAsync(filter, S.Actor, default)).Data;
        var balances = (await new BalancesReportService(db, JobClock, Options.Create(new ReportOptions()), NullLogger<BalancesReportService>.Instance).RunAsync(filter, S.Actor, default)).Data;
        return (production, collections, balances);
    }

    private static decimal Line(FinancialLedgerLines ledger, string line) => ledger.Lines.Single(l => l.Line == line).Amount;

    [Fact]
    public async Task The_fee_has_its_own_ledger_lines_is_never_production_and_a_payment_of_it_is_a_collection()
    {
        var before = await ReportsAsync();
        var (_, fee) = await PostedFeeAsync();
        var account = await AccountAsync();
        account = await Fees(s => s.RecordPaymentAsync(Ann, PaymentOf(25m, account.RowVersion!, "pay-fee"), S.Actor, default));
        var paid = await ReportsAsync();
        account = await Fees(s => s.ReverseEntryAsync(Ann, new ReversalInput(2, "Wrong patient", account.RowVersion, "rev-pay"), S.Actor, default));
        await Fees(s => s.ReverseEntryAsync(Ann, new ReversalInput(fee, "Waived", account.RowVersion, "rev-fee"), S.Actor, default));
        var after = await ReportsAsync();

        foreach (var r in new[] { paid.Production, after.Production })                               // T-F7: production identical before and after
            Assert.Equal((before.Production.ChargeEntries, before.Production.GrossCharges, before.Production.ChargesReversed, before.Production.NetProduction),
                (r.ChargeEntries, r.GrossCharges, r.ChargesReversed, r.NetProduction));
        Assert.Equal((Fee, 0m, -25m), (Line(paid.Production.Ledger, FinancialLines.NoShowFees), Line(paid.Production.Ledger, FinancialLines.NoShowFeeReversals), Line(paid.Production.Ledger, FinancialLines.Payments)));
        Assert.Equal((Fee, -Fee), (Line(after.Production.Ledger, FinancialLines.NoShowFees), Line(after.Production.Ledger, FinancialLines.NoShowFeeReversals)));
        Assert.Equal(0m, Line(after.Production.Ledger, FinancialLines.Unclassified));
        Assert.True(after.Production.Ledger.Reconciled);
        Assert.Equal((before.Collections.PaymentsReceived + 25m, 1), (paid.Collections.PaymentsReceived, paid.Collections.PaymentEntries - before.Collections.PaymentEntries));
        Assert.True(after.Collections.Ledger.Reconciled);
        Assert.Equal(before.Balances.LedgerChange + Fee - 25m, paid.Balances.LedgerChange);          // the fee and its payment both move the balances
        Assert.True(paid.Balances.Reconciled);
        Assert.DoesNotContain(FinancialLines.NoShowFees, FinancialLines.Production);
        Assert.DoesNotContain(FinancialLines.NoShowFees, FinancialLines.Collections);
    }

    private async Task<FinancialPage> DrillAsync(string reportId, string line, Guid? provider = null, string? method = null)
    {
        await using var db = Fixture.CreateContext();
        var filter = await TestDayAsync(db);
        return await new FinancialDrillService(db, Options.Create(new ReportOptions()), NullLogger<FinancialDrillService>.Instance)
            .EntriesAsync(reportId, filter, new FinancialDrillCriteria(line, method, provider, null, null, null), S.Actor, default);
    }

    [Fact]
    public async Task The_fee_lines_drill_down_from_either_report_to_the_entries_that_make_their_amount_and_refuse_a_provider_or_method()
    {
        // S3b (owner 2026-12-11): the approved drill-down for NoShowFees and NoShowFeeReversals; Total and TotalAmount equal the reconciliation cell.
        var (_, fee) = await PostedFeeAsync();
        foreach (var report in new[] { ReportIds.Production, ReportIds.Collections })
        {
            var fees = await DrillAsync(report, FinancialLines.NoShowFees);
            Assert.Equal((1, Fee), (fees.Total, fees.TotalAmount));
            Assert.Equal((fee, BillingKinds.NoShowFee, FinancialLines.NoShowFees), (fees.Rows[0].EntryNumber, fees.Rows[0].Kind, fees.Rows[0].Line));
            Assert.Equal((0, 0m), ((await DrillAsync(report, FinancialLines.NoShowFeeReversals)).Total, (await DrillAsync(report, FinancialLines.NoShowFeeReversals)).TotalAmount));
        }

        var account = await AccountAsync();
        await Fees(s => s.ReverseEntryAsync(Ann, new ReversalInput(fee, "Waived", account.RowVersion, "rev-fee-drill"), S.Actor, default));
        var reversals = await DrillAsync(ReportIds.Collections, FinancialLines.NoShowFeeReversals);
        Assert.Equal((1, -Fee, FinancialLines.NoShowFeeReversals), (reversals.Total, reversals.TotalAmount, Assert.Single(reversals.Rows).Line));
        Assert.Equal(-Fee, (await DrillAsync(ReportIds.Production, FinancialLines.NoShowFeeReversals)).TotalAmount);

        var byProvider = await Assert.ThrowsAsync<ReportException>(() => DrillAsync(ReportIds.Production, FinancialLines.NoShowFees, provider: Guid.Empty));
        var byMethod = await Assert.ThrowsAsync<ReportException>(() => DrillAsync(ReportIds.Collections, FinancialLines.NoShowFees, method: "Cash"));
        Assert.Equal(("filter_not_supported", 400, "filter_not_supported", 400), (byProvider.Code, byProvider.StatusCode, byMethod.Code, byMethod.StatusCode));
        var bad = await Assert.ThrowsAsync<ReportException>(() => DrillAsync(ReportIds.Production, "NoShowFeez"));
        Assert.Equal("invalid_line", bad.Code);
        Assert.Contains(FinancialLines.NoShowFees, bad.Message);
    }

    // ---------- T-F8 checkout ----------

    /// <summary>
    /// The brief (8.4) expected no change here; the existing rule OD-25 asks for a financial decision whenever the account owes anything, so an unpaid fee is treated like
    /// any other balance: the later visit gets the financial item (first run a_fee_tests.log failed on exactly this; owner decision S3-D1, 2026-12-11: option (a), keep this behaviour). This pins what is true
    /// today: the fee adds only that one item, it is resolvable without paying the fee (send a statement), and once resolved the visit is ready like a fee-free one.
    /// </summary>
    [Fact]
    public async Task A_fee_on_an_earlier_appointment_is_one_financial_decision_at_a_later_checkout_and_does_not_block_it()
    {
        await PostedFeeAsync();
        var annVisit = await BookAsync(13, 0);
        var boVisit = await BookAsync(13, 0, Bo, S.ProviderB, S.Op2);
        JobClock.Now = Local(13, 5);
        var readiness = new List<CheckoutReadiness>();
        foreach (var v in new[] { annVisit, boVisit })
        {
            await S.WalkAsync(v, VisitStates.CheckedOut, JobClock);
            await using var db = Fixture.CreateContext();
            readiness.Add(await new CheckoutEvaluator(db, JobClock).EvaluateAsync(v.Id, default));
        }
        Assert.Equal(readiness[1].OpenItemCodes.Append(CheckoutItems.Financial).Order(), readiness[0].OpenItemCodes.Order());   // only the financial item is added

        await using (var db = Fixture.CreateContext())
            await new CheckoutRecorder(db, JobClock, PolicyTestSupport.Defaults()).RecordAsync(annVisit.Id, CheckoutItems.Financial, new(CheckoutOutcomes.SendStatement, null, null),
                S.DeskUser, Architecture.Identity.Role.FrontDesk, $"fin-{annVisit.Id:N}", default);
        await using var check = Fixture.CreateContext();
        var after = await new CheckoutEvaluator(check, JobClock).EvaluateAsync(annVisit.Id, default);
        Assert.Equal(readiness[1].OpenItemCodes.Order(), after.OpenItemCodes.Order());                // resolved without paying the fee: same as the fee-free visit
    }
}
