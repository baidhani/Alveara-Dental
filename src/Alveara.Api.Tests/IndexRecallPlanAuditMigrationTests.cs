using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Migrations;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 5 Part D2, migration <c>IndexRecallPlanAudit</c> (Addendum 04 revision 4, review R04), through the real migrator on a clone. Up: a DATALENGTH
/// preflight (51312) refuses before any change; each audit type column's own collation is read from sys.columns and kept (51313 if it cannot be read);
/// both columns become nvarchar(100) with their nullability; the reviewed index is created. Down: the index goes and both columns are nvarchar(max) again
/// with the same collation. Stored values are byte-identical throughout, a 100-code-unit value survives, a 101-unit value refuses the upgrade with no
/// schema change, the two columns keep different collations independently, Up -> Down -> Up returns the first Up, and the migration names no collation.
/// </summary>
public class IndexRecallPlanAuditMigrationTests : SafetyTestBase
{
    private const string ThisMigration = "_IndexRecallPlanAudit";
    private const string IndexName = "IX_AuditLogEntries_EntityType_Target_EventType_Time";
    private const string Alternate = "Latin1_General_100_CI_AS_SC";

    private static string SourceDirectory([CallerFilePath] string path = "") => Path.GetDirectoryName(path)!;

    private async Task SqlAsync(string sql) { await using var db = Fixture.CreateContext(); await db.Database.ExecuteSqlRawAsync(sql); }

    private async Task<List<string>> RowsAsync(string sql)
    {
        await using var db = Fixture.CreateContext();
        return await db.Database.SqlQueryRaw<string>(sql).ToListAsync();
    }

    private async Task<string> MigrationBeforeThisAsync()
    {
        await using var db = Fixture.CreateContext();
        var all = db.Database.GetMigrations().ToList();
        return all[all.FindIndex(m => m.EndsWith(ThisMigration, StringComparison.Ordinal)) - 1];
    }

