using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Migrations;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N033 (brief 4.7, AC-11): migration <c>AddMfaRecoveryHandoffs</c> through the real migrator, each test on its own clone. <c>Down</c> is refused with 51317 while
/// any account has <c>MfaRecoveryRequired</c> set, or any handoff is current (also without the flag: a data anomaly), leaving schema, data and history unchanged; with
/// neither, <c>Down</c> drops the table and column and a re-<c>Up</c> restores them. The refusal message holds a code only - no name, id or count.
/// </summary>
public class MfaRecoveryMigrationTests : SafetyTestBase
{
    private const string ThisMigration = "_AddMfaRecoveryHandoffs";
    private const string Refusal = "Rollback refused: accounts are in MFA recovery or a recovery handoff is current (code mfa_recovery_in_progress). Nothing was changed. Complete the recoveries, or restore the verified pre-upgrade backup to roll back.";
    private static readonly string RepoRoot = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", ".."));

    private async Task<string> TargetBeforeAsync()
    {
        await using var db = Fixture.CreateContext();
        var all = db.Database.GetMigrations().ToList();
        return all[all.FindIndex(m => m.EndsWith(ThisMigration, StringComparison.Ordinal)) - 1];
    }

    private async Task MigrateDownAsync() { var target = await TargetBeforeAsync(); await using var db = Fixture.CreateContext(); await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target); }

    private async Task MigrateUpAsync() { await using var db = Fixture.CreateContext(); await db.Database.MigrateAsync(); }

    private async Task<List<T>> QueryAsync<T>(FormattableString sql) { await using var db = Fixture.CreateContext(); return await db.Database.SqlQuery<T>(sql).ToListAsync(); }

    private async Task<bool> SchemaPresentAsync() =>
        (await QueryAsync<int>($"SELECT COUNT(*) AS [Value] FROM sys.columns WHERE object_id = OBJECT_ID(N'[UserAccounts]') AND name = N'MfaRecoveryRequired'")).Single() == 1
        && (await QueryAsync<int>($"SELECT COUNT(*) AS [Value] FROM sys.tables WHERE name = N'MfaRecoveryHandoffs'")).Single() == 1;

    private Task<List<string>> HistoryAsync() => QueryAsync<string>($"SELECT [MigrationId] AS [Value] FROM [__EFMigrationsHistory]")
        .ContinueWith(t => t.Result.OrderBy(x => x, StringComparer.Ordinal).ToList());

    private Task<List<string>> StateAsync() => QueryAsync<string>($@"SELECT CONCAT(N'u|', [Id], N'|', [MfaRecoveryRequired]) AS [Value] FROM [UserAccounts]
UNION ALL SELECT CONCAT(N'h|', [Id], N'|', [UserAccountId], N'|', [CompletedAtUtc], N'|', [VoidedAtUtc]) FROM [MfaRecoveryHandoffs]")
        .ContinueWith(t => t.Result.OrderBy(x => x, StringComparer.Ordinal).ToList());

    private async Task<Guid> AnyAccountAsync() => (await QueryAsync<Guid>($"SELECT TOP 1 [Id] AS [Value] FROM [UserAccounts] ORDER BY [Id]")).Single();

    private async Task SetFlagAsync(Guid account) { await using var db = Fixture.CreateContext(); await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE [UserAccounts] SET [MfaRecoveryRequired] = 1 WHERE [Id] = {account}"); }

    private async Task InsertCurrentHandoffAsync(Guid account)
    {
        await using var db = Fixture.CreateContext();
        await db.Database.ExecuteSqlInterpolatedAsync($@"INSERT INTO [MfaRecoveryHandoffs] ([Id], [UserAccountId], [CodeHash], [IssuedAtUtc], [ExpiresAtUtc], [IssuedByUserAccountId], [ReasonCode], [VerificationMethod], [Kind], [FailedAttempts])
VALUES ({Guid.NewGuid()}, {account}, {new string('a', 64)}, SYSDATETIMEOFFSET(), DATEADD(hour, 24, SYSDATETIMEOFFSET()), {account}, N'DeviceLostOrStolen', N'InPersonPhotoId', N'Reset', 0)");
    }

    private static SqlException? FindSql(Exception e) { for (Exception? x = e; x is not null; x = x.InnerException) if (x is SqlException s) return s; return null; }

    private async Task AssertDownRefusedAsync()
    {
        var state = await StateAsync();
        var history = await HistoryAsync();
        var e = await Assert.ThrowsAnyAsync<Exception>(MigrateDownAsync);
        var refusal = FindSql(e);
        Assert.True(refusal is not null, $"no SqlException in the chain: {e.GetType().Name}");
        Assert.Equal(51317, refusal!.Number);
        Assert.Equal(Refusal, refusal.Message);
        Assert.True(await SchemaPresentAsync());
        Assert.Equal(state, await StateAsync());
        // ALV-N028 Stage 1 (stale-test correction): a rollback first undoes every LATER migration, each in its own transaction, then this one refuses. So the history must end exactly at
        // this migration (the prefix of the history before the attempt), and the upgrade to head must restore the full history; the whole-history equality held only while this was the newest migration.
        Assert.Equal(history.Where(m => string.CompareOrdinal(m, history.Single(h => h.EndsWith(ThisMigration, StringComparison.Ordinal))) <= 0).ToList(), await HistoryAsync());
        await MigrateUpAsync();
        Assert.Equal(history, await HistoryAsync());
        Assert.True(await SchemaPresentAsync());
        Assert.Equal(state, await StateAsync());
    }

    [Fact]
    public async Task Down_is_refused_with_51317_while_an_account_is_in_recovery_and_changes_nothing()
    {
        var account = await AnyAccountAsync();
        await SetFlagAsync(account);
        await InsertCurrentHandoffAsync(account);
        await AssertDownRefusedAsync();
    }

    [Fact]
    public async Task Down_is_refused_by_a_current_handoff_alone_without_the_flag()
    {
        await InsertCurrentHandoffAsync(await AnyAccountAsync());
        await AssertDownRefusedAsync();
    }

    [Fact]
    public async Task Down_is_refused_by_the_flag_alone_without_a_handoff()
    {
        await SetFlagAsync(await AnyAccountAsync());
        await AssertDownRefusedAsync();
    }

    [Fact]
    public async Task With_no_account_in_recovery_Down_drops_the_schema_and_Up_restores_it()
    {
        Assert.True(await SchemaPresentAsync());
        await MigrateDownAsync();
        Assert.False(await SchemaPresentAsync());
        await MigrateUpAsync();
        Assert.True(await SchemaPresentAsync());
        Assert.Equal(0, (await QueryAsync<int>($"SELECT COUNT(*) AS [Value] FROM [UserAccounts] WHERE [MfaRecoveryRequired] = 1")).Single());
    }

    [Fact]
    public void The_refusal_text_is_frozen_and_51317_occurs_exactly_once_in_the_migrations()
    {
        Assert.Contains(Refusal, AddMfaRecoveryHandoffs.DownRefusal);
        var migrations = Directory.GetFiles(Path.Combine(RepoRoot, "src", "Alveara.Api", "Migrations"), "*.cs");
        Assert.Equal(1, migrations.Sum(f => File.ReadAllText(f).Split("51317").Length - 1));
    }
}
