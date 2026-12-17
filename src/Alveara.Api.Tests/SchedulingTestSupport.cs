using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Measurement;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;

namespace Alveara.Api.Tests;

/// <summary>
/// Shared arrangement for STORY-004's tests: a practice location with two operatories, two providers who work Monday-Friday 08:00-17:00 practice
/// time, a 60-minute and a 30-minute appointment type, and patients - all created through the real services against real SQL Server.
/// The test day is a Monday far in the future (2030-01-14, CST = UTC-6), so "start must be in the future" never depends on today's date.
/// </summary>
public sealed class SchedulingTestSupport(TestDatabaseFixture fixture)
{
    public static readonly IPracticeClock Clock = PatientTestSupport.Clock;
    public static readonly DateTime Monday = new(2030, 1, 14);
    public readonly Guid Actor = Guid.NewGuid();
    private readonly PatientTestSupport _patients = new(fixture);
    private int _n;

    public Guid LocationId;
    public Guid Op1, Op2;
    public Guid ProviderA, ProviderB;
    /// <summary>ALV-N021 A2: the accounts linked to the two providers (Dentist role), so a test can start and end treatment as the booked provider.</summary>
    public Guid ProviderAUser, ProviderBUser;
    /// <summary>ALV-N021 A2: a real front-desk account (checkout outcomes name a real account; <see cref="Actor"/> may have none).</summary>
    public Guid DeskUser;

    /// <summary>
    /// ALV-N021 A2: visit moves run on the test day (Monday 2030-01-14, from 07:30 practice time, before every appointment), so the check-in day rule holds for that day's appointments. The clock
    /// RUNS from 07:30 (real elapsed time is added), so successive moves get successive times and a visit's history keeps its order, as with a real clock.
    /// ALV-N028 U-140: the clock belongs to this support object (one per test), so it reads 07:30 when the test starts. It was one static clock for the
    /// whole test process, so in the full suite it had run hours past 09:00 before these tests ran, and every 09:00 booking was refused as start_in_past.
    /// </summary>
    public IPracticeClock VisitDayClock { get; } = NewVisitDayClock();

    /// <summary>ALV-N028 U-140: a visit-day clock starting at 07:30 on the test day; <paramref name="elapsed"/> replaces the time source in a clock test.</summary>
    public static RunningClock NewVisitDayClock(Func<TimeSpan>? elapsed = null) => new(VisitDayStart, elapsed);
    public static readonly DateTimeOffset VisitDayStart = new(2030, 1, 14, 7, 30, 0, TimeSpan.FromHours(-6));
    public Guid Long60, Short30;

    public static DateTime At(int hour, int minute = 0, int dayOffset = 0) => Monday.AddDays(dayOffset).AddHours(hour).AddMinutes(minute);

    public async Task ArrangeAsync()
    {
        await using var db = fixture.CreateContext();
        var practice = new PracticeConfigurationService(db, Clock);
        var people = TestStaff.Service(db, Clock);
        LocationId = (await practice.CreateLocationAsync("Main Office", Actor, default)).Id;
        Op1 = (await practice.CreateOperatoryAsync("Op 1", Actor, default)).Id;
        Op2 = (await practice.CreateOperatoryAsync("Op 2", Actor, default)).Id;
        Long60 = (await practice.CreateAppointmentTypeAsync("Exam", 60, Actor, default)).Id;
        Short30 = (await practice.CreateAppointmentTypeAsync("Quick check", 30, Actor, default)).Id;
        DeskUser = Guid.NewGuid();
        db.UserAccounts.Add(new UserAccount { Id = DeskUser, Username = $"desk-{Guid.NewGuid():N}", Role = Role.FrontDesk, CreatedAtUtc = DateTimeOffset.UtcNow });
        await db.SaveChangesAsync();
        (ProviderA, ProviderAUser) = await NewProviderAsync(db, people, "Dr. Rivera");
        (ProviderB, ProviderBUser) = await NewProviderAsync(db, people, "Dr. Patel");
    }

