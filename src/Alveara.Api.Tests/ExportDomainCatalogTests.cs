using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Xunit;
using Alveara.Api.Architecture.Patients.Merge;
using Alveara.Api.Architecture.Patients.Portability.Package;
using Alveara.Api.Data;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-018-C01: the export catalog (<see cref="ExportDomainCatalog"/>) is compared with the database model, so "an export package says what it contains and what it leaves out" is a checked fact. The tests FAIL when a
/// table is added, renamed or removed, when a table that holds a patient id is left out of the package, or when something is excluded without a reason, until the catalog says what the export does about it. They need no
/// database: they read the model.
/// </summary>
public class ExportDomainCatalogTests
{
    private static readonly IModel Model = new AlveraDbContext(new DbContextOptionsBuilder<AlveraDbContext>().UseSqlServer("Server=.;Database=ExportDomainCatalogModelOnly;Trusted_Connection=True").Options).Model;

    private static IReadOnlyList<string> ModelTables() => Model.GetEntityTypes().Select(e => e.GetTableName()).Where(t => t is not null).Select(t => t!).Distinct().Order().ToList();

    [Fact]
    public void Every_table_of_the_model_is_named_in_the_catalog_exactly_once()
    {
        var named = ExportDomainCatalog.AllTables.ToList();

        Assert.Equal(named.Count, named.Distinct().Count());                                                   // no table is in two places
        Assert.Empty(ModelTables().Except(named));                                                             // no table is forgotten
        Assert.Empty(named.Except(ModelTables()));                                                             // no name is stale
    }

    /// <summary>
    /// ALV-N029 R01 follow-up (AC-8): the two sign-in theme rotation tables are tables of the model and each is named exactly once in the catalog. Focused on
    /// ALV-N029's tables only, so it does not depend on the completeness test above (which failed while U-107 was open; fixed in ALV-N028 Step 0).
    /// </summary>
    [Theory]
    [InlineData("LoginThemeRotationEntries")]
    [InlineData("LoginThemeRotationEpochs")]
    public void The_sign_in_theme_rotation_tables_are_named_in_the_catalog_exactly_once(string table)
    {
        Assert.Contains(table, ModelTables());
        Assert.Equal(1, ExportDomainCatalog.AllTables.Count(t => t == table));
    }

    /// <summary>U-107 (ALV-N028 Step 0): the two staff-only tables are excluded in their decided groups and never part of a patient package.</summary>
    [Theory]
    [InlineData("MfaRecoveryHandoffs", "accounts_and_credentials")]
    [InlineData("UserPreferences", "system_operations")]
    public void The_staff_only_tables_are_excluded_in_their_decided_group(string table, string group)
    {
        Assert.Contains(table, ModelTables());
        Assert.Contains(table, Assert.Single(ExportDomainCatalog.Excluded, g => g.Key == group).Tables);
        Assert.DoesNotContain(table, ExportDomainCatalog.IncludedTables);
        Assert.DoesNotContain(table, ExportDomainCatalog.LookupTables);
    }

    [Fact]
    public void Every_table_that_holds_a_patient_id_is_in_a_domain_the_package_carries()
    {
        var carried = ExportDomainCatalog.IncludedTables.ToHashSet();

        foreach (var table in PatientOwnedData.Tables.Concat(PatientOwnedData.Bookkeeping))
            Assert.True(carried.Contains(table), $"{table} holds a patient id but is not in a domain the package carries");
        // ALV-N026 S8 (U-020/U-022): a patient-id column is carried, or it is a named exception whose export handling excludes it (and then it is in an excluded group: PatientIdExceptionTests)
        var excluded = PatientIdExceptions.All.Where(x => x.Export == ExceptionExportHandling.ExcludeFromPatientExport).Select(x => $"{x.Table}.{x.Column}").ToHashSet();
        foreach (var entity in Model.GetEntityTypes().Where(e => e.GetTableName() is not null))
            foreach (var column in entity.GetProperties().Where(p => p.Name.EndsWith("PatientId", StringComparison.Ordinal)))
                Assert.True(carried.Contains(entity.GetTableName()!) != excluded.Contains($"{entity.GetTableName()}.{column.Name}"),
                    $"{entity.GetTableName()}.{column.Name} must be either in a domain the package carries or a named exception excluded from export, not both and not neither");
    }

    [Fact]
    public void Every_exclusion_has_a_reason_and_every_domain_a_stable_key_and_a_title()
    {
        Assert.All(ExportDomainCatalog.Excluded, g =>
        {
            Assert.Matches("^[a-z_]+$", g.Key);
            Assert.True(g.Reason.Length >= 40, $"{g.Key}: the reason must say why in words");
            Assert.NotEmpty(g.Tables);
        });
        Assert.All(ExportDomainCatalog.Domains, d =>
        {
            Assert.Matches("^[a-z_]+$", d.Key);                                                                // becomes data/<key>.json
            Assert.False(string.IsNullOrWhiteSpace(d.Title));
            Assert.NotEmpty(d.Tables);
        });
        var keys = ExportDomainCatalog.Domains.Select(d => d.Key).Concat(ExportDomainCatalog.Excluded.Select(g => g.Key)).ToList();
        Assert.Equal(keys.Count, keys.Distinct().Count());
    }

    [Fact]
    public void A_table_that_holds_credentials_or_keys_is_never_in_a_domain_the_package_carries()
    {
        var secretColumns = new[] { "PasswordHash", "MfaSecret", "TokenHash", "CodeHash", "SecretKey", "Salt" };
        var carried = ExportDomainCatalog.IncludedTables.Concat(ExportDomainCatalog.LookupTables).ToHashSet();

        foreach (var entity in Model.GetEntityTypes().Where(e => e.GetTableName() is not null && carried.Contains(e.GetTableName()!)))
            foreach (var property in entity.GetProperties())
                Assert.False(secretColumns.Any(s => property.Name.Contains(s, StringComparison.OrdinalIgnoreCase)),
                    $"{entity.GetTableName()}.{property.Name} looks like a secret but its table is in the package");
    }

    [Fact]
    public void The_catalog_names_the_domains_and_exclusion_groups_the_manifest_will_report_today()
    {
        // not a limit: the first three tests are the guard. This pins what the package was designed against, so a change is noticed in review.
        Assert.Equal(19, ExportDomainCatalog.Domains.Count);
        Assert.Equal(5, ExportDomainCatalog.Excluded.Count);
    }
}
