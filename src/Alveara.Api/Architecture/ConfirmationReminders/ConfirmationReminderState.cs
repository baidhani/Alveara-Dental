using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.ConfirmationReminders;

/// <summary>ALV-N031: the display state of an individual confirmation reminder, derived from its appointment at read time (the stored row never changes).</summary>
public static class ConfirmationReminderStates
{
    public const string Open = "Open";
    public const string Confirmed = "Confirmed";
    public const string NoLongerDue = "NoLongerDue";
}

/// <summary>
/// ALV-N031 (brief rev2 section 6, R01 item 2): THE one precedence rule, first match wins, so every appointment has exactly one state:
/// 1. cancelled or no-show, replaced (ALV-N036), missing, or its start time has passed -> <see cref="ConfirmationReminderStates.NoLongerDue"/>;
/// 2. otherwise visit state Confirmed or later -> <see cref="ConfirmationReminderStates.Confirmed"/>;
/// 3. otherwise (Scheduled status, Scheduled visit state, start ahead) -> <see cref="ConfirmationReminderStates.Open"/>.
/// <see cref="Of"/> is the rule in code (the list); <see cref="OpenAppointments"/> is rule 3 as a query (the Important count, the banner, the list order and the job's
/// selection), so the four agree by construction. Only an Open reminder is Important, counted and shown in the banner; the others display as Normal.
/// </summary>
public static class ConfirmationReminderState
{
    public static string Of(Appointment? appointment, bool replaced, DateTimeOffset nowUtc) =>
        appointment is null || appointment.Status != AppointmentStatuses.Scheduled || replaced || appointment.StartUtc <= nowUtc ? ConfirmationReminderStates.NoLongerDue
        : appointment.FlowState != VisitStates.Scheduled ? ConfirmationReminderStates.Confirmed
        : ConfirmationReminderStates.Open;

    /// <summary>Rule 3 as a query: the appointments whose reminder is still Open at <paramref name="nowUtc"/>.</summary>
    public static IQueryable<Appointment> OpenAppointments(AlveraDbContext db, DateTimeOffset nowUtc) =>
        db.Appointments.Where(a => a.Status == AppointmentStatuses.Scheduled && a.FlowState == VisitStates.Scheduled && a.StartUtc > nowUtc
            && !db.Appointments.Any(r => r.ReplacesAppointmentId == a.Id));
}
