using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// N002-R01-06: the previous migration coverage only exercised a fresh-database initial migration
/// and a re-run no-op — neither is an actual "upgrade an existing, populated database" scenario,
/// which the story's acceptance item explicitly requires.
/// </summary>
[Collection(ParallelismCollections.SerialServer)]
public class MigrationUpgradeTests : IClassFixture<RealMigrationTestDatabaseFixture>
{
    private readonly TestDatabaseFixture _fixture;

    public MigrationUpgradeTests(RealMigrationTestDatabaseFixture fixture)
    {
        _fixture = fixture;
    }

    [Fact]
    public async Task Upgrading_a_database_already_on_an_older_migration_preserves_existing_data_and_adds_the_new_schema()
    {
        // The fixture already migrated to latest; roll the *test* database back to a genuine
        // "older version" starting point. U-112 (ALV-N028 preflight G2): the oldest reachable one is the
        // migration just before AddPatientMrn. Its Down keeps the PatientMrnArchive table (ALV-N025
        // ADDENDUM-R01: a retained, disclosed exception), and that table's foreign key to Patients makes any
        // rollback past it refuse by design, so the earlier start at the first migration can no longer be reached.
        var all = _fixture.CreateContext().Database.GetMigrations().OrderBy(m => m).ToList();
        var mrnIndex = all.FindIndex(m => m.EndsWith("_AddPatientMrn", StringComparison.Ordinal));
        Assert.True(mrnIndex > 0);
        var olderMigration = all[mrnIndex - 1];

        await using (var db = _fixture.CreateContext())
        {
            var migrator = db.GetInfrastructure().GetRequiredService<IMigrator>();
            await migrator.MigrateAsync(olderMigration); // downgrade to the oldest reachable migration
        }

        Guid seededUserId = Guid.NewGuid();
        await using (var db = _fixture.CreateContext())
        {
            var applied = (await db.Database.GetAppliedMigrationsAsync()).ToList();
            Assert.Equal(mrnIndex, applied.Count); // confirms we are genuinely starting from the older schema
            Assert.Equal(olderMigration, applied.Last());

            // Seeded via raw SQL matching the *older* schema's exact column set (Id, Username,
            // PasswordHash, SessionTimeoutMinutes, CreatedAtUtc — no Role, no lockout columns,
            // which only exist from AddAuthenticationAndRbac onward). Seeding through the
            // current EF model here would insert columns this downgraded table doesn't have yet
            // and fail with a SQL error the moment any later migration adds a required column —
            // exactly the regression STORY-001 exposed. Since U-112 the starting point is later than the
            // first migration; the row still uses only the first migration's columns, so it also proves the
            // later columns are filled by their defaults through the upgrade.
            await db.Database.ExecuteSqlInterpolatedAsync($@"
                INSERT INTO UserAccounts (Id, Username, PasswordHash, SessionTimeoutMinutes, CreatedAtUtc)
                VALUES ({seededUserId}, {$"pre-upgrade-user-{Guid.NewGuid():N}"}, NULL, 30, {DateTimeOffset.UtcNow})");
        }

        // The actual upgrade.
        await using (var db = _fixture.CreateContext())
        {
            await db.Database.MigrateAsync();
        }

        await using var verifyDb = _fixture.CreateContext();
        var pendingAfterUpgrade = await verifyDb.Database.GetPendingMigrationsAsync();
        Assert.Empty(pendingAfterUpgrade); // fully upgraded

        var preservedUser = await verifyDb.UserAccounts.FindAsync(seededUserId);
        Assert.NotNull(preservedUser); // pre-existing data survived the upgrade

        var canQueryNewTable = await verifyDb.BackgroundJobEffectReceipts.CountAsync(); // an earlier table is still there and queryable
        Assert.Equal(0, canQueryNewTable);
        Assert.Equal(0, await verifyDb.Patients.CountAsync()); // the upgraded Patients table (with the MRN added after the starting point) matches the current model
    }

    /// <summary>
    /// ALV-N028 preflight G5 (U-108): <c>AddStaffCreateRequestHash</c> on a populated database. Up keeps existing staff rows and leaves their fingerprint NULL
    /// (legacy: unverifiable, never guessed); the CHECK admits lower-case hex only; Down drops the column and constraint and keeps every row; Up again restores both.
    /// </summary>
    [Fact]
    public async Task AddStaffCreateRequestHash_upgrades_and_rolls_back_a_populated_database_without_losing_staff_rows()
    {
        const string This = "_AddStaffCreateRequestHash";
        var all = _fixture.CreateContext().Database.GetMigrations().OrderBy(m => m).ToList();
        var at = all.FindIndex(m => m.EndsWith(This, StringComparison.Ordinal));
        Assert.True(at > 0);
        async Task MigrateToAsync(string target) { await using var db = _fixture.CreateContext(); await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target); }
        async Task<int> ScalarAsync(string sql) { await using var db = _fixture.CreateContext(); return (await db.Database.SqlQueryRaw<int>(sql).ToListAsync()).Single(); }
        async Task ExecAsync(string sql, params object[] args) { await using var db = _fixture.CreateContext(); await db.Database.ExecuteSqlRawAsync(sql, args); }
        const string HasColumn = "SELECT COUNT(*) AS [Value] FROM sys.columns WHERE object_id = OBJECT_ID('StaffProfiles') AND name = 'CreateRequestHash'";
        const string HasCheck = "SELECT COUNT(*) AS [Value] FROM sys.check_constraints WHERE name = 'CK_StaffProfiles_CreateRequestHash'";

        await MigrateToAsync(all[at - 1]);                                                                           // before: a populated legacy schema
        Assert.Equal(0, await ScalarAsync(HasColumn));
        var legacy = Guid.NewGuid();
        await ExecAsync("INSERT INTO StaffProfiles (Id, DisplayName, CreatedAtUtc, IsActive, FirstName, LastName, Phone) VALUES ({0}, 'Legacy Lee', SYSDATETIMEOFFSET(), 1, 'Legacy', 'Lee', '555-010-0800')", legacy);

        await MigrateToAsync(all[at]);                                                                               // Up
        Assert.Equal((1, 1), (await ScalarAsync(HasColumn), await ScalarAsync(HasCheck)));
        Assert.Equal(1, await ScalarAsync($"SELECT COUNT(*) AS [Value] FROM StaffProfiles WHERE Id = '{legacy}' AND CreateRequestHash IS NULL AND Phone = '555-010-0800'"));
        var hashed = Guid.NewGuid();
        await ExecAsync("INSERT INTO StaffProfiles (Id, DisplayName, CreatedAtUtc, IsActive, CreateRequestHash) VALUES ({0}, 'Hashed Ha', SYSDATETIMEOFFSET(), 1, {1})", hashed, new string('a', 64));
        await Assert.ThrowsAnyAsync<Exception>(() => ExecAsync("UPDATE StaffProfiles SET CreateRequestHash = {0} WHERE Id = {1}", new string('A', 64), hashed));   // upper case refused
        await Assert.ThrowsAnyAsync<Exception>(() => ExecAsync("UPDATE StaffProfiles SET CreateRequestHash = {0} WHERE Id = {1}", new string('g', 64), hashed));   // not hex refused

        await MigrateToAsync(all[at - 1]);                                                                           // Down, populated
        Assert.Equal((0, 0), (await ScalarAsync(HasColumn), await ScalarAsync(HasCheck)));
        Assert.Equal(2, await ScalarAsync($"SELECT COUNT(*) AS [Value] FROM StaffProfiles WHERE Id IN ('{legacy}', '{hashed}')"));

        await using (var db = _fixture.CreateContext()) await db.Database.MigrateAsync();                            // Up again to latest
        await using var verify = _fixture.CreateContext();
        Assert.Empty(await verify.Database.GetPendingMigrationsAsync());
        Assert.Equal((1, 1), (await ScalarAsync(HasColumn), await ScalarAsync(HasCheck)));
        Assert.Equal(2, await verify.StaffProfiles.CountAsync(s => (s.Id == legacy || s.Id == hashed) && s.CreateRequestHash == null));   // the dropped value is not restored
        await ExecAsync("DELETE FROM StaffProfiles WHERE Id IN ({0}, {1})", legacy, hashed);
    }
}

