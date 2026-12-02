using Microsoft.EntityFrameworkCore;
using Xunit;
using Alveara.Api.Architecture.BackgroundWork;
using Alveara.Api.Architecture.ExternalCases;
using Alveara.Api.Architecture.FollowUps;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Data;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 5 Part D1 (S5-12, owner ruling N27-4 / Q-5bo, owner clarifications of 2026-12-02): completing a follow-up marks its own due notices read,
/// for every recipient and due time, and nothing else. The keys come only from the task's in-app delivery rows and are matched exactly (no recipient
/// constraint: a fallback reaches every office manager though the delivery row records only the first, U-084). Cancel, a stale completion and a failed
/// completion change nothing; already-read and hidden notices keep their values; the person's and the system's completion behave alike; the update is an
/// exact IN match, chunked past <see cref="FollowUpCompletionNotices.ChunkSize"/> keys. Real SQL Server; the real reminder job delivers the fallback.
/// </summary>
public class FollowUpCompletionNoticeTests : TreatmentPlanTestBase
{
    private static readonly DateTimeOffset Now = DateTimeOffset.UtcNow;
    private static DateOnly Today => DateOnly.FromDateTime(PatientTestSupport.Clock.ToPracticeLocal(DateTimeOffset.UtcNow).Date);

    // ---------- people, tasks and reminders ----------

    private async Task<Guid> UserAsync(Role role, bool disabled = false)
    {
        var id = Guid.NewGuid();
        await using var db = Fixture.CreateContext();
        db.UserAccounts.Add(new UserAccount { Id = id, Username = $"u-{Guid.NewGuid():N}", Role = role, IsDisabled = disabled, CreatedAtUtc = DateTimeOffset.UtcNow });
        await db.SaveChangesAsync();
        return id;
    }

    private async Task<FollowUpTask> TaskAsync(Guid? assignee, DateTimeOffset due)
    {
        var t = new FollowUpTask { Id = Guid.NewGuid(), PatientId = Ann, AssigneeUserId = assignee, Title = "Secret title", DueAtUtc = due, Status = FollowUpStatuses.Open, CreatedByUserId = S.Actor, CreatedAtUtc = DateTimeOffset.UtcNow.AddDays(-30) };
        await using var db = Fixture.CreateContext();
        db.FollowUpTasks.Add(t);
        await db.SaveChangesAsync();
        return t;
    }

    /// <summary>The real reminder scan and job (in-app channel), as in production: one delivery row per task, due time and channel.</summary>
    private async Task RemindAsync()
    {
        await using (var db = Fixture.CreateContext())
            await new FollowUpReminderService(db, new TestClock(Now), PolicyTestSupport.Defaults(), [new InAppReminderChannel(db, new TestClock(Now))]).EnqueueDueAsync(default);
        await using var run = Fixture.CreateContext();
        while (await new BackgroundJobRunner(run, [new FollowUpReminderJobHandler(new TestClock(Now), PolicyTestSupport.Defaults(), [new InAppReminderChannel(run, new TestClock(Now))])]).ProcessOnceAsync([FollowUpReminderService.JobType]) > 0) { }
    }

    private async Task RedateAsync(Guid taskId, DateTimeOffset due)
    {
        await using var db = Fixture.CreateContext();
        await db.FollowUpTasks.Where(t => t.Id == taskId).ExecuteUpdateAsync(s => s.SetProperty(t => t.DueAtUtc, due));
    }

    /// <summary>Each due notice of a task, by recipient and due time, with its read and hidden times.</summary>
    private async Task<Dictionary<(Guid Recipient, string Key), (DateTimeOffset Created, DateTimeOffset? Read, DateTimeOffset? Hidden)>> NoticesAsync(Guid taskId, params DateTimeOffset[] dues)
    {
        var keys = dues.Select(d => FollowUpRules.ReminderSourceKey(taskId, d)).ToList();
        await using var db = Fixture.CreateContext();
        return await db.Notifications.AsNoTracking().Where(n => n.Kind == NotificationKinds.FollowUpDue && keys.Contains(n.SourceKey!))
            .ToDictionaryAsync(n => (n.RecipientUserId, n.SourceKey!), n => (n.CreatedAtUtc, n.ReadAtUtc, n.DeletedAtUtc));
    }