    private async Task<(Guid Provider, Guid User)> NewProviderAsync(AlveraDbContext db, StaffProviderService people, string name)
    {
        var user = new UserAccount { Id = Guid.NewGuid(), Username = $"prov-{Guid.NewGuid():N}", Role = Role.Dentist, CreatedAtUtc = DateTimeOffset.UtcNow };
        db.UserAccounts.Add(user);
        await db.SaveChangesAsync();
        var staff = await people.CreateStaffAsync(name, "Dentist", user.Id, Actor, default);
        var provider = await people.CreateProviderAsync(staff.Id, "General dentistry", Actor, default);
        await people.ReplaceCurrentAsync(provider.Id,
            [.. new[] { DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday, DayOfWeek.Friday }.Select(d => new AvailabilityWindow(d, "08:00", "17:00"))], Actor);
        return (provider.Id, user.Id);
    }

    public AppointmentScheduler Scheduler(AlveraDbContext db, IMeasurementEventSink? measurements = null) =>
        new(db, Clock, new SchedulingConfiguration(db, Clock), measurements);

    /// <summary>ALV-004-C01: the lifecycle actions (reschedule, cancel, no-show, notes). A clock can be given so "the start time has passed" can be tested.</summary>
    public AppointmentManager Manager(AlveraDbContext db, IPracticeClock? clock = null, IMeasurementEventSink? measurements = null) =>
        new(db, clock ?? Clock, new SchedulingConfiguration(db, clock ?? Clock), measurements);

    public async Task<AppointmentView> ManageAsync(Func<AppointmentManager, Task<AppointmentView>> action, IPracticeClock? clock = null)
    {
        await using var db = fixture.CreateContext();
        return await action(Manager(db, clock));
    }

    /// <summary>STORY-011: the patient-flow service (check in, start treatment, complete).</summary>
    public AppointmentFlowService Flow(AlveraDbContext db, IMeasurementEventSink? measurements = null, IPracticeClock? clock = null) =>
        new(db, clock ?? VisitDayClock, PolicyTestSupport.Defaults(), measurements);

    public async Task<AppointmentView> FlowAsync(Func<AppointmentFlowService, Task<AppointmentView>> action, IPracticeClock? clock = null)
    {
        await using var db = fixture.CreateContext();
        return await action(Flow(db, clock: clock));
    }

    // ---------- ALV-N021 A2: acting as the right person ----------

    /// <summary>The front desk (front-office moves and completion).</summary>
    public VisitActor Desk => new(Actor, Role.FrontDesk);

    /// <summary>The booked provider's own account (start and end treatment).</summary>
    public VisitActor ProviderOf(Guid provider) => new(provider == ProviderB ? ProviderBUser : ProviderAUser, Role.Dentist);

    /// <summary>The person who normally makes a move into <paramref name="target"/>: the front desk, the assistant for ready and seat, the booked provider for treatment.</summary>
    public VisitActor MoverFor(string target, AppointmentView a) => target switch
    {
        VisitStates.InTreatment or VisitStates.CheckedOut => ProviderOf(a.ProviderId),
        VisitStates.Ready or VisitStates.Seated => new(Actor, Role.Assistant),
        _ => Desk,
    };

    /// <summary>One move made by the person who normally makes it.</summary>
    public Task<AppointmentView> MoveAsync(AppointmentView a, string target, IPracticeClock? clock = null) =>
        FlowAsync(f => f.TransitionAsync(a.Id, target, a.RowVersion, MoverFor(target, a), default), clock);

    /// <summary>Walks a visit along the one path until it reaches <paramref name="until"/>; to complete, the checkout items with no money involved are resolved first.</summary>
    public async Task<AppointmentView> WalkAsync(AppointmentView a, string until, IPracticeClock? clock = null)
    {
        foreach (var step in VisitStates.InOrder.SkipWhile(s => s != a.FlowState).Skip(1))
        {
            if (a.FlowState == until) break;
            if (step == VisitStates.Completed) await ResolveCheckoutAsync(a.Id);
            a = await MoveAsync(a, step, clock);
        }
        return a;
    }

