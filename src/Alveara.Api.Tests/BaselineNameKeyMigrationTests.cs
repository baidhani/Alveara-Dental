using System.Diagnostics;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Architecture.Reporting;
using Alveara.Api.Migrations;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 7 (F-216; brief §7 as amended by Amendment 01, review R02): migration <c>BaselineNameKeyUnique</c>, the read-only duplicate diagnostic and the dev
/// cleanup script, on this test's own clone (<c>AlveraTest_&lt;32 hex&gt;</c>), through the real migrator. The owner's tests 1-4: a clean populated clone upgrades
/// (and Up -> Down -> Up holds); duplicates refuse with 51315 and change nothing; the diagnostic names keys and ids (20 of 21 groups, exact total); the cleanup,
/// under exactly the A3 rules, then lets the upgrade succeed. Test 5 (concurrency and direct SQL) is in <see cref="MeasurementBaselineTests"/>.
/// </summary>
public class BaselineNameKeyMigrationTests : SafetyTestBase
{
    private const string ThisMigration = "_BaselineNameKeyUnique";
    private static readonly string RepoRoot = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", ".."));
    private static readonly DateOnly From = new(2029, 3, 1);
    private static readonly DateOnly To = new(2029, 3, 31);
    private Guid _user => S.Actor;   // an account the base fixture already created

    private async Task SqlAsync(string sql, params object[] args) { await using var db = Fixture.CreateContext(); await db.Database.ExecuteSqlRawAsync(sql, args); }

    private async Task<T> ScalarAsync<T>(string sql)
    {
        await using var db = Fixture.CreateContext();
        return (await db.Database.SqlQueryRaw<T>(sql).ToListAsync()).Single();
    }

    private async Task<List<string>> RowsAsync(string sql)
    {
        await using var db = Fixture.CreateContext();
        return await db.Database.SqlQueryRaw<string>(sql).ToListAsync();
    }

