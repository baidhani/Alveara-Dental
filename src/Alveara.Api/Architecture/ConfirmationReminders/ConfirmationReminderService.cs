using System.Globalization;
using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.ConfirmationReminders;

/// <summary>Why a pass sent what it sent. Only <see cref="Ran"/> looks for appointments; every other outcome sends nothing.</summary>
public enum ConfirmationPassOutcome { Paused, Off, NotBusinessDay, BeforeOpening, BeforeFirstSendDay, NoRecipients, SkippedOverlap, Ran }

public sealed record ConfirmationPassResult(ConfirmationPassOutcome Outcome, DateOnly? Day = null, int RemindersCreated = 0, int SummariesCreated = 0, int Recipients = 0);

/// <summary>
/// ALV-N031 (OD-34; brief rev2 section 5): one pass of the front-desk confirmation reminders, for TODAY's practice-local date D only.
/// 1. Sends nothing while the practice calendar is unconfirmed (the safeguard: upgrade defaults alone never send), while the master switch is off or both kinds are off,
///    on a day that is not a business day, before D's opening time, or before the first business day after the confirmation's date (D-5).
/// 2. Recipients: enabled accounts with the FrontDesk role (D-6), each getting their own copy.
/// 3. Individual (Important): one per unconfirmed appointment (Scheduled status, Scheduled visit state, not replaced, still ahead) in Target(D, N), keyed
///    <c>confirm.reminder:{appointment}:{D}:{recipient}</c>. Summary (Normal): one when Target(D, N + M) has such appointments, keyed <c>confirm.summary:{D}:{recipient}</c>,
///    storing that range (D-8). The summary stays N + M days ahead when the individual reminder is off.
/// Restart and missed opening (5.1): any pass on D at or after the opening sends D's reminders, once; earlier days are never backfilled. Overlap (5.2): each insert is
/// INSERT ... WHERE NOT EXISTS under UPDLOCK, HOLDLOCK on the key, and the unique (recipient, source key) index is the guarantee - a duplicate-key error counts as already
/// sent; a session app lock (timeout 0) only lets a second pass skip quietly. Each recipient's rows are one transaction: a failure leaves that recipient for the next pass.
/// Failure modes: a database error surfaces with its own class (the hosted service logs it and backs off); a calendar with no business day in a year throws
/// <see cref="NoBusinessDayException"/>. Writes only notifications; never PHI (ids, kind, dates).
/// </summary>
public sealed class ConfirmationReminderService(AlveraDbContext db, IPracticeClock clock)
{
    internal const string AppLockResource = "alveara:confirm-reminders";

    /// <summary>Test seams: skip the overlap lock (T-5, proving the index alone suffices) and run code after each recipient's commit (T-6, a restart mid-pass).</summary>
    internal bool UseOverlapLock { get; init; } = true;
    internal Func<Guid, Task>? AfterRecipientForTests { get; init; }
    /// <summary>Test-only (S5, NC-5): skips the insert's existence check so a repeat reaches the unique index (a real duplicate-key error). Internal, no configuration
    /// reads it; production always uses the conditional insert.</summary>
    internal bool SkipExistenceCheckForTests { get; init; }
    /// <summary>How many inserts in this service's passes the unique index refused and were treated as already sent (normally 0: the existence check comes first).</summary>
    internal int DuplicateKeysTreatedAsSent { get; private set; }

    public async Task<ConfirmationPassResult> RunPassAsync(CancellationToken ct)
    {
        await db.Database.OpenConnectionAsync(ct);
        try
        {
            if (UseOverlapLock && !await TryLockAsync(ct)) return new(ConfirmationPassOutcome.SkippedOverlap);
            try { return await PassAsync(ct); }
            finally { if (UseOverlapLock) await db.Database.ExecuteSqlRawAsync("EXEC sp_releaseapplock @Resource = {0}, @LockOwner = 'Session'", [AppLockResource], CancellationToken.None); }
        }
        finally { await db.Database.CloseConnectionAsync(); }
    }

    private async Task<bool> TryLockAsync(CancellationToken ct) =>
        (await db.Database.SqlQueryRaw<int>(
            "DECLARE @r int; EXEC @r = sp_getapplock @Resource = {0}, @LockMode = 'Exclusive', @LockOwner = 'Session', @LockTimeout = 0; SELECT @r AS [Value]", AppLockResource)
            .ToListAsync(ct)).Single() >= 0;

