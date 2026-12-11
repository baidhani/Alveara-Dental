using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Controllers;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N035 (brief section 8): one shared builder for staff requests, so tests written against the old display-name request keep their shape. A display
/// name "First [Middle ...] Last" is split at its last space into first and last name, so the derived display name equals it; a one-word name gets the last
/// name "Member". Every request carries a valid phone, because phone is required on create.
/// </summary>
internal static class TestStaffFields
{
    public const string Phone = "555-010-0100";

    public static StaffNameFields Names(string displayName)
    {
        var name = displayName.Trim();
        var at = name.LastIndexOf(' ');
        return at <= 0 ? new StaffNameFields(name, null, "Member") : new StaffNameFields(name[..at], null, name[(at + 1)..]);
    }

    public static StaffPrivateFields Private(string phone = Phone) => new(phone, null, null, null);

    public static AddStaffMemberRequest Request(string displayName, string? jobTitle, string? username, string? role, bool? practiceOwner = null)
    {
        var n = Names(displayName);
        return new AddStaffMemberRequest(n.FirstName, n.MiddleInitial, n.LastName, jobTitle, username, role, Phone, PracticeOwner: practiceOwner);
    }

    /// <summary>An ordinary details edit (no private group): stored private values are kept.</summary>
    public static SaveStaffRequest Save(string displayName, string? jobTitle, Guid? userAccountId, string? rowVersion)
    {
        var n = Names(displayName);
        return new SaveStaffRequest(n.FirstName, n.MiddleInitial, n.LastName, jobTitle, null, rowVersion, userAccountId);
    }

    public static Task<StaffMemberResult> CreateAsync(this StaffMemberService service, string displayName, string? jobTitle, string? username, string? role,
        string? idempotencyKey, Guid actor, CancellationToken ct, bool practiceOwner = false) =>
        service.CreateAsync(Names(displayName), Private(), jobTitle, username, role, idempotencyKey, actor, ct, practiceOwner);

    public static Task<StaffProfile> UpdateStaffDetailsAsync(this StaffProviderService service, Guid id, string? displayName, string? jobTitle, string? rowVersion,
        Guid actor, CancellationToken ct) =>
        service.UpdateStaffDetailsAsync(id, displayName is null ? null : Names(displayName), null, jobTitle, rowVersion, actor, ct);
}
