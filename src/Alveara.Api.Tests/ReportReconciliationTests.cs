using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Xunit;
using Alveara.Api.Architecture.Billing;
using Alveara.Api.Architecture.Reporting;
using Alveara.Api.Data;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 7, case 12.02 (N27-S7-05): the production and collections report totals reconcile with their ledger transactions over ONE fixed period
/// (March 2025, practice time), with every entry made through the real billing service at a chosen moment. Each total is checked against the transaction
/// types and the date basis that define it (BillingEntries.RecordedAtUtc in [start of 1 March, start of 1 April) practice time): the in-period charge, payments,
/// payment reversal, refund and adjustment are counted in their own lines; a charge and a payment one minute before the period and a payment at exactly the
/// period's end are not. The expected figures are written out below, then cross-checked with an independent SQL sum of the ledger. No product change.
/// </summary>
public class ReportReconciliationTests : CompletionTestBase
{
    private static DateTimeOffset Local(int month, int day, int hour, int minute) => Clock.FromPracticeLocal(new DateTime(2025, month, day, hour, minute, 0));

    private Task<T> BillAt<T>(DateTimeOffset at, Func<BillingService, Task<T>> action) => WithDb(db => action(new BillingService(db, new RunningClock(at))));

    private ReportFilterResolver Resolver(AlveraDbContext db) => new(db, Clock, Options.Create(new ReportOptions()));
    private static ProductionReportService Production(AlveraDbContext db) => new(db, Clock, Options.Create(new ReportOptions()), NullLogger<ProductionReportService>.Instance);
    private static CollectionsReportService Collections(AlveraDbContext db) => new(db, Clock, NullLogger<CollectionsReportService>.Instance);

