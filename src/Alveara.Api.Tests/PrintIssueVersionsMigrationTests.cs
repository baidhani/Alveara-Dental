using System.Text;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.EntityFrameworkCore.Migrations.Operations;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Architecture.Pdf;
using Alveara.Api.Architecture.Prescribing;
using Alveara.Api.Architecture.Safety;
using Alveara.Api.Migrations;
using Xunit;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 8 step 4a (brief amendment 02 revision 2, A6): migration <c>PrintIssueVersions</c>, through the real migrator. The issue tables are append-only, so a
/// new-version row can never be removed: the proof is split across THREE tests, and xUnit gives each its own test-class instance and so its own disposable clone
/// (<c>AlveraTest_&lt;32 hex&gt;</c>, dropped by the fixture's DisposeAsync, also when a test fails). No test depends on another.
/// Test 1 (clone A): old rows only, Up -> Down -> Up. Test 2 (clone B): new-version inserts, then Down refused with 51316. Test 3 (clone C): the Up batch with an
/// injected fault rolls back atomically. Each clone starts populated: parents made by the existing helpers, then, before the migration, one exact old-version row
/// and one legacy-variant row (admitted by the old collation-sensitive CHECK) per table.
/// </summary>
public class PrintIssueVersionsMigrationTests : TreatmentPlanTestBase
{
    private const string ThisMigration = "_PrintIssueVersions";
    private static readonly string RepoRoot = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", ".."));
    private static readonly string[] Names = [PrintIssueVersionChecks.ClinicalRecordCopyName, PrintIssueVersionChecks.PrescriptionName, PrintIssueVersionChecks.TreatmentPlanCopyName];

    /// <summary>SQL Server's stored form of each new CHECK, captured verbatim from sys.check_constraints in the step 4a diagnostic run (S4A-2; review R03). SQL Server drops the grouping brackets of the AND branch; equivalence is proved by behaviour (clones A and B).</summary>
    private static readonly Dictionary<string, string> InstalledNew = new()
    {
        [PrintIssueVersionChecks.PrescriptionName] = "([TemplateVersion]='p2' OR ([TemplateVersion]) collate Latin1_General_BIN2=N'p3' AND datalength([TemplateVersion])=(4))",
        [PrintIssueVersionChecks.TreatmentPlanCopyName] = "([TemplateVersion]='v2' OR ([TemplateVersion]) collate Latin1_General_BIN2=N'v3' AND datalength([TemplateVersion])=(4))",
        [PrintIssueVersionChecks.ClinicalRecordCopyName] = "([TemplateVersion]='v1' OR ([TemplateVersion]) collate Latin1_General_BIN2=N'v2' AND datalength([TemplateVersion])=(4))",
    };

    private sealed record Parents(Guid Prescription, Guid Plan, int Revision, Guid Patient, Guid User);

    // ---------- plumbing ----------

    private async Task SqlAsync(string sql, params object[] args) { await using var db = Fixture.CreateContext(); await db.Database.ExecuteSqlRawAsync(sql, args); }

    private async Task<List<T>> QueryAsync<T>(string sql, params object[] args) { await using var db = Fixture.CreateContext(); return await db.Database.SqlQueryRaw<T>(sql, args).ToListAsync(); }

    private async Task<string> TargetBeforeAsync()
    {
        await using var db = Fixture.CreateContext();
        var all = db.Database.GetMigrations().ToList();
        return all[all.FindIndex(m => m.EndsWith(ThisMigration, StringComparison.Ordinal)) - 1];
    }