    private async Task<int> NoticeCountAsync(Guid recipient)
    {
        await using var db = Fixture.CreateContext();
        return await db.Notifications.CountAsync(n => n.RecipientUserId == recipient);
    }

    private async Task<string> VersionAsync(Guid taskId)
    {
        await using var db = Fixture.CreateContext();
        return Convert.ToBase64String((await db.FollowUpTasks.AsNoTracking().SingleAsync(t => t.Id == taskId)).RowVersion);
    }

    private Task<T> FollowUps<T>(Func<FollowUpService, Task<T>> action) => WithDb(db => action(new FollowUpService(db, new TestClock(DateTimeOffset.UtcNow), PolicyTestSupport.Defaults())));

    private async Task<string> StatusAsync(Guid taskId)
    {
        await using var db = Fixture.CreateContext();
        return (await db.FollowUpTasks.AsNoTracking().SingleAsync(t => t.Id == taskId)).Status;
    }

    /// <summary>A task given to a person who has since left (disabled after the assignment, as the database requires an enabled assignee for an open task), so its reminders fall back to the office managers.</summary>
    private async Task<FollowUpTask> TaskOfSomeoneWhoLeftAsync(DateTimeOffset due)
    {
        var gone = await UserAsync(Role.Hygienist);
        var task = await TaskAsync(gone, due);
        await using var db = Fixture.CreateContext();
        await db.Database.ExecuteSqlAsync($"UPDATE [UserAccounts] SET [IsDisabled] = 1 WHERE [Id] = {gone}");
        return task;
    }

    /// <summary>A task whose responsible person has left, so its reminders fell back to the office managers, reminded at two due times.</summary>
    private async Task<(FollowUpTask Task, Guid M1, Guid M2, DateTimeOffset Due1, DateTimeOffset Due2)> FallbackTaskRemindedTwiceAsync()
    {
        var m1 = await UserAsync(Role.OfficeManager);
        var m2 = await UserAsync(Role.OfficeManager);
        var due1 = Now.AddMinutes(-30);
        var due2 = Now.AddMinutes(-10);
        var task = await TaskOfSomeoneWhoLeftAsync(due1);
        await RemindAsync();
        await RedateAsync(task.Id, due2);
        await RemindAsync();
        return (task, m1, m2, due1, due2);
    }

    // ---------- the person's completion ----------

    [Fact]
    public async Task A_fallback_to_two_office_managers_records_only_the_first_but_completion_reads_both_managers_notices_at_every_due_time()
    {
        var (task, m1, m2, due1, due2) = await FallbackTaskRemindedTwiceAsync();
        await using (var db = Fixture.CreateContext())
        {
            var deliveries = await db.FollowUpReminderDeliveries.AsNoTracking().Where(d => d.TaskId == task.Id).ToListAsync();
            Assert.Equal(2, deliveries.Count);                                                                                    // one row per due time and channel
            Assert.All(deliveries, d => Assert.Equal((FollowUpChannels.InApp, FollowUpDeliveryOutcomes.Fallback), (d.Channel, d.Outcome)));
            Assert.Single(deliveries.Select(d => d.RecipientUserId).Distinct());                                                   // U-084: only the first recipient is recorded
        }
        var before = await NoticesAsync(task.Id, due1, due2);
        Assert.Equal(4, before.Count);                                                                                            // both managers, both due times
        Assert.All(before.Values, n => Assert.Null(n.Read));
        var late = await UserAsync(Role.OfficeManager);                                                                           // a manager who was never told

        await FollowUps(async s => (await s.CompleteAsync(S.Actor, task.Id, new CompleteFollowUpRequest(null, await VersionAsync(task.Id)), default)).Task);

        Assert.Equal(FollowUpStatuses.Completed, await StatusAsync(task.Id));
        var after = await NoticesAsync(task.Id, due1, due2);
        Assert.Equal(new[] { m1, m2 }.OrderBy(x => x), after.Keys.Select(k => k.Recipient).Distinct().OrderBy(x => x));
        Assert.All(after, n => { Assert.NotNull(n.Value.Read); Assert.True(n.Value.Read >= n.Value.Created); Assert.Null(n.Value.Hidden); });
        Assert.Equal(0, await NoticeCountAsync(late));                                                                            // nothing was made for anyone else
    }

