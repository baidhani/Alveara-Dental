using System.Globalization;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.LoginPresentation;

/// <summary>One rotation list entry as the administrator sends it.</summary>
public sealed record LoginRotationEntryRequest(string? Kind, string? BundledKey, Guid? AddedImageId, string? DisplayMode);

/// <summary>A validated schedule, ready to apply. <see cref="Mode"/> Manual keeps the stored rotation settings for a later return to Scheduled.</summary>
public sealed record LoginSchedulePlan(string Mode, string? Period, string? Order, string? WeekStartDay, DateOnly? StartDate, IReadOnlyList<LoginTheme> Entries, bool NewRandomOrder);

/// <summary>
/// ALV-N029 (brief 3.8, 3.4.1, 3.9): validates the scheduling fields of a save, then writes them, the list and the random-order epochs inside the caller's
/// catalog transaction, and audits the change (never the seed). Every refusal is a 400 with a stable code thrown before anything is written. Runs under
/// <see cref="LoginBackgroundCatalogGuard"/> (held by the caller), so "save a list naming an image" and "inactivate that image" are one decision.
/// </summary>
public static class LoginThemeRotationWriter
{
    public const int MinEntries = 2;
    public const int MaxEntries = 12;

    /// <summary>Null when the request carries no scheduling field (the stored schedule is kept unchanged, as before ALV-N029).</summary>
    public static async Task<LoginSchedulePlan?> ValidateAsync(AlveraDbContext db, SaveLoginPresentation r, LoginPresentationSettings stored, DateOnly today, CancellationToken ct)
    {
        if (r.Seed is not null) throw Bad("seed_not_accepted", "The random order cannot be chosen by the client. Use \"Shuffle again\".");
        if (r.Mode is null)
        {
            if (r.Period is not null || r.Order is not null || r.Rotation is not null || r.WeekStartDay is not null || r.StartDate is not null || r.NewRandomOrder is not null)
                throw Bad("theme_mode_required", "Say whether the background is Manual or Scheduled.");
            return null;
        }
        if (!LoginThemeModes.All.Contains(r.Mode)) throw Bad("theme_mode_invalid", "Choose Manual or Scheduled.");
        if (r.Mode == LoginThemeModes.Manual)
        {
            if (r.NewRandomOrder == true) throw Bad("new_random_order_not_random", "\"Shuffle again\" needs a scheduled random order.");
            var kept = (await db.LoginThemeRotationEntries.AsNoTracking().OrderBy(e => e.Position).ToListAsync(ct)).Select(LoginThemeState.ThemeOf).ToList();
            return new(LoginThemeModes.Manual, stored.RotationPeriod, stored.RotationOrder, stored.RotationWeekStartDay, stored.RotationStartDate, kept, false);
        }

        if (r.Period is null || !LoginRotationPeriods.All.Contains(r.Period)) throw Bad("rotation_period_invalid", "Choose Daily or Weekly.");
        if (r.Order is null || !LoginRotationOrders.All.Contains(r.Order)) throw Bad("rotation_order_invalid", "Choose Sequential or Random.");
        if (r.NewRandomOrder == true && r.Order != LoginRotationOrders.Random) throw Bad("new_random_order_not_random", "\"Shuffle again\" needs a random order.");
        var entries = await EntriesAsync(db, r.Rotation, ct);

        DayOfWeek? weekStart = null;
        if (r.Period == LoginRotationPeriods.Weekly)
            weekStart = LoginRotationWeekDays.Parse(r.WeekStartDay) ?? throw Bad("week_start_day_invalid", "Choose the day each week starts on.");
        else if (r.WeekStartDay is not null) throw Bad("week_start_day_not_weekly", "A week-start day applies only to a weekly rotation.");

        DateOnly? requested = null;
        if (r.StartDate is not null)
        {
            if (!DateOnly.TryParseExact(r.StartDate, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed))
                throw Bad("start_date_invalid", "Give the start date as a calendar date.");
            requested = parsed;
        }
        var start = requested ?? stored.RotationStartDate ?? throw Bad("start_date_required", "Choose the date the rotation starts.");
        if (requested is not null && requested != stored.RotationStartDate)
        {
            if (start < today) throw Bad("start_date_in_past", "The start date cannot be before today.");
            if (start > today.AddYears(1)) throw Bad("start_date_too_far", "The start date can be at most one year ahead.");
        }
        // Weekly: a changed date, a change to Weekly or a changed week-start day re-checks the date; it is never rounded. An unchanged matching date passes.
        if (weekStart is { } w && start.DayOfWeek != w)
            throw Bad("start_date_not_week_start", $"A weekly rotation must start on a {w}. Choose a {w} as the start date.");

        return new(LoginThemeModes.Scheduled, r.Period, r.Order, weekStart?.ToString(), start, entries, r.NewRandomOrder == true);
    }

