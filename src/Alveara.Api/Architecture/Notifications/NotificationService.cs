using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Architecture.Clinical;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.Notifications;

/// <summary>
/// ALV-N015: a person's own bell. Everything here is about the caller's own entries: another person's id is the same not-found as an id that does not exist. Marking read, hiding one read entry and
/// clearing the read history change only the caller's view (the entry is never physically deleted and a message is never touched). Each change is a single conditional statement, so a repeat or a concurrent
/// repeat is quiet and a stale request cannot undo a newer one. Nothing here reads or returns a patient name, a patient id, a file name or message text or subject (a list names the sender and the kind only; the subject is read on the authorized message routes).
/// </summary>
public class NotificationService(AlveraDbContext db, IPracticeClock clock)
{
    public const int DefaultPageSize = 25;
    public const int MaxPageSize = 100;
    public const string Unread = "unread";
    public const string History = "history";
    public const string Hidden = "hidden";
    private const string StatusHelp = "Ask for unread, history or hidden.";

    private IQueryable<Notification> Own(Guid userId) => db.Notifications.AsNoTracking().Where(n => n.RecipientUserId == userId && n.DeletedAtUtc == null);

    /// <summary>ALV-N027 slice 5 Part B (Addendum 03): the caller's own hidden entries.</summary>
    private IQueryable<Notification> OwnHidden(Guid userId) => db.Notifications.AsNoTracking().Where(n => n.RecipientUserId == userId && n.DeletedAtUtc != null);

    /// <summary>The bell and the banner: three counts and a time, read from an index, never from the list.</summary>
    /// <remarks>ALV-N031: an unread individual confirmation reminder counts as Important (and in the banner) only while its appointment is Open
    /// (<see cref="ConfirmationReminders.ConfirmationReminderState"/>); otherwise it counts as Normal. The stored priority is never changed.</remarks>
    public async Task<NotificationSummary> SummaryAsync(Guid userId, CancellationToken ct)
    {
        var open = ConfirmationReminders.ConfirmationReminderState.OpenAppointments(db, clock.UtcNow);
        var waiting = LateNoShow.LateNoticeState.Waiting(db);                                        // ALV-N032 S3b: a late notice is Important only while Open (same id AND start)
        var unread = Own(userId).Where(n => n.ReadAtUtc == null)
            .Select(n => new
            {
                Priority = (n.Kind == NotificationKinds.AppointmentConfirmReminder && !open.Any(a => a.Id == n.RelatedAppointmentId))
                    || (n.Kind == NotificationKinds.AppointmentLate && !waiting.Any(a => a.Id == n.RelatedAppointmentId && a.StartUtc == n.RelatedAppointmentStartUtc))
                    ? NotificationPriorities.Normal : n.Priority,
                n.CreatedAtUtc,
            });
        var counts = await unread.GroupBy(n => n.Priority).Select(g => new { Priority = g.Key, Count = g.Count(), Newest = g.Max(n => n.CreatedAtUtc) }).ToListAsync(ct);
        var important = counts.FirstOrDefault(c => c.Priority == NotificationPriorities.Important);
        var urgent = counts.FirstOrDefault(c => c.Priority == NotificationPriorities.Urgent);
        DateTimeOffset? newest = new[] { important?.Newest, urgent?.Newest }.Where(t => t.HasValue).DefaultIfEmpty().Max();
        return new NotificationSummary(counts.Sum(c => c.Count), important?.Count ?? 0, urgent?.Count ?? 0, newest);
    }

