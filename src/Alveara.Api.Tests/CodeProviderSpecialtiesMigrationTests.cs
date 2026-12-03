using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Migrations;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 6 Part B step 2, migration <c>CodeProviderSpecialties</c> (Addendum 05 revision 4, review R04), through the real migrator on a clone.
/// The C#/SQL parity proof (one case list through <see cref="SpecialtyCatalogueV1"/> and through the migration's frozen SQL, compared byte for byte),
/// the executed W construction and the stored CHECK definitions, the exact count-report sentence, the refused legacy blank value, guard 51314,
/// the constraint refusals, and Up -> Down -> Up. The base fixture already holds two providers ("General dentistry" on Dentist accounts).
/// </summary>
public class CodeProviderSpecialtiesMigrationTests : SafetyTestBase
{
    private const string ThisMigration = "_CodeProviderSpecialties";
    private static readonly int[] FrozenW = [9, 10, 11, 12, 13, 32, 133, 160, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8232, 8233, 8239, 8287, 12288];

    private static string SourceDirectory([CallerFilePath] string path = "") => Path.GetDirectoryName(path)!;

    private async Task SqlAsync(string sql, params object[] args) { await using var db = Fixture.CreateContext(); await db.Database.ExecuteSqlRawAsync(sql, args); }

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

