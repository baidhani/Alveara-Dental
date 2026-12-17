using System.Data;
using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.Configuration;

public sealed record PracticeOpeningDayView(int DayOfWeek, bool IsOpen, string? OpensAt);
public sealed record PracticeClosureView(string Date, string? Label);
/// <summary>ALV-N031: the calendar as one snapshot (IO-1): the version always belongs to the days and closures beside it.</summary>
public sealed record PracticeCalendarView(bool Configured, int Version, bool Confirmed, DateTimeOffset? ConfirmedAtUtc, int? ConfirmedVersion,
    IReadOnlyList<PracticeOpeningDayView> Days, IReadOnlyList<PracticeClosureView> Closures);
public sealed record OpeningDayInput(int? DayOfWeek, bool? IsOpen, string? OpensAt);

/// <summary>
/// ALV-N031 (OD-34; brief rev2 sections 3 and D-9): the practice calendar - open weekdays with an opening time, and closure dates - and its confirmation.
/// Every write holds the practice settings row (UPDLOCK, HOLDLOCK) until commit, compares the caller's calendar version, adds one to it and audits in the same
/// transaction; a stale version is 409 <c>calendar_changed</c> and changes nothing. Asking for what is already there writes nothing (an idempotent retry).
/// Confirming needs the version the administrator reviewed; it is set once and never cleared, and a confirm of an already confirmed calendar answers with
/// the original confirmation. Failure modes: no practice row (409 <c>practice_not_configured</c>), invalid input (400 with a stable code), a stale version
/// (409); a database failure surfaces with its own error class and rolls the whole change back.
/// </summary>
public sealed class PracticeCalendarService(AlveraDbContext db, IPracticeClock clock)
{
    private const string Entity = "PracticeCalendar";

    /// <summary>IO-1: one consistent snapshot. The read holds the practice settings row (UPDLOCK, HOLDLOCK) the way every calendar write does before it changes anything,
    /// so no write can be part-way through while the version, the days and the closures are read; the reads themselves see committed data. (SNAPSHOT isolation is not
    /// used: it is not enabled on every installation.)</summary>
    public async Task<PracticeCalendarView> GetAsync(CancellationToken ct)
    {
        await using var tx = await HoldSettingsAsync(db, ct);
        var settings = await db.PracticeSettings.AsNoTracking().SingleOrDefaultAsync(ct);
        var days = await db.PracticeOpeningDays.AsNoTracking().OrderBy(d => d.DayOfWeek).ToListAsync(ct);
        var closures = await db.PracticeClosureDates.AsNoTracking().OrderBy(c => c.Date).ToListAsync(ct);
        await tx.CommitAsync(ct);
        return View(settings, days, closures);
    }

    public async Task<PracticeCalendarView> SaveWeekAsync(IReadOnlyList<OpeningDayInput>? days, int? expectedVersion, Guid actor, CancellationToken ct)
    {
        var wanted = ParseWeek(days);
        await using var tx = await HoldSettingsAsync(db, ct);
        var settings = await LoadSettingsAsync(ct);
        var current = await db.PracticeOpeningDays.OrderBy(d => d.DayOfWeek).ToListAsync(ct);
        var changes = new List<string>();
        foreach (var day in current)
        {
            var want = wanted[day.DayOfWeek];
            if (day.IsOpen == want.IsOpen && day.OpensAt == want.OpensAt) continue;
            changes.Add($"{(DayOfWeek)day.DayOfWeek} {Describe(day.IsOpen, day.OpensAt)} -> {Describe(want.IsOpen, want.OpensAt)}");
            day.IsOpen = want.IsOpen;
            day.OpensAt = want.OpensAt;
        }
        if (changes.Count == 0) return await FinishUnchangedAsync(tx, ct);                       // the no-op, before the version (idempotent retry)
        await CommitChangeAsync(tx, settings, expectedVersion, ConfigurationAuditEvents.PracticeCalendarChanged, $"Opening days changed: {string.Join("; ", changes)}.", actor, ct);
        return await GetAsync(ct);
    }

