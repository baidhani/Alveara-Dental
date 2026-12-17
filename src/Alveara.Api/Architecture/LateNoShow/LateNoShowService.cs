using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Alveara.Api.Architecture.Billing;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.LateNoShow;

public enum LateNoShowPassOutcome { NotConfigured, SkippedOverlap, Ran }

/// <summary>
/// What one pass did. The automatic no-show attempts that marked nothing are counted by why (ALV-N032 S2b, owner instruction): <c>ConflictsSkipped</c> - a concurrent
/// change failed the attempt (row version, deadlock, duplicate key) and the re-read then found it no longer eligible or no longer allowed (the brief's
/// <c>conflicts_skipped</c>); <c>NotEligibleSkipped</c> - the attempt's first read already found it no longer eligible (checked in, marked, cancelled, moved since the
/// candidate query); <c>SwitchedOffSkipped</c> - the attempt's first read found the switch off or the start before the cutoff. <see cref="Skipped"/> is their sum.
/// </summary>
public sealed record LateNoShowPassResult(LateNoShowPassOutcome Outcome, int LateNotices = 0, int AutoNoShows = 0, int ConflictsSkipped = 0, int NotEligibleSkipped = 0,
    int SwitchedOffSkipped = 0, int Retries = 0, int RetriesExhausted = 0, int FeesPosted = 0)
{
    public int Skipped => ConflictsSkipped + NotEligibleSkipped + SwitchedOffSkipped;
}

/// <summary>How one automatic no-show attempt ended.</summary>
public enum NoShowAttemptOutcome { Marked, NotEligible, SwitchedOffOrBeforeCutoff, RetriesExhausted }

/// <summary>
/// ALV-N032 (OD-35; brief rev2 sections 4-6): one pass of the late-arrival and automatic no-show job, for TODAY's practice-local day only (earlier days are never touched, D-2).
/// Candidates: Scheduled appointments before arrival (Scheduled or Confirmed visit state) starting today, never checked in (an undone check-in is left for staff), at least the
/// late threshold past their start.
/// 1. Late notice (Important, PHI-free) while the appointment is between the two thresholds, to each enabled FrontDesk or OfficeManager account signed in today and to the
///    booked provider's own enabled account (section 6); keyed per appointment, start and recipient, so reruns, restarts and overlapping passes never duplicate it.
/// 2. Automatic no-show, only while the switch is on and only for appointments starting at or after its cutoff (owner decision D-1). Each appointment is its own transaction
///    and every attempt RE-READS the switch and cutoff inside it (held with UPDLOCK, HOLDLOCK, the lock settings saves take, review R02 condition), then the appointment;
///    the save carries the appointment's row version, so a check-in that commits first makes this save fail and the appointment is re-read and skipped. A conflict, deadlock
///    or duplicate key rolls the attempt back whole and the job re-reads before deciding (skip, or retry at most 3 attempts with 100/200/400 ms; then the next pass).
/// 3. The no-show fee (S3, brief 8.2), only while the fee switch is on at that attempt: staged through <see cref="BillingService.StageNoShowFeeAsync"/> in the SAME transaction and
///    save, so the no-show and the fee commit or roll back together; a payment racing it on the account fails this save (account row version, entry number, deadlock) and the
///    attempt is retried after a full re-read, never blindly. A fee already posted for the appointment (another pass) means skip.
/// Failure modes handled: concurrency conflict (row version), deadlock 1205, duplicate key 2601/2627 (retried after a re-read). Not handled here: any other database
/// failure surfaces with its own class (the hosted service logs it and backs off; the next pass redoes what is missing, idempotently).
/// </summary>
public sealed class LateNoShowService(AlveraDbContext db, IPracticeClock clock, ILogger<LateNoShowService>? logger = null)
{
    internal const string AppLockResource = "alveara:late-no-show";
    internal const int MaxAttempts = 3;

