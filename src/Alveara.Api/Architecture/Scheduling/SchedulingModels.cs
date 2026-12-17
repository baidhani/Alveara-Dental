namespace Alveara.Api.Architecture.Scheduling;

/// <summary>What the scheduler asks for. The start is practice-local wall-clock time ("2026-11-02T09:00"), as a person at the front desk thinks of it.</summary>
public record ScheduleAppointmentRequest(Guid PatientId, Guid ProviderId, Guid OperatoryId, Guid AppointmentTypeId, DateTime StartLocal, int? DurationMinutes, string? Notes = null,
    IReadOnlyList<Guid>? PlanItemIds = null);   // ALV-N023 (OQ-1): accepted plan procedures this appointment books

/// <summary>Where to move an appointment (ALV-004-C01). The patient and appointment type stay; the provider, operatory, start and duration may change. <c>DurationMinutes</c> null keeps the current duration.</summary>
public record RescheduleRequest(Guid ProviderId, Guid OperatoryId, DateTime StartLocal, int? DurationMinutes, string? RowVersion);

public record ScheduleResult(AppointmentView Appointment, bool Created);

/// <summary>ALV-N036: what a replace request sends (brief rev3 section 3). The start is practice-local text as submitted; null optional fields default to the original's (room, start, note) or the type's (length).</summary>
public record ReplaceAppointmentRequest(string? RowVersion, Guid? AppointmentTypeId, int? DurationMinutes, Guid? ProviderId, Guid? OperatoryId, DateTime? StartLocal, string? Reason, string? Notes);

/// <summary>ALV-N036: both appointments as they are now; <c>Created</c> is false on a replay.</summary>
public record ReplaceResult(AppointmentView Original, AppointmentView Replacement, bool Created);

public record AppointmentView(
    Guid Id, Guid PatientId, string PatientName, Guid ProviderId, string ProviderName, Guid OperatoryId, string OperatoryName,
    Guid AppointmentTypeId, string AppointmentTypeName, DateTimeOffset StartUtc, DateTimeOffset EndUtc, string StartLocal, string EndLocal,
    int DurationMinutes, string Status, DateTimeOffset CreatedAtUtc,
    string? RowVersion = null, string? Notes = null, string? CancelReason = null, DateTimeOffset? StatusChangedAtUtc = null,
    string FlowState = PatientFlowStates.Scheduled, DateTimeOffset? FlowChangedAtUtc = null,
    Guid? VisitProviderId = null, string? VisitProviderName = null, Guid? VisitOperatoryId = null, string? VisitOperatoryName = null,
    IReadOnlyList<string>? NextFlowStates = null,
    string? CancelCategory = null, bool? ShortNotice = null,
    bool BlockFlagged = false,
    Guid? ReplacesAppointmentId = null, Guid? ReplacedByAppointmentId = null,
    bool Late = false);   // ALV-N032 S3b: the read-time Late flag (LateArrival.IsLate), never stored   // ALV-N036: the replacement link, both directions   // ALV-N021 A2 (OD-17/18): "Provider unavailable — needs attention", derived by BlockFlags   // ALV-N021 A2 (OD-19): the category, and short notice derived (null unless cancelled with a recorded time)

public static class SchedulingAuditEvents
{
    public const string Scheduled = "AppointmentScheduled";
    /// <summary>A scheduling attempt the system refused because of a conflict or unavailability (invalid input is not an "attempt" and is not logged).</summary>
    public const string Rejected = "AppointmentRejected";
    // ALV-004-C01
    public const string Rescheduled = "AppointmentRescheduled";
    public const string Cancelled = "AppointmentCancelled";
    public const string NoShow = "AppointmentNoShow";
    /// <summary>ALV-N032 (OD-35): a no-show made by the automatic no-show job (no actor; the details name the threshold).</summary>
    public const string NoShowAutomatic = "AppointmentNoShowAutomatic";
    public const string NotesChanged = "AppointmentNotesChanged";
    // STORY-011: patient flow
    public const string PatientCheckedIn = "PatientCheckedIn";
    public const string TreatmentStarted = "PatientTreatmentStarted";
    public const string TreatmentCompleted = "PatientTreatmentCompleted";
    // ALV-011-C01: the rest of the visit chain and the visit-time assignment
    public const string PatientConfirmed = "PatientConfirmed";
    public const string PatientReady = "PatientReady";
    public const string PatientSeated = "PatientSeated";
    public const string PatientCheckedOut = "PatientCheckedOut";
    public const string VisitAssignmentChanged = "VisitAssignmentChanged";
    // ALV-N021 A2
    public const string CheckInUndone = "PatientCheckInUndone";
    public const string ProviderReassigned = "AppointmentProviderReassigned";
    public const string RoomChanged = "AppointmentRoomChanged";
    public const string KeptDespiteBlock = "AppointmentKeptDespiteBlock";
    // ALV-N036
    public const string Replaced = "AppointmentReplaced";
    /// <summary>A replace request refused because the caller lacks ReassignAppointmentProvider (one row; nothing else written).</summary>
    public const string ReplaceRefused = "AppointmentReplaceRefused";
}

/// <summary>A scheduling request was refused. <see cref="Code"/> is stable for the UI.</summary>
public class SchedulingException(string code, string message, int statusCode, Guid? conflictingAppointmentId = null, string? reason = null) : Exception(message)
{
    public string Code { get; } = code;
    public int StatusCode { get; } = statusCode;
    /// <summary>For a provider/operatory conflict: the id of the appointment already holding the time (no patient details).</summary>
    public Guid? ConflictingAppointmentId { get; } = conflictingAppointmentId;
    /// <summary>For provider_unavailable: why (outside_working_hours, blocked_time, provider_inactive, crosses_dst_transition).</summary>
    public string? Reason { get; } = reason;

    /// <summary>True for a refusal that is a real scheduling decision (conflict/unavailable), as opposed to a malformed request.</summary>
    public bool IsSchedulingDecision => Code is "provider_double_booked" or "operatory_conflict" or "patient_double_booked" or "provider_unavailable";
}
