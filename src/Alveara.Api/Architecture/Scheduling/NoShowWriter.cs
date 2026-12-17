using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.Scheduling;

/// <summary>
/// ALV-N032 S2b (brief rev2 section 13): the one place that writes a no-show - the appointment's state, its history event and its audit entry - shared by the manual
/// no-show (<see cref="AppointmentManager.MarkNoShowAsync"/>) and the automatic one (LateNoShowService). It only stages changes on the context: eligibility checks,
/// locking, transactions and the save stay with each caller (owner instruction, S2b Go).
/// </summary>
internal static class NoShowWriter
{
    /// <summary>A manual no-show by <paramref name="actor"/>.</summary>
    public static AppointmentEvent Manual(AlveraDbContext db, Appointment appointment, DateTimeOffset now, Guid actor) =>
        Write(db, appointment, now, actor, automatic: false, "Marked as a no-show.", SchedulingAuditEvents.NoShow, "Appointment marked as a no-show.");

    /// <summary>An automatic no-show by the system (actor null, D-3), <paramref name="thresholdMinutes"/> after the start.</summary>
    public static AppointmentEvent Automatic(AlveraDbContext db, Appointment appointment, DateTimeOffset now, int thresholdMinutes) =>
        Write(db, appointment, now, null, automatic: true, $"Marked as a no-show automatically ({thresholdMinutes} minutes after the start).",
            SchedulingAuditEvents.NoShowAutomatic, $"Appointment marked as a no-show automatically ({thresholdMinutes} minutes after the start).");

    private static AppointmentEvent Write(AlveraDbContext db, Appointment appointment, DateTimeOffset now, Guid? actor, bool automatic, string detail, string auditEvent, string auditText)
    {
        appointment.Status = AppointmentStatuses.NoShow;
        appointment.FlowState = VisitStates.Scheduled;                                               // flow only exists while Scheduled (as a cancellation)
        appointment.StatusChangedAtUtc = now;
        appointment.StatusChangedByUserId = actor;
        var e = new AppointmentEvent
        {
            Id = Guid.NewGuid(), AppointmentId = appointment.Id, EventType = AppointmentEventTypes.NoShow, ActorUserId = actor, Automatic = automatic, OccurredAtUtc = now, Detail = detail,
        };
        db.AppointmentEvents.Add(e);
        AuditService.Record(db, auditEvent, nameof(Appointment), appointment.Id, actor, auditText);
        return e;
    }
}