    /// <summary>Records "patient left" and "follow-up declined" so a visit with nothing owed may be completed.</summary>
    public async Task ResolveCheckoutAsync(Guid appointmentId)
    {
        await using var db = fixture.CreateContext();
        var recorder = new Architecture.Scheduling.Checkout.CheckoutRecorder(db, VisitDayClock, PolicyTestSupport.Defaults());
        await recorder.RecordAsync(appointmentId, CheckoutItems.Departure, new(CheckoutOutcomes.PatientLeft, null, null), DeskUser, Role.FrontDesk, $"left-{appointmentId:N}", default);
        await recorder.RecordAsync(appointmentId, CheckoutItems.FollowUp, new(CheckoutOutcomes.PatientDeclined, null, null), DeskUser, Role.FrontDesk, $"fu-{appointmentId:N}", default);
    }

    /// <summary>ALV-N021 A2: the reassignment service (provider and room of the booking), on the test day's clock.</summary>
    public VisitAssignmentService Assignment(AlveraDbContext db, IMeasurementEventSink? measurements = null) =>
        new(db, VisitDayClock, new SchedulingConfiguration(db, VisitDayClock), PolicyTestSupport.Defaults(), measurements);

    /// <summary>ALV-N021 A2: an office manager (holds <see cref="Permission.ReassignAppointmentProvider"/> by default).</summary>
    public VisitActor OfficeManager => new(Actor, Role.OfficeManager);

    public async Task<AppointmentView> AssignAsync(Func<VisitAssignmentService, Task<AppointmentView>> action)
    {
        await using var db = fixture.CreateContext();
        return await action(Assignment(db));
    }

    public async Task<AppointmentView> ReloadAsync(Guid id)
    {
        await using var db = fixture.CreateContext();
        return (await Scheduler(db).GetAsync(id, default))!;
    }

    public async Task<IReadOnlyList<AppointmentEventView>> HistoryAsync(Guid id)
    {
        await using var db = fixture.CreateContext();
        return (await Scheduler(db).HistoryAsync(id, default))!;
    }

    /// <summary>
    /// A generic patient - a different person on every call, with the same phone and address as always. ALV-N025: the same name with another birth date and that
    /// shared contact detail is now (rightly) a possible duplicate (F-145), so - as the front desk would for a different person - the helper registers anyway with a
    /// reason. Only a likely-duplicate warning is acknowledged; an exact duplicate is still refused.
    /// </summary>
    public Task<Guid> PatientAsync(string first = "Ann", string last = "Lee") =>
        _patients.RegisterAsync(first, last, $"19{80 + _n++ % 19}-0{1 + _n % 9}-1{_n % 9}", acknowledgeLikely: true).ContinueWith(t => t.Result.Id);

    public ScheduleAppointmentRequest Request(Guid patient, DateTime startLocal, Guid? provider = null, Guid? operatory = null, Guid? type = null, int? duration = null) =>
        new(patient, provider ?? ProviderA, operatory ?? Op1, type ?? Long60, startLocal, duration);

    public async Task<ScheduleResult> ScheduleAsync(ScheduleAppointmentRequest request, string? key = null)
    {
        await using var db = fixture.CreateContext();
        return await Scheduler(db).ScheduleAsync(request, key ?? $"sched-{Interlocked.Increment(ref _n)}-{Guid.NewGuid():N}", Actor, default);
    }

    public async Task<int> CountAsync() => await CountAsync(db => db.Appointments);

    public async Task<int> CountAsync(Func<AlveraDbContext, IQueryable<object>> query)
    {
        await using var db = fixture.CreateContext();
        return await query(db).CountAsync();
    }

    public async Task BlockProviderAsync(Guid provider, DateTime startLocal, DateTime endLocal)
    {
        await using var db = fixture.CreateContext();
        await TestStaff.Service(db, Clock).AddBlockedTimeAsync(provider, startLocal, endLocal, "Meeting", Actor, default);
    }

    /// <summary>A context whose saves fail whenever an audit entry is part of them, to simulate audit storage being down.</summary>
    public AlveraDbContext FailingAuditContext() =>
        new(new DbContextOptionsBuilder<AlveraDbContext>().UseSqlServer(fixture.ConnectionString).AddInterceptors(new FailAuditWrites()).Options);

