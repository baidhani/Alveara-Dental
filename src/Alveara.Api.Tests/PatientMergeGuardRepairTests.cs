using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Xunit;
using Alveara.Api.Architecture.Patients.Merge;
using Alveara.Api.Data;
using Alveara.Api.Architecture.Notifications;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// U-125 (ALV-N028 preflight, owner decision 2026-12-13; migration RepairMergeGuardDrift): a patient merge moves a notification that names the retired patient (the
/// notifications guard stands aside inside a merge again, its other rules hold outside one), and a merge-time change of Appointments.ReplaceRequestSha256 is refused.
/// </summary>
[Collection(ParallelismCollections.SerialServer)]
public class PatientMergeGuardRepairTests : TreatmentPlanTestBase
{
    private async Task SqlAsync(string sql, params object[] args) { await using var db = Fixture.CreateContext(); await db.Database.ExecuteSqlRawAsync(sql, args); }
    private async Task<int> CountAsync(string sql, params object[] args) { await using var db = Fixture.CreateContext(); return (await db.Database.SqlQueryRaw<int>(sql, args).ToListAsync()).Single(); }

    private static async Task<int> SqlErrorAsync(Func<Task> action)
    {
        var e = await Assert.ThrowsAnyAsync<Exception>(action);
        return (e as SqlException ?? e.InnerException as SqlException ?? throw new Xunit.Sdk.XunitException($"Not a SQL error: {e}")).Number;
    }

    private async Task<Guid> FollowUpNoticeAsync(Guid patient)
    {
        var id = Guid.NewGuid();
        await SqlAsync("INSERT INTO [Notifications] ([Id], [RecipientUserId], [Kind], [Priority], [SourceKey], [RelatedPatientId], [CreatedAtUtc]) VALUES ({0}, {1}, {2}, 'Important', {3}, {4}, SYSDATETIMEOFFSET())",
            id, S.DeskUser, NotificationKinds.FollowUpDue, "followup.due:u125:" + id.ToString("N"), patient);
        return id;
    }

    [Fact]
    public async Task A_merge_moves_a_notification_that_names_the_retired_patient_and_the_guard_still_holds_outside_a_merge()
    {
        var ann = await S.PatientAsync("Ann", "Merge");
        var bo = await S.PatientAsync("Bo", "Merge");
        await S.ScheduleAsync(S.Request(ann, new DateTime(2030, 2, 4, 9, 0, 0)));
        var notice = await FollowUpNoticeAsync(ann);

        var preview = await WithDb(db => new PatientMergeService(db, Clock).PreviewAsync(ann, bo, default));
        Assert.True(preview.CanMerge, string.Join("; ", preview.Blockers.Select(b => b.Message)));
        var result = await WithDb(db => new PatientMergeService(db, Clock).MergeAsync(S.Actor, new MergeRequest(ann, bo, "Registered twice", preview.SourceRowVersion, preview.SurvivorRowVersion,
            preview.Conflicts.ToDictionary(c => c.Field, _ => "Survivor"), true, true), Guid.NewGuid().ToString("N"), default));

        Assert.Contains(result.Moves, m => m.Table == "Notifications" && m.Column == "RelatedPatientId" && m.Rows == 1);
        Assert.Equal(1, await CountAsync("SELECT COUNT(*) AS [Value] FROM [Notifications] WHERE [Id] = {0} AND [RelatedPatientId] = {1}", notice, bo));
        // outside a merge the guard refuses a patient change, and a read time is still set only once
        Assert.Equal(51199, await SqlErrorAsync(() => SqlAsync("UPDATE [Notifications] SET [RelatedPatientId] = {0} WHERE [Id] = {1}", ann, notice)));
        await SqlAsync("UPDATE [Notifications] SET [ReadAtUtc] = SYSDATETIMEOFFSET() WHERE [Id] = {0}", notice);
        Assert.Equal(51199, await SqlErrorAsync(() => SqlAsync("UPDATE [Notifications] SET [ReadAtUtc] = NULL WHERE [Id] = {0}", notice)));
    }

    [Fact]
    public async Task Inside_a_merge_the_notification_and_appointment_scopes_refuse_every_column_but_the_patient_id()
    {
        var ann = await S.PatientAsync("Cy", "Scope");
        var appointment = (await S.ScheduleAsync(S.Request(ann, new DateTime(2030, 2, 5, 9, 0, 0)))).Appointment;
        var notice = await FollowUpNoticeAsync(ann);
        const string InMerge = "EXEC sp_set_session_context N'alveara.patient_merge', 1; ";
        var other = (await S.ScheduleAsync(S.Request(ann, new DateTime(2030, 2, 6, 9, 0, 0)))).Appointment;
        Assert.Equal(51234, await SqlErrorAsync(() => SqlAsync(InMerge + "UPDATE [Appointments] SET [ReplacesAppointmentId] = {0}, [ReplaceRequestSha256] = REPLICATE('b', 64) WHERE [Id] = {1}", other.Id, appointment.Id)));   // the repaired columns (the two are set together, CK_Appointments_ReplaceRequest)
        Assert.Equal(51234, await SqlErrorAsync(() => SqlAsync(InMerge + "UPDATE [Notifications] SET [Priority] = 'Normal' WHERE [Id] = {0}", notice)));                  // the stand-aside lets no other column through
        Assert.Equal(0, await CountAsync("SELECT COUNT(*) AS [Value] FROM [Appointments] WHERE [Id] = {0} AND [ReplaceRequestSha256] IS NOT NULL", appointment.Id));
    }
}
