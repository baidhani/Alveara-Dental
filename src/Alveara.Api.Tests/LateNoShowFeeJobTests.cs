using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Billing;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.LateNoShow;
using Alveara.Api.Architecture.Scheduling;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N032 S3: the no-show fee posted by the automatic no-show (brief rev2 sections 5.2 and 8.2; review R02 condition; owner S3 order). The no-show and the fee commit or roll
/// back together; disabling first and a manual no-show first both leave the ledger without a fee; a check-in first never gets a fee; the fee races a payment on the same account
/// under the account's row version and numbering; retries re-read and never duplicate. T-F1, T-F11, T-F12, T-F14, T-3/T-9 with the fee, T-14, T-16c, T-19 fee part.
/// </summary>
public class LateNoShowFeeJobTests : LateNoShowFeeTestBase
{
    // ---------- T-F1, T-F14, T-3, T-9 ----------

    [Fact]
    public async Task An_automatic_no_show_posts_one_system_fee_that_opens_the_account_and_reruns_add_nothing()
    {
        var a = await BookAsync();
        JobClock.Now = Local(9, 45);                                                                  // server down until +45 (T-9): no notice, one no-show, one fee
        var r = await PassAsync();
        Assert.Equal((0, 1, 1), (r.LateNotices, r.AutoNoShows, r.FeesPosted));
        for (var i = 0; i < 3; i++) Assert.Equal(0, (await PassAsync()).FeesPosted);                  // T-3 reruns

        await AssertNoShowWithFeeAsync(a.Id, Fee);
        await using var db = Fixture.CreateContext();
        var fee = Assert.Single(await db.BillingEntries.AsNoTracking().Where(e => e.PatientId == Ann).ToListAsync());
        var noShow = await db.AppointmentEvents.AsNoTracking().SingleAsync(e => e.AppointmentId == a.Id && e.EventType == AppointmentEventTypes.NoShow);
        Assert.Equal((BillingKinds.NoShowFee, 1, a.Id, BillingService.NoShowFeeKey(a.Id), noShow.Id), (fee.Kind, fee.EntryNumber, fee.AppointmentId!.Value, fee.IdempotencyKey, fee.CorrelationId!.Value));
        Assert.Null(fee.RecordedByUserId);
        var account = await db.BillingAccounts.AsNoTracking().SingleAsync(x => x.PatientId == Ann);
        Assert.Null(account.CreatedByUserId);                                                         // T-F14: opened by the system
        Assert.Equal(1, await db.AuditLogEntries.CountAsync(e => e.EventType == NoShowFeeAuditEvents.AccountOpened && e.TargetUserAccountId == account.Id && e.PerformedByUserAccountId == null));
        var posted = await db.AuditLogEntries.AsNoTracking().SingleAsync(e => e.EventType == NoShowFeeAuditEvents.Posted && e.TargetUserAccountId == account.Id);
        Assert.Null(posted.PerformedByUserAccountId);
        Assert.Contains("25.00", posted.Details);
        Assert.Contains(a.Id.ToString(), posted.Details);

        var view = await Fees(s => s.GetAccountAsync(Ann, default));
        Assert.Equal((Fee, BillingService.SystemRecorder), (view.BalanceOwed, Assert.Single(view.Entries).RecordedByName));
        var timeline = await Fees(s => s.GetTimelineAsync(Ann, default));
        Assert.Contains(timeline, t => t.Type == BillingKinds.NoShowFee && t.Summary == "No-show fee - appointment 14 Jan 2030 09:00" && t.AppointmentStartUtc is not null && t.ActorName == BillingService.SystemRecorder);
        await AssertConsistentAsync(Ann);
    }

    // ---------- T-14, T-16c ----------