    private async Task MigrateDownAsync()
    {
        await using var db = Fixture.CreateContext();
        var all = db.Database.GetMigrations().ToList();
        var target = all[all.FindIndex(m => m.EndsWith(ThisMigration, StringComparison.Ordinal)) - 1];
        await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target);
    }

    private async Task MigrateUpAsync() { await using var db = Fixture.CreateContext(); await db.Database.MigrateAsync(); }

    private string DatabaseName => new SqlConnectionStringBuilder(Fixture.ConnectionString).InitialCatalog;

    /// <summary>A baseline with <paramref name="metrics"/> stored metrics, written straight to the table (the schema before or after the migration).</summary>
    private async Task<Guid> SeedAsync(string name, DateTimeOffset setAt, Guid? id = null, int metrics = 2, DateOnly? from = null)
    {
        var baseline = id ?? Guid.NewGuid();
        var f = from ?? From;
        var t = from is null ? To : f;
        var start = new DateTimeOffset(f.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);
        var end = new DateTimeOffset(t.AddDays(1).ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);
        await SqlAsync("INSERT INTO [ReportBaselines] ([Id], [Name], [PeriodFrom], [PeriodTo], [PeriodStartUtc], [PeriodEndUtc], [TimeZoneId], [AsOfUtc], [IdempotencyKey], [SetByUserId], [SetAtUtc]) VALUES ({0}, {1}, {2}, {3}, {4}, {5}, 'UTC', {6}, {7}, {8}, {9})",
            baseline, name, f, t, start, end, end.AddDays(1), $"seed-{baseline:N}", _user, setAt);
        for (var i = 0; i < metrics; i++)
            await SqlAsync("INSERT INTO [ReportBaselineMetrics] ([Id], [BaselineId], [MetricKey], [DefinitionVersion], [NumeratorCount], [DenominatorCount], [Rate]) VALUES ({0}, {1}, {2}, 1, 1, 2, 0.5)", Guid.NewGuid(), baseline, $"metric_{i}");
        return baseline;
    }

    private async Task<(int Baselines, int Metrics)> CountsAsync() =>
        (await ScalarAsync<int>("SELECT COUNT(*) AS [Value] FROM [ReportBaselines]"), await ScalarAsync<int>("SELECT COUNT(*) AS [Value] FROM [ReportBaselineMetrics]"));

    /// <summary>Everything a refused or rolled-back change must leave alone: the columns, indexes and triggers of both tables, and the migration history.</summary>
    private Task<List<string>> SchemaAsync() => RowsAsync(@"
SELECT CONCAT('col|', t.[name], '|', c.[name], '|', c.[is_computed], '|', c.[is_nullable]) AS [Value] FROM sys.columns c JOIN sys.tables t ON t.[object_id] = c.[object_id] WHERE t.[name] IN ('ReportBaselines', 'ReportBaselineMetrics')
UNION ALL SELECT CONCAT('idx|', t.[name], '|', i.[name], '|', i.[is_unique], '|', i.[has_filter]) FROM sys.indexes i JOIN sys.tables t ON t.[object_id] = i.[object_id] WHERE t.[name] IN ('ReportBaselines', 'ReportBaselineMetrics') AND i.[name] IS NOT NULL
UNION ALL SELECT CONCAT('trg|', [name], '|', [is_disabled]) FROM sys.triggers WHERE [name] IN ('TR_ReportBaselines_Guard', 'TR_ReportBaselineMetrics_Guard')
UNION ALL SELECT CONCAT('mig|', COUNT(*)) FROM [__EFMigrationsHistory]");

    private async Task<List<string>> EnabledGuardsAsync() =>
        (await RowsAsync("SELECT [name] AS [Value] FROM sys.triggers WHERE [name] IN ('TR_ReportBaselines_Guard', 'TR_ReportBaselineMetrics_Guard') AND [is_disabled] = 0")).OrderBy(n => n, StringComparer.Ordinal).ToList();

    private static readonly string[] BothGuards = ["TR_ReportBaselineMetrics_Guard", "TR_ReportBaselines_Guard"];

    /// <summary>Runs the dev script (no shell string: each argument separately) and returns its exit code and output.</summary>
    private static async Task<(int Exit, string Output)> ScriptAsync(params string[] args)
    {
        var psi = new ProcessStartInfo("powershell.exe") { UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true, CreateNoWindow = true, WorkingDirectory = RepoRoot };
        // -File would read the bracketed repository path as a wildcard, so the script is called after Set-Location -LiteralPath (as the other script tests do);
        // every argument is a single-quoted literal.
        static string Quote(string v) => "'" + v.Replace("'", "''") + "'";
        var call = string.Join(" ", new[] { "-Server", Quote(AlveraTestEnvironment.SqlServer) }.Concat(args.Select(a => a.StartsWith('-') ? a : Quote(a))));
        var command = $"Set-Location -LiteralPath {Quote(RepoRoot)}; & ./scripts/dev/ReportBaselineDuplicates.ps1 {call}; exit $LASTEXITCODE";
        foreach (var a in new[] { "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", command }) psi.ArgumentList.Add(a);
        using var p = Process.Start(psi)!;
        var output = p.StandardOutput.ReadToEndAsync();
        var error = p.StandardError.ReadToEndAsync();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(120));
        await p.WaitForExitAsync(timeout.Token);
        return (p.ExitCode, await output + await error);
    }

    // ---- owner test 1 ----
    [Fact]
    public async Task A_clean_populated_clone_upgrades_with_both_guards_untouched_and_Up_Down_Up_holds()
    {
        await MigrateDownAsync();
        await SeedAsync("Spring", DateTimeOffset.Parse("2029-04-02T10:00:00Z"));
        await SeedAsync("Summer", DateTimeOffset.Parse("2029-04-02T11:00:00Z"));
        await SeedAsync("Spring", DateTimeOffset.Parse("2029-04-02T12:00:00Z"), from: new DateOnly(2029, 5, 1));   // same name, another period: not a duplicate
        var counts = await CountsAsync();

        await MigrateUpAsync();
        var first = await SchemaAsync();
        Assert.Contains("col|ReportBaselines|NameKey|1|1", first);
        Assert.Contains("idx|ReportBaselines|UX_ReportBaselines_NameKey_Period|1|0", first);   // unique and NOT filtered (brief §7: an ordinary unique index)
        Assert.Equal(1, await ScalarAsync<int>("SELECT CAST([is_persisted] AS int) AS [Value] FROM sys.computed_columns WHERE [object_id] = OBJECT_ID('ReportBaselines') AND [name] = 'NameKey'"));
        Assert.Equal(BothGuards, await EnabledGuardsAsync());
        Assert.Equal(counts, await CountsAsync());
        Assert.Equal(new[] { "SPRING", "SPRING", "SUMMER" }, (await RowsAsync("SELECT [NameKey] AS [Value] FROM [ReportBaselines]")).Order(StringComparer.Ordinal));

        await MigrateDownAsync();
        Assert.DoesNotContain(await SchemaAsync(), r => r.Contains("NameKey", StringComparison.Ordinal));
        Assert.Equal(BothGuards, await EnabledGuardsAsync());
        Assert.Equal(counts, await CountsAsync());
        await MigrateUpAsync();
        Assert.Equal(first, await SchemaAsync());
        Assert.Equal(counts, await CountsAsync());
    }

    // ---- owner test 2 ----
    [Fact]
    public async Task Duplicates_refuse_the_upgrade_with_51315_and_the_frozen_text_and_nothing_changes()
    {
        await MigrateDownAsync();
        await SeedAsync("Quarter One", DateTimeOffset.Parse("2029-04-02T10:00:00Z"));
        await SeedAsync("  quarter ONE ", DateTimeOffset.Parse("2029-04-02T11:00:00Z"));   // the same key: trimmed, any case
        var schema = await SchemaAsync();
        var counts = await CountsAsync();

        var refused = await Assert.ThrowsAsync<SqlException>(MigrateUpAsync);
        Assert.Equal(51315, refused.Number);
        Assert.Equal("Upgrade refused: duplicate report baselines exist (code report_baseline_duplicates). Nothing was changed. Run the duplicate report.", refused.Message);
        Assert.DoesNotContain("uarter", refused.Message, StringComparison.OrdinalIgnoreCase);   // no name, id or count in the error
        Assert.Equal(schema, await SchemaAsync());
        Assert.Equal(counts, await CountsAsync());
        Assert.Contains("THROW 51315, 'Upgrade refused: duplicate report baselines exist (code report_baseline_duplicates). Nothing was changed. Run the duplicate report.', 1;", BaselineNameKeyUnique.Backstop);
    }

    // ---- owner test 3 ----
    [Fact]
    public async Task The_diagnostic_names_keys_and_ids_lists_20_of_21_groups_with_the_exact_total_and_logs_only_code_and_count()
    {
        await MigrateDownAsync();
        var clean = await RunCheckAsync();
        Assert.Null(clean.Report.Code);
        Assert.Equal(0, clean.Report.TotalGroups);
        Assert.Empty(clean.Report.Groups);

        var expected = new Dictionary<string, List<Guid>>();
        for (var g = 0; g < 21; g++)
        {
            var name = $"Group {g:D2}";
            var a = await SeedAsync(name, DateTimeOffset.Parse("2029-04-02T10:00:00Z").AddMinutes(g), metrics: 1);
            var b = await SeedAsync(name.ToLowerInvariant() + " ", DateTimeOffset.Parse("2029-04-02T12:00:00Z").AddMinutes(g), metrics: 1);
            expected[name.ToUpperInvariant()] = [a, b];   // the older first: the order cleanup keeps
        }
        await SeedAsync("Not a duplicate", DateTimeOffset.Parse("2029-04-02T09:00:00Z"));

        var (report, log) = await RunCheckAsync();
        Assert.Equal(BaselineNameKey.DuplicatesCode, report.Code);
        Assert.Equal(21, report.TotalGroups);
        Assert.Equal(20, report.Groups.Count);
        Assert.Equal(expected.Keys.Order(StringComparer.Ordinal).Take(20), report.Groups.Select(g => g.NameKey));
        Assert.All(report.Groups, g => { Assert.Equal(From, g.PeriodFrom); Assert.Equal(To, g.PeriodTo); Assert.Equal(expected[g.NameKey], g.BaselineIds); });
        var line = Assert.Single(log.Messages);
        Assert.Contains("code=report_baseline_duplicates duplicate_groups=21", line);
        Assert.DoesNotContain("GROUP 0", line, StringComparison.OrdinalIgnoreCase);   // no baseline name (the names are "Group 00".."Group 20")
        Assert.DoesNotContain(expected.Values.First()[0].ToString(), line);
    }

    /// <summary>Review R01 (steps 1-4): STRING_AGG over nvarchar(36) would stop at 4,000 characters (109 ids). 150 baselines in ONE group, seeded in one
    /// set-based statement: the diagnostic and the script's report-only mode return every id, in cleanup order (SetAtUtc, then Id).</summary>
    [Fact]
    public async Task One_group_of_150_baselines_returns_every_id_in_cleanup_order_from_the_diagnostic_and_the_script()
    {
        await MigrateDownAsync();
        await SqlAsync(@"WITH [n] AS (SELECT TOP (150) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS [i] FROM sys.all_objects)
INSERT INTO [ReportBaselines] ([Id], [Name], [PeriodFrom], [PeriodTo], [PeriodStartUtc], [PeriodEndUtc], [TimeZoneId], [AsOfUtc], [IdempotencyKey], [SetByUserId], [SetAtUtc])
SELECT NEWID(), CONCAT(N'Big', REPLICATE(N' ', [i] % 3)), {0}, {1}, {2}, {3}, 'UTC', {4}, CONCAT('big-', [i]), {5}, DATEADD(second, [i], {6}) FROM [n]",
            From, To, new DateTimeOffset(From.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero), new DateTimeOffset(To.AddDays(1).ToDateTime(TimeOnly.MinValue), TimeSpan.Zero),
            new DateTimeOffset(To.AddDays(2).ToDateTime(TimeOnly.MinValue), TimeSpan.Zero), _user, DateTimeOffset.Parse("2029-04-02T10:00:00Z"));
        var expected = (await RowsAsync("SELECT CONVERT(nvarchar(36), [Id]) AS [Value] FROM [ReportBaselines] ORDER BY [SetAtUtc], [Id]")).Select(Guid.Parse).ToList();
        Assert.Equal(150, expected.Count);

        var (report, _) = await RunCheckAsync();
        Assert.Equal(1, report.TotalGroups);
        Assert.Equal(expected, Assert.Single(report.Groups).BaselineIds);

        var script = await ScriptAsync("-Database", DatabaseName);
        Assert.Equal(0, script.Exit);
        var line = Assert.Single(script.Output.Split('\n'), l => l.Contains("ids (kept first):", StringComparison.Ordinal));
        Assert.Equal(expected, line[(line.IndexOf("ids (kept first): ", StringComparison.Ordinal) + "ids (kept first): ".Length)..].Trim().Split(',').Select(Guid.Parse));
    }

    private async Task<(BaselineDuplicateReport Report, CapturingLogger<ReportBaselineDuplicateCheck> Log)> RunCheckAsync()
    {
        var log = new CapturingLogger<ReportBaselineDuplicateCheck>();
        await using var db = Fixture.CreateContext();
        return (await new ReportBaselineDuplicateCheck(db, log).RunAsync(default), log);
    }

    [Fact]
    public void The_dev_script_runs_byte_for_byte_the_same_duplicate_query_as_the_diagnostic()
    {
        var text = File.ReadAllText(Path.Combine(RepoRoot, "scripts", "dev", "ReportBaselineDuplicates.ps1")).Replace("\r\n", "\n");
        var match = Regex.Match(text, @"# BEGIN DUPLICATE QUERY[^\n]*\n\$ReportSql = @'\n(?<sql>.*?)\n'@\n# END DUPLICATE QUERY", RegexOptions.Singleline);
        Assert.True(match.Success, "the script's duplicate query markers are missing");
        Assert.Equal(ReportBaselineDuplicateCheck.Sql.Replace("\r\n", "\n"), match.Groups["sql"].Value);
    }

    // ---- owner test 4 (Amendment 01 A3: only on this test's own new clone) ----
    [Fact]
    public async Task Cleanup_reports_first_rolls_back_an_injected_failure_with_both_guards_enabled_then_keeps_the_first_row_per_key_and_the_upgrade_succeeds()
    {
        var clone = DatabaseName;
        Assert.Matches("^AlveraTest_[0-9a-f]{32}$", clone);   // A3.2 (1): never an existing database
        await MigrateDownAsync();

        var tie = DateTimeOffset.Parse("2029-04-02T10:00:00Z");
        var a1 = await SeedAsync("Tie", tie, Guid.Parse("00000000-0000-0000-0000-0000000000aa"), metrics: 3);
        var a2 = await SeedAsync(" tie", tie, Guid.Parse("ff000000-0000-0000-0000-000000000001"), metrics: 3);   // the same SetAtUtc: SQL Server's uniqueidentifier order decides
        var b1 = await SeedAsync("Other", tie, metrics: 2);
        var b2 = await SeedAsync("other", tie.AddMinutes(1), metrics: 2);
        var keepTie = Guid.Parse((await RowsAsync($"SELECT TOP (1) CONVERT(nvarchar(36), [Id]) AS [Value] FROM [ReportBaselines] WHERE [Id] IN ('{a1}', '{a2}') ORDER BY [SetAtUtc], [Id]")).Single());
        var counts = await CountsAsync();
        Assert.Equal((4, 10), counts);

        // report-only first: the groups are named and nothing changes
        var report = await ScriptAsync("-Database", clone);
        Assert.Equal(0, report.Exit);
        Assert.Contains("duplicate groups: 2 (code report_baseline_duplicates)", report.Output);
        Assert.Equal(counts, await CountsAsync());

        // refusals before any delete statement
        Assert.Equal(2, (await ScriptAsync("-Database", clone, "-Delete")).Exit);
        Assert.Equal(2, (await ScriptAsync("-Database", clone, "-Delete", "-ConfirmDatabase", "AlveraDev")).Exit);
        Assert.Equal(2, (await ScriptAsync("-Database", clone, "-Delete", "-ConfirmDatabase", clone.ToUpperInvariant())).Exit);
        foreach (var forbidden in new[] { "AlveraDev", "AlveraManualX", "AlveraTest_" + new string('A', 32), "AlveraTest_abc" })
            Assert.Equal(2, (await ScriptAsync("-TestName", forbidden)).Exit);   // the pure name rule: no connection to those databases
        Assert.Equal(0, (await ScriptAsync("-TestName", clone)).Exit);
        Assert.Equal(counts, await CountsAsync());
        Assert.Equal(BothGuards, await EnabledGuardsAsync());

        // the failure path: an error after both guards are disabled rolls everything back
        var failed = await ScriptAsync("-Database", clone, "-Delete", "-ConfirmDatabase", clone, "-InjectFault", "AfterDisable");
        Assert.Equal(3, failed.Exit);
        Assert.Contains("rolled back", failed.Output);
        Assert.Contains("guard triggers: both enabled", failed.Output);
        Assert.Equal(counts, await CountsAsync());
        Assert.Equal(BothGuards, await EnabledGuardsAsync());

        // the success path
        var done = await ScriptAsync("-Database", clone, "-Delete", "-ConfirmDatabase", clone);
        Assert.Equal(0, done.Exit);
        Assert.Contains("deleted duplicate baselines: 2", done.Output);
        Assert.Contains("guard triggers: both enabled", done.Output);
        Assert.Equal(BothGuards, await EnabledGuardsAsync());
        var left = (await RowsAsync("SELECT CONVERT(nvarchar(36), [Id]) AS [Value] FROM [ReportBaselines]")).Select(Guid.Parse).ToHashSet();
        Assert.Equal(new HashSet<Guid> { keepTie, b1 }, left);                                // per key: the first by SetAtUtc, then Id in SQL Server's order (a tie in "Tie")
        Assert.Equal(5, await ScalarAsync<int>($"SELECT COUNT(*) AS [Value] FROM [ReportBaselineMetrics] WHERE [BaselineId] IN ('{keepTie}', '{b1}')"));   // the survivors keep their metrics
        Assert.Equal((2, 5), await CountsAsync());

        await MigrateUpAsync();
        Assert.Contains("idx|ReportBaselines|UX_ReportBaselines_NameKey_Period|1|0", await SchemaAsync());
    }

    [Fact]
    public async Task On_a_SetAtUtc_tie_cleanup_keeps_the_first_id_in_SQL_Server_order_with_its_metrics()
    {
        var clone = DatabaseName;
        await MigrateDownAsync();
        var tie = DateTimeOffset.Parse("2029-04-02T10:00:00Z");
        var a = await SeedAsync("Tie", tie, Guid.Parse("00000000-0000-0000-0000-0000000000aa"), metrics: 3);
        var b = await SeedAsync("tie", tie, Guid.Parse("ff000000-0000-0000-0000-000000000001"), metrics: 1);
        var keep = Guid.Parse((await RowsAsync($"SELECT TOP (1) CONVERT(nvarchar(36), [Id]) AS [Value] FROM [ReportBaselines] ORDER BY [SetAtUtc], [Id]")).Single());
        Assert.NotEqual(a.CompareTo(b) < 0 ? a : b, keep);   // SQL Server orders uniqueidentifier by its last bytes first, unlike .NET: the rule is the database's

        var run = await ScriptAsync("-Database", clone, "-Delete", "-ConfirmDatabase", clone);
        Assert.True(run.Exit == 0, run.Output);
        Assert.Equal(new[] { keep }, (await RowsAsync("SELECT CONVERT(nvarchar(36), [Id]) AS [Value] FROM [ReportBaselines]")).Select(Guid.Parse));
        Assert.Equal(keep == a ? 3 : 1, await ScalarAsync<int>("SELECT COUNT(*) AS [Value] FROM [ReportBaselineMetrics]"));
        Assert.Equal(BothGuards, await EnabledGuardsAsync());
    }
}