    public async Task<PracticeCalendarView> AddClosureAsync(string? date, string? label, int? expectedVersion, Guid actor, CancellationToken ct)
    {
        var day = ParseDate(date);
        var cleanLabel = ConfigurationWrite.OptionalText(label, "Closure label", PracticeCalendarRules.LabelMaxLength);
        if (cleanLabel is not null && cleanLabel.Any(char.IsControl)) throw new ConfigurationException("closure_label_invalid", "The closure label cannot contain line breaks or control characters.");
        await using var tx = await HoldSettingsAsync(db, ct);
        var settings = await LoadSettingsAsync(ct);
        var existing = await db.PracticeClosureDates.SingleOrDefaultAsync(c => c.Date == day, ct);
        if (existing is not null)
        {
            if (existing.Label == cleanLabel) return await FinishUnchangedAsync(tx, ct);
            throw new ConfigurationException("closure_exists", "That date is already a closure. Remove it first to change its label.", 409);
        }
        db.PracticeClosureDates.Add(new PracticeClosureDate { Date = day, Label = cleanLabel, CreatedAtUtc = clock.UtcNow, CreatedByUserId = actor });
        await CommitChangeAsync(tx, settings, expectedVersion, ConfigurationAuditEvents.PracticeClosureAdded,
            $"Closure added: {Iso(day)}{(cleanLabel is null ? "" : $" ({cleanLabel})")}.", actor, ct);
        return await GetAsync(ct);
    }

    public async Task<PracticeCalendarView> RemoveClosureAsync(string? date, int? expectedVersion, Guid actor, CancellationToken ct)
    {
        var day = ParseDate(date);
        await using var tx = await HoldSettingsAsync(db, ct);
        var settings = await LoadSettingsAsync(ct);
        var existing = await db.PracticeClosureDates.SingleOrDefaultAsync(c => c.Date == day, ct);
        if (existing is null) return await FinishUnchangedAsync(tx, ct);
        db.PracticeClosureDates.Remove(existing);
        await CommitChangeAsync(tx, settings, expectedVersion, ConfigurationAuditEvents.PracticeClosureRemoved, $"Closure removed: {Iso(day)}.", actor, ct);
        return await GetAsync(ct);
    }

    /// <summary>D-9: confirms exactly the version reviewed; a different current version is 409 <c>calendar_changed</c> and leaves the calendar unconfirmed (reminders paused).</summary>
    public async Task<PracticeCalendarView> ConfirmAsync(int? reviewedVersion, Guid actor, CancellationToken ct)
    {
        if (reviewedVersion is null) throw new ConfigurationException("calendar_version_required", "Say which version of the practice calendar you reviewed.");
        await using var tx = await HoldSettingsAsync(db, ct);
        var settings = await LoadSettingsAsync(ct);
        if (settings.PracticeCalendarConfirmedAtUtc is not null) return await FinishUnchangedAsync(tx, ct);   // set once: the original confirmation stands
        if (settings.PracticeCalendarVersion != reviewedVersion) throw CalendarChanged();
        var now = clock.UtcNow;
        settings.PracticeCalendarConfirmedAtUtc = now;
        settings.PracticeCalendarConfirmedByUserId = actor;
        settings.PracticeCalendarConfirmedVersion = reviewedVersion;
        settings.UpdatedAtUtc = now;
        ConfigurationWrite.Audit(db, ConfigurationAuditEvents.PracticeCalendarConfirmed, Entity, settings.Id, actor,
            $"Practice calendar confirmed at version {reviewedVersion}; confirmation reminders may start from the next business day's opening time.");
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return await GetAsync(ct);
    }

    /// <summary>F-1/F-2 pattern (ALV-N036): the practice settings row first, until commit. Also used by the reminder settings.</summary>
    internal static async Task<IDbContextTransaction> HoldSettingsAsync(AlveraDbContext db, CancellationToken ct)
    {
        var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        await db.Database.ExecuteSqlRawAsync("SELECT [Id] FROM [PracticeSettings] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {0}", [PracticeSettings.SingletonId], ct);
        return tx;
    }

    internal static ConfigurationException NotConfigured() => new("practice_not_configured", "Save the practice information first.", 409);