    /// <summary>
    /// ALV-N029 R02 (review R01, AC-4): for a save that carries no scheduling field while a stored Random rotation has not started yet, returns the stored
    /// schedule unchanged, so <see cref="ApplyAsync"/> re-points the first order's predecessor at a changed fixed background (brief 3.4.1, "First Random save"). The
    /// seed, list and start date are kept. The stored list is taken as it is, not re-validated, so an entry made unavailable since does not refuse the save.
    /// Null otherwise (the stored schedule stays untouched, as before).
    /// </summary>
    public static LoginSchedulePlan? KeepUnstartedRandom(LoginThemeScheduleState before, DateOnly today) =>
        before.IsRandom && !LoginThemeSchedule.HasStarted(before, today)
            ? new(LoginThemeModes.Scheduled, before.Period, before.Order, before.WeekStartDay?.ToString(), before.StartDate, before.Entries, false)
            : null;

    private static async Task<IReadOnlyList<LoginTheme>> EntriesAsync(AlveraDbContext db, IReadOnlyList<LoginRotationEntryRequest?>? rotation, CancellationToken ct)
    {
        if (rotation is null || rotation.Count < MinEntries || rotation.Count > MaxEntries)
            throw Bad("rotation_size_invalid", $"A scheduled rotation needs {MinEntries} to {MaxEntries} backgrounds.");
        var ids = rotation.Select(e => e?.AddedImageId).OfType<Guid>().Distinct().ToList();
        var images = await db.LoginBackgroundImages.AsNoTracking().Where(i => ids.Contains(i.Id)).ToDictionaryAsync(i => i.Id, ct);
        var themes = new List<LoginTheme>();
        foreach (var e in rotation)
        {
            if (e?.DisplayMode is not { } mode || !LoginDisplayModes.All.Contains(mode)) throw Bad("rotation_display_mode_invalid", "Choose Tile, Stretch or Fill for every background.");
            LoginTheme theme;
            if (e.Kind == LoginBackgroundKinds.Bundled)
            {
                var b = LoginBackgroundCatalog.Find(e.BundledKey) ?? throw Bad("rotation_entry_unknown", "A background in the rotation is not in the catalog.");
                if (mode == LoginDisplayModes.Tile && !b.TileAllowed) throw Bad("rotation_tile_not_allowed", "A background in the rotation cannot be tiled. Choose Stretch or Fill.");
                theme = new(LoginBackgroundKinds.Bundled, b.Key, null, mode);
            }
            else if (e.Kind == LoginBackgroundKinds.Added)
            {
                if (e.AddedImageId is not { } id || !images.TryGetValue(id, out var image)) throw Bad("rotation_entry_unknown", "A background in the rotation is not in the catalog.");
                if (!image.IsActive) throw Bad("rotation_entry_unavailable", $"'{image.DisplayName}' has been made unavailable. Make it available first or remove it from the rotation.");
                theme = new(LoginBackgroundKinds.Added, null, id, mode);
            }
            else throw Bad("rotation_entry_kind_invalid", "Choose every background in the rotation from the catalog.");
            if (themes.Any(t => t.SameBackground(theme))) throw Bad("rotation_duplicate", "Each background can appear in the rotation only once.");
            themes.Add(theme);
        }
        return themes;
    }

    /// <summary>
    /// Applies <paramref name="plan"/> to the tracked settings row and replaces the list and epochs when they change. <paramref name="before"/> is the stored
    /// state before this save (its fixed background included); <paramref name="usable"/> is the catalog now. Returns the audit rows to write.
    /// </summary>
    public static async Task<IReadOnlyList<(string Event, string Details)>> ApplyAsync(
        AlveraDbContext db, LoginPresentationSettings s, LoginSchedulePlan plan, LoginThemeScheduleState before, Func<LoginTheme, bool> usable,
        TimeZoneInfo zone, DateTimeOffset now, CancellationToken ct)
    {
        var today = LoginThemeSchedule.PracticeDate(zone, now);
        var beforeDescription = Describe(before.Period, before.Order, before.WeekStartDay?.ToString(), before.StartDate, before.Entries);
        s.ThemeMode = plan.Mode;
        s.RotationPeriod = plan.Period;
        s.RotationOrder = plan.Order;
        s.RotationWeekStartDay = plan.Period == LoginRotationPeriods.Weekly ? plan.WeekStartDay : null;
        s.RotationStartDate = plan.StartDate;

        if (!before.Entries.SequenceEqual(plan.Entries))
        {
            await db.LoginThemeRotationEntries.ExecuteDeleteAsync(ct);                                      // inside the caller's transaction; rolled back on any failure
            db.LoginThemeRotationEntries.AddRange(plan.Entries.Select((t, i) => new LoginThemeRotationEntry
            {
                Id = Guid.NewGuid(), Position = i, Kind = t.Kind, BundledKey = t.BundledKey, AddedImageId = t.AddedImageId, DisplayMode = t.DisplayMode,
            }));
        }

        var after = new LoginThemeScheduleState(plan.Mode, plan.Period, plan.Order, LoginRotationWeekDays.Parse(plan.WeekStartDay), plan.StartDate,
            LoginThemeState.FixedOf(s), plan.Entries, before.Epochs);
        string? renewal = null;
        if (after.IsRandom)
        {
            var (epochs, dropped) = Reanchor(before, after, usable, zone, now, today);
            after = after with { Epochs = epochs };
            if (plan.NewRandomOrder)
            {
                var boundary = LoginThemeSchedule.NextBoundary(after, today);
                var shownNow = LoginThemeSchedule.Resolve(after, zone, now, usable).Theme;                 // the predecessor of the new order (brief 3.4.1 step 2)
                after = after with { Epochs = [.. after.Epochs.Where(e => e.StartDate != boundary), new(boundary, NewSeed(), shownNow)] };
                renewal = string.Create(CultureInfo.InvariantCulture, $"random order renewed: yes, effective {boundary:yyyy-MM-dd}");
            }
            else if (dropped) renewal = "scheduled order dropped";
            after = after with { Epochs = LoginThemeSchedule.Prune(after, today) };
            await ReplaceEpochsAsync(db, before.Epochs, after.Epochs, ct);
        }

        var audits = new List<(string, string)>();
        if (before.Mode != plan.Mode)
            audits.Add((LoginPresentationAuditEvents.ThemeModeChanged, $"Sign-in theme mode changed from {before.Mode} to {plan.Mode}."));
        var afterDescription = Describe(plan.Period, plan.Order, s.RotationWeekStartDay, plan.StartDate, plan.Entries);
        if (beforeDescription != afterDescription || renewal is not null)
            audits.Add((LoginPresentationAuditEvents.ThemeRotationChanged, $"Sign-in rotation: {afterDescription}; {renewal ?? "random order renewed: no"}."));
        return audits;
    }

