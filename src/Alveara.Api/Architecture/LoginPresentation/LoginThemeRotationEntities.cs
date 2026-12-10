namespace Alveara.Api.Architecture.LoginPresentation;

/// <summary>ALV-N029 (brief 3.3): Manual shows the saved fixed background; Scheduled rotates over the list from the rotation start date on.</summary>
public static class LoginThemeModes
{
    public const string Manual = "Manual";
    public const string Scheduled = "Scheduled";
    public static readonly IReadOnlyList<string> All = [Manual, Scheduled];
}

/// <summary>ALV-N029 (brief 3.2): a period is one practice-local calendar day, or one week starting on the configured week-start day.</summary>
public static class LoginRotationPeriods
{
    public const string Daily = "Daily";
    public const string Weekly = "Weekly";
    public static readonly IReadOnlyList<string> All = [Daily, Weekly];
}

/// <summary>ALV-N029 (brief 3.4): list order over the usable entries, or a seeded random order without consecutive repeats.</summary>
public static class LoginRotationOrders
{
    public const string Sequential = "Sequential";
    public const string Random = "Random";
    public static readonly IReadOnlyList<string> All = [Sequential, Random];
}

/// <summary>ALV-N029: the weekday names accepted for <c>weekStartDay</c> (the names of <see cref="DayOfWeek"/>).</summary>
public static class LoginRotationWeekDays
{
    public static readonly IReadOnlyList<string> All = Enum.GetNames<DayOfWeek>();

    public static DayOfWeek? Parse(string? name) => name is not null && All.Contains(name) ? Enum.Parse<DayOfWeek>(name) : null;
}

/// <summary>
/// ALV-N029 (brief 3.11): one entry of the ordered rotation list: a bundled key or an added image, with its display mode. <see cref="Position"/> is 0-based and
/// unique; a background appears at most once (unique filtered indexes back the "no duplicate theme" rule).
/// </summary>
public class LoginThemeRotationEntry
{
    public Guid Id { get; set; }
    public int Position { get; set; }
    public required string Kind { get; set; }
    public string? BundledKey { get; set; }
    public Guid? AddedImageId { get; set; }
    public required string DisplayMode { get; set; }
}

/// <summary>
/// ALV-N029 (brief 3.4.1): one random order. It governs every period whose start date is on or after <see cref="StartDate"/> until a later epoch starts.
/// <see cref="Seed"/> keys the permutation and is never audited, logged or published. The preceding background (the one shown in the period just before
/// <see cref="StartDate"/>) is what the epoch's first period must not repeat; it is null-shaped when unknown.
/// </summary>
public class LoginThemeRotationEpoch
{
    public const int SeedLength = 16;

    public Guid Id { get; set; }
    public DateOnly StartDate { get; set; }
    public byte[] Seed { get; set; } = [];
    public string? PrecedingKind { get; set; }
    public string? PrecedingBundledKey { get; set; }
    public Guid? PrecedingAddedImageId { get; set; }
    public string? PrecedingDisplayMode { get; set; }
}