    private async Task MigrateDownAsync() { var target = await TargetBeforeAsync(); await using var db = Fixture.CreateContext(); await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target); }

    private async Task MigrateUpAsync() { await using var db = Fixture.CreateContext(); await db.Database.MigrateAsync(); }

    private Task<Dictionary<string, string>> DefinitionsAsync() => QueryAsync<string>(
            "SELECT CONCAT([name], N'|', [definition]) AS [Value] FROM sys.check_constraints WHERE [name] IN (N'CK_PrescriptionIssues_Template', N'CK_TreatmentPlanCopyIssues_Template', N'CK_ClinicalRecordCopyIssues_Template')")
        .ContinueWith(t => t.Result.Select(v => v.Split('|', 2)).ToDictionary(p => p[0], p => p[1]));

    /// <summary>Every issue row's id and exact stored bytes, per table (what "unchanged" means).</summary>
    private Task<List<string>> RowsAsync() => QueryAsync<string>(@"
SELECT CONCAT(N'p|', [Id], N'|', CONVERT(nvarchar(40), CONVERT(varbinary(16), [TemplateVersion]), 1)) AS [Value] FROM [PrescriptionIssues]
UNION ALL SELECT CONCAT(N't|', [Id], N'|', CONVERT(nvarchar(40), CONVERT(varbinary(16), [TemplateVersion]), 1)) FROM [TreatmentPlanCopyIssues]
UNION ALL SELECT CONCAT(N'c|', [Id], N'|', CONVERT(nvarchar(40), CONVERT(varbinary(16), [TemplateVersion]), 1)) FROM [ClinicalRecordCopyIssues]")
        .ContinueWith(t => t.Result.OrderBy(x => x, StringComparer.Ordinal).ToList());

    private Task<List<string>> HistoryAsync() => QueryAsync<string>("SELECT [MigrationId] AS [Value] FROM [__EFMigrationsHistory]").ContinueWith(t => t.Result.OrderBy(x => x, StringComparer.Ordinal).ToList());

    /// <summary>Parents made by the existing helpers at the current schema (the migration changes only the three CHECKs, so they stay valid below it).</summary>
    private async Task<Parents> ParentsAsync()
    {
        var rx = await WithDb(db => new PrescriptionService(db, Clock, new SafetyContextService(db, Clock)).RecordAsync(Ann,
            new PrescriptionInput("Ibuprofen", 400m, "mg", "Three times daily", "Reviewed with the patient.", $"rx-{Guid.NewGuid():N}"), S.Actor, default));
        var proc = await ProcedureAsync(code: $"LOCAL-{Guid.NewGuid():N}"[..14]);
        var plan = await CreateAsync([Item(await DiagnosisAsync(Ann), proc.Summary.Id)], patient: Ann);
        return new Parents(rx.Prescription.Id, plan.Id, 1, Ann, S.Actor);
    }

    private Task InsertPrescriptionIssueAsync(Parents p, string version) => SqlAsync(
        "INSERT INTO [PrescriptionIssues] ([Id], [PrescriptionId], [IssueKind], [IssuedAtUtc], [IssuedByUserId], [TemplateVersion], [StatusAtIssue], [EnvelopeJson], [IdempotencyKey], [CorrelationId]) VALUES ({0}, {1}, N'RecordCopy', SYSDATETIMEOFFSET(), {2}, {3}, N'Active', N'{{}}', {4}, {5})",
        Guid.NewGuid(), p.Prescription, p.User, version, $"t4a-{Guid.NewGuid():N}", Guid.NewGuid());

    private Task InsertPlanCopyIssueAsync(Parents p, string version) => SqlAsync(
        "INSERT INTO [TreatmentPlanCopyIssues] ([Id], [PlanId], [RevisionNumber], [ItemStateCutoffJson], [IssuedAtUtc], [IssuedByUserId], [TemplateVersion], [EnvelopeJson], [IdempotencyKey], [CorrelationId]) VALUES ({0}, {1}, {2}, N'{{}}', SYSDATETIMEOFFSET(), {3}, {4}, N'{{}}', {5}, {6})",
        Guid.NewGuid(), p.Plan, p.Revision, p.User, version, $"t4a-{Guid.NewGuid():N}", Guid.NewGuid());

    private Task InsertRecordCopyIssueAsync(Parents p, string version) => SqlAsync(
        "INSERT INTO [ClinicalRecordCopyIssues] ([Id], [PatientId], [GeneratedAsOfUtc], [IssuedByUserId], [TemplateVersion], [IdempotencyKey], [CorrelationId]) VALUES ({0}, {1}, SYSDATETIMEOFFSET(), {2}, {3}, {4}, {5})",
        Guid.NewGuid(), p.Patient, p.User, version, $"t4a-{Guid.NewGuid():N}", Guid.NewGuid());

    private (string Table, Func<Parents, string, Task> Insert, string Old, string Variant, string New, string NewUpper)[] Tables => [
        ("PrescriptionIssues", InsertPrescriptionIssueAsync, "p2", "P2", "p3", "P3"),
        ("TreatmentPlanCopyIssues", InsertPlanCopyIssueAsync, "v2", "v2 ", "v3", "V3"),
        ("ClinicalRecordCopyIssues", InsertRecordCopyIssueAsync, "v1", "V1", "v2", "V2"),
    ];

    private async Task<int> CountAsync(string table) => (await QueryAsync<int>($"SELECT COUNT(*) AS [Value] FROM [{table}]")).Single();

    /// <summary>The first SqlException anywhere in the inner-exception chain (EF may wrap it more than one level deep), or null.</summary>
    private static SqlException? FindSql(Exception e) { for (Exception? x = e; x is not null; x = x.InnerException) if (x is SqlException s) return s; return null; }

    private static int SqlNumber(Exception e) => FindSql(e)?.Number ?? 0;

    /// <summary>Shared setup (A6): parents, then below the migration one exact old row and one legacy-variant row per table, on a case-insensitive collation.</summary>
    private async Task<Parents> PopulatedBelowAsync()
    {
        var parents = await ParentsAsync();
        await MigrateDownAsync();
        Assert.Contains("_CI_", (await QueryAsync<string>("SELECT CONVERT(nvarchar(128), DATABASEPROPERTYEX(DB_NAME(), 'Collation')) AS [Value]")).Single());
        foreach (var t in Tables) { await t.Insert(parents, t.Old); await t.Insert(parents, t.Variant); }   // the old CHECK admits both
        return parents;
    }

    /// <summary>The refusals that must hold after Up on every table (A6 test 1 step 2): each is error 547 and changes no row count.</summary>
    private async Task AssertRefusalsAsync(Parents p)
    {
        foreach (var t in Tables)
            foreach (var bad in new[] { t.NewUpper, t.New + " ", " " + t.New, t.New[0] + "4", "", "x" })
            {
                var before = await CountAsync(t.Table);
                var e = await Assert.ThrowsAnyAsync<Exception>(() => t.Insert(p, bad));
                Assert.True(SqlNumber(e) == 547, $"{t.Table} '{bad}' gave {SqlNumber(e)}: {e.Message}");
                Assert.Equal(before, await CountAsync(t.Table));
            }
    }

    // ---------- test 1, clone A: old rows only, Up -> Down -> Up ----------

    [Fact]
    public async Task Clone_A_old_rows_only_Up_keeps_them_accepts_old_values_refuses_wrong_ones_Down_restores_and_Up_again_matches()
    {
        var p = await PopulatedBelowAsync();
        var original = await DefinitionsAsync();
        var rows = await RowsAsync();
        Assert.Equal(6, rows.Count);

        await MigrateUpAsync();
        Assert.Equal(rows, await RowsAsync());                                                     // all six rows byte-unchanged
        var afterUp = await DefinitionsAsync();
        // the exact stored form (A5); one assertion over all three so a mismatch prints every installed definition (R02)
        var mismatched = Names.Where(n => afterUp[n] != InstalledNew[n]).ToList();
        Assert.True(mismatched.Count == 0, "installed definitions (capture for the pins):\n" + string.Join("\n", Names.Select(n => $"{n} = <{afterUp[n]}>")));
        foreach (var t in Tables) { await t.Insert(p, t.Old); await t.Insert(p, t.Variant); }      // old values and legacy variants still accepted
        await AssertRefusalsAsync(p);                                                               // NO new-version row is ever inserted on this clone

        await MigrateDownAsync();
        Assert.Equal(original, await DefinitionsAsync());                                          // the original single-value CHECKs, as installed before
        Assert.Equal(12, (await RowsAsync()).Count);

        await MigrateUpAsync();
        Assert.Equal(afterUp, await DefinitionsAsync());
    }

    // ---------- test 2, clone B: new-version inserts, then Down refused with 51316 ----------

    [Fact]
    public async Task Clone_B_new_versions_are_accepted_after_Up_and_then_Down_is_refused_with_51316_changing_nothing()
    {
        var p = await PopulatedBelowAsync();
        await MigrateUpAsync();
        foreach (var t in Tables) await t.Insert(p, t.New);                                         // exactly p3, v3, v2
        await AssertRefusalsAsync(p);

        var definitions = await DefinitionsAsync();
        var rows = await RowsAsync();
        var history = await HistoryAsync();
        var e = await Assert.ThrowsAnyAsync<Exception>(MigrateDownAsync);
        var refusal = FindSql(e);
        Assert.True(refusal is not null, $"no SqlException in the chain: {e.GetType().Name}");
        Assert.Equal(51316, refusal!.Number);
        var message = refusal.Message;
        Assert.Equal("Rollback refused: documents issued with the slice 8 print versions exist (code print_versions_in_use). Nothing was changed. Restore the pre-upgrade backup to roll back.", message);   // a code only: no value, id, name or count
        Assert.Equal(definitions, await DefinitionsAsync());
        Assert.Equal(rows, await RowsAsync());
        // ALV-N028 Stage 1 (stale-test correction): a rollback first undoes every LATER migration, each in its own transaction, then this one refuses. So the history must end exactly at
        // this migration (the prefix of the history before the attempt), and the upgrade to head must restore the full history; the whole-history equality held only while this was the newest migration.
        Assert.Equal(history.Where(m => string.CompareOrdinal(m, history.Single(h => h.EndsWith(ThisMigration, StringComparison.Ordinal))) <= 0).ToList(), await HistoryAsync());
        await MigrateUpAsync();
        Assert.Equal(history, await HistoryAsync());
        Assert.Equal(definitions, await DefinitionsAsync());
        Assert.Equal(rows, await RowsAsync());
    }

    // ---------- test 3, clone C: the Up batch with an injected fault rolls back atomically ----------

    [Fact]
    public async Task Clone_C_an_injected_fault_after_the_second_table_rolls_the_whole_Up_back_and_EF_runs_it_in_a_transaction()
    {
        await PopulatedBelowAsync();
        var original = await DefinitionsAsync();
        var rows = await RowsAsync();
        var history = await HistoryAsync();
        Assert.Equal(1, PrintIssueVersions.UpSql.Split(PrintIssueVersions.AfterSecondTableMarker).Length - 1);

        // test-only: the frozen batch with a THROW spliced in at the marker; the product SQL has no fault hook
        var faulty = PrintIssueVersions.UpSql.Replace(PrintIssueVersions.AfterSecondTableMarker, "THROW 51399, 'Injected fault (test only).', 1;");
        // The fault and its rollback run on ONE dedicated connection (R01): the rollback must act on the session that ran the faulty batch, not on a new one.
        await using (var faultDb = Fixture.CreateContext())
        {
            await faultDb.Database.OpenConnectionAsync();
            var e = await Assert.ThrowsAnyAsync<Exception>(() => faultDb.Database.ExecuteSqlRawAsync("BEGIN TRANSACTION;\n" + faulty + "\nCOMMIT TRANSACTION;"));
            Assert.Equal(51399, SqlNumber(e));
            // XACT_ABORT ON must already have rolled the transaction back; any still open here is a failure of the atomicity claim, so record it, then roll back.
            var open = (await faultDb.Database.SqlQueryRaw<int>("SELECT @@TRANCOUNT AS [Value]").ToListAsync()).Single();
            if (open > 0) await faultDb.Database.ExecuteSqlRawAsync("ROLLBACK TRANSACTION;");
            Assert.Equal(0, open);
            await faultDb.Database.CloseConnectionAsync();
        }

        // Verified from a FRESH connection (a new context): what another session sees after the fault.
        Assert.Equal(original, await DefinitionsAsync());                                          // all three original CHECKs, none missing
        Assert.Equal(rows, await RowsAsync());
        Assert.Equal(history, await HistoryAsync());
        Assert.DoesNotContain(history, m => m.EndsWith(ThisMigration, StringComparison.Ordinal));

        var migration = new PrintIssueVersions { ActiveProvider = "Microsoft.EntityFrameworkCore.SqlServer" };
        var up = Assert.Single(migration.UpOperations);                                             // exactly one operation each way, and it is the SQL batch (R02)
        var down = Assert.Single(migration.DownOperations);
        Assert.False(Assert.IsType<SqlOperation>(up).SuppressTransaction);                          // EF runs Up inside its migration transaction
        Assert.False(Assert.IsType<SqlOperation>(down).SuppressTransaction);
    }

    // ---------- pins (A5): model = frozen, 51316 once ----------

    [Fact]
    public void The_live_model_expressions_equal_the_migrations_frozen_text_and_51316_occurs_once()
    {
        Assert.Equal(PrintIssueVersions.PrescriptionCheck, PrintIssueVersionChecks.Prescription);
        Assert.Equal(PrintIssueVersions.TreatmentPlanCopyCheck, PrintIssueVersionChecks.TreatmentPlanCopy);
        Assert.Equal(PrintIssueVersions.ClinicalRecordCopyCheck, PrintIssueVersionChecks.ClinicalRecordCopy);
        var migrations = Directory.GetFiles(Path.Combine(RepoRoot, "src", "Alveara.Api", "Migrations"), "*.cs").Where(f => !f.EndsWith(".Designer.cs", StringComparison.Ordinal));
        Assert.Equal(1, migrations.Sum(f => File.ReadAllText(f, Encoding.UTF8).Split("THROW 51316").Length - 1));
    }

    [Fact]
    public async Task The_design_time_model_carries_the_widened_expressions()
    {
        await using var db = Fixture.CreateContext();
        var model = db.GetService<IDesignTimeModel>().Model;
        string Check(Type t, string name) => model.FindEntityType(t)!.GetCheckConstraints().Single(c => c.Name == name).Sql;
        Assert.Equal(PrintIssueVersions.PrescriptionCheck, Check(typeof(PrescriptionIssue), PrintIssueVersionChecks.PrescriptionName));
        Assert.Equal(PrintIssueVersions.TreatmentPlanCopyCheck, Check(typeof(Alveara.Api.Architecture.Treatment.TreatmentPlanCopyIssue), PrintIssueVersionChecks.TreatmentPlanCopyName));
        Assert.Equal(PrintIssueVersions.ClinicalRecordCopyCheck, Check(typeof(Alveara.Api.Architecture.Patients.Portability.Package.ClinicalRecordCopyIssue), PrintIssueVersionChecks.ClinicalRecordCopyName));
    }
}
