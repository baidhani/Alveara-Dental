using System.Data.SqlTypes;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Recall;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.FollowUps;

/// <summary>
/// ALV-009-C01, extended by ALV-N027 slice 5 Part D2 (F-136, Addendum 04 revision 4, review R04): one patient's follow-up timeline, newest first, at most
/// <see cref="QueueFilters.MaxTimelineEntries"/> entries, from two sources:
/// <list type="bullet">
/// <item>the patient's follow-up task events (unchanged: today's query, its order and its due-time detail);</item>
/// <item>the patient's recall-plan audit rows, read by two equality seeks on <c>IX_AuditLogEntries_EntityType_Target_EventType_Time</c>, one per event type,
/// each at most 200 rows in <c>TimestampUtc DESC, Id</c> order. A recall entry has no task fields and no detail; it names the changed fields only when the
/// audit text is the exact value-free format (<see cref="RecallAuditText.Parse"/>), otherwise it is a generic (legacy) entry. Audit <c>Details</c> are read
/// on the server only for that check and are never returned.</item>
/// </list>
/// The union is ordered by a private key - time descending, then task events before recall rows, then the source id in SQL Server
/// <c>uniqueidentifier</c> order (<see cref="SqlGuid"/>) - and only then limited, so the result is the same on every call. No source or audit id is returned.
/// The caller reaches this through the existing ViewFollowUps route; no audit-log permission is used.
/// </summary>
public static class FollowUpTimeline
{
    public const string RecallEntity = "PatientRecallPlan";

    /// <summary>One source's read for one event type: an equality seek on the index, newest first, bounded.</summary>
    public static IQueryable<AuditLogEntry> RecallQuery(AlveraDbContext db, Guid patientId, string eventType) =>
        db.AuditLogEntries.AsNoTracking()
            .Where(a => a.EntityType == RecallEntity && a.TargetUserAccountId == patientId && a.EventType == eventType)
            .OrderByDescending(a => a.TimestampUtc).ThenBy(a => a.Id)
            .Take(QueueFilters.MaxTimelineEntries);

    private sealed record Candidate(DateTimeOffset At, int SourceRank, Guid SourceId, Func<IReadOnlyDictionary<Guid, string>, TimelineEntry> Build, Guid? Actor);

    public static async Task<IReadOnlyList<TimelineEntry>> ReadAsync(AlveraDbContext db, Guid patientId,
        Func<IReadOnlyCollection<Guid>, CancellationToken, Task<IReadOnlyDictionary<Guid, string>>> names, CancellationToken ct)
    {
        var tasks = await (from e in db.FollowUpTaskEvents.AsNoTracking()
                           join t in db.FollowUpTasks.AsNoTracking() on e.TaskId equals t.Id
                           where t.PatientId == patientId
                           orderby e.OccurredAtUtc descending, e.Id
                           select new { e.Id, e.TaskId, t.Title, t.Kind, t.Status, EventKind = e.Kind, e.ActorUserId, e.OccurredAtUtc, e.Detail }).Take(QueueFilters.MaxTimelineEntries).ToListAsync(ct);

        var recalls = new List<(Guid Id, string EventType, Guid? Actor, DateTimeOffset At, string Details)>();
        foreach (var eventType in new[] { AuditEventTypes.RecallPlanChanged, AuditEventTypes.RecallPlanReset })
            recalls.AddRange((await RecallQuery(db, patientId, eventType).Select(a => new { a.Id, a.EventType, a.PerformedByUserAccountId, a.TimestampUtc, a.Details }).ToListAsync(ct))
                .Select(a => (a.Id, a.EventType, a.PerformedByUserAccountId, a.TimestampUtc, a.Details)));

        var candidates = new List<Candidate>(tasks.Count + recalls.Count);
        foreach (var r in tasks)
            candidates.Add(new Candidate(r.OccurredAtUtc, 0, r.Id, n => new TimelineEntry(r.TaskId, r.Title, r.Kind, r.Status, r.EventKind, r.ActorUserId,
                r.ActorUserId is { } a ? n.GetValueOrDefault(a) : null, r.OccurredAtUtc, r.Detail is { } d && d.StartsWith("Due ", StringComparison.Ordinal) ? d : null), r.ActorUserId));
        foreach (var r in recalls)
        {
            var fields = r.EventType == AuditEventTypes.RecallPlanChanged ? RecallAuditText.Parse(r.Details) : null;
            candidates.Add(new Candidate(r.At, 1, r.Id, n => new TimelineEntry(null, null, null, null, r.EventType, r.Actor,
                r.Actor is { } a ? n.GetValueOrDefault(a) : null, r.At, null, fields), r.Actor));
        }

        var chosen = candidates.OrderByDescending(c => c.At).ThenBy(c => c.SourceRank).ThenBy(c => new SqlGuid(c.SourceId)).Take(QueueFilters.MaxTimelineEntries).ToList();
        var resolved = await names(chosen.Where(c => c.Actor != null).Select(c => c.Actor!.Value).Distinct().ToList(), ct);
        return chosen.Select(c => c.Build(resolved)).ToList();
    }
}
