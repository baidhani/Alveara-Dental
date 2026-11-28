using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 (U-047, Amendment A2): the migration AddTemporaryPasswordExpiry through the real migrator, on a clone. Up adds the nullable column and gives an
/// account still awaiting its first change a 240-hour grace period from the migration time; every other account stays NULL. Down removes the column, and
/// Up again is clean (rerunnable).
/// </summary>
public class TemporaryPasswordExpiryMigrationTests : IAsyncLifetime
{
    private const string Before = "20261126155505_AddMustEnrollMfa";
    private readonly TestDatabaseFixture _fixture = new();

    public Task InitializeAsync() => _fixture.InitializeAsync();
    public Task DisposeAsync() => _fixture.DisposeAsync();

    private async Task MigrateToAsync(string? target)
    {
        await using var db = _fixture.CreateContext();
        if (target is null) await db.Database.MigrateAsync();
        else await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target);
    }

    private async Task<Guid> AccountBeforeMigrationAsync(bool mustChange)
    {
        var id = Guid.NewGuid();
        await using var db = _fixture.CreateContext();
        await db.Database.ExecuteSqlInterpolatedAsync($@"INSERT INTO [UserAccounts] ([Id], [Username], [Role], [FailedLoginAttempts], [SessionTimeoutMinutes], [CreatedAtUtc], [IsDisabled], [SecurityStamp], [MfaEnabled], [MustChangePassword])
VALUES ({id}, {"mig-" + id.ToString("N")}, 3, 0, 30, SYSDATETIMEOFFSET(), 0, NEWID(), 0, {mustChange})");
        return id;
    }

    private async Task<int> ColumnCountAsync()
    {
        await using var db = _fixture.CreateContext();
        return await db.Database.SqlQueryRaw<int>(
            "SELECT COUNT(*) AS [Value] FROM sys.columns WHERE object_id = OBJECT_ID('UserAccounts') AND name = 'TemporaryPasswordExpiresAtUtc'").SingleAsync();
    }

    [Fact]
    public async Task Up_gives_pending_accounts_a_240_hour_grace_period_and_others_null_and_Down_removes_the_column()
    {
        await MigrateToAsync(Before);
        Assert.Equal(0, await ColumnCountAsync());
        var pending = await AccountBeforeMigrationAsync(mustChange: true);
        var established = await AccountBeforeMigrationAsync(mustChange: false);

        var start = DateTimeOffset.UtcNow;
        await MigrateToAsync(null);
        var end = DateTimeOffset.UtcNow;

        Assert.Equal(1, await ColumnCountAsync());
        await using (var db = _fixture.CreateContext())
        {
            var p = await db.UserAccounts.AsNoTracking().SingleAsync(u => u.Id == pending);
            var e = await db.UserAccounts.AsNoTracking().SingleAsync(u => u.Id == established);
            Assert.NotNull(p.TemporaryPasswordExpiresAtUtc);
            Assert.InRange(p.TemporaryPasswordExpiresAtUtc!.Value, start.AddHours(240).AddSeconds(-5), end.AddHours(240).AddSeconds(5));
            Assert.Null(e.TemporaryPasswordExpiresAtUtc);
        }

        await MigrateToAsync(Before);
        Assert.Equal(0, await ColumnCountAsync());
        await MigrateToAsync(null);                                           // and back up again: rerunnable
        Assert.Equal(1, await ColumnCountAsync());
    }
}
