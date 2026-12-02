using Microsoft.EntityFrameworkCore;
using Xunit;
using Alveara.Api.Architecture.FollowUps;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Recall;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 5 Part D1. F-135 (owner ruling: the reason is the opt-out reason only): a reason is stored and shown only while the patient is opted out; it
/// is normalised to null before the no-change comparison, so clearing a legacy stale reason is a real, persisted, audited change (with today's audit text:
/// the value-free changed-field format is Part D2), and the reason value never reaches the audit. F-132 (tests and documentation only): tasks the system
/// closed, completed or cancelled, are listed under Closed and All with ClosedBySystem, and never under Open.
/// </summary>
public class RecallReasonAndClosedListTests : SafetyTestBase
{
    private const string Secret = "SECRET-REASON-XYZ";

    private Task<PatientRecallView> Recall(Func<RecallAdminService, Task<PatientRecallView>> action) => WithDbAsync(db => action(new RecallAdminService(db, PatientTestSupport.Clock)));

    private async Task<T> WithDbAsync<T>(Func<Alveara.Api.Data.AlveraDbContext, Task<T>> action)
    {
        await using var db = Fixture.CreateContext();
        return await action(db);
    }

    private async Task<(bool OptedOut, string? Reason)> StoredAsync()
    {
        await using var db = Fixture.CreateContext();
        var plan = await db.PatientRecallPlans.AsNoTracking().SingleAsync(p => p.PatientId == Ann);
        return (plan.OptedOut, plan.Reason);
    }

    private async Task<List<string>> RecallAuditAsync()
    {
        await using var db = Fixture.CreateContext();
        return await db.AuditLogEntries.AsNoTracking().Where(a => a.EntityType == "PatientRecallPlan" && a.TargetUserAccountId == Ann).OrderBy(a => a.TimestampUtc).Select(a => a.EventType + " | " + a.Details).ToListAsync();
    }

    // ---------- F-135 ----------

    [Fact]
    public async Task A_reason_is_kept_while_opted_out_and_dropped_when_the_opt_out_is_removed_even_if_an_older_client_still_sends_it()
    {
        var plan = await Recall(s => s.SetPatientAsync(S.Actor, Ann, new SetPatientRecallRequest(200, true, Secret, null), default));
        Assert.Equal(Secret, plan.Reason);
        Assert.Equal((true, (string?)Secret), await StoredAsync());

        plan = await Recall(s => s.SetPatientAsync(S.Actor, Ann, new SetPatientRecallRequest(200, false, Secret, plan.RowVersion), default));   // an older client still sends it
        Assert.Null(plan.Reason);
        Assert.Equal((false, (string?)null), await StoredAsync());

        plan = await Recall(s => s.SetPatientAsync(S.Actor, Ann, new SetPatientRecallRequest(200, true, null, plan.RowVersion), default));        // re-opting out starts with no reason
        Assert.Null(plan.Reason);
        Assert.All(await RecallAuditAsync(), a => Assert.DoesNotContain(Secret, a, StringComparison.Ordinal));                                       // the value never reaches the audit
    }

    [Fact]
    public async Task A_legacy_stale_reason_is_never_shown_and_clearing_it_is_a_persisted_audited_change()
    {
        await Recall(s => s.SetPatientAsync(S.Actor, Ann, new SetPatientRecallRequest(200, false, null, null), default));
        await using (var db = Fixture.CreateContext())                                                                                               // a row written before F-135
            await db.PatientRecallPlans.Where(p => p.PatientId == Ann).ExecuteUpdateAsync(s => s.SetProperty(p => p.Reason, "Test: opt out"));
        var before = (await RecallAuditAsync()).Count;

        var plan = await Recall(s => s.GetPatientAsync(Ann, default));
        Assert.Null(plan.Reason);                                                                                                                      // never shown

        plan = await Recall(s => s.SetPatientAsync(S.Actor, Ann, new SetPatientRecallRequest(200, false, null, plan.RowVersion), default));         // the same visible values
        Assert.Equal((false, (string?)null), await StoredAsync());                                                                                   // the stale reason is cleared
        var audit = await RecallAuditAsync();
        Assert.Equal(before + 1, audit.Count);                                                                                                         // a real change, audited (today's text)
        Assert.StartsWith(AuditEventTypes.RecallPlanChanged, audit[^1], StringComparison.Ordinal);
        Assert.DoesNotContain("Test: opt out", audit[^1], StringComparison.Ordinal);
        Assert.Equal(AuditEventTypes.RecallPlanChanged + " | Recall plan changed. Fields: opt-out reason.", audit[^1]);   // ALV-N027 D2: the cleared field is named, never its value

        await Recall(s => s.SetPatientAsync(S.Actor, Ann, new SetPatientRecallRequest(200, false, "anything", plan.RowVersion), default));          // now a quiet replay
        Assert.Equal(before + 1, (await RecallAuditAsync()).Count);
    }

    // ---------- F-132 ----------

    [Fact]
    public async Task Tasks_the_system_closed_are_listed_under_Closed_and_All_and_never_under_Open()
    {
        var now = DateTimeOffset.UtcNow;
        Guid done, dropped, open;
        await using (var db = Fixture.CreateContext())
        {
            var a = SystemTaskWriter.Create(db, FollowUpKinds.Recall, FollowUpRules.RecallSourceKey(Ann, new DateOnly(2031, 1, 1)), Ann, "Patient recall: schedule the next visit", now.AddDays(-1), FollowUpPriorities.Normal, null, now, "test");
            var b = SystemTaskWriter.Create(db, FollowUpKinds.Recall, FollowUpRules.RecallSourceKey(Ann, new DateOnly(2031, 1, 2)), Ann, "Patient recall: second", now.AddDays(-1), FollowUpPriorities.Normal, null, now, "test");
            var c = SystemTaskWriter.Create(db, FollowUpKinds.Recall, FollowUpRules.RecallSourceKey(Ann, new DateOnly(2031, 1, 3)), Ann, "Patient recall: third", now.AddDays(-1), FollowUpPriorities.Normal, null, now, "test");
            await db.SaveChangesAsync();
            Assert.True(SystemTaskWriter.Close(db, a, completed: true, "Booked.", now));
            Assert.True(SystemTaskWriter.Close(db, b, completed: false, "No longer applies.", now));
            await db.SaveChangesAsync();
            (done, dropped, open) = (a.Id, b.Id, c.Id);
        }

        async Task<IReadOnlyList<FollowUpView>> List(string status)
        {
            await using var db = Fixture.CreateContext();
            return (await new FollowUpService(db, new TestClock(now), PolicyTestSupport.Defaults()).ForPatientAsync(Ann, status, default)).Items;
        }

        var closed = await List("closed");
        Assert.Equal(new[] { done, dropped }.OrderBy(x => x), closed.Select(t => t.Id).OrderBy(x => x));
        Assert.All(closed, t => Assert.True(t.ClosedBySystem));
        Assert.Equal(new[] { FollowUpStatuses.Cancelled, FollowUpStatuses.Completed }, closed.Select(t => t.Status).OrderBy(s => s, StringComparer.Ordinal));
        Assert.Equal(new[] { done, dropped, open }.OrderBy(x => x), (await List("all")).Select(t => t.Id).OrderBy(x => x));
        Assert.Equal(new[] { open }, (await List("open")).Select(t => t.Id));
    }
}
