using Alveara.Api.Architecture.Identity;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N035 (brief section 2.2, acceptance 3): <c>AddStaffProfileFields</c> through the real migrator. Existing profiles (0, 1 and many) keep every value
/// byte for byte, DisplayName included; the new columns are empty; DisplayName is no longer unique; a second run changes nothing. The rollback refuses
/// (51320, naming the names) while two profiles share a name, changing nothing, and succeeds once they do not, restoring the unique index.
/// </summary>
public class StaffProfileMigrationTests : IClassFixture<TestDatabaseFixture>
{
    private const string Previous = "20261210181828_AddPracticeSetupProgress";
    private const string OldColumns = "[Id], [UserAccountId], [DisplayName], [CreatedAtUtc], [IsActive], [JobTitle], [CredentialLabel], [LicenseNumber], [LicenseJurisdiction], [Npi], [RowVersion]";
    private readonly TestDatabaseFixture _fixture;

    public StaffProfileMigrationTests(TestDatabaseFixture fixture) => _fixture = fixture;

    private async Task MigrateToAsync(string? target)
    {
        await using var db = _fixture.CreateContext();
        if (target is null) await db.Database.MigrateAsync();
        else await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target);
    }

    private async Task<string> SnapshotAsync()
    {
        await using var db = _fixture.CreateContext();
        return string.Concat(await db.Database.SqlQueryRaw<string>(
            $"SELECT ISNULL((SELECT {OldColumns} FROM [StaffProfiles] ORDER BY [Id] FOR JSON PATH, INCLUDE_NULL_VALUES), N'[]') AS [Value]").ToListAsync());
    }

    private async Task<int> ScalarAsync(string sql)
    {
        await using var db = _fixture.CreateContext();
        return await db.Database.SqlQueryRaw<int>(sql).SingleAsync();
    }

    private Task<int> ColumnCountAsync() => ScalarAsync("SELECT COUNT(*) AS [Value] FROM sys.columns WHERE object_id = OBJECT_ID('StaffProfiles') AND name IN ('FirstName','Phone','PhotoBlobId','DisplayNameDerived')");
    private Task<int> UniqueNameIndexAsync() => ScalarAsync("SELECT COUNT(*) AS [Value] FROM sys.indexes WHERE object_id = OBJECT_ID('StaffProfiles') AND name = 'IX_StaffProfiles_DisplayName' AND is_unique = 1");

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(3)]
    public async Task Existing_profiles_keep_every_value_the_new_columns_are_empty_and_a_second_run_changes_nothing(int rows)
    {
        await MigrateToAsync(Previous);
        Assert.Equal(0, await ColumnCountAsync());
        var existing = await ScalarAsync("SELECT COUNT(*) AS [Value] FROM [StaffProfiles]");
        await using (var db = _fixture.CreateContext())
        {
            for (var i = 0; i < rows; i++)
                await db.Database.ExecuteSqlInterpolatedAsync($@"INSERT INTO [StaffProfiles] ([Id], [DisplayName], [CreatedAtUtc], [IsActive], [JobTitle], [CredentialLabel], [LicenseNumber], [LicenseJurisdiction], [Npi])
                    VALUES ({Guid.NewGuid()}, {$"Dr Ünïcode Legacy {i} {Guid.NewGuid():N}"}, {DateTimeOffset.UtcNow}, {i % 2 == 0}, {(i == 1 ? null : "Hygienist")}, {"DDS"}, {"LIC-" + i}, {"Texas"}, {"123456789" + i})");
        }
        var before = await SnapshotAsync();
        Assert.Equal(existing + rows, await ScalarAsync("SELECT COUNT(*) AS [Value] FROM [StaffProfiles]"));

        await MigrateToAsync(null);
        Assert.Equal(before, await SnapshotAsync());
        Assert.Equal(4, await ColumnCountAsync());
        Assert.Equal(0, await UniqueNameIndexAsync());
        await using (var db = _fixture.CreateContext())
        {
            var all = await db.StaffProfiles.AsNoTracking().ToListAsync();
            Assert.All(all, s => Assert.True(s.FirstName is null && s.LastName is null && s.Phone is null && s.Email is null && s.DateOfBirth is null
                && s.EmergencyContactName is null && s.PhotoBlobId is null && s.DisplayNameDerived is null));
            Assert.All(all, s => Assert.True(StaffProfileInput.HasLegacyName(s)));
        }

        var applied = await ScalarAsync("SELECT COUNT(*) AS [Value] FROM [__EFMigrationsHistory]");
        await MigrateToAsync(null);                                                                          // the second run
        Assert.Equal(before, await SnapshotAsync());
        Assert.Equal(applied, await ScalarAsync("SELECT COUNT(*) AS [Value] FROM [__EFMigrationsHistory]"));
    }

    [Fact]
    public async Task The_rollback_refuses_while_names_are_shared_changes_nothing_and_succeeds_once_they_are_not()
    {
        await MigrateToAsync(null);
        var a = Guid.NewGuid();
        var b = Guid.NewGuid();
        await using (var db = _fixture.CreateContext())
        {
            db.StaffProfiles.AddRange(
                new StaffProfile { Id = a, DisplayName = "Shared Name Test", CreatedAtUtc = DateTimeOffset.UtcNow },
                new StaffProfile { Id = b, DisplayName = "Shared Name Test", CreatedAtUtc = DateTimeOffset.UtcNow, FirstName = "Shared", LastName = "Test", Phone = "555-010-0100" });
            await db.SaveChangesAsync();
        }
        var before = await SnapshotAsync();

        var refused = await Assert.ThrowsAsync<SqlException>(() => MigrateToAsync(Previous));
        Assert.Equal(51320, refused.Number);
        Assert.Contains("Shared Name Test", refused.Message);
        Assert.Equal(before, await SnapshotAsync());
        Assert.Equal(4, await ColumnCountAsync());
        await using (var db = _fixture.CreateContext())
            Assert.Equal("555-010-0100", await db.StaffProfiles.Where(s => s.Id == b).Select(s => s.Phone).SingleAsync());

        await using (var db = _fixture.CreateContext())
            await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE [StaffProfiles] SET [DisplayName] = N'Shared Name Test 2' WHERE [Id] = {b}");
        await MigrateToAsync(Previous);
        Assert.Equal(0, await ColumnCountAsync());
        Assert.Equal(1, await UniqueNameIndexAsync());
        await MigrateToAsync(null);
        Assert.Equal(4, await ColumnCountAsync());
    }
}
