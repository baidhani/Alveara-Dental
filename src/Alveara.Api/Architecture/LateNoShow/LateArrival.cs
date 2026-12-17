using System.Globalization;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Architecture.Time;

namespace Alveara.Api.Architecture.LateNoShow;

/// <summary>
/// ALV-N032 (brief rev2 sections 3 and 4): the one rule for "late" and "due for an automatic no-show", in elapsed UTC minutes (a DST change during the wait neither
/// shortens nor lengthens it), boundaries inclusive. An appointment counts only while it is Scheduled, before arrival (Scheduled or Confirmed visit state) and never
/// checked in; the caller also limits it to today's practice-local day. <see cref="IsLate(Appointment, int, IPracticeClock)"/> is THE Late rule (brief section 3) used by
/// the appointment views (calendar and board, through AppointmentViewBuilder) and by the job's candidate selection, so all three agree (S3b test).
/// </summary>
public static class LateArrival
{
    public static bool IsWaiting(Appointment a) =>
        a.Status == AppointmentStatuses.Scheduled && (a.FlowState == VisitStates.Scheduled || a.FlowState == VisitStates.Confirmed);

    public static bool IsLate(DateTimeOffset startUtc, int lateMinutes, DateTimeOffset nowUtc) => nowUtc >= startUtc.AddMinutes(lateMinutes);

    /// <summary>
    /// The Late flag (brief section 3, derived at read time, never stored): Scheduled, before arrival, starting on today's practice-local day, and at least the late threshold
    /// past its start. Deviation from the brief's <c>IsLate(appointment, settings, nowUtc)</c>: the practice clock is passed instead of nowUtc, because "today" needs the
    /// practice zone as well as the instant; the threshold is passed as a number so callers without a settings row use the default (10).
    /// </summary>
    public static bool IsLate(Appointment a, int lateMinutes, IPracticeClock clock)
    {
        var now = clock.UtcNow;
        return IsWaiting(a) && DateOnly.FromDateTime(clock.ToPracticeLocal(a.StartUtc).DateTime) == DateOnly.FromDateTime(clock.ToPracticeLocal(now).DateTime)
            && IsLate(a.StartUtc, lateMinutes, now);
    }

    /// <summary>The late threshold in force: the practice setting, or the default when the practice is not configured yet.</summary>
    public const int DefaultLateMinutes = 10;

    public static bool IsDueForNoShow(DateTimeOffset startUtc, int noShowMinutes, DateTimeOffset nowUtc) => nowUtc >= startUtc.AddMinutes(noShowMinutes);

    /// <summary>The late notice's source key: one per appointment, start and recipient (88 characters, the allowed set).</summary>
    public static string NoticeKey(Guid appointment, DateTimeOffset startUtc, Guid recipient) =>
        string.Create(CultureInfo.InvariantCulture, $"appt.late:{appointment:N}:{startUtc.UtcDateTime:yyyyMMddHHmm}:{recipient:N}");
}