    [Fact]
    public async Task Already_read_and_hidden_notices_keep_their_values_and_another_task_with_the_same_due_time_is_untouched()
    {
        var (task, m1, m2, due1, due2) = await FallbackTaskRemindedTwiceAsync();
        var other = await TaskOfSomeoneWhoLeftAsync(due2);                                       // the same due time, another task
        await RemindAsync();
        var k1 = FollowUpRules.ReminderSourceKey(task.Id, due1);
        var readAt = Now.AddMinutes(5);                                                                                           // after the notices were made (CK_Notifications_Times)
        var hiddenAt = Now.AddMinutes(6);
        await using (var db = Fixture.CreateContext())
        {
            await db.Notifications.Where(n => n.RecipientUserId == m1 && n.SourceKey == k1).ExecuteUpdateAsync(s => s.SetProperty(n => n.ReadAtUtc, readAt));
            await db.Notifications.Where(n => n.RecipientUserId == m1 && n.SourceKey == k1).ExecuteUpdateAsync(s => s.SetProperty(n => n.DeletedAtUtc, hiddenAt));   // read and hidden
            await db.Notifications.Where(n => n.RecipientUserId == m2 && n.SourceKey == k1).ExecuteUpdateAsync(s => s.SetProperty(n => n.ReadAtUtc, readAt));      // read only
        }
        var otherBefore = await NoticesAsync(other.Id, due2);
        Assert.Equal(2, otherBefore.Count);

        await FollowUps(async s => (await s.CompleteAsync(S.Actor, task.Id, new CompleteFollowUpRequest(null, await VersionAsync(task.Id)), default)).Task);

        var after = await NoticesAsync(task.Id, due1, due2);
        Assert.Equal((readAt, (DateTimeOffset?)hiddenAt), (after[(m1, k1)].Read!.Value, after[(m1, k1)].Hidden));                  // kept exactly
        Assert.Equal((readAt, (DateTimeOffset?)null), (after[(m2, k1)].Read!.Value, after[(m2, k1)].Hidden));
        Assert.All(after.Where(n => n.Key.Key != k1), n => Assert.NotNull(n.Value.Read));
        Assert.Equal(otherBefore, await NoticesAsync(other.Id, due2));                                                            // the other task's notices did not move
    }

    [Fact]
    public async Task Cancel_leaves_every_due_notice_unread()
    {
        var (task, _, _, due1, due2) = await FallbackTaskRemindedTwiceAsync();
        await FollowUps(async s => (await s.CancelAsync(S.Actor, task.Id, new CancelFollowUpRequest("No longer needed", await VersionAsync(task.Id)), default)).Task);
        Assert.Equal(FollowUpStatuses.Cancelled, await StatusAsync(task.Id));
        Assert.All((await NoticesAsync(task.Id, due1, due2)).Values, n => Assert.Null(n.Read));
    }

    [Fact]
    public async Task A_stale_completion_is_refused_and_rolls_back_the_task_and_every_candidate_notice()
    {
        var (task, _, _, due1, due2) = await FallbackTaskRemindedTwiceAsync();
        var stale = await VersionAsync(task.Id);
        await using (var db = Fixture.CreateContext())                                                                           // someone else changes the task meanwhile
            await db.FollowUpTasks.Where(t => t.Id == task.Id).ExecuteUpdateAsync(s => s.SetProperty(t => t.Title, "Changed meanwhile"));

        var e = await Assert.ThrowsAsync<FollowUpException>(() => FollowUps(async s => (await s.CompleteAsync(S.Actor, task.Id, new CompleteFollowUpRequest(null, stale), default)).Task));
        Assert.Equal(("task_changed", 409), (e.Code, e.StatusCode));
        Assert.Equal(FollowUpStatuses.Open, await StatusAsync(task.Id));
        Assert.All((await NoticesAsync(task.Id, due1, due2)).Values, n => Assert.Null(n.Read));                                  // the notice update ran first and was rolled back
    }

