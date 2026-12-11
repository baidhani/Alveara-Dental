using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.Configuration;

public record SchedulableProvider(Guid ProviderId, string DisplayName, string Specialty, IReadOnlyList<AvailabilityWindow> WeeklyAvailability);
public record SchedulableOperatory(Guid Id, string Name);
public record SchedulableAppointmentType(Guid Id, string Name, int DefaultDurationMinutes);

public record SchedulingConfigurationSnapshot(
    string TimeZoneId, Guid? ActiveLocationId, string? ActiveLocationName,
    IReadOnlyList<SchedulableProvider> Providers,
    IReadOnlyList<SchedulableOperatory> Operatories,
    IReadOnlyList<SchedulableAppointmentType> AppointmentTypes);

public record AvailabilityCheck(bool Available, string? Reason);

/// <summary>
/// ALV-N003's consumption seam: the read model the scheduling story builds on. It returns only
/// ACTIVE configuration (an inactive provider/operatory/type must never be offered for a new
/// appointment) and answers "is this provider free for this slot" using practice-local weekly
/// hours and UTC blocked-time instants. Historical resolution of an inactive record goes through
/// the services' Get-by-id methods, which return inactive rows deliberately.
/// </summary>
public class SchedulingConfiguration(AlveraDbContext db, IPracticeClock clock)
{
    public async Task<SchedulingConfigurationSnapshot> GetSnapshotAsync(CancellationToken ct)
    {
        var location = await db.PracticeLocations.AsNoTracking().SingleOrDefaultAsync(l => l.IsActive, ct);

        var providers = await db.ProviderProfiles.AsNoTracking().Include(p => p.StaffProfile)
            .Where(p => p.IsActive && p.StaffProfile!.IsActive)
            .OrderBy(p => p.StaffProfile!.DisplayName).ThenBy(p => p.Id).ToListAsync(ct);
        var availability = (await db.ProviderWeeklyAvailabilities.AsNoTracking().ToListAsync(ct))
            .ToLookup(a => a.ProviderProfileId);

        var operatories = location is null
            ? []
            : await db.Operatories.AsNoTracking().Where(o => o.IsActive && o.LocationId == location.Id).OrderBy(o => o.Name).ToListAsync(ct);
        var types = await db.AppointmentTypes.AsNoTracking().Where(t => t.IsActive).OrderBy(t => t.Name).ToListAsync(ct);

        return new SchedulingConfigurationSnapshot(
            clock.PracticeTimeZone.Id, location?.Id, location?.Name,
            providers.Select(p => new SchedulableProvider(
                p.Id, p.StaffProfile!.DisplayName, SpecialtyCatalogueV1.Display(p.SpecialtyCode, p.SpecialtyCustomText),
                availability[p.Id].OrderBy(a => a.DayOfWeek).ThenBy(a => a.StartLocal)
                    .Select(a => new AvailabilityWindow(a.DayOfWeek, a.StartLocal.ToString("HH:mm", CultureInfo.InvariantCulture), a.EndLocal.ToString("HH:mm", CultureInfo.InvariantCulture))).ToList())).ToList(),
            operatories.Select(o => new SchedulableOperatory(o.Id, o.Name)).ToList(),
            types.Select(t => new SchedulableAppointmentType(t.Id, t.Name, t.DefaultDurationMinutes)).ToList());
    }

