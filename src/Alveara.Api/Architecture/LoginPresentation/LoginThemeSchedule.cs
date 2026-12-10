using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;
using Alveara.Api.Architecture.Time;

namespace Alveara.Api.Architecture.LoginPresentation;

/// <summary>A sign-in theme: a bundled key or an added image, and how it fills the page. Two themes are the same background when kind and key/id match.</summary>
public sealed record LoginTheme(string Kind, string? BundledKey, Guid? AddedImageId, string DisplayMode)
{
    public static LoginTheme Default { get; } = new(LoginBackgroundKinds.Bundled, LoginBackgroundCatalog.DefaultKey, null, LoginDisplayModes.Tile);

    public bool SameBackground(LoginTheme? other) => other is not null && Kind == other.Kind && BundledKey == other.BundledKey && AddedImageId == other.AddedImageId;

    public override string ToString() => Kind == LoginBackgroundKinds.Bundled ? $"bundled '{BundledKey}' ({DisplayMode})" : $"added image {AddedImageId} ({DisplayMode})";
}

/// <summary>One stored random order (brief 3.4.1).</summary>
public sealed record LoginRotationEpochState(DateOnly StartDate, byte[] Seed, LoginTheme? Preceding);

/// <summary>Everything <see cref="LoginThemeSchedule.Resolve"/> reads besides the instant and the catalog: the stored configuration including the epochs.</summary>
public sealed record LoginThemeScheduleState(
    string Mode, string? Period, string? Order, DayOfWeek? WeekStartDay, DateOnly? StartDate, LoginTheme Fixed,
    IReadOnlyList<LoginTheme> Entries, IReadOnlyList<LoginRotationEpochState> Epochs)
{
    public bool IsScheduled => Mode == LoginThemeModes.Scheduled && Period is not null && Order is not null && StartDate is not null
                               && (Period == LoginRotationPeriods.Daily || WeekStartDay is not null);
    public bool IsRandom => IsScheduled && Order == LoginRotationOrders.Random;
}

public enum LoginThemeSource { Fixed, Rotation, RotationEmpty }

/// <summary>The result of <see cref="LoginThemeSchedule.Resolve"/>. For <see cref="LoginThemeSource.Fixed"/> the caller still checks the fixed background (existing fallback).</summary>
public sealed record LoginThemeResolution(LoginTheme Theme, LoginThemeSource Source, IReadOnlyList<LoginTheme> Unusable);