    public async Task<NotificationPage> ListAsync(Guid userId, string? status, int? page, int? pageSize, CancellationToken ct)
    {
        if (status is not (Unread or History or Hidden))
            throw new NotificationException("invalid_status", StatusHelp, 400, [new NotificationProblem("status", "invalid_status", StatusHelp)]);
        var (p, size) = Paging(page, pageSize);
        var q = status switch
        {
            Unread => Own(userId).Where(n => n.ReadAtUtc == null),
            History => Own(userId).Where(n => n.ReadAtUtc != null),
            _ => OwnHidden(userId),
        };
        var total = await q.CountAsync(ct);
        var now = clock.UtcNow;
        var open = ConfirmationReminders.ConfirmationReminderState.OpenAppointments(db, now);
        var waiting = LateNoShow.LateNoticeState.Waiting(db);
        // SQL Server's AT TIME ZONE takes a Windows zone name; the clock may carry an IANA id
        var zone = clock.PracticeTimeZone.HasIanaId && TimeZoneInfo.TryConvertIanaIdToWindowsId(clock.PracticeTimeZone.Id, out var windowsId) ? windowsId : clock.PracticeTimeZone.Id;
        // ALV-N031: within one practice day, a confirmation reminder that is no longer Open sorts below the rest; otherwise newest first, as before
        var ordered = status == Hidden
            ? q.OrderByDescending(n => n.DeletedAtUtc).ThenByDescending(n => n.CreatedAtUtc).ThenBy(n => n.Id)      // newest hidden first
            : q.OrderByDescending(n => EF.Functions.AtTimeZone(n.CreatedAtUtc, zone).Year)                       // the practice-local day (DATEPART keeps the zone's offset)
                .ThenByDescending(n => EF.Functions.AtTimeZone(n.CreatedAtUtc, zone).Month)
                .ThenByDescending(n => EF.Functions.AtTimeZone(n.CreatedAtUtc, zone).Day)
                .ThenBy(n => (n.Kind == NotificationKinds.AppointmentConfirmReminder && !open.Any(a => a.Id == n.RelatedAppointmentId))
                    || (n.Kind == NotificationKinds.AppointmentLate && !waiting.Any(a => a.Id == n.RelatedAppointmentId && a.StartUtc == n.RelatedAppointmentStartUtc)) ? 1 : 0)   // resolved late notices too (S3b)
                .ThenByDescending(n => n.CreatedAtUtc).ThenBy(n => n.Id);
        var rows = await ordered.Skip((p - 1) * size).Take(size).ToListAsync(ct);
        var states = await ReminderStatesAsync(rows, now, ct);

        var messageIds = rows.Where(r => r.MessageId != null).Select(r => r.MessageId!.Value).Distinct().ToList();
        var messages = messageIds.Count == 0 ? [] : await db.Messages.AsNoTracking().Where(m => messageIds.Contains(m.Id)).Select(m => new { m.Id, m.SenderUserId }).ToListAsync(ct);
        var names = await ClinicalNames.ResolveAsync(db, messages.Select(m => (Guid?)m.SenderUserId), ct);
        var byMessage = messages.ToDictionary(m => m.Id);
        var items = rows.Select(r =>
        {
            var m = r.MessageId is { } id && byMessage.TryGetValue(id, out var found) ? found : null;
            var state = states.GetValueOrDefault(r.Id);
            return new NotificationView(r.Id, r.Kind, r.Priority, r.CreatedAtUtc, r.ReadAtUtc, r.MessageId, m is null ? null : ClinicalNames.Name(names, m.SenderUserId), r.RelatedPatientId != null,
                status == Hidden ? r.DeletedAtUtc : null,
                state is null or ConfirmationReminders.ConfirmationReminderStates.Open ? r.Priority : NotificationPriorities.Normal, state,
                r.Kind is NotificationKinds.AppointmentConfirmReminder or NotificationKinds.AppointmentConfirmSummary,
                r.Kind == NotificationKinds.AppointmentLate && r.RelatedAppointmentStartUtc is { } start ? clock.ToPracticeLocal(start).ToString("HH:mm", System.Globalization.CultureInfo.InvariantCulture) : null,
                r.Kind == NotificationKinds.AppointmentLate && r.RelatedAppointmentStartUtc is not null);
        }).ToList();
        return new NotificationPage(items, total, p, size);
    }

    /// <summary>
    /// ALV-N032 R02 (brief 5.1): the Visit board on the practice day of the start stored on the caller's own late notice. Any other notification, or another user's, is 404
    /// <c>notification_not_found</c>. The route needs <c>ViewSchedule</c>; the target holds a path and a date only.
    /// </summary>
    public async Task<BoardLinkTarget> BoardLinkAsync(Guid userId, Guid notificationId, CancellationToken ct)
    {
        var start = await db.Notifications.AsNoTracking()
            .Where(n => n.Id == notificationId && n.RecipientUserId == userId && n.Kind == NotificationKinds.AppointmentLate)
            .Select(n => n.RelatedAppointmentStartUtc).FirstOrDefaultAsync(ct);
        if (start is not { } s) throw new NotificationException("notification_not_found", "That notification was not found.", 404);
        var day = DateOnly.FromDateTime(clock.ToPracticeLocal(s).DateTime).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        return new BoardLinkTarget($"/flow?date={day}", day);
    }

