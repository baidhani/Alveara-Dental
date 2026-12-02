using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.FollowUps;

/// <summary>
/// ALV-N027 slice 5 Part D1 (S5-12, owner ruling N27-4 / Q-5bo): completing a follow-up - by a person or by the system - marks that task's own due notices read,
/// for every recipient and every due time it was reminded at. Cancelling does not (this helper is called only on completion).
/// <para>
/// The notices are found exactly, never by text: the distinct source keys <see cref="FollowUpRules.ReminderSourceKey"/>(task, due time) are generated from
/// this task's in-app reminder deliveries (<see cref="FollowUpReminderDelivery"/>, channel <see cref="FollowUpChannels.InApp"/>), and the update touches
/// only notices of kind followup.due whose SourceKey EXACTLY equals one of them and that are still unread. It is not constrained by recipient: a delivery row
/// records only the first recipient (U-084), while a fallback or unassigned reminder reaches every office manager, and each of their notices carries the same
/// key. No LIKE, prefix or parsed key is ever used. Long key lists are applied in bounded chunks inside the same transaction.
/// </para>
/// <para>
/// The read time follows the established safe-time rule (never earlier than the notice's creation time). A notice already read keeps its read time, and its
/// hidden state is never touched. The helper must run INSIDE the caller's transaction: the person's completion opens its own explicit transaction around this
/// update and the task save; the system's completion runs inside the background job runner's transaction. If the surrounding save fails (a stale task, an
/// audit failure), the transaction rolls this update back too.
/// </para>
/// </summary>
public static class FollowUpCompletionNotices
{
    /// <summary>Keys per update statement: far below SQL Server's 2,100-parameter limit.</summary>
    public const int ChunkSize = 500;

    /// <summary>The unread due notices carrying one of <paramref name="keys"/>: exact equality (an IN list), never a textual match.</summary>
    public static IQueryable<Notification> Candidates(AlveraDbContext db, IReadOnlyCollection<string> keys) =>
        db.Notifications.Where(n => n.Kind == NotificationKinds.FollowUpDue && n.SourceKey != null && keys.Contains(n.SourceKey) && n.ReadAtUtc == null);

    /// <summary>The distinct due-notice keys of this task's in-app reminders.</summary>
    public static async Task<List<string>> KeysAsync(AlveraDbContext db, Guid taskId, CancellationToken ct)
    {
        var dues = await db.FollowUpReminderDeliveries.AsNoTracking()
            .Where(d => d.TaskId == taskId && d.Channel == FollowUpChannels.InApp)
            .Select(d => d.DueAtUtc)
            .Distinct()
            .ToListAsync(ct);
        return dues.Select(due => FollowUpRules.ReminderSourceKey(taskId, due)).Distinct(StringComparer.Ordinal).ToList();
    }

    /// <summary>Marks the task's due notices read. Returns how many notices changed. Requires an active transaction on <paramref name="db"/>.</summary>
    public static async Task<int> ReadDueNoticesAsync(AlveraDbContext db, Guid taskId, DateTimeOffset now, CancellationToken ct)
    {
        if (db.Database.CurrentTransaction is null)
            throw new InvalidOperationException("Due notices are marked read only inside the completion's own transaction.");

        var changed = 0;
        foreach (var chunk in (await KeysAsync(db, taskId, ct)).Chunk(ChunkSize))
            changed += await Candidates(db, chunk).ExecuteUpdateAsync(s => s.SetProperty(n => n.ReadAtUtc, n => n.CreatedAtUtc > now ? n.CreatedAtUtc : now), ct);
        return changed;
    }
}
