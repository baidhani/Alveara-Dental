using Alveara.Api.Architecture.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N030-C02 Stage 2 (brief 19.5 item 1, test S51): the migration AddMustEnrollMfa through the real migrator, on a clone. Rolled back, the column is gone;
/// migrated up again, it is back and every existing account, an existing Deployment Administrator included, has 0 (nothing is forced on an account that existed
/// before); the Down path runs again afterwards and the schema can be migrated forward once more.
/// </summary>
public class MustEnrollMfaMigrationTests : SafetyTestBase
{
    private const string Before = "20261125184749_RecordPracticeOwnerInvariantViolations";

    private async Task MigrateToAsync(string target)
    {
        await using var db = Fixture.CreateContext();
        await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target);
    }

    private async Task MigrateUpAsync()
    {
        await using var db = Fixture.CreateContext();
        await db.Database.MigrateAsync();
    }

    private async Task<bool> ColumnExistsAsync()
    {
        await using var db = Fixture.CreateContext();
        return await db.Database.SqlQuery<int>($"SELECT COUNT(*) AS [Value] FROM sys.columns WHERE object_id = OBJECT_ID(N'[UserAccounts]') AND name = N'MustEnrollMfa'").SingleAsync() == 1;
    }

    [Fact]
    public async Task S51_the_column_is_added_with_0_for_every_existing_account_and_the_Down_path_drops_it()
    {
        await MigrateToAsync(Before);
        Assert.False(await ColumnExistsAsync());

        // An existing Deployment Administrator, written with the pre-migration column set while the schema is rolled back.
        var deploymentAdmin = Guid.NewGuid();
        await using (var db = Fixture.CreateContext())
            await db.Database.ExecuteSqlInterpolatedAsync($@"INSERT INTO [UserAccounts] ([Id], [Username], [Role], [FailedLoginAttempts], [SessionTimeoutMinutes], [CreatedAtUtc], [IsDisabled], [SecurityStamp], [MfaEnabled], [AccountKind])
VALUES ({deploymentAdmin}, {"deploy-" + deploymentAdmin.ToString("N")}, 6, 0, 30, SYSDATETIMEOFFSET(), 0, NEWID(), 0, 1)");

        await MigrateUpAsync();
        Assert.True(await ColumnExistsAsync());
        await using (var db = Fixture.CreateContext())
        {
            Assert.True(await db.UserAccounts.AnyAsync(u => u.Id == deploymentAdmin && u.AccountKind == AccountKind.DeploymentAdministrator));
            Assert.True(await db.UserAccounts.CountAsync() >= 3);                                     // the template's accounts plus this one
            Assert.Equal(0, await db.UserAccounts.CountAsync(u => u.MustEnrollMfa));                  // nothing forced on an existing account
        }

        // Down again, then forward again.
        await MigrateToAsync(Before);
        Assert.False(await ColumnExistsAsync());
        await MigrateUpAsync();
        Assert.True(await ColumnExistsAsync());
    }
}
