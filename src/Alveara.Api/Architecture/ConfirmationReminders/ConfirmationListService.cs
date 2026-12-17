using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.ConfirmationReminders;

/// <summary>Where a confirmation notification goes: the confirmation list for an inclusive practice-local date range (and, for a reminder, its appointment).</summary>
public sealed record ConfirmationLinkTarget(string Path, string From, string To, Guid? AppointmentId);

public sealed record ConfirmationListItem(Guid AppointmentId, DateTimeOffset StartUtc, string PatientName, string State);
public sealed record ConfirmationList(string From, string To, IReadOnlyList<ConfirmationListItem> Items);

/// <summary>
/// ALV-N031 (brief rev2 section 6, R01 item 1): the target of a confirmation notification and the list it opens.
/// - A summary opens EXACTLY the range stored on it when it was sent (RelatedRangeFromDate..RelatedRangeToDate); a later calendar edit never moves it.
/// - An individual reminder opens its appointment's practice-local day, with the appointment named.
/// - The list holds every appointment starting in the range with its state now, by the one rule (<see cref="ConfirmationReminderState.Of"/>); the patient's name is shown
///   inside the app only (it is never stored on a notification).
/// Only the caller's own notification resolves (another person's id is the same 404 as a missing one). The routes require ViewSchedule. A range is at most 31 days.
/// </summary>
public sealed class ConfirmationListService(AlveraDbContext db, IPracticeClock clock)
{
    public const int MaxRangeDays = 31;
    public const string ListPath = "/schedule/confirmations";

    public async Task<ConfirmationLinkTarget> LinkAsync(Guid userId, Guid notificationId, CancellationToken ct)
    {
        var n = await db.Notifications.AsNoTracking().FirstOrDefaultAsync(x => x.Id == notificationId && x.RecipientUserId == userId, ct);
        if (n?.Kind == NotificationKinds.AppointmentConfirmSummary && n.RelatedRangeFromDate is { } from && n.RelatedRangeToDate is { } to)
            return Target(from, to, null);
        if (n?.Kind == NotificationKinds.AppointmentConfirmReminder && n.RelatedAppointmentId is { } id)
        {
            var start = await db.Appointments.AsNoTracking().Where(a => a.Id == id).Select(a => a.StartUtc).SingleAsync(ct);
            var day = DateOnly.FromDateTime(clock.ToPracticeLocal(start).DateTime);
            return Target(day, day, id);
        }
        throw new NotificationException("notification_not_found", "That notification was not found.", 404);
    }

    public async Task<ConfirmationList> ListAsync(string? from, string? to, CancellationToken ct)
    {
        var (start, end) = (Parse(from, "from"), Parse(to, "to"));
        if (end < start || end.DayNumber - start.DayNumber >= MaxRangeDays)
            throw new NotificationException("invalid_range", $"Give a range of 1 to {MaxRangeDays} days, from on or before to.", 400);
        var fromUtc = clock.StartOfPracticeDayUtc(start);
        var toUtc = clock.StartOfPracticeDayUtc(end.AddDays(1));
        var now = clock.UtcNow;
        var rows = await (from a in db.Appointments.AsNoTracking()
                          join p in db.Patients.AsNoTracking() on a.PatientId equals p.Id
                          where a.StartUtc >= fromUtc && a.StartUtc < toUtc
                          orderby a.StartUtc, a.Id
                          select new { Appointment = a, p.FirstName, p.LastName, Replaced = db.Appointments.Any(r => r.ReplacesAppointmentId == a.Id) }).ToListAsync(ct);
        return new ConfirmationList(Iso(start), Iso(end),
            rows.Select(r => new ConfirmationListItem(r.Appointment.Id, r.Appointment.StartUtc, $"{r.FirstName} {r.LastName}", ConfirmationReminderState.Of(r.Appointment, r.Replaced, now))).ToList());
    }

    private static ConfirmationLinkTarget Target(DateOnly from, DateOnly to, Guid? appointment) =>
        new($"{ListPath}?from={Iso(from)}&to={Iso(to)}{(appointment is { } a ? $"&appointment={a}" : "")}", Iso(from), Iso(to), appointment);

    private static string Iso(DateOnly d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    private static DateOnly Parse(string? value, string field) =>
        DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d
        : throw new NotificationException("invalid_range", $"Give {field} as YYYY-MM-DD.", 400);
}
