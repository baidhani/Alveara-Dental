using System.Reflection;
using Microsoft.Data.SqlClient;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N028 U-142: the owner classes moved onto <see cref="TestDatabaseFixture.InitializeOwnerAsync"/> really remove their clone when their setup fails.
/// Each class's own setup runs and then fails deliberately (<see cref="TestDatabaseFixture.FailOwnerSetupForTest"/>); the original exception must come out,
/// the class's database must be gone, and the count of fixture databases and files must be what it was (the databases already there are untouched).
/// </summary>
[Collection(ParallelismCollections.SerialServer)]
public class FixtureOwnerConvertedClassesTests
{
    private sealed class MarkerException(string message) : Exception(message);

    public static TheoryData<Type> ConvertedOwners =>
    [
        typeof(ApiFallbackBoundaryTests), typeof(DeploymentRecoveryTests), typeof(DeploymentSetupServiceTests), typeof(DeploymentSetupApiTests),
        typeof(MfaEnrollmentGateTests), typeof(MfaRecoveryFlowTests), typeof(OwnerInvariantAuditTests), typeof(PasswordChangeGateTests),
        typeof(PracticeOwnerCreationTests), typeof(PracticeOwnerInvariantTests), typeof(PracticeOwnerTransferTests), typeof(PracticeSetupWizardApiTests),
        typeof(StaffMemberAndOwnerTests), typeof(StaffProfileApiTests), typeof(StartupModeTests), typeof(TemporaryPasswordReissueApiTests),
    ];

    [Theory]
    [MemberData(nameof(ConvertedOwners))]
    public async Task A_converted_owner_whose_setup_fails_removes_its_clone_and_leaves_the_existing_databases(Type owner)
    {
        var databasesBefore = await DatabasesAsync();
        var filesBefore = FixtureFiles();
        var instance = (IAsyncLifetime)Activator.CreateInstance(owner)!;
        var fixture = FixtureOf(instance);
        var marker = new MarkerException($"{owner.Name} setup failed on purpose");

        TestDatabaseFixture.FailOwnerSetupForTest.Value = marker;
        Exception thrown;
        try { thrown = await Assert.ThrowsAsync<MarkerException>(instance.InitializeAsync); }
        finally { TestDatabaseFixture.FailOwnerSetupForTest.Value = null; }
        RemoveSetupFolders(instance);                                                   // the class's DisposeAsync would drop the clone a second time

        Assert.Same(marker, thrown);
        var database = new SqlConnectionStringBuilder(fixture.ConnectionString).InitialCatalog;
        Assert.StartsWith("AlveraTest_", database);
        Assert.DoesNotContain(database, await DatabasesAsync());
        Assert.Equal(databasesBefore, await DatabasesAsync());                          // every database that was there is still there, and nothing was added
        Assert.Equal(filesBefore, FixtureFiles());
    }

    private static TestDatabaseFixture FixtureOf(object instance)
    {
        for (var t = instance.GetType(); t is not null; t = t.BaseType)
        {
            var field = t.GetFields(BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public | BindingFlags.DeclaredOnly).SingleOrDefault(f => f.FieldType == typeof(TestDatabaseFixture));
            if (field is not null) return (TestDatabaseFixture)field.GetValue(instance)!;
        }
        throw new InvalidOperationException($"{instance.GetType().Name} has no TestDatabaseFixture field");
    }

    /// <summary>ApiFallbackBoundaryTests and StartupModeTests create folders in their setup; remove them and prove they are gone.</summary>
    private static void RemoveSetupFolders(object instance)
    {
        foreach (var name in new[] { "_root", "_clientDir" })
        {
            var field = instance.GetType().GetField(name, BindingFlags.Instance | BindingFlags.NonPublic);
            if (field?.GetValue(instance) is not string folder) continue;
            if (Directory.Exists(folder)) Directory.Delete(folder, recursive: true);
            Assert.False(Directory.Exists(folder));
        }
    }

    private static async Task<List<string>> DatabasesAsync()
    {
        await using var c = new SqlConnection(AlveraTestEnvironment.MasterConnectionString);
        await c.OpenAsync();
        await using var cmd = c.CreateCommand();
        cmd.CommandText = "SELECT name FROM sys.databases WHERE name LIKE 'AlveraTest[_]%' ORDER BY name";
        var names = new List<string>();
        await using var r = await cmd.ExecuteReaderAsync();
        while (await r.ReadAsync()) names.Add(r.GetString(0));
        return names;
    }

    private static List<string> FixtureFiles()
    {
        var (dataFile, _) = AlveraTestEnvironment.FilesOf("AlveraTest_" + new string('0', 32));
        var folder = Path.GetDirectoryName(dataFile)!;
        return Directory.Exists(folder) ? Directory.GetFiles(folder, "AlveraTest_*").Order().ToList() : [];
    }
}