    // ---------- test seams (internal; no configuration reads them) ----------
    internal bool UseOverlapLock { get; init; } = true;
    /// <summary>Runs before each attempt's transaction opens (before the switch and cutoff are read): lets a test commit a settings change or a check-in first.</summary>
    internal Func<Guid, int, Task>? BeforeAttemptForTests { get; init; }
    /// <summary>Runs after the attempt's save, before its commit (its row locks are held): lets a test race a check-in against an uncommitted no-show.</summary>
    internal Func<Guid, int, Task>? BeforeCommitForTests { get; init; }
    /// <summary>Runs after the attempt's reads and checks, just before its save: lets a test commit a check-in so the save meets a stale row version (S5, NC7).</summary>
    internal Func<Guid, int, Task>? BeforeSaveForTests { get; init; }
    /// <summary>Runs after each appointment is finished (committed or skipped): lets a test stop the pass there (a restart mid-pass).</summary>
    internal Func<Guid, Task>? AfterAppointmentForTests { get; init; }
    internal Func<int, Task> RetryDelay { get; init; } = attempt => Task.Delay(100 * (1 << (attempt - 1)));

    private bool _feePosted, _feeOn;                                                                 // what the last attempt staged (counted only once it commits)

    public async Task<LateNoShowPassResult> RunPassAsync(CancellationToken ct)
    {
        await db.Database.OpenConnectionAsync(ct);
        try
        {
            if (UseOverlapLock && !await TryLockAsync(ct)) return new(LateNoShowPassOutcome.SkippedOverlap);
            try { return await PassAsync(ct); }
            finally { if (UseOverlapLock) await db.Database.ExecuteSqlRawAsync("EXEC sp_releaseapplock @Resource = {0}, @LockOwner = 'Session'", [AppLockResource], CancellationToken.None); }
        }
        finally { await db.Database.CloseConnectionAsync(); }
    }

    private async Task<bool> TryLockAsync(CancellationToken ct) =>
        (await db.Database.SqlQueryRaw<int>(
            "DECLARE @r int; EXEC @r = sp_getapplock @Resource = {0}, @LockMode = 'Exclusive', @LockOwner = 'Session', @LockTimeout = 0; SELECT @r AS [Value]", AppLockResource)
            .ToListAsync(ct)).Single() >= 0;

    private sealed record Candidate(Guid Id, DateTimeOffset StartUtc, Guid ProviderProfileId);

    private async Task<LateNoShowPassResult> PassAsync(CancellationToken ct)
    {
        var s = await db.PracticeSettings.AsNoTracking().SingleOrDefaultAsync(ct);
        if (s is null) return new(LateNoShowPassOutcome.NotConfigured);
        var now = clock.UtcNow;
        var today = DateOnly.FromDateTime(clock.ToPracticeLocal(now).DateTime);
        var (dayStart, dayEnd) = (clock.StartOfPracticeDayUtc(today), clock.StartOfPracticeDayUtc(today.AddDays(1)));
        var lateBefore = now.AddMinutes(-s.LateThresholdMinutes);

        var candidates = (await WaitingToday(dayStart, dayEnd).Where(a => a.StartUtc <= lateBefore).OrderBy(a => a.StartUtc).ThenBy(a => a.Id).ToListAsync(ct))
            .Where(a => LateArrival.IsLate(a, s.LateThresholdMinutes, clock))                      // THE Late rule, shared with the calendar and board views (S3b)
            .Select(a => new Candidate(a.Id, a.StartUtc, a.ProviderProfileId)).ToList();
        if (candidates.Count == 0) return new(LateNoShowPassOutcome.Ran);

        var desk = await DeskRecipientsAsync(dayStart, dayEnd, ct);
        int notices = 0, marked = 0, conflicts = 0, notEligible = 0, switchedOff = 0, exhausted = 0, retries = 0, fees = 0;
        foreach (var c in candidates)
        {
            if (!LateArrival.IsDueForNoShow(c.StartUtc, s.NoShowThresholdMinutes, now))
                notices += await NoticesAsync(c, desk, now, ct);
            else if (s.AutoNoShowEnabled && s.AutoNoShowEnabledAtUtc is { } cutoff && c.StartUtc >= cutoff)
            {
                var (outcome, attempts) = await AttemptNoShowAsync(c.Id, ct);
                retries += attempts - 1;
                if (outcome == NoShowAttemptOutcome.Marked) { marked++; if (_feePosted) fees++; }
                else if (outcome == NoShowAttemptOutcome.RetriesExhausted)
                {
                    exhausted++;
                    logger?.LogWarning(_feeOn ? "late_no_show fee_conflict_retry_exhausted appointment_id={AppointmentId}" : "late_no_show retry_exhausted appointment_id={AppointmentId}", c.Id);
                }
                else if (attempts > 1) conflicts++;                                                  // a concurrent change failed an attempt; the re-read then skipped it
                else if (outcome == NoShowAttemptOutcome.NotEligible) notEligible++;
                else switchedOff++;
            }
            if (AfterAppointmentForTests is not null) await AfterAppointmentForTests(c.Id);
        }
        return new(LateNoShowPassOutcome.Ran, notices, marked, conflicts, notEligible, switchedOff, retries, exhausted, fees);
    }