    [Fact]
    public async Task No_fee_while_the_fee_is_off_switched_off_again_or_automatic_no_show_is_off_and_each_fee_keeps_its_own_amount()
    {
        await SettingsAsync(fee: false);
        var off = await BookAsync();
        Assert.Equal(1, (await NoShowPassAsync()).AutoNoShows);
        await AssertNoShowWithFeeAsync(off.Id, null);

        await SettingsAsync(fee: true, amount: 30m);
        await SettingsAsync(fee: false);                                                              // on, then off again
        var again = await BookAsync(10, 0, Bo, S.ProviderB, S.Op2);
        JobClock.Now = Local(10, 31);
        await PassAsync();
        await AssertNoShowWithFeeAsync(again.Id, null);

        await SettingsAsync(fee: true, amount: 30m);
        var first = await BookAsync(11, 0);
        JobClock.Now = Local(11, 31);
        await PassAsync();
        await SettingsAsync(amount: 40m);                                                             // amount changed between two no-shows
        var second = await BookAsync(12, 0, Bo, S.ProviderB, S.Op2);
        JobClock.Now = Local(12, 31);
        await PassAsync();
        await AssertNoShowWithFeeAsync(first.Id, 30m);
        await AssertNoShowWithFeeAsync(second.Id, 40m);
        await AssertNoShowWithFeeAsync(off.Id, null);                                                 // never posted later for an earlier no-show

        await SettingsAsync(auto: false);                                                             // T-16c: fee on, automatic off - never a fee
        var manualOnly = await BookAsync(14, 0);
        JobClock.Now = Local(16, 0);
        Assert.Equal((0, 0), ((await PassAsync()).AutoNoShows, (await PassAsync()).FeesPosted));
        Assert.Empty(await FeesForAsync(manualOnly.Id));
    }

    // ---------- R02 disable-wins and the manual and check-in races, fee on ----------

    [Fact]
    public async Task Disabling_while_a_job_attempt_is_held_wins_and_posts_no_fee()
    {
        var a = await BookAsync();
        var entered = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        JobClock.Now = Local(9, 31);
        var job = PassAsync(db => new(db, JobClock, Log) { BeforeAttemptForTests = async (_, _) => { entered.TrySetResult(); await release.Task; } });
        await entered.Task;
        await SettingsAsync(auto: false);
        release.SetResult();
        var r = await job;
        Assert.Equal((0, 0, 1), (r.AutoNoShows, r.FeesPosted, r.SwitchedOffSkipped));
        Assert.Equal((AppointmentStatuses.Scheduled, 0), await AppointmentAsync(a.Id));
        Assert.Empty(await EntriesAsync(Ann));                                                        // no ledger entry, no account
    }

    [Fact]
    public async Task A_manual_no_show_that_wins_posts_no_fee_and_one_the_job_wins_posts_exactly_one()
    {
        var manual = await BookAsync();
        var r = await NoShowPassAsync(db => new(db, JobClock, Log)
        {
            BeforeAttemptForTests = async (id, n) => { if (n == 1 && id == manual.Id) await S.ManageAsync(m => m.MarkNoShowAsync(manual.Id, manual.RowVersion, S.Actor, default), JobClock); },
        });
        Assert.Equal((0, 0, 1), (r.AutoNoShows, r.FeesPosted, r.NotEligibleSkipped));
        await AssertNoShowWithFeeAsync(manual.Id, null);
        Assert.Empty(await EntriesAsync(Ann));

        var auto = await BookAsync(10, 0, Bo, S.ProviderB, S.Op2);
        JobClock.Now = Local(10, 31);
        Assert.Equal(1, (await PassAsync()).FeesPosted);
        var view = await S.ManageAsync(m => m.MarkNoShowAsync(auto.Id, auto.RowVersion, S.Actor, default), JobClock);   // the manual request after the job: already a no-show
        Assert.Equal(AppointmentStatuses.NoShow, view.Status);
        await AssertNoShowWithFeeAsync(auto.Id, Fee);
    }

    [Fact]
    public async Task A_check_in_that_commits_first_gets_no_fee()
    {
        var a = await S.MoveAsync(await BookAsync(), VisitStates.Confirmed, JobClock);
        var r = await NoShowPassAsync(db => new(db, JobClock, Log) { BeforeAttemptForTests = async (_, n) => { if (n == 1) await S.MoveAsync(a, VisitStates.CheckedIn, JobClock); } });
        Assert.Equal((0, 0), (r.AutoNoShows, r.FeesPosted));
        Assert.Equal((AppointmentStatuses.Scheduled, 0), await AppointmentAsync(a.Id));
        Assert.Empty(await EntriesAsync(Ann));
    }