    /// <summary>
    /// Brief 3.4.1, "other schedule changes": entering Random, or changing the period, week-start day or start date while Random, applies at once: a new
    /// epoch at the current period (k = the previous period's background as it was shown) and no scheduled epoch. Before the start date the only epoch starts
    /// on the start date with k = the fixed background. The seed is kept once set; only "Shuffle again" renews it.
    /// </summary>
    private static (IReadOnlyList<LoginRotationEpochState> Epochs, bool DroppedScheduled) Reanchor(
        LoginThemeScheduleState before, LoginThemeScheduleState after, Func<LoginTheme, bool> usable, TimeZoneInfo zone, DateTimeOffset now, DateOnly today)
    {
        var epochs = before.Epochs;
        var started = LoginThemeSchedule.HasStarted(after, today);
        var firstEpoch = epochs.FirstOrDefault(e => e.StartDate == after.StartDate);
        var needed = epochs.Count == 0 || !before.IsRandom || before.Period != after.Period || before.StartDate != after.StartDate
                     || before.WeekStartDay != after.WeekStartDay
                     || (!started && (firstEpoch is null || !after.Fixed.SameBackground(firstEpoch.Preceding)));
        if (!needed) return (epochs, false);

        var seed = epochs.Count == 0 ? NewSeed() : epochs.MaxBy(e => e.StartDate)!.Seed;
        if (!started)
            return ([new(after.StartDate!.Value, seed, after.Fixed)], epochs.Any(e => e.StartDate > today && e.StartDate != after.StartDate));
        var anchor = LoginThemeSchedule.PeriodStart(after, today);
        var previous = LoginThemeSchedule.Resolve(before, zone, LoginThemeSchedule.PreviousPeriodInstant(after, zone, now), usable).Theme;
        return ([.. epochs.Where(e => e.StartDate < anchor), new(anchor, seed, previous)], epochs.Any(e => e.StartDate > anchor));
    }

    private static async Task ReplaceEpochsAsync(AlveraDbContext db, IReadOnlyList<LoginRotationEpochState> before, IReadOnlyList<LoginRotationEpochState> after, CancellationToken ct)
    {
        static string Key(LoginRotationEpochState e) => string.Create(CultureInfo.InvariantCulture, $"{e.StartDate:yyyy-MM-dd}|{Convert.ToHexString(e.Seed)}|{e.Preceding}");
        if (before.Select(Key).SequenceEqual(after.OrderBy(e => e.StartDate).Select(Key))) return;
        await db.LoginThemeRotationEpochs.ExecuteDeleteAsync(ct);
        db.LoginThemeRotationEpochs.AddRange(after.Select(e => new LoginThemeRotationEpoch
        {
            Id = Guid.NewGuid(), StartDate = e.StartDate, Seed = e.Seed, PrecedingKind = e.Preceding?.Kind, PrecedingBundledKey = e.Preceding?.BundledKey,
            PrecedingAddedImageId = e.Preceding?.AddedImageId, PrecedingDisplayMode = e.Preceding?.DisplayMode,
        }));
    }

    private static byte[] NewSeed() => RandomNumberGenerator.GetBytes(LoginThemeRotationEpoch.SeedLength);

    private static string Describe(string? period, string? order, string? weekStart, DateOnly? start, IReadOnlyList<LoginTheme> entries) =>
        $"period {period ?? "none"}, order {order ?? "none"}, week start {weekStart ?? "none"}, start date {start?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "none"}, " +
        $"{entries.Count} background(s): {(entries.Count == 0 ? "none" : string.Join("; ", entries))}";

    private static LoginPresentationException Bad(string code, string message) => new(code, message, 400);
}