/// <summary>
/// ALV-N029 (brief 3.1 to 3.5, 3.7): THE resolver. Pure: a function of the stored state, the usability of each entry (the catalog now) and the instant; no
/// timer, no per-period write, so restarts and concurrent callers agree. Periods count practice-local calendar dates through
/// <see cref="PracticeDayBoundary.StartUtc"/>, which makes both schedules DST-proof. Random order: HMAC-SHA256-keyed Fisher-Yates per cycle of M periods,
/// with the boundary swap of brief 3.4 (never recursive because a cycle's last element is never moved when M >= 3).
/// </summary>
public static class LoginThemeSchedule
{
    /// <summary>The practice date d with StartUtc(d) &lt;= instant &lt; StartUtc(d + 1).</summary>
    public static DateOnly PracticeDate(TimeZoneInfo zone, DateTimeOffset instant)
    {
        var d = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(instant, zone).DateTime);
        if (PracticeDayBoundary.StartUtc(zone, d) > instant) return d.AddDays(-1);              // a skipped midnight: the day starts later than 00:00
        if (PracticeDayBoundary.StartUtc(zone, d.AddDays(1)) <= instant) return d.AddDays(1);   // a doubled midnight: the day starts at the earlier one
        return d;
    }

    public static int PeriodLengthDays(string? period) => period == LoginRotationPeriods.Weekly ? 7 : 1;

    /// <summary>The first date of the period containing <paramref name="date"/> (Weekly: the latest week-start day on or before it).</summary>
    public static DateOnly PeriodStart(LoginThemeScheduleState state, DateOnly date) =>
        state.Period == LoginRotationPeriods.Weekly && state.WeekStartDay is { } w ? date.AddDays(-(((int)date.DayOfWeek - (int)w + 7) % 7)) : date;

    /// <summary>Whole periods from <paramref name="anchor"/> to <paramref name="periodStart"/> (floor; negative before the anchor).</summary>
    public static long PeriodIndex(string? period, DateOnly anchor, DateOnly periodStart) => FloorDiv(periodStart.DayNumber - anchor.DayNumber, PeriodLengthDays(period));

    public static bool HasStarted(LoginThemeScheduleState state, DateOnly date) => state.IsScheduled && date >= state.StartDate!.Value;

    /// <summary>The first date of the current rotation period, or of the first one when the rotation has not started; null when not scheduled.</summary>
    public static DateOnly? CurrentOrFirstPeriodStart(LoginThemeScheduleState state, DateOnly today) =>
        !state.IsScheduled ? null : HasStarted(state, today) ? PeriodStart(state, today) : state.StartDate!.Value;

    /// <summary>The next boundary at which a "Shuffle again" takes effect: the next period start, or the rotation start date when it has not started.</summary>
    public static DateOnly NextBoundary(LoginThemeScheduleState state, DateOnly today) =>
        HasStarted(state, today) ? PeriodStart(state, today).AddDays(PeriodLengthDays(state.Period)) : state.StartDate!.Value;

    /// <summary>One tick before the start of the period containing <paramref name="instant"/>: an instant of the previous period (brief 3.7).</summary>
    public static DateTimeOffset PreviousPeriodInstant(LoginThemeScheduleState state, TimeZoneInfo zone, DateTimeOffset instant)
    {
        var date = PracticeDate(zone, instant);
        var start = state.IsScheduled ? PeriodStart(state, date) : date;
        return PracticeDayBoundary.StartUtc(zone, start).AddTicks(-1);
    }

    public static LoginThemeResolution Resolve(LoginThemeScheduleState state, TimeZoneInfo zone, DateTimeOffset instant, Func<LoginTheme, bool> usable) =>
        ResolveDate(state, PracticeDate(zone, instant), usable);

    /// <summary>The theme of the period containing the practice date <paramref name="date"/>.</summary>
    public static LoginThemeResolution ResolveDate(LoginThemeScheduleState state, DateOnly date, Func<LoginTheme, bool> usable)
    {
        if (!HasStarted(state, date)) return new(state.Fixed, LoginThemeSource.Fixed, []);
        var periodStart = PeriodStart(state, date);
        var unusable = state.Entries.Where(e => !usable(e)).ToList();
        var u = state.Entries.Where(usable).ToList();
        if (u.Count == 0) return new(LoginTheme.Default, LoginThemeSource.RotationEmpty, unusable);

        if (state.Order != LoginRotationOrders.Random || Governor(state.Epochs, periodStart) is not { } epoch)
            return new(u[(int)Mod(PeriodIndex(state.Period, state.StartDate!.Value, periodStart), u.Count)], LoginThemeSource.Rotation, unusable);
        return new(u[Pick(epoch, u, PeriodIndex(state.Period, epoch.StartDate, periodStart))], LoginThemeSource.Rotation, unusable);
    }

    /// <summary>The epoch with the latest start on or before <paramref name="periodStart"/>; earlier periods use the earliest epoch (deterministic).</summary>
    public static LoginRotationEpochState? Governor(IReadOnlyList<LoginRotationEpochState> epochs, DateOnly periodStart) =>
        epochs.Where(e => e.StartDate <= periodStart).MaxBy(e => e.StartDate) ?? epochs.MinBy(e => e.StartDate);

    /// <summary>The index into the usable list for period <paramref name="q"/> of <paramref name="epoch"/> (brief 3.4, Random).</summary>
    public static int Pick(LoginRotationEpochState epoch, IReadOnlyList<LoginTheme> u, long q)
    {
        var m = u.Count;
        if (m == 1) return 0;
        var k = epoch.Preceding is null ? -1 : IndexOf(u, epoch.Preceding);
        if (m == 2)
        {
            var start = k >= 0 ? 1 - k : StartBit(epoch.Seed);
            return (int)Mod(start + q, 2);
        }
        var c = FloorDiv(q, m);
        var i = (int)(q - c * m);
        return CycleOrder(epoch.Seed, m, c, k)[i];
    }

    /// <summary>The order of cycle <paramref name="c"/> after the boundary swap (positions 0 and 1 swap when the first equals the element before it).</summary>
    public static int[] CycleOrder(byte[] seed, int m, long c, int precedingIndex)
    {
        var order = Permutation(seed, m, c);
        var before = c == 0 ? precedingIndex : Permutation(seed, m, c - 1)[m - 1];   // the RAW last element: it is never moved when m >= 3
        if (order[0] == before) (order[0], order[1]) = (order[1], order[0]);
        return order;
    }

    /// <summary>The raw Fisher-Yates permutation of 0..m-1 for cycle <paramref name="c"/>, driven by HMAC-SHA256(seed, "perm" | m | c | block).</summary>
    public static int[] Permutation(byte[] seed, int m, long c)
    {
        var order = Enumerable.Range(0, m).ToArray();
        var stream = new List<byte>();
        var block = 0;
        var offset = 0;
        for (var j = m - 1; j >= 1; j--)
        {
            if (offset + 4 > stream.Count)
            {
                var data = new byte[4 + 4 + 8 + 4];
                Encoding.ASCII.GetBytes("perm").CopyTo(data, 0);
                BinaryPrimitives.WriteInt32LittleEndian(data.AsSpan(4), m);
                BinaryPrimitives.WriteInt64LittleEndian(data.AsSpan(8), c);
                BinaryPrimitives.WriteInt32LittleEndian(data.AsSpan(16), block++);
                stream.AddRange(HMACSHA256.HashData(seed, data));
            }
            var r = (int)(BinaryPrimitives.ReadUInt32LittleEndian(stream.GetRange(offset, 4).ToArray()) % (uint)(j + 1));   // bias below 3e-9 for m <= 12
            offset += 4;
            (order[j], order[r]) = (order[r], order[j]);
        }
        return order;
    }

    public static int StartBit(byte[] seed) => HMACSHA256.HashData(seed, Encoding.ASCII.GetBytes("start"))[0] & 1;

    /// <summary>
    /// The epochs a save keeps (brief 3.4.1): those governing the previous period, the current (or first) period, and every later one. Pruning never changes
    /// what those periods resolve to.
    /// </summary>
    public static IReadOnlyList<LoginRotationEpochState> Prune(LoginThemeScheduleState state, DateOnly today)
    {
        if (state.Epochs.Count == 0 || CurrentOrFirstPeriodStart(state, today) is not { } current) return state.Epochs;
        var previous = current.AddDays(-PeriodLengthDays(state.Period));
        var keep = new HashSet<DateOnly>(state.Epochs.Where(e => e.StartDate > current).Select(e => e.StartDate));
        if (Governor(state.Epochs, previous) is { } p) keep.Add(p.StartDate);
        if (Governor(state.Epochs, current) is { } g) keep.Add(g.StartDate);
        return state.Epochs.Where(e => keep.Contains(e.StartDate)).OrderBy(e => e.StartDate).ToList();
    }

    private static int IndexOf(IReadOnlyList<LoginTheme> u, LoginTheme theme)
    {
        for (var i = 0; i < u.Count; i++) if (u[i].SameBackground(theme)) return i;
        return -1;
    }

    private static long FloorDiv(long a, long b) => a >= 0 ? a / b : -((-a + b - 1) / b);
    private static long Mod(long a, long b) => a - FloorDiv(a, b) * b;
}
