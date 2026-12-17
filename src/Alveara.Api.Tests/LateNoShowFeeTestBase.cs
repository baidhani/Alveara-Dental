using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging;
using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Architecture.Billing;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.LateNoShow;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Data;
using Xunit;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N032 S3: the arrangement shared by the no-show fee tests - the S2 test day (Monday 2030-01-14, CST), appointments at 09:00, automatic no-show on from 07:00, the front
/// desk signed in at 07:30, and the fee on at 25.00 unless a test changes it. Billing actions run on the same frozen clock, so every entry falls on the test day.
/// </summary>
public abstract class LateNoShowFeeTestBase : BillingTestBase
{
    protected readonly FrozenPracticeClock JobClock = new(Local(7, 0));
    protected readonly LogCapture Log = new();
    protected const decimal Fee = 25.00m;

    protected static DateTimeOffset Local(int hour, int minute = 0, int day = 14) => new(2030, 1, day, hour, minute, 0, TimeSpan.FromHours(-6));

    public override async Task InitializeAsync()
    {
        await base.InitializeAsync();
        await using var db = Fixture.CreateContext();
        await new PracticeConfigurationService(db, S.VisitDayClock).SavePracticeAsync("Alveara Dental", null, null, null, S.Actor, default);
        await SettingsAsync(auto: true, fee: true, amount: Fee);
        await using var sign = Fixture.CreateContext();
        sign.AuditSessions.Add(new AuditSession { SessionId = Guid.NewGuid(), UserId = S.DeskUser, IssuedAtUtc = Local(7, 30), ExpiresAtUtc = Local(15, 30) });
        await sign.SaveChangesAsync();
    }

    protected async Task SettingsAsync(bool? auto = null, bool? fee = null, decimal? amount = null)
    {
        await using var db = Fixture.CreateContext();
        var settings = new LateNoShowSettingsService(db, JobClock);
        var v = await settings.GetAsync(default);
        await settings.SaveAsync(v.LateMinutes, v.NoShowMinutes, auto ?? v.AutoNoShowEnabled, fee ?? v.FeeEnabled, amount ?? v.FeeAmount, v.RowVersion, S.DeskUser, default);
    }

    protected async Task<AppointmentView> BookAsync(int hour = 9, int minute = 0, Guid? patient = null, Guid? provider = null, Guid? operatory = null, int dayOffset = 0) =>
        (await S.ScheduleAsync(S.Request(patient ?? Ann, At(hour, minute, dayOffset), provider, operatory))).Appointment;

    protected LateNoShowService Job(AlveraDbContext db) => new(db, JobClock, Log) { RetryDelay = _ => Task.CompletedTask };

    protected async Task<LateNoShowPassResult> PassAsync(Func<AlveraDbContext, LateNoShowService>? make = null, AlveraDbContext? context = null)
    {
        await using var db = context ?? Fixture.CreateContext();
        return await (make ?? Job)(db).RunPassAsync(default);
    }

    /// <summary>A pass at +31 for the 09:00 appointments.</summary>
    protected async Task<LateNoShowPassResult> NoShowPassAsync(Func<AlveraDbContext, LateNoShowService>? make = null, AlveraDbContext? context = null)
    {
        JobClock.Now = Local(9, 31);
        return await PassAsync(make, context);
    }

    protected AlveraDbContext Intercepted(IInterceptor hook) =>
        new(new DbContextOptionsBuilder<AlveraDbContext>().UseSqlServer(Fixture.ConnectionString).AddInterceptors(hook).Options);

    /// <summary>Billing on the job's frozen clock.</summary>
    protected Task<T> Fees<T>(Func<BillingService, Task<T>> action) => WithDb(db => action(new BillingService(db, JobClock)));

    protected async Task<List<BillingEntry>> EntriesAsync(Guid patient)
    {
        await using var db = Fixture.CreateContext();
        return await db.BillingEntries.AsNoTracking().Where(e => e.PatientId == patient).OrderBy(e => e.EntryNumber).ToListAsync();
    }

    protected async Task<List<BillingEntry>> FeesForAsync(Guid appointment)
    {
        await using var db = Fixture.CreateContext();
        return await db.BillingEntries.AsNoTracking().Where(e => e.Kind == BillingKinds.NoShowFee && e.AppointmentId == appointment).ToListAsync();
    }

    protected async Task<(string Status, int NoShows)> AppointmentAsync(Guid id)
    {
        await using var db = Fixture.CreateContext();
        var status = await db.Appointments.AsNoTracking().Where(a => a.Id == id).Select(a => a.Status).SingleAsync();
        return (status, await db.AppointmentEvents.CountAsync(e => e.AppointmentId == id && e.EventType == AppointmentEventTypes.NoShow));
    }

    /// <summary>An automatic no-show with exactly one fee of <paramref name="amount"/>, or (fee null) a state with no fee at all for the appointment.</summary>
    protected async Task AssertNoShowWithFeeAsync(Guid id, decimal? amount)
    {
        Assert.Equal((AppointmentStatuses.NoShow, 1), await AppointmentAsync(id));
        var fees = await FeesForAsync(id);
        if (amount is null) Assert.Empty(fees);
        else Assert.Equal(amount, Assert.Single(fees).Amount);
    }

    protected async Task AssertConsistentAsync(Guid patient)
    {
        var v = await Fees(s => s.VerifyLedgerAsync(patient, default));
        Assert.True(v.Consistent, string.Join(" | ", v.Findings));
        var numbers = (await EntriesAsync(patient)).Select(e => e.EntryNumber).ToList();
        Assert.Equal(Enumerable.Range(1, numbers.Count), numbers);                                   // contiguous, no gap, no duplicate
    }

    /// <summary>Runs an action inside a save, before its SQL (the caller's reads done, nothing written yet).</summary>
    protected sealed class BeforeSave(Func<int, Task> action) : SaveChangesInterceptor
    {
        private int _n;
        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData, InterceptionResult<int> result, CancellationToken ct = default)
        {
            await action(Interlocked.Increment(ref _n));
            return result;
        }
    }

    protected sealed class LogCapture : ILogger<LateNoShowService>
    {
        public readonly List<string> Lines = [];
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            lock (Lines) Lines.Add(formatter(state, exception));
        }
    }
}
