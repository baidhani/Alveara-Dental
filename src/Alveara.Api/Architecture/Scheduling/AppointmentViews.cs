using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.Scheduling;

/// <summary>
/// One entry of an appointment's history: who did it (ALV-N021 A2: <c>ActorName</c>, F-046), the place and time a move took it FROM, and (M4) where it went TO, exactly as recorded with the move.
/// The destination is null for events written before M4: the screen then shows only the "from" part and never guesses the rest.
/// </summary>
public record AppointmentEventView(
    string EventType, Guid? ActorUserId, DateTimeOffset OccurredAtUtc, string? Detail,
    string? PreviousStartLocal, string? PreviousProviderName, string? PreviousOperatoryName,
    string? Reason = null, string? Category = null,   // ALV-N021 A2: the reason the actor gave and the cancel category
    string? ActorName = null, string? NewStartLocal = null, string? NewProviderName = null, string? NewOperatoryName = null,
    bool Automatic = false, string? Label = null);   // ALV-N032 S3b: an automatic no-show reads "No-show (automatic)", actor "System" (D-3)

/// <summary>ALV-N032 S3b (brief section 7): how the history names a system action.</summary>
public static class AppointmentHistoryLabels
{
    public const string System = "System";
    public const string AutomaticNoShow = "No-show (automatic)";
}

/// <summary>Builds the read model of an appointment (names resolved, times in both UTC and practice-local), shared by booking and the lifecycle actions.</summary>
internal sealed class AppointmentViewBuilder(AlveraDbContext db, IPracticeClock clock)
{
    private int? _lateMinutes;                                                                        // read once per builder (one request)

    private async Task<bool> LateAsync(Appointment a, CancellationToken ct)
    {
        if (!LateNoShow.LateArrival.IsWaiting(a)) return false;
        _lateMinutes ??= await db.PracticeSettings.AsNoTracking().Select(s => (int?)s.LateThresholdMinutes).FirstOrDefaultAsync(ct) ?? LateNoShow.LateArrival.DefaultLateMinutes;
        return LateNoShow.LateArrival.IsLate(a, _lateMinutes.Value, clock);
    }

    public string Local(DateTimeOffset utc) => clock.ToPracticeLocal(utc).ToString("yyyy-MM-ddTHH:mm", CultureInfo.InvariantCulture);

    public async Task<AppointmentView> ViewAsync(Guid id, CancellationToken ct)
    {
        var row = await (from a in db.Appointments.AsNoTracking()
                         join p in db.Patients.AsNoTracking() on a.PatientId equals p.Id
                         join pr in db.ProviderProfiles.AsNoTracking() on a.ProviderProfileId equals pr.Id
                         join s in db.StaffProfiles.AsNoTracking() on pr.StaffProfileId equals s.Id
                         join o in db.Operatories.AsNoTracking() on a.OperatoryId equals o.Id
                         join t in db.AppointmentTypes.AsNoTracking() on a.AppointmentTypeId equals t.Id
                         where a.Id == id
                         select new { a, p.FirstName, p.LastName, Provider = s.DisplayName, Operatory = o.Name, Type = t.Name }).SingleAsync(ct);
        var a1 = row.a;
        // ALV-011-C01: where the patient is actually being seen (the visit-time assignment if there is one, otherwise as booked)
        var visitProviderId = VisitOccupancy.EffectiveProvider(a1);
        var visitOperatoryId = VisitOccupancy.EffectiveOperatory(a1);
        var visitProviderName = visitProviderId == a1.ProviderProfileId ? row.Provider
            : await (from pr in db.ProviderProfiles.AsNoTracking() join s in db.StaffProfiles.AsNoTracking() on pr.StaffProfileId equals s.Id where pr.Id == visitProviderId select s.DisplayName).SingleAsync(ct);
        var visitOperatoryName = visitOperatoryId == a1.OperatoryId ? row.Operatory
            : await db.Operatories.AsNoTracking().Where(o => o.Id == visitOperatoryId).Select(o => o.Name).SingleAsync(ct);
        return new AppointmentView(
            a1.Id, a1.PatientId, $"{row.FirstName} {row.LastName}", a1.ProviderProfileId, row.Provider, a1.OperatoryId, row.Operatory, a1.AppointmentTypeId, row.Type,
            a1.StartUtc, a1.EndUtc, Local(a1.StartUtc), Local(a1.EndUtc), a1.DurationMinutes, a1.Status, a1.CreatedAtUtc,
            Convert.ToBase64String(a1.RowVersion), a1.Notes, a1.CancelReason, a1.StatusChangedAtUtc,
            a1.FlowState, a1.FlowChangedAtUtc,
            visitProviderId, visitProviderName, visitOperatoryId, visitOperatoryName,
            a1.Status == AppointmentStatuses.Scheduled ? VisitStateMachine.NextStates(a1.FlowState) : [],
            a1.CancelCategory, CancellationRules.IsShortNotice(a1),
            await BlockFlags.IsFlaggedAsync(db, a1, ct),
            a1.ReplacesAppointmentId,
            await db.Appointments.AsNoTracking().Where(r => r.ReplacesAppointmentId == a1.Id).Select(r => (Guid?)r.Id).SingleOrDefaultAsync(ct),   // ALV-N036
            await LateAsync(a1, ct));                                                                // ALV-N032 S3b
    }

    public async Task<IReadOnlyList<AppointmentEventView>> HistoryAsync(Guid appointmentId, CancellationToken ct)
    {
        var events = await db.AppointmentEvents.AsNoTracking().Where(e => e.AppointmentId == appointmentId).OrderBy(e => e.OccurredAtUtc).ThenBy(e => e.EventType).ToListAsync(ct);
        var providers = await (from pr in db.ProviderProfiles.AsNoTracking() join s in db.StaffProfiles.AsNoTracking() on pr.StaffProfileId equals s.Id select new { pr.Id, s.DisplayName }).ToDictionaryAsync(x => x.Id, x => x.DisplayName, ct);
        var operatories = await db.Operatories.AsNoTracking().ToDictionaryAsync(o => o.Id, o => o.Name, ct);
        var actors = await Alveara.Api.Architecture.Clinical.ClinicalNames.ResolveAsync(db, events.Select(e => e.ActorUserId), ct);   // staff names only; no patient data
        return events.Select(e => new AppointmentEventView(
            e.EventType, e.ActorUserId, e.OccurredAtUtc, e.Detail,
            e.PreviousStartUtc is null ? null : Local(e.PreviousStartUtc.Value),
            e.PreviousProviderProfileId is { } p && providers.TryGetValue(p, out var pn) ? pn : null,
            e.PreviousOperatoryId is { } o && operatories.TryGetValue(o, out var on) ? on : null,
            e.Reason, e.Category,
            e.Automatic && e.ActorUserId is null ? AppointmentHistoryLabels.System : Alveara.Api.Architecture.Clinical.ClinicalNames.Name(actors, e.ActorUserId),
            e.NewStartUtc is null ? null : Local(e.NewStartUtc.Value), e.NewProviderName, e.NewOperatoryName,
            e.Automatic, e.Automatic && e.EventType == AppointmentEventTypes.NoShow ? AppointmentHistoryLabels.AutomaticNoShow : null)).ToList();
    }
}