    [Fact]
    public async Task A_completion_whose_audit_cannot_be_written_leaves_the_task_open_and_every_notice_unread()
    {
        var (task, _, _, due1, due2) = await FallbackTaskRemindedTwiceAsync();
        await using (var db = Fixture.CreateContext())
            await db.Database.ExecuteSqlRawAsync($"CREATE TRIGGER TR_TestRefuseCompletionAudit ON AuditLogEntries AFTER INSERT AS IF EXISTS (SELECT 1 FROM inserted WHERE EventType = '{AuditEventTypes.FollowUpCompleted}') THROW 59993, 'audit down', 1;");
        try
        {
            await Assert.ThrowsAnyAsync<Exception>(() => FollowUps(async s => (await s.CompleteAsync(S.Actor, task.Id, new CompleteFollowUpRequest(null, await VersionAsync(task.Id)), default)).Task));
            Assert.Equal(FollowUpStatuses.Open, await StatusAsync(task.Id));
            Assert.All((await NoticesAsync(task.Id, due1, due2)).Values, n => Assert.Null(n.Read));
        }
        finally
        {
            await using var db = Fixture.CreateContext();
            await db.Database.ExecuteSqlRawAsync("DROP TRIGGER TR_TestRefuseCompletionAudit");
        }
        await FollowUps(async s => (await s.CompleteAsync(S.Actor, task.Id, new CompleteFollowUpRequest(null, await VersionAsync(task.Id)), default)).Task);   // the same completion now works
        Assert.All((await NoticesAsync(task.Id, due1, due2)).Values, n => Assert.NotNull(n.Read));
    }

    [Fact]
    public async Task More_keys_than_one_chunk_are_all_read_inside_the_same_transaction()
    {
        var manager = await UserAsync(Role.OfficeManager);
        var task = await TaskAsync(manager, Now.AddDays(-1));
        var dues = Enumerable.Range(0, FollowUpCompletionNotices.ChunkSize + 7).Select(i => Now.AddDays(-2).AddSeconds(-i)).ToArray();
        await using (var db = Fixture.CreateContext())
        {
            foreach (var due in dues)
            {
                db.FollowUpReminderDeliveries.Add(new FollowUpReminderDelivery { Id = Guid.NewGuid(), TaskId = task.Id, DueAtUtc = due, Channel = FollowUpChannels.InApp, RecipientUserId = manager, Outcome = FollowUpDeliveryOutcomes.Delivered, CreatedAtUtc = Now });
                db.Notifications.Add(new Notification { Id = Guid.NewGuid(), RecipientUserId = manager, Kind = NotificationKinds.FollowUpDue, Priority = NotificationPriorities.Normal, RelatedPatientId = Ann, SourceKey = FollowUpRules.ReminderSourceKey(task.Id, due), CreatedAtUtc = Now.AddMinutes(-1) });
            }
            await db.SaveChangesAsync();
        }
        await FollowUps(async s => (await s.CompleteAsync(S.Actor, task.Id, new CompleteFollowUpRequest(null, await VersionAsync(task.Id)), default)).Task);
        var after = await NoticesAsync(task.Id, dues);
        Assert.Equal(dues.Length, after.Count);
        Assert.All(after.Values, n => Assert.NotNull(n.Read));
    }