/// <summary>
/// A separate, deliberately broken migration set (its own throwaway DbContext/model, its own
/// migrations, its own database) used only to prove SQL Server's per-migration transaction
/// behavior: a migration whose Up() fails must not leave the schema half-upgraded, and must not
/// destroy pre-existing data. This does not touch the real Alveara schema/migrations at all.
/// </summary>
[Collection(ParallelismCollections.SerialServer)]
public class MigrationFailureTests : IAsyncLifetime
{
    private readonly string _databaseName = $"AlveraMigrationFailureTest_{Guid.NewGuid():N}";
    private string _connectionString = string.Empty;

    public async Task InitializeAsync()
    {
        _connectionString = AlveraTestEnvironment.ConnectionStringFor(_databaseName);
        // Created here, with its files inside Test-Data\Database, instead of by the migrator (which would leave the files to the server's default folders).
        await using (var master = new Microsoft.Data.SqlClient.SqlConnection(AlveraTestEnvironment.MasterConnectionString))
        {
            await master.OpenAsync();
            await using var create = master.CreateCommand();
            create.CommandText = AlveraTestEnvironment.CreateDatabaseIfMissingSql(_databaseName);
            await create.ExecuteNonQueryAsync();
        }

        await using var db = CreateContext();
        // Target the first migration explicitly — a plain MigrateAsync() would apply every
        // migration EF discovers in this assembly, including the deliberately-broken second one.
        var migrator = db.GetInfrastructure().GetRequiredService<IMigrator>();
        await migrator.MigrateAsync("00000000000001_FailureTest_Initial");
    }

