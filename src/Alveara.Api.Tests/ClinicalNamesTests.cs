using Alveara.Api.Architecture.Clinical;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 5 (F-143): the import and export histories name a person by the shared actor-name rule (<see cref="ClinicalNames.ResolveAsync"/>: staff display name,
/// else username, or "Deployment Administrator") and say "Unknown staff member" only when no account exists. Both history tables have a foreign key to the
/// account, so a real database cannot hold a missing account; this proves the fallback on the mapping step itself. The resolution order is proven against the
/// database by ExportHistoryServiceTests and ImportIntakeServiceTests.
/// </summary>
public class ClinicalNamesTests
{
    private static readonly Guid Profiled = Guid.NewGuid(), Unprofiled = Guid.NewGuid(), Deployment = Guid.NewGuid(), Missing = Guid.NewGuid();
    private static readonly IReadOnlyDictionary<Guid, string> Resolved = new Dictionary<Guid, string>
    {
        [Profiled] = "Dr. Okafor", [Unprofiled] = "admin-1", [Deployment] = ClinicalNames.DeploymentAdministrator,
    };

    [Fact]
    public void A_person_the_rule_resolved_keeps_that_name()
    {
        Assert.Equal("Dr. Okafor", ClinicalNames.NameOrUnknown(Resolved, Profiled));
        Assert.Equal("admin-1", ClinicalNames.NameOrUnknown(Resolved, Unprofiled));
        Assert.Equal("Deployment Administrator", ClinicalNames.NameOrUnknown(Resolved, Deployment));
    }

    [Fact]
    public void Only_an_id_with_no_account_is_an_unknown_staff_member()
    {
        Assert.Equal("Unknown staff member", ClinicalNames.NameOrUnknown(Resolved, Missing));
        Assert.Equal("Unknown staff member", ClinicalNames.NameOrUnknown(new Dictionary<Guid, string>(), Profiled));
        Assert.Equal(ClinicalNames.Fallback, ClinicalNames.Name(Resolved, Missing));            // the shared rule's own fallback elsewhere is unchanged
    }
}