    /// <summary>
    /// A context that pauses just BEFORE every save. A rule that checks first and writes after is only safe under a race if it holds a lock across both, so
    /// this widens the gap between the check and the write: without the lock every contender passes the check before any of them writes.
    /// </summary>
    public AlveraDbContext SlowSaveContext(TimeSpan pause) =>
        new(new DbContextOptionsBuilder<AlveraDbContext>().UseSqlServer(fixture.ConnectionString).AddInterceptors(new PauseBeforeSave(pause)).Options);

    private sealed class PauseBeforeSave(TimeSpan pause) : SaveChangesInterceptor
    {
        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            await Task.Delay(pause, cancellationToken);
            return await base.SavingChangesAsync(eventData, result, cancellationToken);
        }
    }

    private sealed class FailAuditWrites : SaveChangesInterceptor
    {
        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            if (eventData.Context!.ChangeTracker.Entries<AuditLogEntry>().Any(e => e.State == EntityState.Added))
                throw new DbUpdateException("simulated audit storage failure");
            return base.SavingChangesAsync(eventData, result, cancellationToken);
        }
    }
}

/// <summary>
/// ALV-N021 A2: the real practice clock, with "now" starting at a chosen instant (when the clock is made) and moving forward with elapsed time.
/// ALV-N028 U-140: the time source can be replaced (a clock test) and defaults to <see cref="TestElapsed"/>.
/// </summary>
public sealed class RunningClock : IPracticeClock
{
    private readonly DateTimeOffset _start;
    private readonly Func<TimeSpan> _elapsed;
    private readonly TimeSpan _offset;
    private readonly IPracticeClock _real = SchedulingTestSupport.Clock;

    public RunningClock(DateTimeOffset start, Func<TimeSpan>? elapsed = null)
    {
        _start = start;
        _elapsed = elapsed ?? (() => TestElapsed.Now);
        _offset = _elapsed();
    }

    public TimeZoneInfo PracticeTimeZone => _real.PracticeTimeZone;
    public DateTimeOffset UtcNow => _start.ToUniversalTime() + (_elapsed() - _offset);
    public DateTimeOffset ToPracticeLocal(DateTimeOffset utcInstant) => _real.ToPracticeLocal(utcInstant);
    public DateTimeOffset FromPracticeLocal(DateTime localTime, LocalTimeAmbiguityPolicy ambiguityPolicy = LocalTimeAmbiguityPolicy.Reject) => _real.FromPracticeLocal(localTime, ambiguityPolicy);
}

/// <summary>The real practice clock, except that "now" can be set - so a test can ask what happens after an appointment's start time has passed.</summary>
public sealed class TestClock(DateTimeOffset now) : IPracticeClock
{
    private readonly IPracticeClock _real = SchedulingTestSupport.Clock;
    public TimeZoneInfo PracticeTimeZone => _real.PracticeTimeZone;
    public DateTimeOffset UtcNow => now;
    public DateTimeOffset ToPracticeLocal(DateTimeOffset utcInstant) => _real.ToPracticeLocal(utcInstant);
    public DateTimeOffset FromPracticeLocal(DateTime localTime, LocalTimeAmbiguityPolicy ambiguityPolicy = LocalTimeAmbiguityPolicy.Reject) => _real.FromPracticeLocal(localTime, ambiguityPolicy);
}

/// <summary>
/// ALV-N028 U-140: the elapsed time behind <see cref="RunningClock"/>. ALV_TEST_CLOCK_SCALE (a number of at least 1, diagnostic runs only) makes it run that
/// many times faster than real time, so a focused run can show what hours of a full suite do to a running clock without waiting for them. Unset means real time.
/// </summary>
public static class TestElapsed
{
    private static readonly System.Diagnostics.Stopwatch Watch = System.Diagnostics.Stopwatch.StartNew();
    public static readonly double Scale =
        double.TryParse(Environment.GetEnvironmentVariable("ALV_TEST_CLOCK_SCALE"), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var scale) && scale >= 1 ? scale : 1;
    public static TimeSpan Now => Watch.Elapsed * Scale;
}
