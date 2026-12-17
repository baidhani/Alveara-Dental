using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>U-125: the RepairMergeGuardDrift migration, up and down on a populated database, in its own database.</summary>
[Collection(ParallelismCollections.SerialServer)]
public class RepairMergeGuardDriftMigrationTests : IClassFixture<RealMigrationTestDatabaseFixture>
{
    private readonly TestDatabaseFixture _fixture;

    public RepairMergeGuardDriftMigrationTests(RealMigrationTestDatabaseFixture fixture) => _fixture = fixture;

    /// <summary>
    /// Down restores exactly the earlier definitions (no stand-aside on TR_Notifications_Guard, ReplaceRequestSha256 not in TR_Appointments_MergeScope) and keeps every row;
    /// Up adds both once, keeps the retired-record guard, and is repeatable (a second Up after Down gives the same text); the database ends with nothing pending.
    /// </summary>
    [Fact]
    public async Task RepairMergeGuardDrift_upgrades_and_rolls_back_a_populated_database_and_changes_only_the_two_guards()
    {
        const string This = "_RepairMergeGuardDrift";
        var all = _fixture.CreateContext().Database.GetMigrations().OrderBy(m => m).ToList();
        var at = all.FindIndex(m => m.EndsWith(This, StringComparison.Ordinal));
        Assert.True(at > 0);
        async Task MigrateToAsync(string target) { await using var db = _fixture.CreateContext(); await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target); }
        async Task<string> DefinitionAsync(string trigger) { await using var db = _fixture.CreateContext(); return (await db.Database.SqlQueryRaw<string>("SELECT OBJECT_DEFINITION(OBJECT_ID({0})) AS [Value]", trigger).ToListAsync()).Single(); }
        async Task<int> ScalarAsync(string sql, params object[] args) { await using var db = _fixture.CreateContext(); return (await db.Database.SqlQueryRaw<int>(sql, args).ToListAsync()).Single(); }

        var s = new SchedulingTestSupport(_fixture);
        await s.ArrangeAsync();
        var patient = await s.PatientAsync("Up", "Down");
        await s.ScheduleAsync(s.Request(patient, new DateTime(2030, 2, 6, 9, 0, 0)));
        var rows = await ScalarAsync("SELECT COUNT(*) AS [Value] FROM [Appointments] WHERE [PatientId] = {0}", patient);
        var upGuard = await DefinitionAsync("TR_Notifications_Guard");
        var upScope = await DefinitionAsync("TR_Appointments_MergeScope");
        Assert.Contains("/*patient-merge*/", upGuard);
        Assert.Contains("UPDATE([ReplaceRequestSha256])", upScope);
        Assert.Contains("UPDATE([ReplacesAppointmentId])", upScope);
        Assert.Contains("/*retired-record-guard*/", upScope);
        var upBilling = await DefinitionAsync("TR_BillingEntries_MergeScope");
        var upNotices = await DefinitionAsync("TR_Notifications_MergeScope");
        Assert.Contains("UPDATE([AppointmentId])", upBilling);
        foreach (var c in new[] { "RelatedAppointmentId", "RelatedRangeFromDate", "RelatedRangeToDate", "RelatedAppointmentStartUtc" }) Assert.Contains($"UPDATE([{c}])", upNotices);

        await MigrateToAsync(all[at - 1]);                                                                     // Down, populated
        var downGuard = await DefinitionAsync("TR_Notifications_Guard");
        var downScope = await DefinitionAsync("TR_Appointments_MergeScope");
        Assert.DoesNotContain("patient_merge", downGuard);
        Assert.DoesNotContain("UPDATE([ReplaceRequestSha256])", downScope);
        Assert.DoesNotContain("UPDATE([ReplacesAppointmentId])", downScope);
        Assert.Contains("/*retired-record-guard*/", downScope);                                                // the other rules stay
        Assert.Contains("UPDATE([CancelCategory])", downScope);
        Assert.DoesNotContain("UPDATE([AppointmentId])", await DefinitionAsync("TR_BillingEntries_MergeScope"));
        Assert.DoesNotContain("UPDATE([RelatedAppointmentStartUtc])", await DefinitionAsync("TR_Notifications_MergeScope"));
        Assert.Equal(rows, await ScalarAsync("SELECT COUNT(*) AS [Value] FROM [Appointments] WHERE [PatientId] = {0}", patient));

        await MigrateToAsync(all[at]);                                                                         // Up again: the same text as the first time
        Assert.Equal(upGuard, await DefinitionAsync("TR_Notifications_Guard"));
        Assert.Equal(upScope, await DefinitionAsync("TR_Appointments_MergeScope"));
        Assert.Equal(upBilling, await DefinitionAsync("TR_BillingEntries_MergeScope"));
        Assert.Equal(upNotices, await DefinitionAsync("TR_Notifications_MergeScope"));
        await using (var db = _fixture.CreateContext()) await db.Database.MigrateAsync();
        await using var verify = _fixture.CreateContext();
        Assert.Empty(await verify.Database.GetPendingMigrationsAsync());
    }
}