    /// <summary>ALV-N031: the state of each individual confirmation reminder on the page, by the one rule (<see cref="ConfirmationReminders.ConfirmationReminderState.Of"/>).</summary>
    private async Task<Dictionary<Guid, string>> ReminderStatesAsync(List<Notification> rows, DateTimeOffset now, CancellationToken ct)
    {
        var late = rows.Where(r => r.Kind == NotificationKinds.AppointmentLate && r.RelatedAppointmentId != null).ToList();
        var states = new Dictionary<Guid, string>();
        if (late.Count > 0)
        {
            var lateIds = late.Select(r => r.RelatedAppointmentId!.Value).Distinct().ToList();
            var lateAppointments = await db.Appointments.AsNoTracking().Where(a => lateIds.Contains(a.Id)).ToDictionaryAsync(a => a.Id, ct);
            foreach (var r in late) states[r.Id] = LateNoShow.LateNoticeState.Of(lateAppointments.GetValueOrDefault(r.RelatedAppointmentId!.Value), r);   // ALV-N032 S3b
        }
        var reminders = rows.Where(r => r.Kind == NotificationKinds.AppointmentConfirmReminder && r.RelatedAppointmentId != null).ToList();
        if (reminders.Count == 0) return states;
        var ids = reminders.Select(r => r.RelatedAppointmentId!.Value).Distinct().ToList();
        var appointments = await db.Appointments.AsNoTracking().Where(a => ids.Contains(a.Id)).ToDictionaryAsync(a => a.Id, ct);
        var replaced = (await db.Appointments.AsNoTracking().Where(a => a.ReplacesAppointmentId != null && ids.Contains(a.ReplacesAppointmentId.Value))
            .Select(a => a.ReplacesAppointmentId!.Value).ToListAsync(ct)).ToHashSet();
        foreach (var r in reminders)
            states[r.Id] = ConfirmationReminders.ConfirmationReminderState.Of(appointments.GetValueOrDefault(r.RelatedAppointmentId!.Value), replaced.Contains(r.RelatedAppointmentId!.Value), now);
        return states;
    }

    /// <summary>Marks one of the caller's entries read. Reading it again changes nothing; the read time is set once.</summary>
    public async Task<NotificationResult> MarkReadAsync(Guid userId, Guid notificationId, CancellationToken ct)
    {
        var now = clock.UtcNow;
        var changed = await db.Notifications.Where(n => n.Id == notificationId && n.RecipientUserId == userId && n.ReadAtUtc == null)
            .ExecuteUpdateAsync(s => s.SetProperty(n => n.ReadAtUtc, n => n.CreatedAtUtc > now ? n.CreatedAtUtc : now), ct);
        if (changed == 0) await RequireOwnAsync(userId, notificationId, ct);
        return new NotificationResult(changed);
    }

    /// <summary>Marks every unread entry of the caller read, once each.</summary>
    public async Task<NotificationResult> MarkAllReadAsync(Guid userId, CancellationToken ct)
    {
        var now = clock.UtcNow;
        var changed = await db.Notifications.Where(n => n.RecipientUserId == userId && n.DeletedAtUtc == null && n.ReadAtUtc == null)
            .ExecuteUpdateAsync(s => s.SetProperty(n => n.ReadAtUtc, n => n.CreatedAtUtc > now ? n.CreatedAtUtc : now), ct);
        return new NotificationResult(changed);
    }

