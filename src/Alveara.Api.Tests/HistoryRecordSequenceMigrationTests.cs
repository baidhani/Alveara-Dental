using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>U-123: the AddHistoryRecordSequence migration on a populated database, in its own database (the data it writes is append-only and stays).</summary>
[Collection(ParallelismCollections.SerialServer)]
public class HistoryRecordSequenceMigrationTests : IClassFixture<RealMigrationTestDatabaseFixture>
{
    private readonly TestDatabaseFixture _fixture;

    public HistoryRecordSequenceMigrationTests(RealMigrationTestDatabaseFixture fixture) => _fixture = fixture;

    /// <summary>
    /// U-123 (ALV-N028 preflight, owner approval 2026-12-13): <c>AddHistoryRecordSequence</c> on a populated database. Down keeps every history row and its time and
    /// drops the numbers, triggers and sequence; rows written while rolled back (legacy rows) come back up with NULL - their order is not invented - and a tie
    /// with them is marked unknown; new rows get distinct numbers from the database; a NULL insert and any update of the column are refused; Up is repeatable.
    /// </summary>
    [Fact]
    public async Task AddHistoryRecordSequence_upgrades_and_rolls_back_a_populated_database_without_inventing_the_order_of_existing_history()
    {
        const string This = "_AddHistoryRecordSequence";
        var all = _fixture.CreateContext().Database.GetMigrations().OrderBy(m => m).ToList();
        var at = all.FindIndex(m => m.EndsWith(This, StringComparison.Ordinal));
        Assert.True(at > 0);
        async Task MigrateToAsync(string target) { await using var db = _fixture.CreateContext(); await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target); }
        async Task<int> ScalarAsync(string sql, params object[] args) { await using var db = _fixture.CreateContext(); return (await db.Database.SqlQueryRaw<int>(sql, args).ToListAsync()).Single(); }
        async Task ExecAsync(string sql, params object[] args) { await using var db = _fixture.CreateContext(); await db.Database.ExecuteSqlRawAsync(sql, args); }
        const string Columns = "SELECT COUNT(*) AS [Value] FROM sys.columns WHERE name = 'RecordedSequence' AND object_id IN (OBJECT_ID('DocumentStatusChanges'), OBJECT_ID('ExternalCaseEvents'), OBJECT_ID('FollowUpTaskEvents'))";
        const string Triggers = "SELECT COUNT(*) AS [Value] FROM sys.triggers WHERE name IN ('TR_DocumentStatusChanges_RecordedSequence', 'TR_ExternalCaseEvents_RecordedSequence', 'TR_FollowUpTaskEvents_RecordedSequence')";
        const string Sequence = "SELECT COUNT(*) AS [Value] FROM sys.sequences WHERE name = 'HistoryRecordSequence'";
        const string Immutable = "SELECT COUNT(*) AS [Value] FROM sys.triggers WHERE name IN ('TR_DocumentStatusChanges_Immutable', 'TR_ExternalCaseEvents_Immutable', 'TR_FollowUpTaskEvents_Immutable')";

        // a task with history at the current schema
        var s = new SchedulingTestSupport(_fixture);
        await s.ArrangeAsync();
        var patient = await s.PatientAsync();
        var clock = new TestClock(new DateTimeOffset(2026, 1, 15, 14, 0, 0, TimeSpan.Zero));
        Guid task;
        await using (var db = _fixture.CreateContext())
            task = (await new Architecture.FollowUps.FollowUpService(db, clock, PolicyTestSupport.Defaults())
                .CreateAsync(s.DeskUser, patient, new Architecture.FollowUps.CreateFollowUpRequest("Call back", null, clock.UtcNow.AddDays(2), s.DeskUser, null), Guid.NewGuid().ToString("N"), default)).Task.Id;
        var before = await ScalarAsync("SELECT COUNT(*) AS [Value] FROM FollowUpTaskEvents WHERE TaskId = {0}", task);
        Assert.Equal(before, await ScalarAsync("SELECT COUNT(*) AS [Value] FROM FollowUpTaskEvents WHERE TaskId = {0} AND RecordedSequence IS NOT NULL", task));

