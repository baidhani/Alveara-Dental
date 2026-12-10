using Microsoft.EntityFrameworkCore;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.LoginPresentation;

public sealed record LoginThemeEntryView(string Kind, string? BundledKey, Guid? AddedImageId, string DisplayMode, bool Usable);

/// <summary>One row of the administrator's preview: from <see cref="From"/> the sign-in page shows this theme (<see cref="IsFixed"/>: the saved fixed background).</summary>
public sealed record LoginThemePreviewPeriod(DateOnly From, string Kind, string? BundledKey, Guid? AddedImageId, string DisplayMode, bool IsFixed, bool IsFallback);

/// <summary>ALV-N029: the scheduling part of the administrator's read. Never carries a seed.</summary>
public sealed record LoginThemeScheduleView(
    string Mode, string? Period, string? Order, string? WeekStartDay, DateOnly? StartDate, DateOnly Today, IReadOnlyList<LoginThemeEntryView> Rotation,
    DateOnly? ScheduledRandomOrderFrom, bool HasUnavailableEntry, IReadOnlyList<LoginThemePreviewPeriod> Preview);

/// <summary>Which themes can be shown now (brief 3.5): a bundled key in the catalog (Tile only where allowed); an added image with a row, active, with its file.</summary>
public sealed class LoginThemeUsability(IReadOnlyDictionary<Guid, LoginBackgroundImage> images, LoginBackgroundStore store)
{
    public LoginBackgroundImage? Image(Guid? id) => id is { } x && images.TryGetValue(x, out var image) ? image : null;

    public bool IsUsable(LoginTheme theme)
    {
        if (!LoginDisplayModes.All.Contains(theme.DisplayMode)) return false;
        if (theme.Kind == LoginBackgroundKinds.Bundled)
            return LoginBackgroundCatalog.Find(theme.BundledKey) is { } b && (theme.DisplayMode != LoginDisplayModes.Tile || b.TileAllowed);
        return theme.Kind == LoginBackgroundKinds.Added && Image(theme.AddedImageId) is { IsActive: true } image && store.Exists(image.StorageName);
    }
}

/// <summary>ALV-N029: loads the stored schedule state (settings, list, epochs) and the catalog facts the resolver needs, in one place for every caller.</summary>
public static class LoginThemeState
{
    public static LoginTheme FixedOf(LoginPresentationSettings s) => new(s.BackgroundKind, s.BundledKey, s.AddedImageId, s.DisplayMode);

    public static LoginTheme ThemeOf(LoginThemeRotationEntry e) => new(e.Kind, e.BundledKey, e.AddedImageId, e.DisplayMode);

    public static LoginTheme? PrecedingOf(LoginThemeRotationEpoch e) =>
        e.PrecedingKind is null ? null : new(e.PrecedingKind, e.PrecedingBundledKey, e.PrecedingAddedImageId, e.PrecedingDisplayMode ?? LoginDisplayModes.Fill);

    public static LoginThemeScheduleState StateOf(LoginPresentationSettings s, IEnumerable<LoginThemeRotationEntry> entries, IEnumerable<LoginThemeRotationEpoch> epochs) =>
        new(s.ThemeMode, s.RotationPeriod, s.RotationOrder, LoginRotationWeekDays.Parse(s.RotationWeekStartDay), s.RotationStartDate, FixedOf(s),
            entries.OrderBy(e => e.Position).Select(ThemeOf).ToList(),
            epochs.OrderBy(e => e.StartDate).Select(e => new LoginRotationEpochState(e.StartDate, e.Seed, PrecedingOf(e))).ToList());

    public static async Task<LoginThemeScheduleState> LoadAsync(AlveraDbContext db, LoginPresentationSettings settings, CancellationToken ct)
    {
        var entries = await db.LoginThemeRotationEntries.AsNoTracking().ToListAsync(ct);
        var epochs = await db.LoginThemeRotationEpochs.AsNoTracking().ToListAsync(ct);
        return StateOf(settings, entries, epochs);
    }

    /// <summary>The added images any theme of <paramref name="state"/> names (fixed, list, preceding), read once.</summary>
    public static async Task<LoginThemeUsability> UsabilityAsync(AlveraDbContext db, LoginBackgroundStore store, LoginThemeScheduleState state, CancellationToken ct)
    {
        var ids = state.Entries.Select(e => e.AddedImageId).Append(state.Fixed.AddedImageId)
            .Concat(state.Epochs.Select(e => e.Preceding?.AddedImageId)).OfType<Guid>().Distinct().ToList();
        var images = ids.Count == 0 ? [] : await db.LoginBackgroundImages.AsNoTracking().Where(i => ids.Contains(i.Id)).ToDictionaryAsync(i => i.Id, ct);
        return new LoginThemeUsability(images, store);
    }

    /// <summary>The scheduling view and preview: the current period and the next three (with "until the start date: fixed" when it has not started).</summary>
    public static LoginThemeScheduleView ViewOf(LoginPresentationSettings s, LoginThemeScheduleState state, LoginThemeUsability usability, DateOnly today)
    {
        var rotation = state.Entries.Select(e => new LoginThemeEntryView(e.Kind, e.BundledKey, e.AddedImageId, e.DisplayMode, usability.IsUsable(e))).ToList();
        var preview = new List<LoginThemePreviewPeriod>();
        DateOnly? scheduled = null;
        if (!state.IsScheduled) preview.Add(Row(today, new(state.Fixed, LoginThemeSource.Fixed, [])));
        else
        {
            var started = LoginThemeSchedule.HasStarted(state, today);
            if (!started) preview.Add(Row(today, new(state.Fixed, LoginThemeSource.Fixed, [])));
            var first = started ? LoginThemeSchedule.PeriodStart(state, today) : state.StartDate!.Value;
            for (var n = 0; n < (started ? 4 : 3); n++)
            {
                var from = first.AddDays(n * LoginThemeSchedule.PeriodLengthDays(state.Period));
                preview.Add(Row(from, LoginThemeSchedule.ResolveDate(state, from, usability.IsUsable)));
            }
            if (state.IsRandom)
                scheduled = state.Epochs.Where(e => e.StartDate > LoginThemeSchedule.CurrentOrFirstPeriodStart(state, today)!.Value).Select(e => (DateOnly?)e.StartDate).Min();
        }
        return new(s.ThemeMode, s.RotationPeriod, s.RotationOrder, s.RotationWeekStartDay, s.RotationStartDate, today, rotation, scheduled,
            rotation.Any(r => !r.Usable), preview);

        LoginThemePreviewPeriod Row(DateOnly from, LoginThemeResolution r)
        {
            var theme = r.Source == LoginThemeSource.Fixed && !usability.IsUsable(r.Theme) ? LoginTheme.Default : r.Theme;
            return new(from, theme.Kind, theme.BundledKey, theme.AddedImageId, theme.DisplayMode, r.Source == LoginThemeSource.Fixed,
                r.Source == LoginThemeSource.RotationEmpty || !ReferenceEquals(theme, r.Theme));
        }
    }
}
