using System.Globalization;
using Alveara.Api.Architecture.Configuration;

namespace Alveara.Api.Architecture.ConfirmationReminders;

/// <summary>The calendar was configured with no business day within a year: the pass is skipped and logged (no reminder can ever be due).</summary>
public sealed class NoBusinessDayException(string message) : Exception(message);

/// <summary>
/// ALV-N031 (OD-34; brief rev2 section 4): business-day arithmetic over the practice calendar. Pure (no I/O): built from the seven weekdays, the closure dates and the
/// practice time zone, so every rule is unit-tested on any zone.
/// - A business day is an open weekday that is not a closure date.
/// - <see cref="AddBusinessDays"/>(d, k) is the k-th business day after d (k = 0 is d itself); it searches at most 366 days.
/// - <see cref="Target"/>(D, k) is the window an action on business day D covers: every calendar date in (AddBusinessDays(D, k - 1), AddBusinessDays(D, k)], so an
///   appointment on a closed day or a closure is covered once, together with the next business day, and never skipped or doubled.
/// - <see cref="OpeningUtc"/>(D) is D's opening time as an instant; a time that does not exist (spring forward) moves to the first minute that does, an ambiguous one
///   (fall back) takes the earlier instant - so a valid calendar never makes the job throw.
/// </summary>
public sealed class BusinessCalendar
{
    private const int SearchLimitDays = 366;
    private readonly Dictionary<int, TimeOnly?> _opensAt;
    private readonly HashSet<DateOnly> _closures;
    private readonly TimeZoneInfo _zone;

    public BusinessCalendar(IEnumerable<PracticeOpeningDay> days, IEnumerable<DateOnly> closures, TimeZoneInfo zone)
    {
        _opensAt = days.ToDictionary(d => d.DayOfWeek, d => d.IsOpen ? d.OpensAt : null);
        _closures = [.. closures];
        _zone = zone;
    }

    public bool IsBusinessDay(DateOnly date) => _opensAt.GetValueOrDefault((int)date.DayOfWeek) is not null && !_closures.Contains(date);

    public DateOnly AddBusinessDays(DateOnly date, int count)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(count);
        var day = date;
        for (var found = 0; found < count;)
        {
            day = Next(day);
            found++;
        }
        return day;
    }

    /// <summary>The inclusive practice-local date range (From, To) that the action of business day <paramref name="day"/> covers, <paramref name="count"/> business days ahead.</summary>
    public (DateOnly From, DateOnly To) Target(DateOnly day, int count)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(count, 1);
        return (AddBusinessDays(day, count - 1).AddDays(1), AddBusinessDays(day, count));
    }

    /// <summary>The first business day strictly after <paramref name="date"/>.</summary>
    public DateOnly Next(DateOnly date)
    {
        var day = date;
        for (var i = 0; i < SearchLimitDays; i++)
        {
            day = day.AddDays(1);
            if (IsBusinessDay(day)) return day;
        }
        throw new NoBusinessDayException("The practice calendar has no business day within a year.");
    }

    public DateTimeOffset OpeningUtc(DateOnly businessDay)
    {
        var opens = _opensAt.GetValueOrDefault((int)businessDay.DayOfWeek)
            ?? throw new InvalidOperationException(string.Create(CultureInfo.InvariantCulture, $"{businessDay:yyyy-MM-dd} is not an open weekday."));
        // U-147: the clock's shared rule - spring forward: the first minute that exists; fall back: the earlier instant
        return Time.PracticeDayBoundary.ResolveUtc(_zone, businessDay.ToDateTime(opens, DateTimeKind.Unspecified));
    }

    public DateOnly LocalDate(DateTimeOffset utc) => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(utc, _zone).DateTime);
}