    /// <summary>
    /// T-6 on the job's own save (ALV-N032 S5, NC7): a check-in commits after the job has read the appointment and staged the no-show and fee, but before it saves.
    /// The job's save must meet the stale row version (a concurrency failure, rolled back whole), and the retry must re-read, see the check-in and skip.
    /// Removing the job's row-version check makes this test fail (evidence/ALV-N032/s5, nc07c).
    /// </summary>
    [Fact]
    public async Task A_check_in_committed_between_the_jobs_read_and_save_fails_the_save_on_its_row_version_and_the_retry_skips_with_no_no_show_or_fee()
    {
        var a = await S.MoveAsync(await BookAsync(), VisitStates.Confirmed, JobClock);
        var failures = new SaveFailures();
        var saves = new List<int>();
        var r = await NoShowPassAsync(db => new(db, JobClock, Log)
        {
            BeforeSaveForTests = async (_, n) => { saves.Add(n); if (n == 1) await S.MoveAsync(a, VisitStates.CheckedIn, JobClock); },
            RetryDelay = _ => Task.CompletedTask,
        }, Intercepted(failures));

        Assert.Equal(new[] { 1 }, saves);                                                              // only attempt 1 reached its save; the retry stopped at its checks
        Assert.All(failures.Errors, e => Assert.IsType<DbUpdateConcurrencyException>(e));
        Assert.NotEmpty(failures.Errors);                    // refused by the stale row version, not by anything else
        Assert.Equal((0, 0, 1, 0, 1), (r.AutoNoShows, r.FeesPosted, r.Retries, r.NotEligibleSkipped, r.ConflictsSkipped));   // S2b rule: a conflict whose re-read finds it ineligible is a conflict skip
        Assert.Equal((AppointmentStatuses.Scheduled, 0), await AppointmentAsync(a.Id));                  // no no-show event
        Assert.Empty(await FeesForAsync(a.Id));                                                         // no fee
        Assert.Empty(await EntriesAsync(Ann));
        await using var db = Fixture.CreateContext();
        Assert.Equal(VisitStates.CheckedIn, await db.Appointments.AsNoTracking().Where(x => x.Id == a.Id).Select(x => x.FlowState).SingleAsync());
    }

    private sealed class SaveFailures : Microsoft.EntityFrameworkCore.Diagnostics.SaveChangesInterceptor
    {
        public readonly List<Exception> Errors = [];
        public override Task SaveChangesFailedAsync(Microsoft.EntityFrameworkCore.Diagnostics.DbContextErrorEventData eventData, CancellationToken ct = default)
        {
            lock (Errors) Errors.Add(eventData.Exception);
            return Task.CompletedTask;
        }

        /// <summary>EF reports a row-version conflict here (a save that affected no row), not through <see cref="SaveChangesFailedAsync"/>.</summary>
        public override ValueTask<Microsoft.EntityFrameworkCore.Diagnostics.InterceptionResult> ThrowingConcurrencyExceptionAsync(
            Microsoft.EntityFrameworkCore.Diagnostics.ConcurrencyExceptionEventData eventData, Microsoft.EntityFrameworkCore.Diagnostics.InterceptionResult result, CancellationToken ct = default)
        {
            lock (Errors) Errors.Add(eventData.Exception);
            return ValueTask.FromResult(result);
        }
    }

    // ---------- T-F11 the fee racing a payment on the same account ----------

    private async Task<string> ChargedAccountAsync()
    {
        var plan = await BillablePlanAsync();
        return (await Bill(s => s.RecordChargeAsync(Ann, ChargeOf(plan.Completed), S.Actor, default))).RowVersion!;   // entry 1: a charge of 100
    }