    private async Task MigrateDownAsync() { var target = await MigrationBeforeThisAsync(); await using var db = Fixture.CreateContext(); await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target); }
    private async Task MigrateUpAsync() { await using var db = Fixture.CreateContext(); await db.Database.MigrateAsync(); }

    /// <summary>A provider (with its own staff profile and, unless <paramref name="role"/> is null, its own account) written straight to the pre-migration schema.</summary>
    private async Task<Guid> SeedAsync(string legacy, int? role = 0)
    {
        var provider = Guid.NewGuid();
        var staff = Guid.NewGuid();
        Guid? user = role is null ? null : Guid.NewGuid();
        if (user is not null)
        {
            await SqlAsync("INSERT INTO [UserAccounts] ([Id], [Username], [Role], [CreatedAtUtc], [SessionTimeoutMinutes]) VALUES ({0}, {1}, {2}, SYSDATETIMEOFFSET(), 15)", user, $"seed-{user:N}", role!);
        }
        await SqlAsync("INSERT INTO [StaffProfiles] ([Id], [DisplayName], [UserAccountId], [CreatedAtUtc]) VALUES ({0}, {1}, {2}, SYSDATETIMEOFFSET())", staff, $"Seed Person {provider:N}", new SqlParameter("@seedUser", System.Data.SqlDbType.UniqueIdentifier) { Value = (object?)user ?? DBNull.Value });
        await SqlAsync("INSERT INTO [ProviderProfiles] ([Id], [StaffProfileId], [Specialty], [CreatedAtUtc]) VALUES ({0}, {1}, {2}, SYSDATETIMEOFFSET())", provider, staff, legacy);
        return provider;
    }

    /// <summary>Code and custom text of one provider, the text as its stored bytes (hex) so nothing is hidden by collation or display.</summary>
    private async Task<string> CodedAsync(Guid provider) => (await RowsAsync(
        $"SELECT [SpecialtyCode] + N'|' + ISNULL(CONVERT(nvarchar(max), CAST([SpecialtyCustomText] AS varbinary(max)), 1), N'NULL') AS [Value] FROM [ProviderProfiles] WHERE [Id] = '{provider}'")).Single();

    private static string Expected(string legacy)
    {
        var standard = SpecialtyCatalogueV1.MatchStandard(legacy);
        if (standard is not null) return standard + "|NULL";
        var bytes = System.Text.Encoding.Unicode.GetBytes(SpecialtyCatalogueV1.Trim(legacy));
        return "CUSTOM|0x" + Convert.ToHexString(bytes);
    }

    private Task<List<string>> ProviderColumnsAsync() => RowsAsync(
        "SELECT c.[name] COLLATE DATABASE_DEFAULT + N'|' + t.[name] COLLATE DATABASE_DEFAULT + N'|' + CAST(c.[max_length] AS nvarchar(10)) + N'|' + CAST(c.[is_nullable] AS nvarchar(1)) AS [Value] " +
        "FROM sys.columns c JOIN sys.types t ON t.[user_type_id] = c.[user_type_id] WHERE c.[object_id] = OBJECT_ID(N'[ProviderProfiles]') AND c.[name] LIKE N'Specialty%' ORDER BY c.[name]");

    private Task<List<string>> ConstraintsAsync() => RowsAsync(
        "SELECT [name] COLLATE DATABASE_DEFAULT + N'|' + CAST([is_disabled] AS nvarchar(1)) + CAST([is_not_trusted] AS nvarchar(1)) AS [Value] FROM sys.check_constraints WHERE [parent_object_id] = OBJECT_ID(N'[ProviderProfiles]') ORDER BY [name]");

    /// <summary>Every provider row with its specialty columns as bytes, whichever schema is current.</summary>
    private async Task<List<string>> ProviderContentsAsync()
    {
        var cols = (await ProviderColumnsAsync()).Select(c => c.Split('|')[0]).ToList();
        var parts = string.Join(" + N'|' + ", cols.Select(c => $"ISNULL(CONVERT(nvarchar(max), CAST([{c}] AS varbinary(max)), 1), N'NULL')"));
        return await RowsAsync($"SELECT CONVERT(nvarchar(36), [Id]) + N'|' + {parts} AS [Value] FROM [ProviderProfiles] ORDER BY [Id]");
    }

    private Task<List<string>> AuditAsync() => RowsAsync(
        "SELECT CONVERT(nvarchar(36), [Id]) + N'|' + [EventType] + N'|' + ISNULL([EntityType], N'-') + N'|' + CONVERT(nvarchar(36), [TargetUserAccountId]) + N'|' + ISNULL(CONVERT(nvarchar(36), [PerformedByUserAccountId]), N'-') + N'|' + ISNULL([Reason], N'-') + N'|' + [Details] AS [Value] " +
        "FROM [AuditLogEntries] WHERE [EventType] = N'ProviderSpecialtiesCoded' ORDER BY [TimestampUtc], [Id]");

    private Task<List<string>> HistoryAsync() => RowsAsync("SELECT [MigrationId] AS [Value] FROM [__EFMigrationsHistory] WHERE [MigrationId] LIKE N'%" + ThisMigration + "'");

    private static SqlException SqlError(Exception e) => Assert.IsType<SqlException>(e is SqlException ? e : e.InnerException);

    // ---------- C#/SQL parity ----------

    public static IEnumerable<string> ParityCases()
    {
        foreach (var e in SpecialtyCatalogueV1.Entries.Where(e => e.Code != SpecialtyCatalogueV1.Custom))
        {
            foreach (var name in e.Aliases.Prepend(e.Label))
            {
                yield return name;
                yield return name.ToUpperInvariant();
                yield return name.ToLowerInvariant();
                yield return string.Concat(name.Select((c, i) => i % 2 == 0 ? char.ToUpperInvariant(c) : char.ToLowerInvariant(c)));
            }
        }
        yield return "  General   Dentistry  ";
        yield return "General\tDentistry";
        yield return "Dental\r\nHygiene";
        yield return "\u00A0\u3000Oral surgeon\u2028";
        yield return "General\u00A0Dentistry";
        yield return "General\u2003Dentistry";
        yield return "General\u3000Dentistry";
        yield return "General\u0085Dentistry";
        yield return "General\u200BDentistry";
        yield return "\uFEFFGeneral";
        yield return "P\u00E9diatric dentistry";
        yield return "Endodont\u00EDcs";
        yield return "Per\u0131odontist";
        yield return "Pro\u017Fthodonti\u017Ft";
        yield return "\uFF27\uFF25\uFF2E\uFF25\uFF32\uFF21\uFF2C";
        yield return "Genral Dentistry";
        yield return "x";
        yield return " Sleep \t medicine\u00A0";
        yield return new string('z', 79) + "y";
        yield return "Other / custom specialty";
        yield return "GEN";
    }

    [Fact]
    public async Task Every_parity_case_gives_the_same_code_and_custom_text_in_CSharp_and_in_the_migration_SQL()
    {
        await MigrateDownAsync();
        var seeded = new List<(Guid Id, string Legacy)>();
        foreach (var legacy in ParityCases()) seeded.Add((await SeedAsync(legacy), legacy));
        await MigrateUpAsync();
        var differences = new List<string>();
        foreach (var (id, legacy) in seeded)
        {
            var sql = await CodedAsync(id);
            var cs = Expected(legacy);
            if (sql != cs) differences.Add($"[{string.Join(" ", legacy.Select(c => ((int)c).ToString("X4")))}] C#={cs} SQL={sql}");
        }
        Assert.True(differences.Count == 0, string.Join(Environment.NewLine, differences));
        Assert.True(seeded.Count >= 120, $"{seeded.Count} cases");
    }

    // ---------- W, the match expression and the stored constraints ----------

    [Fact]
    public async Task The_executed_W_construction_and_both_stored_constraints_give_the_frozen_25_code_points_in_order()
    {
        var w = await RowsAsync("SELECT CONVERT(nvarchar(max), CAST(" + CodeProviderSpecialties.WhitespaceSql + " AS varbinary(max)), 1) AS [Value]");
        var bytes = Convert.FromHexString(w.Single()[2..]);
        Assert.Equal(FrozenW, Enumerable.Range(0, bytes.Length / 2).Select(i => bytes[2 * i] | (bytes[2 * i + 1] << 8)).ToArray());

        var definition = (await RowsAsync("SELECT [definition] AS [Value] FROM sys.check_constraints WHERE [name] = N'CK_ProviderProfiles_SpecialtyCustom'")).Single();
        Assert.Equal(FrozenW, Regex.Matches(definition, @"nchar\(\((\d+)\)\)|nchar\((\d+)\)", RegexOptions.IgnoreCase).Select(m => int.Parse(m.Groups[1].Success ? m.Groups[1].Value : m.Groups[2].Value)).ToArray());
        Assert.Equal(new[] { "CK_ProviderProfiles_SpecialtyCode|00", "CK_ProviderProfiles_SpecialtyCustom|00" }, await ConstraintsAsync());   // enabled and trusted
        Assert.Equal(CodeProviderSpecialties.WhitespaceSql, ProviderSpecialtyConstraints.WhitespaceSql);                                          // model and migration copies agree
        Assert.Equal(CodeProviderSpecialties.CodeCheck, ProviderSpecialtyConstraints.Code);
        Assert.Equal(CodeProviderSpecialties.CustomCheck, ProviderSpecialtyConstraints.Custom);
    }

    [Fact]
    public void The_WhitespaceSql_declaration_is_one_printable_ASCII_line_in_the_frozen_order_and_the_match_expression_is_section_2s()
    {
        var file = Directory.GetFiles(Path.Combine(SourceDirectory(), "..", "Alveara.Api", "Migrations"), "*" + ThisMigration + ".cs").Single();
        var line = Assert.Single(File.ReadAllText(file).Split('\n'), l => l.Contains("public const string WhitespaceSql", StringComparison.Ordinal)).TrimEnd('\r').Trim(' ');
        Assert.All(line, c => Assert.InRange(c, ' ', '~'));
        var m = Regex.Match(line, @"^public const string WhitespaceSql = ""CONCAT\(((?:NCHAR\(\d+\), )*NCHAR\(\d+\))\)"";$");
        Assert.True(m.Success, line);
        Assert.Equal(FrozenW, Regex.Matches(m.Groups[1].Value, @"NCHAR\((\d+)\)").Select(x => int.Parse(x.Groups[1].Value)).ToArray());

        var expression = Regex.Replace(CodeProviderSpecialties.MatchExpression, @"\s+", " ");
        Assert.Equal("k.MatchKey COLLATE Latin1_General_BIN2 NOT LIKE N'%[^ -~]%' AND UPPER(k.MatchKey COLLATE Latin1_General_BIN2) = UPPER(c.Term COLLATE Latin1_General_BIN2)", expression);
        Assert.Contains(CodeProviderSpecialties.MatchExpression, CodeProviderSpecialties.Populate);
    }

    // ---------- Count report, Down, Up again ----------

    [Fact]
    public async Task Up_writes_the_exact_value_free_count_sentence_Down_rebuilds_labels_and_custom_text_and_Up_again_appends_a_second_row()
    {
        await MigrateDownAsync();
        var hygiene = await SeedAsync("Hygiene", role: 1);
        var orth = await SeedAsync("Orthodontics", role: null);                  // no account: needs review
        var sleep = await SeedAsync(" Sleep  medicine ", role: 6);               // Admin: needs review
        var one = await SeedAsync("x", role: 0);
        var eighty = await SeedAsync(new string('q', 80), role: 0);
        var namesAndValues = (await RowsAsync("SELECT [DisplayName] AS [Value] FROM [StaffProfiles] UNION ALL SELECT [Username] FROM [UserAccounts] UNION ALL SELECT CONVERT(nvarchar(36), [Id]) FROM [ProviderProfiles] UNION ALL SELECT CONVERT(nvarchar(36), [Id]) FROM [StaffProfiles]")).ToList();
        Assert.Empty(await AuditAsync());

        await MigrateUpAsync();
        var audit = Assert.Single(await AuditAsync()).Split('|');
        Assert.Equal(new[] { "ProviderSpecialtiesCoded", "ProviderProfile", Guid.Empty.ToString(), "-", "-" }, audit[1..6]);
        var details = audit[6];
        Assert.Equal("Upgrade (ALV-N027 slice 6): provider specialties coded with catalogue version 1. GEN=2, HYG=1, ANES=0, DPH=0, ENDO=0, OMFP=0, OMFR=0, OMFS=0, OMED=0, OFP=0, ORTH=1, PED=0, PERIO=0, PROS=0, CUSTOM=3. Providers needing review: 2. Actor: system (upgrade).", details);
        foreach (var v in namesAndValues.Concat(["Sleep", "medicine", "Hygiene", "Orthodontics", new string('q', 80)])) Assert.DoesNotContain(v, details, StringComparison.OrdinalIgnoreCase);
        var coded = await ProviderContentsAsync();
        Assert.Equal("HYG|NULL", await CodedAsync(hygiene));
        Assert.Equal("CUSTOM|0x" + Convert.ToHexString(System.Text.Encoding.Unicode.GetBytes("Sleep  medicine")), await CodedAsync(sleep));

        await MigrateDownAsync();
        Assert.Equal(new[] { "Specialty|nvarchar|160|0" }, await ProviderColumnsAsync());
        Assert.Empty(await ConstraintsAsync());
        var restored = await RowsAsync($"SELECT [Specialty] AS [Value] FROM [ProviderProfiles] WHERE [Id] IN ('{hygiene}', '{orth}', '{sleep}', '{one}', '{eighty}') ORDER BY CASE [Id] WHEN '{hygiene}' THEN 1 WHEN '{orth}' THEN 2 WHEN '{sleep}' THEN 3 WHEN '{one}' THEN 4 ELSE 5 END");
        Assert.Equal(new[] { "Dental Hygiene", "Orthodontics and Dentofacial Orthopedics", "Sleep  medicine", "x", new string('q', 80) }, restored);
        Assert.Single(await AuditAsync());                                         // Down writes nothing and removes nothing

        await MigrateUpAsync();
        Assert.Equal(coded, await ProviderContentsAsync());                       // Up -> Down -> Up: the same codes and texts
        var both = await AuditAsync();
        Assert.Equal(2, both.Count);
        Assert.Equal(string.Join('|', audit), both[0]);                           // the first row is unchanged
        Assert.EndsWith(details, both[1]);
        Assert.Equal(new[] { "CK_ProviderProfiles_SpecialtyCode|00", "CK_ProviderProfiles_SpecialtyCustom|00" }, await ConstraintsAsync());
    }

    [Fact]
    public async Task An_empty_provider_table_writes_no_audit_row()
    {
        await MigrateDownAsync();
        await SqlAsync("DELETE FROM [ProviderBlockedTimes]; DELETE FROM [ProviderWeeklyAvailabilities]; DELETE FROM [ProviderProfiles];");   // test-only: no providers
        await MigrateUpAsync();
        Assert.Empty(await AuditAsync());
        Assert.Equal(new[] { "SpecialtyCode|nvarchar|32|0", "SpecialtyCustomText|nvarchar|200|1" }, await ProviderColumnsAsync());
    }

    // ---------- Refusals ----------

    [Theory]
    [InlineData("")]
    [InlineData(" \t\u00A0\u3000")]
    public async Task A_legacy_blank_value_refuses_the_whole_upgrade_with_547_and_changes_nothing(string blank)
    {
        await MigrateDownAsync();
        await SeedAsync("Hygiene", role: 1);
        await SeedAsync(blank);
        var columns = await ProviderColumnsAsync();
        var contents = await ProviderContentsAsync();
        var auditCount = (await RowsAsync("SELECT CAST(COUNT(*) AS nvarchar(20)) AS [Value] FROM [AuditLogEntries]")).Single();

        var e = SqlError(await Assert.ThrowsAnyAsync<Exception>(MigrateUpAsync));
        Assert.Equal(547, e.Number);
        Assert.Contains("CK_ProviderProfiles_SpecialtyCustom", e.Message);
        Assert.Equal(new[] { "Specialty|nvarchar|160|0" }, columns);
        Assert.Equal(columns, await ProviderColumnsAsync());                       // no new column, the old one still there
        Assert.Empty(await ConstraintsAsync());
        Assert.Equal(contents, await ProviderContentsAsync());
        Assert.Equal(auditCount, (await RowsAsync("SELECT CAST(COUNT(*) AS nvarchar(20)) AS [Value] FROM [AuditLogEntries]")).Single());
        Assert.Empty(await HistoryAsync());
    }

    [Fact]
    public async Task Down_refuses_with_51314_before_any_change_when_a_custom_text_is_longer_than_80_characters()
    {
        var provider = (await RowsAsync("SELECT TOP (1) CONVERT(nvarchar(36), [Id]) AS [Value] FROM [ProviderProfiles] ORDER BY [Id]")).Single();
        await SqlAsync("UPDATE [ProviderProfiles] SET [SpecialtyCode] = N'CUSTOM', [SpecialtyCustomText] = {0} WHERE [Id] = {1}", new string('w', 81), Guid.Parse(provider));
        var columns = await ProviderColumnsAsync();
        var contents = await ProviderContentsAsync();

        var e = SqlError(await Assert.ThrowsAnyAsync<Exception>(MigrateDownAsync));
        Assert.Equal(51314, e.Number);
        Assert.Equal("A custom provider specialty is longer than 80 characters; shorten it before rolling back.", e.Message);
        Assert.Equal(columns, await ProviderColumnsAsync());
        Assert.Equal(contents, await ProviderContentsAsync());
        Assert.Single(await HistoryAsync());

        await SqlAsync("UPDATE [ProviderProfiles] SET [SpecialtyCustomText] = {0} WHERE [Id] = {1}", new string('w', 80), Guid.Parse(provider));   // exactly 80: allowed
        await MigrateDownAsync();
        Assert.Equal(new string('w', 80), (await RowsAsync($"SELECT [Specialty] AS [Value] FROM [ProviderProfiles] WHERE [Id] = '{provider}'")).Single());
    }

    [Theory]
    [InlineData("XYZ", null)]
    [InlineData("gen", null)]
    [InlineData("Gen", null)]
    [InlineData(" GEN", null)]
    [InlineData("GEN ", null)]
    [InlineData("GEN\t", null)]
    [InlineData("GENX", null)]
    [InlineData("CUSTOM ", "Sleep medicine")]
    [InlineData("CUSTOM", null)]
    [InlineData("CUSTOM", "")]
    [InlineData("GEN", "Sleep medicine")]
    [InlineData("CUSTOM", " Sleep medicine")]
    [InlineData("CUSTOM", "Sleep medicine ")]
    [InlineData("CUSTOM", "Sleep medicine\u00A0")]
    [InlineData("CUSTOM", "Sleep medicine\t")]
    [InlineData("CUSTOM", "\u3000")]
    [InlineData("CUSTOM", "  ")]
    public async Task The_constraints_refuse_bad_rows(string code, string? text)
    {
        var provider = Guid.Parse((await RowsAsync("SELECT TOP (1) CONVERT(nvarchar(36), [Id]) AS [Value] FROM [ProviderProfiles] ORDER BY [Id]")).Single());
        var e = await Assert.ThrowsAnyAsync<Exception>(() => SqlAsync("UPDATE [ProviderProfiles] SET [SpecialtyCode] = {0}, [SpecialtyCustomText] = {1} WHERE [Id] = {2}", code, new SqlParameter("@text", System.Data.SqlDbType.NVarChar, 100) { Value = (object?)text ?? DBNull.Value }, provider));
        Assert.Equal(547, SqlError(e).Number);
        await SqlAsync("UPDATE [ProviderProfiles] SET [SpecialtyCode] = N'CUSTOM', [SpecialtyCustomText] = N'Sleep  medicine' WHERE [Id] = {0}", provider);   // control: a valid custom row is accepted
        await SqlAsync("UPDATE [ProviderProfiles] SET [SpecialtyCode] = N'CUSTOM', [SpecialtyCustomText] = N'x' WHERE [Id] = {0}", provider);                // one character: allowed in the database (migrated data), refused only by the API
    }
}