    [Fact]
    public async Task Production_and_collections_over_a_fixed_period_equal_their_ledger_transactions_and_leave_out_entries_just_outside_it()
    {
        var ann = await BillablePlanAsync();                 // one completed procedure (fee 100) for Ann
        var bo = await BillablePlanAsync(Bo);                // one for Bo, charged just before the period

        // just before the period: Bo's charge and a 7 cash payment at 28 Feb 23:59 practice time
        await BillAt(Local(2, 28, 23, 59), s => s.RecordChargeAsync(Bo, new ChargeInput(bo.Completed, "before-charge"), S.Actor, default));
        var boAccount = await Bill(s => s.GetAccountAsync(Bo, default));
        await BillAt(Local(2, 28, 23, 59), s => s.RecordPaymentAsync(Bo, new PaymentInput(7m, "Cash", null, boAccount.RowVersion, "before-pay"), S.Actor, default));

        // in the period (Ann): charge 100; cash 60; card 40 then reversed; refund 10 of the cash; a +5 adjustment
        var a = await BillAt(Local(3, 10, 9, 0), s => s.RecordChargeAsync(Ann, new ChargeInput(ann.Completed, "in-charge"), S.Actor, default));
        a = await BillAt(Local(3, 12, 9, 0), s => s.RecordPaymentAsync(Ann, new PaymentInput(60m, "Cash", null, a.RowVersion, "in-cash"), S.Actor, default));
        a = await BillAt(Local(3, 13, 9, 0), s => s.RecordPaymentAsync(Ann, new PaymentInput(40m, "Card", null, a.RowVersion, "in-card"), S.Actor, default));
        var card = a.Entries.Single(e => e.Kind == "Payment" && e.Amount == -40m).EntryNumber;
        var cash = a.Entries.Single(e => e.Kind == "Payment" && e.Amount == -60m).EntryNumber;
        a = await BillAt(Local(3, 13, 10, 0), s => s.ReverseEntryAsync(Ann, new ReversalInput(card, "Entered in error", a.RowVersion, "in-rev"), S.Actor, default));
        a = await BillAt(Local(3, 14, 9, 0), s => s.RefundPaymentAsync(Ann, new RefundInput(cash, 10m, "Cash", "Patient request", a.RowVersion, "in-refund"), S.Actor, default));
        a = await BillAt(Local(3, 15, 9, 0), s => s.RecordAdjustmentAsync(Ann, new AdjustmentInput(5m, "Late fee", a.RowVersion, "in-adj"), S.Actor, default));

        // exactly at the period's end (1 April 00:00, exclusive): a 3 cash payment
        await BillAt(Local(4, 1, 0, 0), s => s.RecordPaymentAsync(Ann, new PaymentInput(3m, "Cash", null, a.RowVersion, "after-pay"), S.Actor, default));

        await using var db = Fixture.CreateContext();
        var filter = await Resolver(db).ResolveAsync(new ReportFilterInput("2025-03-01", "2025-03-31", null, null), default);
        Assert.Equal((Local(3, 1, 0, 0), Local(4, 1, 0, 0)), (filter.StartUtc, filter.EndUtc));   // the date basis: [start of the first day, start of the day after the last)

        var production = (await Production(db).RunAsync(filter, S.Actor, default)).Data!;
        Assert.Equal((1, 100m, 0m, 100m), (production.ChargeEntries, production.GrossCharges, production.ChargesReversed, production.NetProduction));   // Bo's charge one minute earlier is not production

        var collections = (await Collections(db).RunAsync(filter, S.Actor, default)).Data!;
        Assert.Equal((2, 100m, 40m, 10m, 50m), (collections.PaymentEntries, collections.PaymentsReceived, collections.PaymentsReversed, collections.Refunded, collections.NetCollections));   // the 7 before and the 3 at the end are not

        // cross-check with an independent sum of the ledger by type over the same instants (no report code): charges +100; payments -100, a reversal +40, a refund +10
        var ledger = await db.BillingEntries.AsNoTracking().Where(e => e.RecordedAtUtc >= filter.StartUtc && e.RecordedAtUtc < filter.EndUtc).ToListAsync();
        Assert.Equal(100m, ledger.Where(e => e.Kind == "Charge").Sum(e => e.Amount));
        Assert.Equal(-100m, ledger.Where(e => e.Kind == "Payment").Sum(e => e.Amount));
        // each reported component against its own ledger entries (review: not only against the constants above)
        var payments = ledger.Where(e => e.Kind == BillingKinds.Payment).ToList();
        var paymentIds = payments.Select(e => e.Id).ToHashSet();
        var chargeIds = ledger.Where(e => e.Kind == BillingKinds.Charge).Select(e => e.Id).ToHashSet();
        var paymentReversals = ledger.Where(e => e.Kind == BillingKinds.Reversal && e.ReversesEntryId is Guid r && paymentIds.Contains(r)).ToList();
        var chargeReversals = ledger.Where(e => e.Kind == BillingKinds.Reversal && e.ReversesEntryId is Guid r && chargeIds.Contains(r)).ToList();
        var refunds = ledger.Where(e => e.Kind == BillingKinds.Refund).ToList();
        var adjustments = ledger.Where(e => e.Kind == BillingKinds.Adjustment).ToList();
        Assert.Equal(production.GrossCharges, ledger.Where(e => e.Kind == BillingKinds.Charge).Sum(e => e.Amount));   // gross charges
        Assert.Equal(production.ChargeEntries, chargeIds.Count);
        Assert.Equal(production.ChargesReversed, -chargeReversals.Sum(e => e.Amount));
        Assert.Equal(collections.PaymentsReceived, -payments.Sum(e => e.Amount));                                   // payments received (stored negative)
        Assert.Equal(collections.PaymentEntries, payments.Count);
        var cardReversal = Assert.Single(paymentReversals);                                                         // the reversal of the card payment
        Assert.Equal(payments.Single(e => e.Amount == -40m).Id, cardReversal.ReversesEntryId);
        Assert.Equal(collections.PaymentsReversed, cardReversal.Amount);
        var cashRefund = Assert.Single(refunds);                                                                    // the refund from the cash payment
        Assert.Equal(payments.Single(e => e.Amount == -60m).Id, cashRefund.RefundsEntryId);
        Assert.Equal(collections.Refunded, cashRefund.Amount);
        Assert.Equal(collections.NetCollections, -payments.Sum(e => e.Amount) - cardReversal.Amount - cashRefund.Amount);
        Assert.Equal(5m, Assert.Single(adjustments).Amount);                                                        // the adjustment: in the ledger, in neither report
        Assert.Equal(production.NetProduction, ledger.Where(e => e.Kind == BillingKinds.Charge).Sum(e => e.Amount) + chargeReversals.Sum(e => e.Amount));
        Assert.Equal(production.NetProduction - collections.NetCollections + 5m, ledger.Sum(e => e.Amount));       // net change in the period: production - collections + the adjustment
        Assert.Equal(6, ledger.Count);                                                                             // charge, two payments, reversal, refund, adjustment
        Assert.Equal(3, await db.BillingEntries.CountAsync(e => e.RecordedAtUtc < filter.StartUtc || e.RecordedAtUtc >= filter.EndUtc));   // the three just outside
    }
}