    private async Task<PracticeSettings> LoadSettingsAsync(CancellationToken ct) =>
        await db.PracticeSettings.SingleOrDefaultAsync(s => s.Id == PracticeSettings.SingletonId, ct) ?? throw NotConfigured();

    private async Task<PracticeCalendarView> FinishUnchangedAsync(IDbContextTransaction tx, CancellationToken ct)
    {
        await tx.CommitAsync(ct);
        return await GetAsync(ct);
    }

    private async Task CommitChangeAsync(IDbContextTransaction tx, PracticeSettings settings, int? expectedVersion, string auditEvent, string details, Guid actor, CancellationToken ct)
    {
        if (expectedVersion is null) throw new ConfigurationException("calendar_version_required", "The calendar version you are editing is required. Reload and try again.");
        if (settings.PracticeCalendarVersion != expectedVersion) throw CalendarChanged();
        settings.PracticeCalendarVersion++;
        settings.UpdatedAtUtc = clock.UtcNow;
        ConfigurationWrite.Audit(db, auditEvent, Entity, settings.Id, actor, $"{details} Calendar version {expectedVersion} -> {settings.PracticeCalendarVersion}.");
        await ConfigurationWrite.SaveAsync(db, Entity, settings.Id, ct);
        await tx.CommitAsync(ct);
    }

    private static ConfigurationException CalendarChanged() =>
        new("calendar_changed", "The practice calendar changed since you reviewed it. Review it again before confirming or saving.", 409);

    private static Dictionary<int, (bool IsOpen, TimeOnly? OpensAt)> ParseWeek(IReadOnlyList<OpeningDayInput>? days)
    {
        if (days is null || days.Count != 7 || days.Any(d => d.DayOfWeek is null or < 0 or > 6 || d.IsOpen is null) || days.Select(d => d.DayOfWeek).Distinct().Count() != 7)
            throw new ConfigurationException("opening_days_invalid", "Give all seven weekdays (0 = Sunday to 6 = Saturday), each once, open or closed.");
        var result = new Dictionary<int, (bool, TimeOnly?)>();
        foreach (var d in days)
        {
            if (d.IsOpen!.Value)
            {
                if (!TimeOnly.TryParseExact(d.OpensAt, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var opens))
                    throw new ConfigurationException("opening_time_invalid", $"{(DayOfWeek)d.DayOfWeek!.Value}: give the opening time as HH:mm (for example 08:00).");
                result[d.DayOfWeek!.Value] = (true, opens);
            }
            else
            {
                if (!string.IsNullOrEmpty(d.OpensAt)) throw new ConfigurationException("opening_time_invalid", $"{(DayOfWeek)d.DayOfWeek!.Value} is closed, so it has no opening time.");
                result[d.DayOfWeek!.Value] = (false, null);
            }
        }
        if (!result.Values.Any(v => v.Item1)) throw new ConfigurationException("no_open_day", "At least one weekday must be open.");
        return result;
    }

    private static DateOnly ParseDate(string? date)
    {
        if (!DateOnly.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var day) || day.Year < 2000 || day.Year > 2199)
            throw new ConfigurationException("closure_date_invalid", "Give the closure date as YYYY-MM-DD.");
        return day;
    }

    private static string Iso(DateOnly d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    private static string Time(TimeOnly? t) => t?.ToString("HH:mm", CultureInfo.InvariantCulture) ?? "";
    private static string Describe(bool open, TimeOnly? opens) => open ? $"open {Time(opens)}" : "closed";

    private static PracticeCalendarView View(PracticeSettings? s, List<PracticeOpeningDay> days, List<PracticeClosureDate> closures) => new(
        s is not null, s?.PracticeCalendarVersion ?? 0, s?.PracticeCalendarConfirmedAtUtc is not null, s?.PracticeCalendarConfirmedAtUtc, s?.PracticeCalendarConfirmedVersion,
        days.Select(d => new PracticeOpeningDayView(d.DayOfWeek, d.IsOpen, d.OpensAt is null ? null : Time(d.OpensAt))).ToList(),
        closures.Select(c => new PracticeClosureView(Iso(c.Date), c.Label)).ToList());
}
