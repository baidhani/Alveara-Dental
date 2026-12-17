using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Architecture.Scheduling;
using Xunit;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N036 (brief rev3 section 2), migration AddAppointmentReplacement, the database on its own (rows written straight to the table, around the service) and through the real migrator on a clone:
/// - <c>replaced</c> is accepted only on a Cancelled appointment; an appointment never replaces itself; the fingerprint is set exactly with the link; an original is replaced at most once (unique index);
///   the Replaced and Replaces history events may carry a destination.
/// - Down and Up run while no replacement exists; once one exists Down is refused (51321) and nothing is lost.
/// </summary>
public class AppointmentReplacementMigrationTests : SafetyTestBase
{
    private const string Before = "20261210213811_AddStaffProfileFields";
    private const string This = "20261211041321_AddAppointmentReplacement";
    private const string Sha = "0000000000000000000000000000000000000000000000000000000000000000";

    private async Task SqlAsync(string sql, params object[] args)
    {
        await using var db = Fixture.CreateContext();
        await db.Database.ExecuteSqlRawAsync(sql, args);
    }

    private static async Task<SqlException> Refusal(Func<Task> action)
    {
        var e = await Assert.ThrowsAnyAsync<Exception>(action);
        return Assert.IsType<SqlException>(e is DbUpdateException { InnerException: not null } d ? d.InnerException : e);
    }

    private static void Constraint(SqlException e, string name) => Assert.True(e.Number == 547 && e.Message.Contains(name), $"expected {name}, got {e.Number}: {e.Message}");

    private async Task MigrateToAsync(string target)
    {
        await using var db = Fixture.CreateContext();
        await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target);
    }

    private async Task<Guid> AppointmentAsync(int hour = 9) => (await S.ScheduleAsync(S.Request(Ann, At(hour)))).Appointment.Id;

    /// <summary>Marks <paramref name="replacement"/> as replacing <paramref name="original"/>, straight in the table.</summary>
    private Task LinkAsync(Guid replacement, Guid original, bool withFingerprint = true) => withFingerprint
        ? SqlAsync("UPDATE [Appointments] SET [ReplacesAppointmentId] = {0}, [ReplaceRequestSha256] = {1} WHERE [Id] = {2}", original, Sha, replacement)
        : SqlAsync("UPDATE [Appointments] SET [ReplacesAppointmentId] = {0} WHERE [Id] = {1}", original, replacement);

    [Fact]
    public async Task The_replaced_category_is_accepted_only_on_a_cancelled_appointment()
    {
        var id = await AppointmentAsync();
        Constraint(await Refusal(() => SqlAsync("UPDATE [Appointments] SET [CancelCategory] = 'replaced' WHERE [Id] = {0}", id)), "CK_Appointments_CancelCategory");
        Constraint(await Refusal(() => SqlAsync("UPDATE [Appointments] SET [Status] = 'Cancelled', [CancelCategory] = 'Replaced' WHERE [Id] = {0}", id)), "CK_Appointments_CancelCategory");   // case-sensitive
        await SqlAsync("UPDATE [Appointments] SET [Status] = 'Cancelled', [CancelCategory] = 'replaced' WHERE [Id] = {0}", id);
    }

    [Fact]
    public async Task An_appointment_never_replaces_itself_and_the_fingerprint_comes_exactly_with_the_link()
    {
        var (a, b) = (await AppointmentAsync(9), await AppointmentAsync(11));
        Constraint(await Refusal(() => LinkAsync(a, a)), "CK_Appointments_ReplacesNotSelf");
        Constraint(await Refusal(() => LinkAsync(b, a, withFingerprint: false)), "CK_Appointments_ReplaceRequest");
        Constraint(await Refusal(() => SqlAsync("UPDATE [Appointments] SET [ReplaceRequestSha256] = {0} WHERE [Id] = {1}", Sha, b)), "CK_Appointments_ReplaceRequest");
        await LinkAsync(b, a);
    }

    [Fact]
    public async Task An_original_is_replaced_at_most_once()
    {
        var (a, b, c) = (await AppointmentAsync(9), await AppointmentAsync(11), await AppointmentAsync(13));
        await LinkAsync(b, a);
        Assert.Contains((await Refusal(() => LinkAsync(c, a))).Number, new[] { 2601, 2627 });
    }

    [Theory]
    [InlineData(AppointmentEventTypes.Replaced)]
    [InlineData(AppointmentEventTypes.Replaces)]
    public async Task The_replacement_events_may_carry_a_destination(string type) =>
        await SqlAsync(@"INSERT INTO [AppointmentEvents] ([Id], [AppointmentId], [EventType], [OccurredAtUtc], [NewStartUtc], [NewProviderProfileId], [NewProviderName], [NewOperatoryId], [NewOperatoryName])
                         VALUES (NEWID(), {0}, {1}, SYSUTCDATETIME(), SYSUTCDATETIME(), {2}, N'Dr. Patel', {3}, N'Op 2')", await AppointmentAsync(), type, S.ProviderB, S.Op2);

    [Fact]
    public async Task The_migration_rolls_back_and_forward_while_no_replacement_exists()
    {
        await AppointmentAsync();
        await MigrateToAsync(Before);
        await using (var db = Fixture.CreateContext()) await db.Database.MigrateAsync();
        await using (var db = Fixture.CreateContext()) Assert.Empty(await db.Database.GetPendingMigrationsAsync());
        var (a, b) = (await AppointmentAsync(13), await AppointmentAsync(15));
        await LinkAsync(b, a);   // the restored schema works
    }

    [Fact]
    public async Task Rolling_back_is_refused_once_a_replacement_exists_and_nothing_is_lost()
    {
        var (a, b) = (await AppointmentAsync(9), await AppointmentAsync(11));
        await LinkAsync(b, a);
        await MigrateToAsync(This);                                                                   // U-112: later migrations roll back first; this one's Down is under test
        Assert.Equal(51321, (await Refusal(() => MigrateToAsync(Before))).Number);
        await using (var db = Fixture.CreateContext())
        {
            Assert.Equal(This, (await db.Database.GetAppliedMigrationsAsync()).Last());                 // the refusal left the database on this migration
            Assert.Equal(a, await db.Database.SqlQueryRaw<Guid?>("SELECT [ReplacesAppointmentId] AS [Value] FROM [Appointments] WHERE [Id] = {0}", b).SingleAsync());   // nothing lost
        }
        await using (var db = Fixture.CreateContext()) await db.Database.MigrateAsync();             // and forward again to the newest schema
        await using (var db = Fixture.CreateContext())
        {
            Assert.Empty(await db.Database.GetPendingMigrationsAsync());
            Assert.Equal(a, (await db.Appointments.AsNoTracking().SingleAsync(x => x.Id == b)).ReplacesAppointmentId);
        }
    }
}