    /// <summary>Today's appointments that are still waiting for the patient and were never checked in (an undone check-in keeps its CheckedIn event).</summary>
    private IQueryable<Appointment> WaitingToday(DateTimeOffset dayStart, DateTimeOffset dayEnd) =>
        db.Appointments.AsNoTracking().Where(a => a.Status == AppointmentStatuses.Scheduled
            && (a.FlowState == VisitStates.Scheduled || a.FlowState == VisitStates.Confirmed)
            && a.StartUtc >= dayStart && a.StartUtc < dayEnd
            && !db.AppointmentEvents.Any(e => e.AppointmentId == a.Id && e.EventType == AppointmentEventTypes.CheckedIn));

    /// <summary>Enabled FrontDesk and OfficeManager accounts with a sign-in session issued today (signed out later still counts).</summary>
    private Task<List<Guid>> DeskRecipientsAsync(DateTimeOffset dayStart, DateTimeOffset dayEnd, CancellationToken ct) =>
        db.UserAccounts.AsNoTracking()
            .Where(u => (u.Role == Role.FrontDesk || u.Role == Role.OfficeManager) && !u.IsDisabled
                && db.AuditSessions.Any(x => x.UserId == u.Id && x.IssuedAtUtc >= dayStart && x.IssuedAtUtc < dayEnd))
            .Select(u => u.Id).ToListAsync(ct);

    private async Task<int> NoticesAsync(Candidate c, List<Guid> desk, DateTimeOffset now, CancellationToken ct)
    {
        var provider = await (from p in db.ProviderProfiles.AsNoTracking()
                              join sp in db.StaffProfiles.AsNoTracking() on p.StaffProfileId equals sp.Id
                              join u in db.UserAccounts.AsNoTracking() on sp.UserAccountId equals u.Id
                              where p.Id == c.ProviderProfileId && !u.IsDisabled
                              select (Guid?)u.Id).FirstOrDefaultAsync(ct);
        // brief section 6: a provider without an enabled login gets nothing; an empty set is logged and is not an error (ids only, never patient details)
        if (provider is null) logger?.LogInformation("late_notice provider_no_account appointment_id={AppointmentId}", c.Id);
        var recipients = desk.Concat(provider is { } id ? [id] : Array.Empty<Guid>()).Distinct().OrderBy(r => r).ToList();
        if (recipients.Count == 0) { logger?.LogInformation("late_notice no_recipients appointment_id={AppointmentId}", c.Id); return 0; }
        var created = 0;
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        foreach (var r in recipients) created += await InsertNoticeAsync(r, c, now, ct);
        await tx.CommitAsync(ct);
        return created;
    }

    private async Task<int> InsertNoticeAsync(Guid recipient, Candidate c, DateTimeOffset now, CancellationToken ct)
    {
        SqlParameter P(string name, SqlDbType type, object value) => new(name, type) { Value = value };
        try
        {
            return await db.Database.ExecuteSqlRawAsync(
                "INSERT INTO [Notifications] ([Id], [RecipientUserId], [Kind], [Priority], [SourceKey], [RelatedAppointmentId], [RelatedAppointmentStartUtc], [CreatedAtUtc]) " +
                "SELECT @id, @recipient, @kind, @priority, @key, @appointment, @start, @now " +
                "WHERE NOT EXISTS (SELECT 1 FROM [Notifications] WITH (UPDLOCK, HOLDLOCK) WHERE [RecipientUserId] = @recipient AND [SourceKey] = @key)",
                [P("@id", SqlDbType.UniqueIdentifier, Guid.NewGuid()), P("@recipient", SqlDbType.UniqueIdentifier, recipient),
                 P("@kind", SqlDbType.NVarChar, NotificationKinds.AppointmentLate), P("@priority", SqlDbType.NVarChar, NotificationPriorities.Important),
                 P("@key", SqlDbType.NVarChar, LateArrival.NoticeKey(c.Id, c.StartUtc, recipient)), P("@appointment", SqlDbType.UniqueIdentifier, c.Id),
                 P("@start", SqlDbType.DateTimeOffset, c.StartUtc), P("@now", SqlDbType.DateTimeOffset, now)], ct);
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            return 0;                                                                                // another pass sent it first: already sent, not an error
        }
    }