    [Fact]
    public async Task The_update_is_an_exact_IN_match_on_the_kind_and_the_key_with_no_textual_matching_and_no_recipient_constraint()
    {
        await using var db = Fixture.CreateContext();
        var sql = FollowUpCompletionNotices.Candidates(db, ["followup.due:a:1", "followup.due:b:2"]).ToQueryString();
        Assert.DoesNotContain("LIKE", sql, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("CHARINDEX", sql, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("SUBSTRING", sql, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("RecipientUserId] =", sql, StringComparison.Ordinal);
        Assert.Contains("[n].[Kind] = N'followup.due'", sql, StringComparison.Ordinal);
        Assert.Contains("[n].[ReadAtUtc] IS NULL", sql, StringComparison.Ordinal);
        Assert.Matches(@"\[n\]\.\[SourceKey\] IN \(|\[n\]\.\[SourceKey\] = ", sql);
        Assert.Throws<InvalidOperationException>(() => FollowUpCompletionNotices.ReadDueNoticesAsync(db, Guid.NewGuid(), Now, default).GetAwaiter().GetResult());   // never outside a transaction
    }

    // ---------- the system's completion ----------

    private Task<T> Cases<T>(Func<ExternalCaseService, Task<T>> action) => WithDb(db => action(new ExternalCaseService(db, PatientTestSupport.Clock)));

    private async Task RunCaseJobsAsync()
    {
        await using (var db = Fixture.CreateContext())
            await new ExternalCaseTaskScheduler(db, new BackgroundJobQueue(db), PatientTestSupport.Clock).EnqueueAsync(default);
        await using var run = Fixture.CreateContext();
        var clock = new TestClock(DateTimeOffset.UtcNow);
        while (await new BackgroundJobRunner(run, [new ExternalCaseTaskJobHandler(clock), new ExternalCaseTaskCloseJobHandler(clock)]).ProcessOnceAsync() > 0) { }
    }

    [Theory]
    [InlineData("Completed", FollowUpStatuses.Completed, true)]
    [InlineData("Cancelled", FollowUpStatuses.Cancelled, false)]
    public async Task The_system_closing_a_task_reads_its_due_notices_only_when_it_completes_it(string finish, string expectedStatus, bool read)
    {
        var m1 = await UserAsync(Role.OfficeManager);
        var m2 = await UserAsync(Role.OfficeManager);
        var party = await WithDb(db => new ExternalPartyService(db, PatientTestSupport.Clock).CreateAsync(S.Actor, new CreatePartyRequest(ExternalPartyKinds.ReferralProvider, $"Party {Guid.NewGuid():N}"[..30], null), default));
        var c = (await Cases(s => s.CreateReferralAsync(S.Actor, Ann, new CreateReferralRequest(party.Id, "Retreatment of tooth 19", Today, null, null), Guid.NewGuid().ToString("N"), default))).Case;
        c = (await Cases(s => s.ChangeStatusAsync(S.Actor, ExternalCaseKinds.Referral, c.Id, new ChangeStatusRequest("Sent", null, Today.AddDays(-5), c.RowVersion), default))).Case;
        await RunCaseJobsAsync();
        FollowUpTask task;
        await using (var db = Fixture.CreateContext()) task = await db.FollowUpTasks.AsNoTracking().SingleAsync(t => t.SourceReferralCaseId == c.Id);

        // the unassigned task's in-app reminder reached both managers (as the reminder job writes it: one delivery row naming the first)
        var key = FollowUpRules.ReminderSourceKey(task.Id, task.DueAtUtc);
        await using (var db = Fixture.CreateContext())
        {
            db.FollowUpReminderDeliveries.Add(new FollowUpReminderDelivery { Id = Guid.NewGuid(), TaskId = task.Id, DueAtUtc = task.DueAtUtc, Channel = FollowUpChannels.InApp, RecipientUserId = m1, Outcome = FollowUpDeliveryOutcomes.Unassigned, CreatedAtUtc = Now });
            foreach (var m in new[] { m1, m2 })
                db.Notifications.Add(new Notification { Id = Guid.NewGuid(), RecipientUserId = m, Kind = NotificationKinds.FollowUpDue, Priority = NotificationPriorities.Normal, RelatedPatientId = Ann, SourceKey = key, CreatedAtUtc = Now.AddMinutes(-1) });
            await db.SaveChangesAsync();
        }

        if (finish == "Completed")
        {
            c = (await Cases(s => s.ChangeStatusAsync(S.Actor, ExternalCaseKinds.Referral, c.Id, new ChangeStatusRequest("Received", null, Today, c.RowVersion), default))).Case;
            await Cases(s => s.ChangeStatusAsync(S.Actor, ExternalCaseKinds.Referral, c.Id, new ChangeStatusRequest("Completed", null, null, c.RowVersion), default));
        }
        else await Cases(s => s.ChangeStatusAsync(S.Actor, ExternalCaseKinds.Referral, c.Id, new ChangeStatusRequest("Cancelled", "No longer needed", null, c.RowVersion), default));
        await RunCaseJobsAsync();

        Assert.Equal(expectedStatus, await StatusAsync(task.Id));
        var notices = await NoticesAsync(task.Id, task.DueAtUtc);
        Assert.Equal(2, notices.Count);
        Assert.All(notices.Values, n => Assert.Equal(read, n.Read != null));
    }
}