    /// <summary>
    /// A slot is available only if the provider is active, the whole slot sits inside ONE weekly
    /// window on a single practice-local day, and it does not overlap any blocked time.
    /// </summary>
    public async Task<AvailabilityCheck> CheckProviderAvailabilityAsync(Guid providerId, DateTimeOffset startUtc, int durationMinutes, CancellationToken ct, AvailabilityLookups? lookups = null)
    {
        PracticeConfigurationService.ValidateDuration(durationMinutes);
        var provider = (lookups is null ? await db.ProviderProfiles.AsNoTracking().Include(p => p.StaffProfile).SingleOrDefaultAsync(p => p.Id == providerId, ct) : await lookups.ProviderAsync(db, providerId, ct))
            ?? throw PracticeConfigurationService.NotFound("Provider profile");
        if (!provider.IsActive || provider.StaffProfile is { IsActive: false })
            return new AvailabilityCheck(false, "provider_inactive");

        var endUtc = startUtc.AddMinutes(durationMinutes);

        // ALV-N003 R02 (review finding ALV-N003-R01-04): weekly hours are practice-local wall-clock,
        // and wall-clock time does NOT advance monotonically across a daylight-saving change (the
        // fall-back hour repeats; the spring-forward hour is skipped). Comparing a slot's two local
        // endpoints to a window therefore proves nothing about the instants in between - a slot
        // starting at 01:50 CDT and ending at 01:20 CST looks "inside" 01:30-02:00. Rather than guess
        // at ambiguous local boundaries, a slot whose elapsed time spans a UTC-offset change is
        // refused outright (conservative: offices do not book across the transition hour).
        var offsetAtStart = clock.PracticeTimeZone.GetUtcOffset(startUtc);
        var offsetAtLastInstant = clock.PracticeTimeZone.GetUtcOffset(endUtc.AddTicks(-1));
        if (offsetAtStart != offsetAtLastInstant)
            return new AvailabilityCheck(false, "crosses_dst_transition");

        // With a constant offset, wall-clock arithmetic on the start IS the elapsed slot.
        var localStart = clock.ToPracticeLocal(startUtc);
        var localEnd = localStart.AddMinutes(durationMinutes);
        if (localStart.Date != localEnd.Date && localEnd.TimeOfDay != TimeSpan.Zero)
            return new AvailabilityCheck(false, "outside_working_hours");

        var startTime = TimeOnly.FromTimeSpan(localStart.TimeOfDay);
        var endTime = localEnd.TimeOfDay == TimeSpan.Zero ? TimeOnly.MaxValue : TimeOnly.FromTimeSpan(localEnd.TimeOfDay);
        var windows = lookups is null
            ? await db.ProviderWeeklyAvailabilities.AsNoTracking().Where(a => a.ProviderProfileId == providerId && a.DayOfWeek == localStart.DayOfWeek).ToListAsync(ct)
            : await lookups.WindowsAsync(db, providerId, localStart.DayOfWeek, ct);
        if (!windows.Any(w => w.StartLocal <= startTime && endTime <= w.EndLocal))
            return new AvailabilityCheck(false, "outside_working_hours");

        var blocked = lookups is null
            ? await db.ProviderBlockedTimes.AsNoTracking().AnyAsync(b => b.ProviderProfileId == providerId && b.StartUtc < endUtc && startUtc < b.EndUtc, ct)
            : await lookups.IsBlockedAsync(db, providerId, startUtc, endUtc, ct);
        return blocked ? new AvailabilityCheck(false, "blocked_time") : new AvailabilityCheck(true, null);
    }
}

/// <summary>
/// ALV-018-C02: what a bulk caller (the appointment import's dry-run) may pass to <see cref="SchedulingConfiguration.CheckProviderAvailabilityAsync"/> so that checking thousands of slots does not query the database
/// three times for each one: a provider, each of their weekly windows by day and all of their blocked times are read once and kept for the life of this object (one file). The RULES stay in the one method; this only
/// changes where its data comes from. Hold one only for a short, single operation: nothing here is refreshed.
/// </summary>
public sealed class AvailabilityLookups
{
    private readonly Dictionary<Guid, ProviderProfile?> _providers = [];
    private readonly Dictionary<(Guid, DayOfWeek), List<ProviderWeeklyAvailability>> _windows = [];
    private readonly Dictionary<Guid, List<ProviderBlockedTime>> _blocked = [];

    internal async Task<ProviderProfile?> ProviderAsync(AlveraDbContext db, Guid providerId, CancellationToken ct)
    {
        if (!_providers.TryGetValue(providerId, out var provider))
            _providers[providerId] = provider = await db.ProviderProfiles.AsNoTracking().Include(p => p.StaffProfile).SingleOrDefaultAsync(p => p.Id == providerId, ct);
        return provider;
    }

    internal async Task<List<ProviderWeeklyAvailability>> WindowsAsync(AlveraDbContext db, Guid providerId, DayOfWeek day, CancellationToken ct)
    {
        if (!_windows.TryGetValue((providerId, day), out var windows))
            _windows[(providerId, day)] = windows = await db.ProviderWeeklyAvailabilities.AsNoTracking().Where(a => a.ProviderProfileId == providerId && a.DayOfWeek == day).ToListAsync(ct);
        return windows;
    }

    internal async Task<bool> IsBlockedAsync(AlveraDbContext db, Guid providerId, DateTimeOffset startUtc, DateTimeOffset endUtc, CancellationToken ct)
    {
        if (!_blocked.TryGetValue(providerId, out var blocked))
            _blocked[providerId] = blocked = await db.ProviderBlockedTimes.AsNoTracking().Where(b => b.ProviderProfileId == providerId).ToListAsync(ct);
        return blocked.Any(b => b.StartUtc < endUtc && startUtc < b.EndUtc);
    }
}