    private async Task MigrateToAsync(string target) { await using var db = Fixture.CreateContext(); await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target); }
    private async Task MigrateUpAsync() { await using var db = Fixture.CreateContext(); await db.Database.MigrateAsync(); }

    /// <summary>Type, length (bytes, -1 = max), nullability and collation of both columns.</summary>
    private Task<List<string>> ColumnsAsync() => RowsAsync(
        "SELECT c.[name] COLLATE DATABASE_DEFAULT + N'|' + t.[name] COLLATE DATABASE_DEFAULT + N'|' + CAST(c.[max_length] AS nvarchar(10)) + N'|' + CAST(c.[is_nullable] AS nvarchar(1)) + N'|' + ISNULL(c.[collation_name] COLLATE DATABASE_DEFAULT, N'-') AS [Value] " +
        "FROM sys.columns c JOIN sys.types t ON t.[user_type_id] = c.[user_type_id] WHERE c.[object_id] = OBJECT_ID(N'[AuditLogEntries]') AND c.[name] IN (N'EntityType', N'EventType') ORDER BY c.[name]");

    private Task<List<string>> IndexAsync() => RowsAsync(
        "SELECT CAST(i.[is_unique] AS nvarchar(1)) + N'|' + i.[type_desc] COLLATE DATABASE_DEFAULT + N'|' + CAST(ic.[key_ordinal] AS nvarchar(3)) + N'|' + CAST(ic.[is_included_column] AS nvarchar(1)) + N'|' + CAST(ic.[is_descending_key] AS nvarchar(1)) + N'|' + c.[name] COLLATE DATABASE_DEFAULT AS [Value] " +
        $"FROM sys.indexes i JOIN sys.index_columns ic ON ic.[object_id] = i.[object_id] AND ic.[index_id] = i.[index_id] JOIN sys.columns c ON c.[object_id] = ic.[object_id] AND c.[column_id] = ic.[column_id] " +
        $"WHERE i.[object_id] = OBJECT_ID(N'[AuditLogEntries]') AND i.[name] = N'{IndexName}' ORDER BY ic.[is_included_column], ic.[key_ordinal], c.[name]");

    /// <summary>
    /// ALV-N028 Stage 1 (stale-test correction): every upgrade from below this migration also re-runs the later CodeProviderSpecialties, whose count report appends exactly one
    /// audit row per run while provider rows exist (CodeProviderSpecialties.CountReport, proven in CodeProviderSpecialtiesMigrationTests). So: every earlier row must be unchanged,
    /// byte for byte, and the only other rows are exactly <paramref name="upgrades"/> such reports (one per upgrade run), each with its fixed shape.
    /// </summary>
    private async Task AssertKeptPlusCountReportsAsync(List<string> kept, int upgrades)
    {
        var now = await ContentsAsync();
        Assert.Equal(kept, now.Where(kept.Contains).ToList());
        Assert.Equal(kept.Count, now.Count(kept.Contains));
        var added = now.Where(r => !kept.Contains(r)).ToList();
        var providers = (await RowsAsync("SELECT CONVERT(nvarchar(10), COUNT(*)) AS [Value] FROM [ProviderProfiles]")).Single();
        Assert.Equal(providers == "0" ? 0 : upgrades, added.Count);
        foreach (var row in added)
        {
            var id = row.Split('|')[0];
            Assert.Equal("ProviderSpecialtiesCoded|ProviderProfile|00000000-0000-0000-0000-000000000000|-|-", (await RowsAsync(
                "SELECT [EventType] + N'|' + [EntityType] + N'|' + CONVERT(nvarchar(36), [TargetUserAccountId]) + N'|' + ISNULL(CONVERT(nvarchar(36), [PerformedByUserAccountId]), N'-') + N'|' + ISNULL([Reason], N'-') AS [Value] " +
                $"FROM [AuditLogEntries] WHERE [Id] = '{id}'")).Single());
            Assert.Matches(@"\|Upgrade \(ALV-N027 slice 6\): provider specialties coded with catalogue version 1\. GEN=\d+, HYG=\d+, .*\. Providers needing review: \d+\. Actor: system \(upgrade\)\.\|-$", row);
        }
    }

    /// <summary>Every audit row, every column, the two type columns as their stored bytes.</summary>
    private Task<List<string>> ContentsAsync() => RowsAsync(
        "SELECT CONVERT(nvarchar(36), [Id]) + N'|' + ISNULL(CONVERT(nvarchar(max), CAST([EntityType] AS varbinary(max)), 1), N'NULL') + N'|' + CONVERT(nvarchar(max), CAST([EventType] AS varbinary(max)), 1) + N'|' + " +
        "CONVERT(nvarchar(36), [TargetUserAccountId]) + N'|' + ISNULL(CONVERT(nvarchar(36), [PerformedByUserAccountId]), N'-') + N'|' + CONVERT(nvarchar(40), [TimestampUtc], 127) + N'|' + [Details] + N'|' + ISNULL([Reason], N'-') AS [Value] " +
        "FROM [AuditLogEntries] ORDER BY [Id]");

    /// <summary>An audit row written straight to the table (the schema before this migration).</summary>
    private Task SeedAsync(string? entityType, string eventType) =>
        SqlAsync($"INSERT INTO [AuditLogEntries] ([Id], [EventType], [TargetUserAccountId], [PerformedByUserAccountId], [Details], [TimestampUtc], [EntityType]) " +
                 $"VALUES (NEWID(), N'{eventType.Replace("'", "''")}', NEWID(), NULL, N'seed', SYSDATETIMEOFFSET(), {(entityType is null ? "NULL" : $"N'{entityType.Replace("'", "''")}'")})");

    [Fact]
    public async Task Up_constrains_both_columns_keeping_nullability_collation_and_every_byte_and_creates_the_index_and_Down_restores_them_and_Up_again_returns_the_first_Up()
    {
        await MigrateToAsync(await MigrationBeforeThisAsync());
        await SeedAsync(null, "SeedEvent");
        await SeedAsync("Café ñ 你好 ", "Trailing space ");
        var before = await ColumnsAsync();
        var contents = await ContentsAsync();
        Assert.All(before, c => Assert.Contains("|nvarchar|-1|", c));
        Assert.Empty(await IndexAsync());

        await MigrateUpAsync();
        var up = await ColumnsAsync();
        Assert.Equal(before.Select(c => c.Replace("|-1|", "|200|")), up);                                        // same type, 100 code units, same nullability and collation
        await AssertKeptPlusCountReportsAsync(contents, 1);                                                          // every stored byte unchanged
        Assert.Equal(new[]
        {
            "0|NONCLUSTERED|1|0|0|EntityType", "0|NONCLUSTERED|2|0|0|TargetUserAccountId", "0|NONCLUSTERED|3|0|0|EventType", "0|NONCLUSTERED|4|0|1|TimestampUtc",
            "0|NONCLUSTERED|0|1|0|PerformedByUserAccountId",
        }, await IndexAsync());

        await MigrateToAsync(await MigrationBeforeThisAsync());
        Assert.Equal(before, await ColumnsAsync());                                                                  // back to max, same collation
        Assert.Empty(await IndexAsync());
        await AssertKeptPlusCountReportsAsync(contents, 1);

        await MigrateUpAsync();
        Assert.Equal(up, await ColumnsAsync());
        await AssertKeptPlusCountReportsAsync(contents, 2);
        Assert.Equal(5, (await IndexAsync()).Count);
    }

    [Fact]
    public async Task A_value_of_exactly_100_code_units_survives_and_one_of_101_refuses_the_upgrade_with_51312_and_no_schema_change()
    {
        await MigrateToAsync(await MigrationBeforeThisAsync());
        var hundred = new string('x', 99) + "é";                                                                     // 100 UTF-16 code units (200 bytes)
        await SeedAsync(hundred, hundred);
        var contents = await ContentsAsync();
        await MigrateUpAsync();
        await AssertKeptPlusCountReportsAsync(contents, 1);

        await MigrateToAsync(await MigrationBeforeThisAsync());
        await SeedAsync(new string('y', 101), "Fine");
        var before = await ColumnsAsync();
        var e = await Assert.ThrowsAnyAsync<Exception>(MigrateUpAsync);
        var sql = Assert.IsType<Microsoft.Data.SqlClient.SqlException>(e is Microsoft.Data.SqlClient.SqlException ? e : e.InnerException);
        Assert.Equal(51312, sql.Number);
        Assert.StartsWith("Upgrade refused: an audit entry has an EntityType or EventType longer than 100 characters.", sql.Message);
        Assert.Equal(before, await ColumnsAsync());                                                                  // still nvarchar(max): nothing was altered
        Assert.Empty(await IndexAsync());
        await SqlAsync("DELETE FROM [AuditLogEntries] WHERE DATALENGTH([EntityType]) > 200");                         // test-only clean-up, then the upgrade goes through
        await MigrateUpAsync();
        Assert.Equal(5, (await IndexAsync()).Count);
    }

    [Fact]
    public async Task Two_columns_with_different_collations_each_keep_their_own_through_Up_and_Down()
    {
        await MigrateToAsync(await MigrationBeforeThisAsync());
        await SqlAsync($"ALTER TABLE [AuditLogEntries] ALTER COLUMN [EntityType] nvarchar(max) COLLATE {Alternate} NULL;");   // test-only: a different collation on one column
        var before = await ColumnsAsync();
        Assert.Contains(before, c => c.StartsWith("EntityType|", StringComparison.Ordinal) && c.EndsWith("|" + Alternate, StringComparison.Ordinal));
        Assert.DoesNotContain(before, c => c.StartsWith("EventType|", StringComparison.Ordinal) && c.EndsWith("|" + Alternate, StringComparison.Ordinal));

        await MigrateUpAsync();
        Assert.Equal(before.Select(c => c.Replace("|-1|", "|200|")), await ColumnsAsync());
        await MigrateToAsync(await MigrationBeforeThisAsync());
        Assert.Equal(before, await ColumnsAsync());
    }

    [Fact]
    public async Task A_collation_that_cannot_be_read_refuses_with_51313_before_any_alteration()
    {
        // the migration's own guard statement, pointed at a stand-in table whose two columns have no collation (they are not character columns)
        await SqlAsync("CREATE TABLE [Probe51313] ([EntityType] int NULL, [EventType] int NOT NULL);");
        var e = await Assert.ThrowsAsync<Microsoft.Data.SqlClient.SqlException>(() => SqlAsync(IndexRecallPlanAudit.CollationGuard("Probe51313")));
        Assert.Equal(51313, e.Number);
        Assert.StartsWith("Upgrade refused: the collation of the audit type columns could not be read", e.Message);
        Assert.Equal(new[] { "EntityType|int", "EventType|int" }, await RowsAsync(
            "SELECT c.[name] COLLATE DATABASE_DEFAULT + N'|' + t.[name] COLLATE DATABASE_DEFAULT AS [Value] FROM sys.columns c JOIN sys.types t ON t.[user_type_id] = c.[user_type_id] WHERE c.[object_id] = OBJECT_ID(N'[Probe51313]') ORDER BY c.[name]"));
    }

    [Fact]
    public void The_migration_names_no_collation()
    {
        var file = Directory.GetFiles(Path.Combine(SourceDirectory(), "..", "Alveara.Api", "Migrations"), "*" + ThisMigration + ".cs").Single();
        var text = File.ReadAllText(file);
        Assert.DoesNotMatch(new Regex(@"COLLATE\s+[A-Za-z]"), text);                                                 // only COLLATE ' + @collation, built from sys.columns
        Assert.Contains("sys.fn_helpcollations()", text);
    }
}