    /// <summary>One appointment's automatic no-show: at most <see cref="MaxAttempts"/> attempts, each its own transaction that re-reads settings and appointment.</summary>
    internal async Task<(NoShowAttemptOutcome Outcome, int Attempts)> AttemptNoShowAsync(Guid id, CancellationToken ct)
    {
        for (var attempt = 1; ; attempt++)
        {
            db.ChangeTracker.Clear();
            if (BeforeAttemptForTests is not null) await BeforeAttemptForTests(id, attempt);
            try
            {
                var outcome = await OneAttemptAsync(id, attempt, ct);
                return (outcome, attempt);
            }
            catch (Exception ex) when (IsRetryable(ex))
            {
                db.ChangeTracker.Clear();                                                            // the transaction rolled back whole (no-show and, from S3, the fee)
                if (attempt >= MaxAttempts) return (NoShowAttemptOutcome.RetriesExhausted, attempt);
                await RetryDelay(attempt);
            }
        }
    }

    private async Task<NoShowAttemptOutcome> OneAttemptAsync(Guid id, int attempt, CancellationToken ct)
    {
        (_feePosted, _feeOn) = (false, false);
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        // the CURRENT switch and cutoff, held until commit with the lock every settings save takes: a disable that committed first is seen here, one that comes later waits
        var s = await db.PracticeSettings.FromSqlRaw("SELECT * FROM [PracticeSettings] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {0}", PracticeSettings.SingletonId)
            .AsNoTracking().SingleAsync(ct);
        var a = await db.Appointments.SingleAsync(x => x.Id == id, ct);
        if (!s.AutoNoShowEnabled || s.AutoNoShowEnabledAtUtc is not { } cutoff || a.StartUtc < cutoff) return NoShowAttemptOutcome.SwitchedOffOrBeforeCutoff;

        var now = clock.UtcNow;
        var today = DateOnly.FromDateTime(clock.ToPracticeLocal(now).DateTime);
        var startDay = DateOnly.FromDateTime(clock.ToPracticeLocal(a.StartUtc).DateTime);
        var everCheckedIn = await db.AppointmentEvents.AnyAsync(e => e.AppointmentId == id && e.EventType == AppointmentEventTypes.CheckedIn, ct);
        if (!LateArrival.IsWaiting(a) || everCheckedIn || startDay != today || !LateArrival.IsDueForNoShow(a.StartUtc, s.NoShowThresholdMinutes, now))
            return NoShowAttemptOutcome.NotEligible;

        var billing = new BillingService(db, clock);
        _feeOn = s.NoShowFeeEnabled && s.NoShowFeeAmount is not null;                                // the fee switch as it is NOW, read under the same settings lock
        if (_feeOn && await billing.NoShowFeeExistsAsync(id, ct)) return NoShowAttemptOutcome.NotEligible;   // another pass posted it (with its no-show): never a second fee

        var noShow = NoShowWriter.Automatic(db, a, now, s.NoShowThresholdMinutes);                   // state, event, audit - actor null = the system (D-3); shared with the manual no-show
        if (_feeOn) await billing.StageNoShowFeeAsync(a, noShow.Id, s.NoShowFeeAmount!.Value, ct);   // same save, same transaction (D-7)
        if (BeforeSaveForTests is not null) await BeforeSaveForTests(id, attempt);
        await db.SaveChangesAsync(ct);                                                               // the row version: a check-in that committed first fails this save
        if (BeforeCommitForTests is not null) await BeforeCommitForTests(id, attempt);
        await tx.CommitAsync(ct);
        _feePosted = _feeOn;
        return NoShowAttemptOutcome.Marked;
    }

    internal static bool IsRetryable(Exception ex) => ex switch
    {
        DbUpdateConcurrencyException => true,
        DbUpdateException { InnerException: SqlException sql } => sql.Number is 1205 or 2601 or 2627,
        SqlException sql => sql.Number is 1205 or 2601 or 2627,
        _ => false,
    };
}
