using System.Text;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Migrations;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 8 step 1 (PD-37; implementation plan revision 3 section 1a; reviews R01-R03): migration <c>PracticeDateFormat</c> on this test's own clone,
/// through the real migrator. The existing practice row is backfilled to MDY; Up -> Down -> Up holds and installs the same constraint; on the installation's
/// case-insensitive default collation, direct SQL can store exactly MDY, YMD and DMY and nothing else (lower or mixed case, leading or trailing blanks, a tab,
/// a non-breaking space, other codes - each refused with 547 and the row unchanged). Two exact text pins (step 1 diagnostic review R02, option (a)): the
/// migration's frozen CHECK equals the live model's expression character for character, and the installed definition equals SQL Server's stored form exactly as
/// captured in the step 1 diagnostic run. The two texts are NOT claimed equal to each other: SQL Server stores IN (...) as an OR chain in its own order, so their
/// equivalence is proved by behaviour - the direct-SQL refusals and acceptances above.
/// </summary>
public class PracticeDateFormatMigrationTests : SafetyTestBase
{
    private const string ThisMigration = "_PracticeDateFormat";

    private async Task SqlAsync(string sql, params object[] args) { await using var db = Fixture.CreateContext(); await db.Database.ExecuteSqlRawAsync(sql, args); }

    private async Task<List<T>> QueryAsync<T>(string sql, params object[] args)
    {
        await using var db = Fixture.CreateContext();
        return await db.Database.SqlQueryRaw<T>(sql, args).ToListAsync();
    }

    private async Task MigrateDownAsync()
    {
        await using var db = Fixture.CreateContext();
        var all = db.Database.GetMigrations().ToList();
        var target = all[all.FindIndex(m => m.EndsWith(ThisMigration, StringComparison.Ordinal)) - 1];
        await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target);
    }

    private async Task MigrateUpAsync() { await using var db = Fixture.CreateContext(); await db.Database.MigrateAsync(); }

    /// <summary>SQL Server's stored form of the CHECK, captured verbatim from sys.check_constraints in the step 1 diagnostic run (S1-1-diagnostic, 2026-12-04).
    /// SQL Server rewrites IN (...) as an OR chain in reverse order and adds its own parentheses; any change to what it stores fails this pin.</summary>
    private const string InstalledDefinition =
        "((([DateFormat]) collate Latin1_General_BIN2=N'DMY' OR ([DateFormat]) collate Latin1_General_BIN2=N'YMD' OR ([DateFormat]) collate Latin1_General_BIN2=N'MDY') AND datalength([DateFormat])=(6))";

    private const string HasColumn = "SELECT COUNT(*) AS [Value] FROM sys.columns WHERE [object_id] = OBJECT_ID(N'[PracticeSettings]') AND [name] = N'DateFormat'";
    private const string Definition = "SELECT [definition] AS [Value] FROM sys.check_constraints WHERE [name] = N'CK_PracticeSettings_DateFormat'";

    private Task EnsurePracticeRowAsync() => SqlAsync(
        "IF NOT EXISTS (SELECT 1 FROM [PracticeSettings]) INSERT INTO [PracticeSettings] ([Id], [Name], [UpdatedAtUtc]) VALUES ({0}, N'Alveara Dental', SYSDATETIMEOFFSET())",
        PracticeSettings.SingletonId);

    private async Task<byte[]> StoredBytesAsync() =>
        (await QueryAsync<byte[]>("SELECT CONVERT(varbinary(16), [DateFormat]) AS [Value] FROM [PracticeSettings]")).Single();

    [Fact]
    public async Task The_existing_practice_row_is_backfilled_to_MDY_and_Up_Down_Up_installs_the_same_constraint()
    {
        await MigrateDownAsync();
        Assert.Equal(0, (await QueryAsync<int>(HasColumn)).Single());
        Assert.Empty(await QueryAsync<string>(Definition));
        await EnsurePracticeRowAsync();                                                          // a practice row from before the migration

        await MigrateUpAsync();
        Assert.Equal(["MDY"], await QueryAsync<string>("SELECT [DateFormat] AS [Value] FROM [PracticeSettings]"));
        var first = Assert.Single(await QueryAsync<string>(Definition));

        await MigrateDownAsync();
        Assert.Equal(0, (await QueryAsync<int>(HasColumn)).Single());
        Assert.Empty(await QueryAsync<string>(Definition));
        await MigrateUpAsync();
        Assert.Equal(first, Assert.Single(await QueryAsync<string>(Definition)));
        Assert.Equal(["MDY"], await QueryAsync<string>("SELECT [DateFormat] AS [Value] FROM [PracticeSettings]"));
    }

    [Fact]
    public async Task On_the_case_insensitive_default_collation_direct_SQL_stores_exactly_the_three_codes_and_the_three_check_texts_agree()
    {
        await EnsurePracticeRowAsync();
        var databaseCollation = (await QueryAsync<string>("SELECT CONVERT(nvarchar(128), DATABASEPROPERTYEX(DB_NAME(), 'Collation')) AS [Value]")).Single();
        var columnCollation = (await QueryAsync<string>("SELECT [collation_name] AS [Value] FROM sys.columns WHERE [object_id] = OBJECT_ID(N'[PracticeSettings]') AND [name] = N'DateFormat'")).Single();
        Assert.Contains("_CI_", databaseCollation);                                              // the case where a plain IN would let lower case through
        Assert.Equal(databaseCollation, columnCollation);                                        // the column has no collation of its own

        string[] refused = ["mdy", "Mdy", "dmY", "MDY ", "MDY  ", " MDY", "MDYX", "MD", "", "ISO", "MDY\t", "MDY "];
        foreach (var value in refused)
        {
            var e = await Assert.ThrowsAsync<SqlException>(() => SqlAsync("UPDATE [PracticeSettings] SET [DateFormat] = {0}", value));
            Assert.True(e.Number == 547, $"'{value}' gave error {e.Number}: {e.Message}");      // 547: the CHECK refused it
            Assert.Equal(Encoding.Unicode.GetBytes("MDY"), await StoredBytesAsync());           // the row is unchanged
        }

        foreach (var value in new[] { "YMD", "DMY", "MDY" })
        {
            await SqlAsync("UPDATE [PracticeSettings] SET [DateFormat] = {0}", value);
            Assert.Equal(Encoding.Unicode.GetBytes(value), await StoredBytesAsync());           // stored byte-exactly
        }

        // the text pins (diagnostic review R02, option (a)): no normalising, no claim that the stored form equals the frozen form
        await using var db = Fixture.CreateContext();
        var model = db.GetService<IDesignTimeModel>().Model.FindEntityType(typeof(PracticeSettings))!
            .GetCheckConstraints().Single(c => c.Name == PracticeDateFormat.CheckName).Sql;
        Assert.Equal(PracticeDateFormat.CheckSql, model);                                              // the live model = the migration's frozen text
        Assert.Equal(InstalledDefinition, Assert.Single(await QueryAsync<string>(Definition)));       // SQL Server's stored form, exactly as captured
        Assert.Equal(PracticeDateFormats.CheckName, PracticeDateFormat.CheckName);
    }
}