        await MigrateToAsync(all[at - 1]);                                                                                 // Down, populated
        Assert.Equal((0, 0, 0, 3), (await ScalarAsync(Columns), await ScalarAsync(Triggers), await ScalarAsync(Sequence), await ScalarAsync(Immutable)));
        Assert.Equal(before, await ScalarAsync("SELECT COUNT(*) AS [Value] FROM FollowUpTaskEvents WHERE TaskId = {0}", task));   // rows and times kept
        var tie = new DateTimeOffset(2026, 1, 15, 15, 0, 0, TimeSpan.Zero);
        foreach (var d in new[] { "legacy-a", "legacy-b" })                                                               // legacy rows: no order recorded
            await ExecAsync("INSERT INTO FollowUpTaskEvents (Id, TaskId, Kind, ActorUserId, OccurredAtUtc, Detail) VALUES ({0}, {1}, 'Edited', {2}, {3}, {4})", Guid.NewGuid(), task, s.DeskUser, tie, d);

        await MigrateToAsync(all[at]);                                                                                     // Up, populated
        Assert.Equal((3, 3, 1, 3), (await ScalarAsync(Columns), await ScalarAsync(Triggers), await ScalarAsync(Sequence), await ScalarAsync(Immutable)));
        Assert.Equal(before + 2, await ScalarAsync("SELECT COUNT(*) AS [Value] FROM FollowUpTaskEvents WHERE TaskId = {0} AND RecordedSequence IS NULL", task));   // nothing invented
        Assert.Equal(2, await ScalarAsync("SELECT COUNT(*) AS [Value] FROM FollowUpTaskEvents WHERE TaskId = {0} AND OccurredAtUtc = {1}", task, tie));       // times kept
        await ExecAsync("INSERT INTO FollowUpTaskEvents (Id, TaskId, Kind, ActorUserId, OccurredAtUtc, Detail) VALUES ({0}, {1}, 'Edited', {2}, {3}, 'new-1')", Guid.NewGuid(), task, s.DeskUser, tie);
        await ExecAsync("INSERT INTO FollowUpTaskEvents (Id, TaskId, Kind, ActorUserId, OccurredAtUtc, Detail) VALUES ({0}, {1}, 'Edited', {2}, {3}, 'new-2')", Guid.NewGuid(), task, s.DeskUser, tie.AddMinutes(1));
        await ExecAsync("INSERT INTO FollowUpTaskEvents (Id, TaskId, Kind, ActorUserId, OccurredAtUtc, Detail) VALUES ({0}, {1}, 'Edited', {2}, {3}, 'new-3')", Guid.NewGuid(), task, s.DeskUser, tie.AddMinutes(1));
        Assert.Equal(3, await ScalarAsync("SELECT COUNT(DISTINCT RecordedSequence) AS [Value] FROM FollowUpTaskEvents WHERE TaskId = {0} AND Detail LIKE 'new-%'", task));
        await Assert.ThrowsAnyAsync<Exception>(() => ExecAsync("INSERT INTO FollowUpTaskEvents (Id, TaskId, Kind, ActorUserId, OccurredAtUtc, Detail, RecordedSequence) VALUES ({0}, {1}, 'Edited', {2}, {3}, 'null', NULL)", Guid.NewGuid(), task, s.DeskUser, tie));
        await Assert.ThrowsAnyAsync<Exception>(() => ExecAsync("UPDATE FollowUpTaskEvents SET RecordedSequence = 1 WHERE TaskId = {0} AND RecordedSequence IS NULL", task));

        await using (var db = _fixture.CreateContext())
        {
            var events = (await new Architecture.FollowUps.FollowUpService(db, clock, PolicyTestSupport.Defaults()).GetAsync(task, default)).Events;
            Assert.All(events.Where(e => e.OccurredAtUtc == tie), e => Assert.True(e.SameInstantOrderUnknown));            // legacy-a, legacy-b, new-1: order not known
            Assert.Equal(["new-2", "new-3"], events.Where(e => e.OccurredAtUtc == tie.AddMinutes(1)).Select(e => e.Detail));   // new rows: recorded order
            Assert.All(events.Where(e => e.OccurredAtUtc == tie.AddMinutes(1)), e => Assert.False(e.SameInstantOrderUnknown));
        }

        await MigrateToAsync(all[at - 1]);                                                                                 // Down again, then Up to latest
        await using (var db = _fixture.CreateContext()) await db.Database.MigrateAsync();
        await using var verify = _fixture.CreateContext();
        Assert.Empty(await verify.Database.GetPendingMigrationsAsync());
        Assert.Equal(before + 5, await ScalarAsync("SELECT COUNT(*) AS [Value] FROM FollowUpTaskEvents WHERE TaskId = {0} AND RecordedSequence IS NULL", task));   // numbers lost by Down are not re-invented
    }
}