    [Fact]
    public async Task A_payment_that_commits_inside_the_jobs_attempt_makes_it_retry_and_the_no_show_and_fee_commit_together()
    {
        var version = await ChargedAccountAsync();
        var a = await BookAsync();
        var hook = new BeforeSave(async n => { if (n == 1) await Fees(s => s.RecordPaymentAsync(Ann, PaymentOf(40m, version, "pay-race"), S.Actor, default)); });
        var r = await NoShowPassAsync(context: Intercepted(hook));
        Assert.Equal((1, 1, 1), (r.AutoNoShows, r.FeesPosted, r.Retries));                            // account version moved: rolled back whole, re-read, retried
        await AssertNoShowWithFeeAsync(a.Id, Fee);
        Assert.Equal(new[] { BillingKinds.Charge, BillingKinds.Payment, BillingKinds.NoShowFee }, (await EntriesAsync(Ann)).Select(e => e.Kind));
        await AssertConsistentAsync(Ann);
    }

    [Fact]
    public async Task A_payment_held_after_its_version_read_while_the_fee_commits_gets_a_conflict_and_nothing_is_lost()
    {
        var version = await ChargedAccountAsync();
        var a = await BookAsync();
        JobClock.Now = Local(9, 31);
        LateNoShowPassResult? job = null;
        await using var held = Intercepted(new BeforeSave(async n => { if (n == 1) job = await PassAsync(); }));
        var ex = await Record.ExceptionAsync(() => new BillingService(held, JobClock).RecordPaymentAsync(Ann, PaymentOf(40m, version, "pay-late"), S.Actor, default));
        Assert.IsType<ConcurrencyConflictException>(ex);
        Assert.Equal(1, job!.FeesPosted);
        await AssertNoShowWithFeeAsync(a.Id, Fee);
        Assert.Equal(new[] { BillingKinds.Charge, BillingKinds.NoShowFee }, (await EntriesAsync(Ann)).Select(e => e.Kind));

        var fresh = (await Fees(s => s.GetAccountAsync(Ann, default))).RowVersion!;                     // the person reloads, sees the fee, pays
        await Fees(s => s.RecordPaymentAsync(Ann, PaymentOf(40m, fresh, "pay-late-2"), S.Actor, default));
        await AssertConsistentAsync(Ann);
    }

    // ---------- T-F12 retries exhausted ----------

    [Fact]
    public async Task Exhausted_conflicts_roll_back_the_no_show_and_fee_each_time_and_the_next_pass_commits_both()
    {
        var a = await BookAsync();
        var hook = new BeforeSave(_ => throw new DbUpdateConcurrencyException("injected account conflict"));
        var r = await NoShowPassAsync(context: Intercepted(hook));
        Assert.Equal((0, 0, 1), (r.AutoNoShows, r.FeesPosted, r.RetriesExhausted));
        Assert.Equal((AppointmentStatuses.Scheduled, 0), await AppointmentAsync(a.Id));
        Assert.Empty(await EntriesAsync(Ann));
        Assert.Contains(Log.Lines, l => l.Contains("fee_conflict_retry_exhausted") && l.Contains(a.Id.ToString()));

        Assert.Equal(1, (await PassAsync()).FeesPosted);
        await AssertNoShowWithFeeAsync(a.Id, Fee);
    }

    // ---------- T-19 fee part ----------

    [Fact]
    public async Task A_distinctive_name_is_absent_from_the_fee_entry_its_audit_and_the_job_log()
    {
        var patient = await S.PatientAsync("Zebulon", "Quixotte");
        var a = await BookAsync(9, 0, patient);
        await NoShowPassAsync();
        await AssertNoShowWithFeeAsync(a.Id, Fee);
        await using var db = Fixture.CreateContext();
        var json = new JsonSerializerOptions { ReferenceHandler = ReferenceHandler.IgnoreCycles };
        var text = string.Join("\n",
            JsonSerializer.Serialize(await db.BillingEntries.AsNoTracking().Where(e => e.PatientId == patient).ToListAsync(), json),
            JsonSerializer.Serialize(await db.AuditLogEntries.AsNoTracking().Where(e => e.EventType.StartsWith("Billing")).ToListAsync(), json),
            string.Join("\n", Log.Lines));
        Assert.DoesNotContain("Zebulon", text);
        Assert.DoesNotContain("Quixotte", text);
    }
}