    /// <summary>
    /// Hides one read entry from the caller's own list. An unread entry cannot be hidden. Hiding it again changes nothing. The entry and the message stay stored.
    /// ALV-N027 slice 5 Part B (Addendum 03): the conditional update and its <c>NotificationHidden</c> audit (ids only, only when a row changed) are one explicit
    /// transaction: if either fails, neither persists.
    /// </summary>
    public async Task<NotificationResult> HideAsync(Guid userId, Guid notificationId, CancellationToken ct)
    {
        var now = clock.UtcNow;
        var changed = await ChangeAndAuditAsync(
            c => db.Notifications.Where(n => n.Id == notificationId && n.RecipientUserId == userId && n.ReadAtUtc != null && n.DeletedAtUtc == null)
                .ExecuteUpdateAsync(s => s.SetProperty(n => n.DeletedAtUtc, n => n.ReadAtUtc > now ? n.ReadAtUtc : now), c),
            AuditEventTypes.NotificationHidden, notificationId, userId, "A notification was hidden from the person's own list.", ct);
        if (changed > 0) return new NotificationResult(changed);

        var own = await RequireOwnAsync(userId, notificationId, ct);
        if (own.ReadAtUtc == null)
            throw new NotificationException("notification_unread", "Read this notification before removing it from your list.", 409);
        return new NotificationResult(0);                                                                    // already hidden: quiet
    }

    /// <summary>
    /// ALV-N027 slice 5 Part B (Addendum 03): shows one of the caller's own hidden entries again. It stays read. One conditional update and its
    /// <c>NotificationUnhidden</c> audit (ids only, only when a row changed) in one explicit transaction. Showing an entry that is already shown changes nothing;
    /// another person's id is the same not-found as an id that does not exist.
    /// </summary>
    public async Task<NotificationResult> UnhideAsync(Guid userId, Guid notificationId, CancellationToken ct)
    {
        var changed = await ChangeAndAuditAsync(
            c => db.Notifications.Where(n => n.Id == notificationId && n.RecipientUserId == userId && n.DeletedAtUtc != null)
                .ExecuteUpdateAsync(s => s.SetProperty(n => n.DeletedAtUtc, (DateTimeOffset?)null), c),
            AuditEventTypes.NotificationUnhidden, notificationId, userId, "A notification was shown again in the person's own list.", ct);
        if (changed > 0) return new NotificationResult(changed);
        await RequireOwnAsync(userId, notificationId, ct);
        return new NotificationResult(0);                                                                    // already shown: quiet
    }

    /// <summary>One conditional update and, only when it changed a row, its audit entry, in one explicit transaction (if either fails, neither persists).</summary>
    private async Task<int> ChangeAndAuditAsync(Func<CancellationToken, Task<int>> conditionalUpdate, string eventType, Guid notificationId, Guid userId, string details, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var changed = await conditionalUpdate(ct);
        if (changed > 0)
        {
            AuditService.Record(db, eventType, nameof(Notification), notificationId, userId, details);
            await db.SaveChangesAsync(ct);
        }
        await tx.CommitAsync(ct);
        return changed;
    }

    /// <summary>Hides every read entry of the caller's own list. Only the count is audited. Nothing else is touched.</summary>
    public async Task<NotificationResult> ClearHistoryAsync(Guid userId, CancellationToken ct)
    {
        var now = clock.UtcNow;
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var changed = await db.Notifications.Where(n => n.RecipientUserId == userId && n.ReadAtUtc != null && n.DeletedAtUtc == null)
            .ExecuteUpdateAsync(s => s.SetProperty(n => n.DeletedAtUtc, n => n.ReadAtUtc > now ? n.ReadAtUtc : now), ct);
        if (changed > 0)
        {
            AuditService.Record(db, AuditEventTypes.NotificationsCleared, nameof(Notification), userId, userId, $"{changed} read notification(s) removed from the person's own list.");
            await db.SaveChangesAsync(ct);
        }
        await tx.CommitAsync(ct);
        return new NotificationResult(changed);
    }

    private async Task<Notification> RequireOwnAsync(Guid userId, Guid notificationId, CancellationToken ct) =>
        await db.Notifications.AsNoTracking().FirstOrDefaultAsync(n => n.Id == notificationId && n.RecipientUserId == userId, ct)
        ?? throw new NotificationException("notification_not_found", "That notification was not found.", 404);

    internal static (int Page, int Size) Paging(int? page, int? pageSize) => (Math.Max(page ?? 1, 1), Math.Clamp(pageSize ?? DefaultPageSize, 1, MaxPageSize));
}
