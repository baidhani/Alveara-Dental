using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Architecture.FollowUps;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Data;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// U-132 (ALV-N028 Stage 2 W25, owner approval 2026-12-15): a write that records several follow-up history events at one instant numbers them (RecordedSequence) in the
/// order they happened - completion with its recall, and an edit that changes several fields - and stays atomic: a failure after an earlier event was written rolls the
/// whole write back (task change, events, audit entries, recall task, due-notice reads). The ordering tests are deterministic: the service is given event ids that sort in
/// REVERSE of the logical order, which is exactly the order the previous implementation (one save, inserts ordered by key) stored them in.
/// </summary>
public class FollowUpHistoryOrderTests : TreatmentPlanTestBase
{
    private static readonly DateTimeOffset Now = DateTimeOffset.UtcNow;

    /// <summary>Ids that sort descending (Guid.CompareTo compares the first field first): a save ordered by key would write them in reverse.</summary>
    private static Func<Guid> ReverseSortingIds()
    {
        var next = int.MaxValue - 16;
        return () => new Guid(next--, 0, 0, Guid.NewGuid().ToByteArray()[8..]);
    }

    private FollowUpService Service(AlveraDbContext db, Func<Guid>? ids = null)
    {
        var s = new FollowUpService(db, new TestClock(Now), PolicyTestSupport.Defaults());
        if (ids is not null) s.NewEventId = ids;
        return s;
    }

    private async Task<Guid> UserAsync(Role role)
    {
        var id = Guid.NewGuid();
        await using var db = Fixture.CreateContext();
        db.UserAccounts.Add(new UserAccount { Id = id, Username = $"u-{Guid.NewGuid():N}", Role = role, CreatedAtUtc = DateTimeOffset.UtcNow });
        await db.SaveChangesAsync();
        return id;
    }

    private async Task<FollowUpView> TaskAsync(int? recallDays, DateTimeOffset due)
    {
        await using var db = Fixture.CreateContext();
        return (await Service(db).CreateAsync(S.Actor, Ann, new CreateFollowUpRequest("Recall", null, due, S.Actor, recallDays), Guid.NewGuid().ToString("N"), default)).Task;
    }

    private async Task<List<(string Kind, long? Seq)>> StoredAsync(Guid taskId)
    {
        await using var db = Fixture.CreateContext();
        return (await db.FollowUpTaskEvents.AsNoTracking().Where(e => e.TaskId == taskId).OrderBy(e => e.RecordedSequence).Select(e => new { e.Kind, e.RecordedSequence }).ToListAsync())
            .Select(e => (e.Kind, e.RecordedSequence)).ToList();
    }

    private async Task<FollowUpDetail> DetailAsync(Guid taskId)
    {
        await using var db = Fixture.CreateContext();
        return await Service(db).GetAsync(taskId, default);
    }

    private async Task<FollowUpResult> CompleteAsync(Guid taskId, string version, Func<Guid>? ids = null)
    {
        await using var db = Fixture.CreateContext();
        return await Service(db, ids).CompleteAsync(S.Actor, taskId, new CompleteFollowUpRequest("done", version), default);
    }

    private async Task<FollowUpResult> EditAllAsync(FollowUpView task, Guid newAssignee, string version, Func<Guid>? ids = null)
    {
        await using var db = Fixture.CreateContext();
        return await Service(db, ids).UpdateAsync(S.Actor, task.Id, new UpdateFollowUpRequest("Recall (changed)", "new note", task.DueAtUtc.AddDays(3), newAssignee, task.RecallIntervalDays, version), default);
    }

