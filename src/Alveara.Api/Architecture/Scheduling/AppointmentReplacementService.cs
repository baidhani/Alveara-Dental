using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Measurement;
using Alveara.Api.Architecture.Permissions;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.Scheduling;

/// <summary>
/// ALV-N036 (OD-33; brief rev3, approved R03; owner decisions Q-7 and E-1): Replace appointment. The original is cancelled with the system category <c>replaced</c> and a linked new appointment
/// for the same patient is created, in ONE transaction; the new one may change type, length and/or provider and defaults to the original's slot and room.
///
/// The steps follow brief section 4: permission (audited refusal), validation and fingerprint, early replay, request and reference checks, availability; then, in one transaction, the sorted
/// scheduling locks (original and new provider and room, patient), the affected plan rows held, the original re-read, the replay checked again FIRST, then row version, replaceable state, the
/// availability recheck and plan eligibility, the conflicts excluding only the original, and one save. A refusal anywhere writes nothing to either appointment or to any plan link; a unique-index
/// race is resolved to the winner (replay or refusal), never a partial write.
///
/// Q-7 (owner, 2026-12-11): an eligible original whose start has passed may be replaced into an explicitly chosen future slot; its own start is then no default, so <c>startLocal</c> is required.
///
/// Failure modes handled: invalid input (400), missing/stale/replayed state (404/409), unavailability and conflicts (409, audited and measured), lock wait over 10 s (503 schedule_busy), a save
/// failure (rolled back; the exception propagates and is logged by the host). Not handled here: the weekly-hours edit race shared with booking (brief section 4, known limit).
/// </summary>
public class AppointmentReplacementService(
    AlveraDbContext db, IPracticeClock clock, SchedulingConfiguration configuration, IEffectivePermissions permissions,
    IMeasurementEventSink? measurements = null, ILogger<AppointmentReplacementService>? logger = null)
{
    public const int ReasonMaxLength = CancellationRules.NoteMaxLength;   // 400: the reason is also the original's CancelReason

    private readonly AppointmentViewBuilder _views = new(db, clock);
    private readonly SchedulingRecorder _recorder = new(db, measurements, logger);

    private sealed record Resolved(Appointment Original, AppointmentType Type, int Duration, Guid OperatoryId, DateTimeOffset StartUtc, DateTimeOffset EndUtc, string? Notes);

    public async Task<ReplaceResult> ReplaceAsync(Guid id, ReplaceAppointmentRequest request, string? idempotencyKey, VisitActor actor, CancellationToken ct)
    {
        // step 0: the permission, checked on every request (replays included); the refusal is audited because no route attribute audits it
        if (!await permissions.HasAsync(actor.Role, Permission.ReassignAppointmentProvider, ct))
        {
            await RecordPermissionRefusalAsync(id, actor.UserId, ct);
            throw new SchedulingException("replace_not_permitted", "You do not have permission to replace an appointment.", 403);
        }
        try
        {
            return await ReplaceCoreAsync(id, request, idempotencyKey, actor.UserId, ct);
        }
        catch (SchedulingException ex) when (ex.IsSchedulingDecision)
        {
            await _recorder.RecordRejectionAsync(ex, actor.UserId, ct);
            throw;
        }
    }

    private async Task<ReplaceResult> ReplaceCoreAsync(Guid id, ReplaceAppointmentRequest r, string? idempotencyKey, Guid actor, CancellationToken ct)
    {
        // ---- step 1: the request itself, and its fingerprint over what was submitted ----
        var key = (idempotencyKey ?? string.Empty).Trim();
        if (key.Length is < 8 or > 100)
            throw new SchedulingException("idempotency_key_required", "Replacing needs an Idempotency-Key of 8-100 characters so a retried request can never replace twice.", 400);
        var reason = ReplaceFingerprint.Text(r.Reason ?? string.Empty);
        if (reason.Length == 0) throw new SchedulingException("reason_required", "Give a reason for replacing the appointment.", 400);
        if (reason.Length > ReasonMaxLength) throw new SchedulingException("reason_too_long", $"Keep the reason to {ReasonMaxLength} characters.", 400);
        if (r.AppointmentTypeId is not { } typeId || r.ProviderId is not { } providerId)
            throw new SchedulingException("validation_failed", "The appointment type and provider are required.", 400);
        var notes = r.Notes is null ? null : AppointmentScheduler.NormalizeNotes(r.Notes) ?? string.Empty;   // "" = the caller asked for no note
        var fingerprint = ReplaceFingerprint.Compute(id, typeId, providerId, r.DurationMinutes, r.OperatoryId, r.StartLocal, reason, r.Notes);

        // ---- step 2: early replay ----
        if (await ReplayAsync(id, key, fingerprint, ct) is { } early) return early;

        // ---- step 3: the original, the people and places, the new period ----
        var original = await db.Appointments.AsNoTracking().SingleOrDefaultAsync(a => a.Id == id, ct)
            ?? throw new SchedulingException("appointment_not_found", "That appointment was not found.", 404);
        var resolved = await ResolveAsync(original, r, typeId, notes, ct);
        if (resolved.Type.Id == original.AppointmentTypeId && resolved.Duration == original.DurationMinutes && providerId == original.ProviderProfileId)
            throw new SchedulingException("replacement_unchanged", "Nothing would change. Use Reschedule to move an appointment.", 400);
        var patientActive = await db.Patients.AsNoTracking().Where(p => p.Id == original.PatientId).Select(p => p.IsActive).SingleAsync(ct);
        if (!patientActive) throw new SchedulingException("patient_inactive", "This patient is inactive. Reactivate them before scheduling.", 409);
        var provider = await db.ProviderProfiles.AsNoTracking().Include(p => p.StaffProfile).SingleOrDefaultAsync(p => p.Id == providerId, ct)
            ?? throw new SchedulingException("provider_not_found", "That provider was not found.", 404);
        var operatory = await db.Operatories.AsNoTracking().Include(o => o.Location).SingleOrDefaultAsync(o => o.Id == resolved.OperatoryId, ct)
            ?? throw new SchedulingException("operatory_not_found", "That operatory was not found.", 404);
        if (!operatory.IsActive || operatory.Location is { IsActive: false })
            throw new SchedulingException("operatory_inactive", "That operatory is inactive.", 409);
        await ReplacementPlanLinks.CheckAsync(db, original.Id, ct);   // fast refusal; re-read under the locks

        // ---- step 4: is the new provider working then? (fast refusal; repeated under the locks) ----
        await EnsureAvailableAsync(provider.Id, resolved, ct);

        // ---- steps 5-12: one transaction ----
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        await SchedulingGuards.AcquireLockSetAsync(db, [original.ProviderProfileId, provider.Id], [original.OperatoryId, operatory.Id], original.PatientId, ct);   // 5
        await ReplacementPlanLinks.LockPlansAsync(db, await ReplacementPlanLinks.PlanIdsAsync(db, original.Id, ct), ct);                                          // 6
        var tracked = await db.Appointments.SingleAsync(a => a.Id == id, ct);                                                                                         // 7
        if (await ReplayAsync(id, key, fingerprint, ct) is { } waited) return waited;                                                                               // 8
        AppointmentRowVersion.EnsureCurrent(db, tracked, r.RowVersion);                                                                                               // 9
        if (tracked.Status != AppointmentStatuses.Scheduled || tracked.FlowState is not (VisitStates.Scheduled or VisitStates.Confirmed))
            throw new SchedulingException("appointment_not_replaceable", "Only a scheduled or confirmed appointment that has not been replaced can be replaced.", 409);
        resolved = await ResolveAsync(tracked, r, typeId, notes, ct);   // the written values come from the original as it is under the locks
        await EnsureAvailableAsync(provider.Id, resolved, ct);
        var carried = await ReplacementPlanLinks.CheckAsync(db, tracked.Id, ct);
        await SchedulingGuards.ThrowIfConflictAsync(db, provider.Id, operatory.Id, tracked.PatientId, resolved.StartUtc, resolved.EndUtc, tracked.Id, ct);         // 10

        var replacement = Stage(tracked, resolved, provider, operatory, reason, key, fingerprint, actor);                                                             // 11
        await ReplacementPlanLinks.StageAsync(db, clock, replacement, carried, actor, ct);
        try
        {
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);                                                                                                                         // 12
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConcurrencyConflictException(nameof(Appointment), id);
        }
        catch (DbUpdateException ex) when (ex.InnerException is SqlException { Number: 2601 or 2627 })
        {
            await transaction.RollbackAsync(ct);
            db.ChangeTracker.Clear();
            if (await ReplayAsync(id, key, fingerprint, ct) is { } winner) return winner;
            if (await db.Appointments.AsNoTracking().AnyAsync(a => a.ReplacesAppointmentId == id, ct))
                throw new SchedulingException("appointment_not_replaceable", "This appointment has already been replaced.", 409);
            throw new SchedulingException("plan_item_conflict", "The appointment or one of its procedures was changed by someone else at the same moment. Nothing was changed; reload and try again.", 409);
        }

        await _recorder.MeasureAsync("appointment.replaced", new { outcome = "success" }, ct);
        return new ReplaceResult(await _views.ViewAsync(id, ct), await _views.ViewAsync(replacement.Id, ct), true);
    }

    /// <summary>Steps 2 and 8: a replacement with this key exists. The same original and fingerprint is a replay (current views, created false); anything else is 409 idempotency_key_reused.</summary>
    private async Task<ReplaceResult?> ReplayAsync(Guid originalId, string key, string fingerprint, CancellationToken ct)
    {
        var earlier = await db.Appointments.AsNoTracking().Where(a => a.ScheduleKey == key).Select(a => new { a.Id, a.ReplacesAppointmentId, a.ReplaceRequestSha256 }).SingleOrDefaultAsync(ct);
        if (earlier is null) return null;
        if (earlier.ReplacesAppointmentId != originalId || earlier.ReplaceRequestSha256 != fingerprint)
            throw new SchedulingException("idempotency_key_reused", "That Idempotency-Key was already used for a different request.", 409);
        return new ReplaceResult(await _views.ViewAsync(originalId, ct), await _views.ViewAsync(earlier.Id, ct), false);
    }

    /// <summary>The defaults, resolved from the original and the type as they are now: length from the type, room and start from the original (Q-7: a passed start is no default), note copied.</summary>
    private async Task<Resolved> ResolveAsync(Appointment original, ReplaceAppointmentRequest r, Guid typeId, string? notes, CancellationToken ct)
    {
        var type = await db.AppointmentTypes.AsNoTracking().SingleOrDefaultAsync(t => t.Id == typeId, ct)
            ?? throw new SchedulingException("appointment_type_not_found", "That appointment type was not found.", 404);
        if (!type.IsActive) throw new SchedulingException("appointment_type_inactive", "That appointment type is inactive.", 409);
        var duration = r.DurationMinutes ?? type.DefaultDurationMinutes;
        try
        {
            PracticeConfigurationService.ValidateDuration(duration);
        }
        catch (ConfigurationException ex)
        {
            throw new SchedulingException("invalid_duration", ex.Message, 400);
        }
        DateTimeOffset startUtc;
        if (r.StartLocal is { } local)
        {
            try
            {
                startUtc = clock.FromPracticeLocal(local).ToUniversalTime();
            }
            catch (LocalTimeConversionException ex)
            {
                throw new SchedulingException("invalid_local_time", ex.Message, 400);
            }
        }
        else if (original.StartUtc > clock.UtcNow) startUtc = original.StartUtc;
        else throw new SchedulingException("start_required", "This appointment's time has passed. Choose a new date and time for the replacement.", 400);
        if (startUtc <= clock.UtcNow) throw new SchedulingException("start_in_past", "An appointment must start in the future.", 400);
        var note = notes is null ? original.Notes : notes.Length == 0 ? null : notes;
        return new Resolved(original, type, duration, r.OperatoryId ?? original.OperatoryId, startUtc, startUtc.AddMinutes(duration), note);
    }

    private async Task EnsureAvailableAsync(Guid providerId, Resolved resolved, CancellationToken ct)
    {
        var availability = await configuration.CheckProviderAvailabilityAsync(providerId, resolved.StartUtc, resolved.Duration, ct);
        if (!availability.Available)
            throw new SchedulingException("provider_unavailable", "The provider is not available at that time.", 409, reason: availability.Reason);
    }

    /// <summary>Step 11: the original cancelled as replaced, the replacement, both history events and both audit rows, staged for one save.</summary>
    private Appointment Stage(Appointment original, Resolved v, ProviderProfile provider, Operatory operatory, string reason, string key, string fingerprint, Guid actor)
    {
        var now = clock.UtcNow;
        var replacement = new Appointment
        {
            Id = Guid.NewGuid(), PatientId = original.PatientId, ProviderProfileId = provider.Id, OperatoryId = operatory.Id, AppointmentTypeId = v.Type.Id,
            StartUtc = v.StartUtc, EndUtc = v.EndUtc, DurationMinutes = v.Duration, Status = AppointmentStatuses.Scheduled, ScheduleKey = key, Notes = v.Notes,
            CreatedAtUtc = now, CreatedByUserId = actor, ReplacesAppointmentId = original.Id, ReplaceRequestSha256 = fingerprint,
        };
        db.Appointments.Add(replacement);
        db.AppointmentEvents.Add(new AppointmentEvent
        {
            Id = Guid.NewGuid(), AppointmentId = original.Id, EventType = AppointmentEventTypes.Replaced, ActorUserId = actor, OccurredAtUtc = now, Reason = reason,
            Category = AppointmentCancelCategories.Replaced, Detail = $"Replaced by a new appointment ({v.Duration} minutes).",
            NewStartUtc = v.StartUtc, NewProviderProfileId = provider.Id, NewProviderName = MoveDestination.ProviderName(provider), NewOperatoryId = operatory.Id, NewOperatoryName = operatory.Name,
        });
        db.AppointmentEvents.Add(new AppointmentEvent
        {
            Id = Guid.NewGuid(), AppointmentId = replacement.Id, EventType = AppointmentEventTypes.Replaces, ActorUserId = actor, OccurredAtUtc = now, Reason = reason,
            Detail = $"Replaces an earlier appointment; scheduled for {v.Duration} minutes.",
            PreviousStartUtc = original.StartUtc, PreviousProviderProfileId = original.ProviderProfileId, PreviousOperatoryId = original.OperatoryId,
        });
        original.Status = AppointmentStatuses.Cancelled;
        original.FlowState = VisitStates.Scheduled;
        original.CancelCategory = AppointmentCancelCategories.Replaced;
        original.CancelReason = reason;
        original.StatusChangedAtUtc = now;
        original.StatusChangedByUserId = actor;
        AuditService.Record(db, SchedulingAuditEvents.Replaced, nameof(Appointment), original.Id, actor, $"Appointment replaced by {replacement.Id}.");
        AuditService.Record(db, SchedulingAuditEvents.Scheduled, nameof(Appointment), replacement.Id, actor, $"Appointment scheduled as a replacement ({v.Duration} minutes).");
        return replacement;
    }

    /// <summary>Step 0's audit row. Its failure never changes the refusal (nothing was written); it is logged with its class.</summary>
    private async Task RecordPermissionRefusalAsync(Guid id, Guid actor, CancellationToken ct)
    {
        try
        {
            db.ChangeTracker.Clear();
            AuditService.Record(db, SchedulingAuditEvents.ReplaceRefused, nameof(Appointment), id, actor, "Appointment replacement refused: replace_not_permitted.");
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex)
        {
            logger?.LogWarning(ex, "The refused replacement of an appointment could not be audited; the refusal stands.");
        }
    }
}
