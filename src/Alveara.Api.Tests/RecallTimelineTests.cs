using System.Data.SqlTypes;
using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Xunit;
using Alveara.Api.Architecture.FollowUps;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Recall;
using Session = Alveara.Api.Tests.SchedulingApiHarness.Session;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 5 Part D2 (F-136, Addendum 04 revision 4, review R04): recall-plan changes in a patient's Follow-ups timeline. Entries interleave with
/// task events by time; the 200 limit holds across both sources; equal times are ordered task first, then by source id in SQL Server order, the same on
/// every call; only the patient's own recall rows appear; the route still needs ViewFollowUps and nothing more; no value, detail text or id reaches the
/// response or the new audit text; legacy rows are generic; the recall reads are plain equality seeks. Real API, real SQL Server.
/// </summary>
public class RecallTimelineTests : IAsyncLifetime
{
    private readonly TestDatabaseFixture _fixture = new();
    private SchedulingTestSupport _s = null!;
    private SchedulingApiHarness _api = null!;
    private Guid _ann, _bo;
    private Session _hygienist = null!, _frontDesk = null!, _billing = null!;
    private const string Secret = "SECRET-REASON-XYZ";

    public Task InitializeAsync() => _fixture.InitializeOwnerAsync(async () =>
    {
        _s = new SchedulingTestSupport(_fixture);
        _api = new SchedulingApiHarness(_fixture);
        await _s.ArrangeAsync();
        _ann = await _s.PatientAsync();
        _bo = await _s.PatientAsync("Bo", "Kim");
        _hygienist = await _api.SessionAsync("Hygienist");
        _frontDesk = await _api.SessionAsync("FrontDesk");
        _billing = await _api.SessionAsync("Billing");
    });
    public Task DisposeAsync() { _api.Dispose(); return _fixture.DisposeAsync(); }

    private async Task<List<JsonElement>> TimelineAsync(Guid patient)
    {
        var r = await _frontDesk.SendAsync(HttpMethod.Get, $"/api/patients/{patient}/follow-ups/timeline");
        Assert.Equal(HttpStatusCode.OK, r.Status);
        return r.Body.EnumerateArray().ToList();
    }

    private static string Kind(JsonElement e) => e.GetProperty("eventKind").GetString()!;
    private static bool IsRecall(JsonElement e) => Kind(e).StartsWith("RecallPlan", StringComparison.Ordinal);

    private async Task<string?> PutAsync(int? interval, bool optedOut, string? reason, string? version)
    {
        var r = await _hygienist.SendAsync(HttpMethod.Put, $"/api/patients/{_ann}/recall", new { intervalDays = interval, optedOut, reason, rowVersion = version });
        Assert.Equal(HttpStatusCode.OK, r.Status);
        return r.Body.GetProperty("rowVersion").GetString();
    }

    /// <summary>A task of the patient with one event per given (event id, time), so an entry's task id names its event.</summary>
    private async Task<List<(Guid EventId, Guid TaskId)>> TaskEventsAsync(Guid patient, IEnumerable<DateTimeOffset> times)
    {
        var made = new List<(Guid, Guid)>();
        await using var db = _fixture.CreateContext();
        foreach (var at in times)
        {
            var task = new FollowUpTask { Id = Guid.NewGuid(), PatientId = patient, AssigneeUserId = _hygienist.UserId, Title = "Seeded task", DueAtUtc = at.AddDays(30), Status = FollowUpStatuses.Open, CreatedByUserId = _hygienist.UserId, CreatedAtUtc = at };
            var ev = new FollowUpTaskEvent { Id = Guid.NewGuid(), TaskId = task.Id, Kind = FollowUpEventKinds.Created, ActorUserId = _hygienist.UserId, OccurredAtUtc = at };
            db.FollowUpTasks.Add(task); db.FollowUpTaskEvents.Add(ev);
            made.Add((ev.Id, task.Id));
        }
        await db.SaveChangesAsync();
        return made;
    }