    public async Task DisposeAsync()
    {
        var masterConnectionString = AlveraTestEnvironment.MasterConnectionString;
        await using var connection = new Microsoft.Data.SqlClient.SqlConnection(masterConnectionString);
        await connection.OpenAsync();
        await using var command = connection.CreateCommand();
        command.CommandText = $"IF DB_ID('{_databaseName}') IS NOT NULL BEGIN ALTER DATABASE [{_databaseName}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{_databaseName}]; END";
        await command.ExecuteNonQueryAsync();
    }

    private FailureTestDbContext CreateContext() =>
        new(new DbContextOptionsBuilder<FailureTestDbContext>().UseSqlServer(_connectionString,
            sql => sql.MigrationsAssembly(typeof(MigrationFailureTests).Assembly.FullName)).Options);

    [Fact]
    public async Task A_partially_executed_failing_migration_is_fully_rolled_back_not_left_half_applied_and_does_not_destroy_existing_data()
    {
        Guid seededId;
        await using (var db = CreateContext())
        {
            var row = new FailureTestRow { Id = Guid.NewGuid(), Note = "pre-existing data" };
            db.Rows.Add(row);
            await db.SaveChangesAsync();
            seededId = row.Id;
        }

        await using (var db = CreateContext())
        {
            var ex = await Record.ExceptionAsync(() => db.Database.MigrateAsync());
            Assert.NotNull(ex); // the deliberately-broken second migration must actually fail
        }

        await using var verifyDb = CreateContext();
        var appliedMigrations = (await verifyDb.Database.GetAppliedMigrationsAsync()).ToList();
        Assert.Single(appliedMigrations); // the failing migration was NOT recorded as applied
        Assert.DoesNotContain(appliedMigrations, m => m.Contains("BrokenSecondMigration"));

        var preservedRow = await verifyDb.Rows.FindAsync(seededId);
        Assert.NotNull(preservedRow); // pre-existing data survived the failed migration attempt
        Assert.Equal("pre-existing data", preservedRow!.Note);

        // The key N002-R02-04 assertion: statement 1 (ADD COLUMN) genuinely executed before
        // statement 2 failed. If SQL Server's per-migration transaction only protected against
        // "never ran" rather than actually rolling back a partially-executed migration, this
        // column would still exist here.
        var columnExists = await ColumnExistsAsync(verifyDb, "Rows", "AddedByPartialMigration");
        Assert.False(columnExists, "The first statement's effect must be rolled back along with the migration, not left half-applied.");
    }

    private static async Task<bool> ColumnExistsAsync(FailureTestDbContext db, string tableName, string columnName)
    {
        var connection = db.Database.GetDbConnection();
        var wasClosed = connection.State != System.Data.ConnectionState.Open;
        if (wasClosed) await connection.OpenAsync();
        try
        {
            await using var command = connection.CreateCommand();
            command.CommandText = "SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = @table AND COLUMN_NAME = @column";
            var tableParam = command.CreateParameter();
            tableParam.ParameterName = "@table";
            tableParam.Value = tableName;
            command.Parameters.Add(tableParam);
            var columnParam = command.CreateParameter();
            columnParam.ParameterName = "@column";
            columnParam.Value = columnName;
            command.Parameters.Add(columnParam);
            var count = (int)(await command.ExecuteScalarAsync())!;
            return count > 0;
        }
        finally
        {
            if (wasClosed) await connection.CloseAsync();
        }
    }
}

public class FailureTestRow
{
    public Guid Id { get; set; }
    public required string Note { get; set; }
}

public class FailureTestDbContext(DbContextOptions<FailureTestDbContext> options) : DbContext(options)
{
    public DbSet<FailureTestRow> Rows => Set<FailureTestRow>();
}

[DbContext(typeof(FailureTestDbContext))]
[Migration("00000000000001_FailureTest_Initial")]
public class FailureTestInitialMigration : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "Rows",
            columns: table => new
            {
                Id = table.Column<Guid>(nullable: false),
                Note = table.Column<string>(nullable: false),
            },
            constraints: table => table.PrimaryKey("PK_Rows", x => x.Id));
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(name: "Rows");
    }
}

/// <summary>
/// Performs a REAL, observable DDL change first (adds a genuine column), then fails on a second
/// statement — so a passing test proves SQL Server's per-migration transaction actually rolls
/// back a *partially executed* migration, not merely that an immediately-failing single-statement
/// migration leaves no trace (N002-R02-04: the R02 version of this migration only had the second,
/// always-failing statement, so it could not distinguish "never ran" from "ran and rolled back").
/// </summary>
[DbContext(typeof(FailureTestDbContext))]
[Migration("00000000000002_BrokenSecondMigration")]
public class FailureTestBrokenMigration : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        // Statement 1: succeeds — a real, checkable schema change.
        migrationBuilder.Sql("ALTER TABLE [Rows] ADD [AddedByPartialMigration] INT NULL;");
        // Statement 2: fails — forces the whole migration (including statement 1) to roll back.
        migrationBuilder.Sql("ALTER TABLE [Rows] DROP COLUMN [ThisColumnDoesNotExist];");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("ALTER TABLE [Rows] DROP COLUMN IF EXISTS [AddedByPartialMigration];");
    }
}
