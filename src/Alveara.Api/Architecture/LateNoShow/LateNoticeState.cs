using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.LateNoShow;

/// <summary>ALV-N032 S3b: the display states of a late notice, derived from its appointment at read time (the stored row never changes).</summary>
public static class LateNoticeStates
{
    public const string Open = "Open";
    /// <summary>Resolved because the appointment was moved: the notice belongs to the start that triggered it (review R01 item 2).</summary>
    public const string Rescheduled = "Rescheduled";
    /// <summary>Resolved: cancelled (or replaced), no-show, arrived, or the appointment no longer exists.</summary>
    public const string Resolved = "Resolved";
}

/// <summary>
/// ALV-N032 S3b (brief rev2 section 5.1, review R01 item 2): THE one precedence rule for a late notice, first match wins:
/// 1. the appointment's start differs from the notice's <c>RelatedAppointmentStartUtc</c> -> <see cref="LateNoticeStates.Rescheduled"/> (a resolved state);
/// 2. cancelled or no-show, or arrived (checked in or later), or missing -> <see cref="LateNoticeStates.Resolved"/>;
/// 3. otherwise -> <see cref="LateNoticeStates.Open"/> (Important).
/// <see cref="Of"/> is the rule in code (the list); <see cref="Waiting"/> is rule 3 as a query (the Important count, the banner's newest time and the list order), so the
/// list, count and banner agree by construction. A notice rescheduled back to its original start matches row 3 again (T-12b): same start, same key, never a second notice.
/// </summary>
public static class LateNoticeState
{
    public static string Of(Appointment? appointment, Notification notice) =>
        appointment is not null && appointment.StartUtc != notice.RelatedAppointmentStartUtc ? LateNoticeStates.Rescheduled
        : appointment is null || !LateArrival.IsWaiting(appointment) ? LateNoticeStates.Resolved
        : LateNoticeStates.Open;

    /// <summary>Rule 3 as a query: the appointments still waiting (Scheduled, before arrival). A notice is Open when one of these has its id AND its start.</summary>
    public static IQueryable<Appointment> Waiting(AlveraDbContext db) =>
        db.Appointments.Where(a => a.Status == AppointmentStatuses.Scheduled && (a.FlowState == VisitStates.Scheduled || a.FlowState == VisitStates.Confirmed));
}