    private async Task RecallRowsAsync(Guid target, IEnumerable<DateTimeOffset> times, string details, string entityType = FollowUpTimeline.RecallEntity, string eventType = AuditEventTypes.RecallPlanChanged)
    {
        await using var db = _fixture.CreateContext();
        foreach (var at in times)
            db.AuditLogEntries.Add(new AuditLogEntry { Id = Guid.NewGuid(), EventType = eventType, EntityType = entityType, TargetUserAccountId = target, PerformedByUserAccountId = _hygienist.UserId, Details = details, TimestampUtc = at });
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task Recall_changes_interleave_with_task_events_name_their_fields_and_carry_no_value_detail_or_task()
    {
        var v = await PutAsync(987, false, null, null);                                     // a new plan: names interval
        await Task.Delay(20);
        v = await PutAsync(987, true, Secret, v);                                           // opt-out and its reason
        await Task.Delay(20);
        await TaskEventsAsync(_ann, [DateTimeOffset.UtcNow]);
        await Task.Delay(20);
        var reset = await _hygienist.SendAsync(HttpMethod.Post, $"/api/patients/{_ann}/recall/reset", new { rowVersion = v });
        Assert.Equal(HttpStatusCode.OK, reset.Status);

        var entries = await TimelineAsync(_ann);
        Assert.Equal(new[] { "RecallPlanReset", "Created", "RecallPlanChanged", "RecallPlanChanged" }, entries.Select(Kind).ToArray());   // newest first, interleaved
        var recalls = entries.Where(IsRecall).ToList();
        Assert.All(recalls, e =>
        {
            foreach (var field in new[] { "taskId", "taskTitle", "taskKind", "taskStatus", "detail" }) Assert.Equal(JsonValueKind.Null, e.GetProperty(field).ValueKind);
            Assert.Equal(_hygienist.UserId, e.GetProperty("actorUserId").GetGuid());
        });
        Assert.Equal(new[] { "opt-out", "opt-out reason" }, recalls[1].GetProperty("changedFields").EnumerateArray().Select(x => x.GetString()).ToArray());
        Assert.Equal(new[] { "interval" }, recalls[2].GetProperty("changedFields").EnumerateArray().Select(x => x.GetString()).ToArray());
        Assert.Equal(JsonValueKind.Null, recalls[0].GetProperty("changedFields").ValueKind);                              // a reset names no fields
        var raw = JsonSerializer.Serialize(entries);
        foreach (var value in new[] { "987", Secret, _ann.ToString(), _ann.ToString("N") }) Assert.DoesNotContain(value, raw, StringComparison.OrdinalIgnoreCase);

        await using var db = _fixture.CreateContext();
        var texts = await db.AuditLogEntries.AsNoTracking().Where(a => a.EntityType == FollowUpTimeline.RecallEntity && a.TargetUserAccountId == _ann).OrderBy(a => a.TimestampUtc).Select(a => a.Details).ToListAsync();
        Assert.Equal(new[] { "Recall plan changed. Fields: interval.", "Recall plan changed. Fields: opt-out, opt-out reason.", "Recall plan reset to the practice default." }, texts);
    }

    [Fact]
    public async Task A_legacy_row_shows_as_a_generic_change_and_another_patients_or_another_entitys_rows_never_appear()
    {
        var at = DateTimeOffset.UtcNow.AddMinutes(-5);
        await RecallRowsAsync(_ann, [at], $"Recall plan set for patient {_ann}: interval 180, opted out True.");                         // legacy, value-bearing
        await RecallRowsAsync(_ann, [at.AddSeconds(1)], "Recall plan changed. Fields: opt-out, interval.");                                // malformed (reordered)
        await RecallRowsAsync(_bo, [at.AddSeconds(2)], "Recall plan changed. Fields: interval.");                                            // another patient
        await RecallRowsAsync(_ann, [at.AddSeconds(3)], "Recall plan changed. Fields: interval.", entityType: "ReferralCase");               // another entity, same id

        var entries = await TimelineAsync(_ann);
        Assert.Equal(2, entries.Count);
        Assert.All(entries, e => { Assert.Equal("RecallPlanChanged", Kind(e)); Assert.Equal(JsonValueKind.Null, e.GetProperty("changedFields").ValueKind); });
        Assert.DoesNotContain("180", JsonSerializer.Serialize(entries));
    }

    [Fact]
    public async Task The_limit_of_200_holds_across_both_sources_newest_first()
    {
        var start = DateTimeOffset.UtcNow.AddDays(-1);
        await TaskEventsAsync(_ann, Enumerable.Range(0, 130).Select(i => start.AddMinutes(2 * i)));                 // even minutes
        await RecallRowsAsync(_ann, Enumerable.Range(0, 130).Select(i => start.AddMinutes(2 * i + 1)), "Recall plan changed. Fields: interval.");   // odd minutes
        var entries = await TimelineAsync(_ann);
        Assert.Equal(200, entries.Count);
        var times = entries.Select(e => e.GetProperty("occurredAtUtc").GetDateTimeOffset()).ToList();
        Assert.Equal(times.OrderByDescending(t => t), times);
        Assert.Equal(start.AddMinutes(259), times[0]);                                                               // the newest of all 260
        Assert.Equal(start.AddMinutes(60), times[^1]);                                                               // the 200th newest
        Assert.Equal(100, entries.Count(IsRecall));
    }

    [Fact]
    public async Task Equal_times_put_task_events_first_then_SQL_Server_id_order_and_the_cut_at_200_is_the_same_on_every_call()
    {
        var at = DateTimeOffset.UtcNow.AddHours(-1);
        var tasks = await TaskEventsAsync(_ann, Enumerable.Repeat(at, 150));
        await RecallRowsAsync(_ann, Enumerable.Repeat(at, 150), "Recall plan changed. Fields: interval.");

        var first = await TimelineAsync(_ann);
        Assert.Equal(200, first.Count);
        Assert.All(first.Take(150), e => Assert.False(IsRecall(e)));                                                // every task event before any recall row
        Assert.All(first.Skip(150), e => Assert.True(IsRecall(e)));
        var expected = tasks.OrderBy(t => new SqlGuid(t.EventId)).Select(t => t.TaskId).ToList();                   // SQL Server uniqueidentifier order, not .NET Guid order
        Assert.Equal(expected, first.Take(150).Select(e => e.GetProperty("taskId").GetGuid()).ToList());
        for (var i = 0; i < 3; i++) Assert.Equal(JsonSerializer.Serialize(first), JsonSerializer.Serialize(await TimelineAsync(_ann)));
    }

    [Fact]
    public async Task The_timeline_still_needs_ViewFollowUps_and_nothing_more()
    {
        await RecallRowsAsync(_ann, [DateTimeOffset.UtcNow], "Recall plan changed. Fields: interval.");
        Assert.Equal(HttpStatusCode.Forbidden, (await _billing.SendAsync(HttpMethod.Get, $"/api/patients/{_ann}/follow-ups/timeline")).Status);
        Assert.Single(await TimelineAsync(_ann));                                                                    // the front desk (ViewFollowUps, no audit-log permission) sees it
    }

    [Fact]
    public async Task Each_recall_read_is_a_plain_equality_seek_ordered_newest_first_and_bounded()
    {
        await using var db = _fixture.CreateContext();
        var sql = FollowUpTimeline.RecallQuery(db, _ann, AuditEventTypes.RecallPlanChanged).ToQueryString();
        Assert.Contains("[a].[EntityType] = N'PatientRecallPlan'", sql, StringComparison.Ordinal);
        Assert.Contains("[a].[TargetUserAccountId] = @", sql, StringComparison.Ordinal);
        Assert.Contains("[a].[EventType] = @", sql, StringComparison.Ordinal);
        Assert.Contains("ORDER BY [a].[TimestampUtc] DESC, [a].[Id]", sql, StringComparison.Ordinal);
        Assert.Contains("TOP(", sql.Replace(" ", ""), StringComparison.Ordinal);
        foreach (var banned in new[] { " LIKE ", " OR ", " IN (", "CAST(", "CONVERT(", "UPPER(", "LOWER(" }) Assert.DoesNotContain(banned, sql, StringComparison.OrdinalIgnoreCase);
    }
}