    private async Task<ConfirmationPassResult> PassAsync(CancellationToken ct)
    {
        var s = await db.PracticeSettings.AsNoTracking().SingleOrDefaultAsync(ct);
        if (s?.PracticeCalendarConfirmedAtUtc is not { } confirmedAt) return new(ConfirmationPassOutcome.Paused);
        if (!s.ConfirmRemindersEnabled || (!s.ConfirmReminderIndividualEnabled && !s.ConfirmReminderSummaryEnabled)) return new(ConfirmationPassOutcome.Off);

        var calendar = new BusinessCalendar(await db.PracticeOpeningDays.AsNoTracking().ToListAsync(ct),
            await db.PracticeClosureDates.AsNoTracking().Select(c => c.Date).ToListAsync(ct), clock.PracticeTimeZone);
        var now = clock.UtcNow;
        var day = calendar.LocalDate(now);
        if (!calendar.IsBusinessDay(day)) return new(ConfirmationPassOutcome.NotBusinessDay, day);
        if (now < calendar.OpeningUtc(day)) return new(ConfirmationPassOutcome.BeforeOpening, day);
        if (day <= calendar.LocalDate(confirmedAt)) return new(ConfirmationPassOutcome.BeforeFirstSendDay, day);

        var recipients = await db.UserAccounts.AsNoTracking().Where(u => u.Role == Role.FrontDesk && !u.IsDisabled).OrderBy(u => u.Id).Select(u => u.Id).ToListAsync(ct);
        if (recipients.Count == 0) return new(ConfirmationPassOutcome.NoRecipients, day);

        var n = s.ConfirmReminderIndividualDays;
        var individual = s.ConfirmReminderIndividualEnabled ? await UnconfirmedAsync(calendar, calendar.Target(day, n), now, ct) : [];
        var summaryRange = calendar.Target(day, n + s.ConfirmReminderSummaryDays);
        var summaryDue = s.ConfirmReminderSummaryEnabled && (await UnconfirmedAsync(calendar, summaryRange, now, ct)).Count > 0;

        int reminders = 0, summaries = 0;
        foreach (var recipient in recipients)
        {
            await using (var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct))
            {
                foreach (var appointment in individual)
                    reminders += await InsertAsync(recipient, NotificationKinds.AppointmentConfirmReminder, NotificationPriorities.Important,
                        string.Create(CultureInfo.InvariantCulture, $"confirm.reminder:{appointment:N}:{day:yyyyMMdd}:{recipient:N}"), appointment, null, now, ct);
                if (summaryDue)
                    summaries += await InsertAsync(recipient, NotificationKinds.AppointmentConfirmSummary, NotificationPriorities.Normal,
                        string.Create(CultureInfo.InvariantCulture, $"confirm.summary:{day:yyyyMMdd}:{recipient:N}"), null, summaryRange, now, ct);
                await tx.CommitAsync(ct);
            }
            if (AfterRecipientForTests is not null) await AfterRecipientForTests(recipient);
        }
        return new(ConfirmationPassOutcome.Ran, day, reminders, summaries, recipients.Count);
    }

    /// <summary>Unconfirmed appointments starting in the inclusive practice-local range: Scheduled status and visit state, not replaced, still ahead of now.</summary>
    internal async Task<List<Guid>> UnconfirmedAsync(BusinessCalendar calendar, (DateOnly From, DateOnly To) range, DateTimeOffset now, CancellationToken ct)
    {
        var fromUtc = clock.StartOfPracticeDayUtc(range.From);
        var toUtc = clock.StartOfPracticeDayUtc(range.To.AddDays(1));
        return await ConfirmationReminderState.OpenAppointments(db, now).AsNoTracking()            // the one Open rule (S3), shared with the display
            .Where(a => a.StartUtc >= fromUtc && a.StartUtc < toUtc)
            .OrderBy(a => a.StartUtc).ThenBy(a => a.Id).Select(a => a.Id).ToListAsync(ct);
    }

    private async Task<int> InsertAsync(Guid recipient, string kind, string priority, string key, Guid? appointment, (DateOnly From, DateOnly To)? range, DateTimeOffset now, CancellationToken ct)
    {
        SqlParameter P(string name, SqlDbType type, object? value) => new(name, type) { Value = value ?? DBNull.Value };
        try
        {
            return await db.Database.ExecuteSqlRawAsync(
                "INSERT INTO [Notifications] ([Id], [RecipientUserId], [Kind], [Priority], [SourceKey], [RelatedAppointmentId], [RelatedRangeFromDate], [RelatedRangeToDate], [CreatedAtUtc]) " +
                "SELECT @id, @recipient, @kind, @priority, @key, @appointment, @from, @to, @now " +
                (SkipExistenceCheckForTests ? "" : "WHERE NOT EXISTS (SELECT 1 FROM [Notifications] WITH (UPDLOCK, HOLDLOCK) WHERE [RecipientUserId] = @recipient AND [SourceKey] = @key)"),
                [P("@id", SqlDbType.UniqueIdentifier, Guid.NewGuid()), P("@recipient", SqlDbType.UniqueIdentifier, recipient), P("@kind", SqlDbType.NVarChar, kind),
                 P("@priority", SqlDbType.NVarChar, priority), P("@key", SqlDbType.NVarChar, key), P("@appointment", SqlDbType.UniqueIdentifier, appointment),
                 P("@from", SqlDbType.Date, range?.From.ToDateTime(TimeOnly.MinValue)), P("@to", SqlDbType.Date, range?.To.ToDateTime(TimeOnly.MinValue)),
                 P("@now", SqlDbType.DateTimeOffset, now)], ct);
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            DuplicateKeysTreatedAsSent++;
            return 0;                                                                                // another pass sent it first: already sent, not an error
        }
    }
}
