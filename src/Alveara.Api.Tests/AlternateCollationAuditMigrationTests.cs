using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Data;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 5 Part D2 (Addendum 04 revision 4, review R04 item 4): on an installation whose default collation is not the development machine's, the
/// audit type columns keep that installation's collation. A disposable database is created with <c>COLLATE Latin1_General_100_CI_AS_SC</c> (case-insensitive,
/// as the existing migrations need, and different from SQL_Latin1_General_CP1_CI_AS), migrated from empty by the real migrator to the migration before
/// IndexRecallPlanAudit, and taken through Up -> Down -> Up: both columns carry the alternate collation at every step and a non-ASCII value stays
/// byte-identical. The database is always dropped afterwards. Listed in the inventory as migrating from an empty database.
/// </summary>
[RealMigrations]
[Collection(ParallelismCollections.SerialServer)]
public class AlternateCollationAuditMigrationTests
{
    private const string Alternate = "Latin1_General_100_CI_AS_SC";

    [Fact]
    public async Task An_alternate_default_collation_survives_Up_Down_Up_on_both_columns_with_every_byte_kept()
    {
        var name = $"AlveraTest_coll_{Guid.NewGuid():N}";
        var data = Path.Combine(AlveraTestEnvironment.DatabaseFolder, name + ".mdf");
        var log = Path.Combine(AlveraTestEnvironment.DatabaseFolder, name + "_log.ldf");
        await MasterAsync($"CREATE DATABASE [{name}] ON (NAME = N'{name}_data', FILENAME = N'{data.Replace("'", "''")}') LOG ON (NAME = N'{name}_log', FILENAME = N'{log.Replace("'", "''")}') COLLATE {Alternate}; ALTER DATABASE [{name}] SET READ_COMMITTED_SNAPSHOT ON;");
        try
        {
            AlveraDbContext Context() => new(new DbContextOptionsBuilder<AlveraDbContext>().UseSqlServer(AlveraTestEnvironment.ConnectionStringFor(name)).Options);
            string before;
            await using (var db = Context())
            {
                var all = db.Database.GetMigrations().ToList();
                before = all[all.FindIndex(m => m.EndsWith("_IndexRecallPlanAudit", StringComparison.Ordinal)) - 1];
                await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(before);     // from empty, by the real path
            }
            await using (var db = Context())
                await db.Database.ExecuteSqlRawAsync("INSERT INTO [AuditLogEntries] ([Id], [EventType], [TargetUserAccountId], [PerformedByUserAccountId], [Details], [TimestampUtc], [EntityType]) VALUES (NEWID(), N'Été 你好', NEWID(), NULL, N'seed', SYSDATETIMEOFFSET(), N'Ünïcode ')");

            async Task<List<string>> Columns() { await using var db = Context(); return await db.Database.SqlQueryRaw<string>("SELECT c.[name] COLLATE DATABASE_DEFAULT + N'|' + CAST(c.[max_length] AS nvarchar(10)) + N'|' + c.[collation_name] COLLATE DATABASE_DEFAULT AS [Value] FROM sys.columns c WHERE c.[object_id] = OBJECT_ID(N'[AuditLogEntries]') AND c.[name] IN (N'EntityType', N'EventType') ORDER BY c.[name]").ToListAsync(); }
            async Task<List<string>> Bytes() { await using var db = Context(); return await db.Database.SqlQueryRaw<string>("SELECT CONVERT(nvarchar(max), CAST([EntityType] AS varbinary(max)), 1) + N'|' + CONVERT(nvarchar(max), CAST([EventType] AS varbinary(max)), 1) AS [Value] FROM [AuditLogEntries] ORDER BY [Id]").ToListAsync(); }
            async Task Up() { await using var db = Context(); await db.Database.MigrateAsync(); }
            async Task Down() { await using var db = Context(); await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(before); }

            var original = await Columns();
            Assert.Equal(new[] { $"EntityType|-1|{Alternate}", $"EventType|-1|{Alternate}" }, original);         // the installation's own default
            var bytes = await Bytes();

            await Up();
            Assert.Equal(new[] { $"EntityType|200|{Alternate}", $"EventType|200|{Alternate}" }, await Columns());
            Assert.Equal(bytes, await Bytes());
            await Down();
            Assert.Equal(original, await Columns());
            Assert.Equal(bytes, await Bytes());
            await Up();
            Assert.Equal(new[] { $"EntityType|200|{Alternate}", $"EventType|200|{Alternate}" }, await Columns());
            Assert.Equal(bytes, await Bytes());
        }
        finally
        {
            SqlConnection.ClearAllPools();
            await MasterAsync($"IF DB_ID(N'{name}') IS NOT NULL BEGIN ALTER DATABASE [{name}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{name}]; END");
        }
    }

    private static async Task MasterAsync(string sql)
    {
        await using var connection = new SqlConnection(AlveraTestEnvironment.MasterConnectionString);
        await connection.OpenAsync();
        await using var command = new SqlCommand(sql, connection) { CommandTimeout = 120 };
        await command.ExecuteNonQueryAsync();
    }
}