    private Task RefuseEventKindAsync(string kind) => WithDb(async db =>
    {
        await db.Database.ExecuteSqlRawAsync($@"CREATE TRIGGER [TR_Test_RefuseFollowUpEvent] ON [FollowUpTaskEvents] AFTER INSERT AS
BEGIN
    IF EXISTS (SELECT 1 FROM inserted WHERE Kind = '{kind}') THROW 59041, 'history unavailable', 1;
END");
        return 0;
    });

    private Task AllowEventsAsync() => WithDb(async db => { await db.Database.ExecuteSqlRawAsync("DROP TRIGGER IF EXISTS [TR_Test_RefuseFollowUpEvent]"); return 0; });

    private async Task<int> AuditCountAsync(string eventType)
    {
        await using var db = Fixture.CreateContext();
        return await db.AuditLogEntries.CountAsync(a => a.EventType == eventType);
    }

    // ---------- order ----------

    [Fact]
    public async Task Completion_records_Completed_before_the_next_follow_up_even_when_the_event_ids_sort_the_other_way()
    {
        var task = await TaskAsync(90, Now.AddMinutes(-5));
        var result = await CompleteAsync(task.Id, task.RowVersion!, ReverseSortingIds());

        var stored = await StoredAsync(task.Id);
        Assert.Equal([FollowUpEventKinds.Created, FollowUpEventKinds.Completed, FollowUpEventKinds.RecallCreated], stored.Select(s => s.Kind));
        Assert.All(stored, s => Assert.NotNull(s.Seq));
        var history = (await DetailAsync(task.Id)).Events;
        Assert.Equal(stored.Select(s => s.Kind), history.Select(e => e.Kind));
        Assert.All(history, e => Assert.False(e.SameInstantOrderUnknown));
        Assert.NotNull(result.RecallTaskId);
        Assert.Equal([FollowUpEventKinds.Created], (await StoredAsync(result.RecallTaskId!.Value)).Select(s => s.Kind));
    }

    [Fact]
    public async Task Repeated_recurring_completions_with_ordinary_ids_always_keep_the_order()
    {
        for (var i = 0; i < 20; i++)
        {
            var task = await TaskAsync(30, Now.AddMinutes(-5));
            await CompleteAsync(task.Id, task.RowVersion!);
            Assert.Equal([FollowUpEventKinds.Created, FollowUpEventKinds.Completed, FollowUpEventKinds.RecallCreated], (await DetailAsync(task.Id)).Events.Select(e => e.Kind));
        }
    }

    [Fact]
    public async Task An_edit_of_several_fields_records_Edited_Reassigned_and_DueChanged_in_that_order_even_when_the_ids_sort_the_other_way()
    {
        var hygienist = await UserAsync(Role.Hygienist);
        var task = await TaskAsync(null, Now.AddDays(2));
        var audits = await AuditCountAsync(AuditEventTypes.FollowUpChanged);

        await EditAllAsync(task, hygienist, task.RowVersion!, ReverseSortingIds());

        var stored = await StoredAsync(task.Id);
        Assert.Equal([FollowUpEventKinds.Created, FollowUpEventKinds.Edited, FollowUpEventKinds.Reassigned, FollowUpEventKinds.DueChanged], stored.Select(s => s.Kind));
        Assert.Equal(stored.Select(s => s.Kind), (await DetailAsync(task.Id)).Events.Select(e => e.Kind));
        Assert.Equal(audits + 1, await AuditCountAsync(AuditEventTypes.FollowUpChanged));   // still one audit entry for the edit
    }

    // ---------- atomicity ----------

    [Fact]
    public async Task A_completion_that_fails_after_Completed_was_written_stores_nothing_and_leaves_the_due_notice_unread()
    {
        var manager = await UserAsync(Role.OfficeManager);
        var task = await TaskAsync(90, Now.AddMinutes(-5));
        var due = Now.AddMinutes(-5);
        var key = FollowUpRules.ReminderSourceKey(task.Id, due);
        await using (var db = Fixture.CreateContext())
        {
            db.FollowUpReminderDeliveries.Add(new FollowUpReminderDelivery { Id = Guid.NewGuid(), TaskId = task.Id, DueAtUtc = due, Channel = FollowUpChannels.InApp, RecipientUserId = manager, Outcome = FollowUpDeliveryOutcomes.Delivered, CreatedAtUtc = Now });
            db.Notifications.Add(new Notification { Id = Guid.NewGuid(), RecipientUserId = manager, Kind = NotificationKinds.FollowUpDue, Priority = NotificationPriorities.Normal, RelatedPatientId = Ann, SourceKey = key, CreatedAtUtc = Now.AddMinutes(-1) });
            await db.SaveChangesAsync();
        }
        var completedAudits = await AuditCountAsync(AuditEventTypes.FollowUpCompleted);
        var createdAudits = await AuditCountAsync(AuditEventTypes.FollowUpCreated);

        await RefuseEventKindAsync(FollowUpEventKinds.RecallCreated);   // the second history save fails; the first (task change, audits, recall task, Completed) already ran
        try
        {
            await Assert.ThrowsAsync<DbUpdateException>(() => CompleteAsync(task.Id, task.RowVersion!));
        }
        finally
        {
            await AllowEventsAsync();
        }

        await using (var db = Fixture.CreateContext())
        {
            var stored = await db.FollowUpTasks.AsNoTracking().SingleAsync(t => t.Id == task.Id);
            Assert.Equal((FollowUpStatuses.Open, (DateTimeOffset?)null, (Guid?)null), (stored.Status, stored.ClosedAtUtc, stored.ClosedByUserId));
            Assert.False(await db.FollowUpTasks.AnyAsync(t => t.RecallOfTaskId == task.Id));
            Assert.Null((await db.Notifications.AsNoTracking().SingleAsync(n => n.SourceKey == key)).ReadAtUtc);
        }
        Assert.Equal([FollowUpEventKinds.Created], (await StoredAsync(task.Id)).Select(s => s.Kind));
        Assert.Equal(completedAudits, await AuditCountAsync(AuditEventTypes.FollowUpCompleted));
        Assert.Equal(createdAudits, await AuditCountAsync(AuditEventTypes.FollowUpCreated));

        // nothing half-stored: the same completion now succeeds, once
        var done = await CompleteAsync(task.Id, task.RowVersion!);
        Assert.Equal([FollowUpEventKinds.Created, FollowUpEventKinds.Completed, FollowUpEventKinds.RecallCreated], (await StoredAsync(task.Id)).Select(s => s.Kind));
        var again = await CompleteAsync(task.Id, task.RowVersion!);   // the same person completing it the same way: answered quietly, nothing new
        Assert.True(again.Replayed);
        Assert.Equal(done.RecallTaskId, again.RecallTaskId);
        Assert.Equal(3, (await StoredAsync(task.Id)).Count);
    }

    [Fact]
    public async Task An_edit_that_fails_after_its_first_event_was_written_stores_nothing()
    {
        var hygienist = await UserAsync(Role.Hygienist);
        var task = await TaskAsync(null, Now.AddDays(2));
        var audits = await AuditCountAsync(AuditEventTypes.FollowUpChanged);

        await RefuseEventKindAsync(FollowUpEventKinds.DueChanged);   // the third history save fails; Edited and Reassigned were already written in this transaction
        try
        {
            await Assert.ThrowsAsync<DbUpdateException>(() => EditAllAsync(task, hygienist, task.RowVersion!));
        }
        finally
        {
            await AllowEventsAsync();
        }

        await using (var db = Fixture.CreateContext())
        {
            var stored = await db.FollowUpTasks.AsNoTracking().SingleAsync(t => t.Id == task.Id);
            Assert.Equal((task.Title, (Guid?)S.Actor, task.DueAtUtc), (stored.Title, stored.AssigneeUserId, stored.DueAtUtc));
        }
        Assert.Equal([FollowUpEventKinds.Created], (await StoredAsync(task.Id)).Select(s => s.Kind));
        Assert.Equal(audits, await AuditCountAsync(AuditEventTypes.FollowUpChanged));

        await EditAllAsync(task, hygienist, task.RowVersion!);   // the version was not consumed: the same edit now succeeds
        Assert.Equal(4, (await StoredAsync(task.Id)).Count);
    }

    // ---------- concurrency ----------

    [Fact]
    public async Task A_stale_multi_field_edit_is_task_changed_and_stores_no_event()
    {
        var hygienist = await UserAsync(Role.Hygienist);
        var task = await TaskAsync(null, Now.AddDays(2));
        await using (var db = Fixture.CreateContext())
            await Service(db).UpdateAsync(S.Actor, task.Id, new UpdateFollowUpRequest("Someone else's title", null, task.DueAtUtc, S.Actor, null, task.RowVersion), default);
        var before = (await StoredAsync(task.Id)).Count;

        var e = await Assert.ThrowsAsync<FollowUpException>(() => EditAllAsync(task, hygienist, task.RowVersion!));
        Assert.Equal("task_changed", e.Code);
        Assert.Equal(before, (await StoredAsync(task.Id)).Count);
    }
}
