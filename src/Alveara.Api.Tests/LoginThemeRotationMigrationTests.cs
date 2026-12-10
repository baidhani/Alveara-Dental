using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Architecture.LoginPresentation;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N029 (brief 3.11, AC-8): migration <c>AddLoginThemeRotation</c> through the real migrator, on its own clone. <c>Up</c> keeps an existing manual selection
/// (ThemeMode Manual, no list, no epoch: the sign-in page is unchanged); <c>Down</c> is allowed (D-5) even with a rotation configured, and a re-<c>Up</c> succeeds.
/// </summary>
public class LoginThemeRotationMigrationTests : SafetyTestBase
{
    private const string ThisMigration = "_AddLoginThemeRotation";

    private async Task<string> TargetBeforeAsync()
    {
        await using var db = Fixture.CreateContext();
        var all = db.Database.GetMigrations().ToList();
        return all[all.FindIndex(m => m.EndsWith(ThisMigration, StringComparison.Ordinal)) - 1];
    }

    private async Task MigrateDownAsync() { var target = await TargetBeforeAsync(); await using var db = Fixture.CreateContext(); await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target); }

    private async Task MigrateUpAsync() { await using var db = Fixture.CreateContext(); await db.Database.MigrateAsync(); }

    private async Task<List<T>> QueryAsync<T>(FormattableString sql) { await using var db = Fixture.CreateContext(); return await db.Database.SqlQuery<T>(sql).ToListAsync(); }

    private async Task ExecAsync(FormattableString sql) { await using var db = Fixture.CreateContext(); await db.Database.ExecuteSqlInterpolatedAsync(sql); }

    private async Task<int> SchemaPartsAsync() =>
        (await QueryAsync<int>($"SELECT COUNT(*) AS [Value] FROM sys.columns WHERE object_id = OBJECT_ID(N'[LoginPresentationSettings]') AND name IN (N'ThemeMode', N'RotationPeriod', N'RotationOrder', N'RotationWeekStartDay', N'RotationStartDate')")).Single()
        + (await QueryAsync<int>($"SELECT COUNT(*) AS [Value] FROM sys.tables WHERE name IN (N'LoginThemeRotationEntries', N'LoginThemeRotationEpochs')")).Single();

    private Task<List<string>> SelectionAsync() =>
        QueryAsync<string>($"SELECT CONCAT([BackgroundKind], N'|', [BundledKey], N'|', [DisplayMode], N'|', [ShowFooterNotice]) AS [Value] FROM [LoginPresentationSettings]");

    [Fact]
    public async Task Up_keeps_an_existing_manual_selection_and_starts_with_no_rotation()
    {
        await MigrateDownAsync();
        Assert.Equal(0, await SchemaPartsAsync());
        await ExecAsync($"UPDATE [LoginPresentationSettings] SET [BundledKey] = N'blue-doodle', [DisplayMode] = N'Stretch', [ShowFooterNotice] = 0");
        var before = await SelectionAsync();

        await MigrateUpAsync();

        Assert.Equal(7, await SchemaPartsAsync());
        Assert.Equal(before, await SelectionAsync());
        Assert.Equal(["Manual||||"], await QueryAsync<string>(
            $"SELECT CONCAT([ThemeMode], N'|', [RotationPeriod], N'|', [RotationOrder], N'|', [RotationWeekStartDay], N'|', [RotationStartDate]) AS [Value] FROM [LoginPresentationSettings]"));
        Assert.Equal(0, (await QueryAsync<int>($"SELECT COUNT(*) AS [Value] FROM [LoginThemeRotationEntries]")).Single());
        Assert.Equal(0, (await QueryAsync<int>($"SELECT COUNT(*) AS [Value] FROM [LoginThemeRotationEpochs]")).Single());
    }

    [Fact]
    public async Task Down_with_a_rotation_configured_succeeds_keeps_the_fixed_background_and_a_re_up_restores_the_schema()
    {
        await ExecAsync($@"UPDATE [LoginPresentationSettings] SET [BundledKey] = N'neon-doodle', [DisplayMode] = N'Fill', [ThemeMode] = N'Scheduled', [RotationPeriod] = N'Weekly',
[RotationOrder] = N'Random', [RotationWeekStartDay] = N'Monday', [RotationStartDate] = '2030-01-14'");
        await ExecAsync($"INSERT INTO [LoginThemeRotationEntries] ([Id], [Position], [Kind], [BundledKey], [DisplayMode]) VALUES ({Guid.NewGuid()}, 0, N'Bundled', N'teal-doodle', N'Tile'), ({Guid.NewGuid()}, 1, N'Bundled', N'blue-doodle', N'Fill')");
        await ExecAsync($"INSERT INTO [LoginThemeRotationEpochs] ([Id], [StartDate], [Seed], [PrecedingKind], [PrecedingBundledKey], [PrecedingDisplayMode]) VALUES ({Guid.NewGuid()}, '2030-01-14', {new byte[16]}, N'Bundled', N'neon-doodle', N'Fill')");

        await MigrateDownAsync();
        Assert.Equal(0, await SchemaPartsAsync());
        Assert.Equal(["Bundled|neon-doodle|Fill|1"], await SelectionAsync());

        await MigrateUpAsync();
        Assert.Equal(7, await SchemaPartsAsync());
        Assert.Equal([LoginThemeModes.Manual], await QueryAsync<string>($"SELECT [ThemeMode] AS [Value] FROM [LoginPresentationSettings]"));
    }

    [Fact]
    public async Task The_new_constraints_refuse_a_scheduled_row_without_its_fields_a_daily_week_start_a_half_preceding_and_a_duplicate_entry()
    {
        await Assert.ThrowsAnyAsync<Exception>(() => ExecAsync($"UPDATE [LoginPresentationSettings] SET [ThemeMode] = N'Scheduled'"));
        await Assert.ThrowsAnyAsync<Exception>(() => ExecAsync($"UPDATE [LoginPresentationSettings] SET [RotationPeriod] = N'Daily', [RotationWeekStartDay] = N'Monday'"));
        await Assert.ThrowsAnyAsync<Exception>(() => ExecAsync(
            $"INSERT INTO [LoginThemeRotationEpochs] ([Id], [StartDate], [Seed], [PrecedingDisplayMode]) VALUES ({Guid.NewGuid()}, '2030-01-14', {new byte[16]}, N'Fill')"));
        await Assert.ThrowsAnyAsync<Exception>(() => ExecAsync(
            $"INSERT INTO [LoginThemeRotationEntries] ([Id], [Position], [Kind], [BundledKey], [DisplayMode]) VALUES ({Guid.NewGuid()}, 0, N'Bundled', N'teal-doodle', N'Tile'), ({Guid.NewGuid()}, 1, N'Bundled', N'teal-doodle', N'Fill')"));
        Assert.Equal(0, (await QueryAsync<int>($"SELECT COUNT(*) AS [Value] FROM [LoginThemeRotationEntries]")).Single());
    }
}
