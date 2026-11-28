using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Alveara.Api.Architecture.Scheduling;

/// <summary>ALV-N027 (N27-S3-12, F-083): one page of a patient's appointments.</summary>
public sealed record PatientAppointmentsPage(IReadOnlyList<AppointmentView> Items, int Page, int PageSize, int Total);

/// <summary>
/// ALV-N027 (N27-S3-12, F-083): every appointment of one patient, whatever its status, for the workspace Appointments sub-tab. Order: upcoming first (the soonest
/// first), then past ones (the most recent first). Paged (1-based page, 1 to 100 per page, 25 by default). Each item is the same <see cref="AppointmentView"/> the
/// schedule list returns. Reads only; the caller's ViewSchedule is checked by the controller. Returns null for an unknown patient.
/// </summary>
public sealed class PatientAppointmentsReader(AlveraDbContext db, IPracticeClock clock)
{
    public const int DefaultPageSize = 25;
    public const int MaxPageSize = 100;

    public async Task<PatientAppointmentsPage?> ReadAsync(Guid patientId, int page, int pageSize, CancellationToken ct)
    {
        if (!await db.Patients.AsNoTracking().AnyAsync(p => p.Id == patientId, ct)) return null;
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);
        var now = clock.UtcNow;
        var mine = db.Appointments.AsNoTracking().Where(a => a.PatientId == patientId);
        var total = await mine.CountAsync(ct);
        var ids = await mine
            .OrderBy(a => a.StartUtc >= now ? 0 : 1)                                                     // upcoming first
            .ThenBy(a => a.StartUtc >= now ? a.StartUtc : DateTimeOffset.MaxValue)                       // the soonest upcoming first
            .ThenByDescending(a => a.StartUtc)                                                             // then the most recent past
            .Skip((page - 1) * pageSize).Take(pageSize).Select(a => a.Id).ToListAsync(ct);
        var views = new AppointmentViewBuilder(db, clock);
        var items = new List<AppointmentView>(ids.Count);
        foreach (var id in ids) items.Add(await views.ViewAsync(id, ct));
        return new PatientAppointmentsPage(items, page, pageSize, total);
    }
}
