using System.Text.Json.Serialization;
using Alveara.Api.Architecture.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Alveara.Api.Controllers;

/// <summary>ALV-N035: the private part of a staff profile. Present in a response only for a caller holding ManagePracticeConfiguration AND ManageUsers.</summary>
public sealed record StaffPrivateView(string? Phone, string? Email, string? DateOfBirth, string? EmergencyContactName, string? EmergencyContactRelationship, string? EmergencyContactPhone);

/// <summary>
/// ALV-N035 (brief section 5): the staff profile as the configuration routes return it. <see cref="Private"/> is omitted from the JSON (absent, not null)
/// unless the caller may see it; the values are never copied into the response otherwise. <see cref="MissingFields"/> names fields, never values.
/// </summary>
public sealed record StaffView(
    Guid Id, string DisplayName, bool DisplayNameKept, string? FirstName, string? MiddleInitial, string? LastName, string? JobTitle, Guid? UserAccountId, bool IsActive,
    string? CredentialLabel, string? LicenseNumber, string? LicenseJurisdiction, string? Npi, bool HasPhoto, string? PhotoSha256, bool ProfileComplete,
    IReadOnlyList<string> MissingFields, string RowVersion,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] StaffPrivateView? Private)
{
    public static StaffView From(StaffProfile s, bool includePrivate)
    {
        var missing = StaffProfileInput.MissingFields(s);
        return new StaffView(s.Id, s.DisplayName, StaffProfileInput.HasLegacyName(s), s.FirstName, s.MiddleInitial?.Trim(), s.LastName, s.JobTitle, s.UserAccountId, s.IsActive,
            s.CredentialLabel, s.LicenseNumber, s.LicenseJurisdiction, s.Npi, s.PhotoBlobId is not null, s.PhotoSha256, missing.Count == 0, missing,
            Convert.ToBase64String(s.RowVersion), includePrivate ? PrivateOf(s) : null);
    }

    public static StaffPrivateView PrivateOf(StaffProfile s) => new(s.Phone, s.Email, s.DateOfBirth?.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture),
        s.EmergencyContactName, s.EmergencyContactRelationship, s.EmergencyContactPhone);
}

/// <summary>
/// ALV-N035 (brief section 3.1, acceptance 6): a staff request naming a field the record does not have (an old <c>displayName</c>, or <c>ssn</c>) is
/// refused with 400 <c>unknown_field</c> before the action runs, instead of being dropped. Runs ahead of the [ApiController] model-state filter.
/// The request records carry <c>[JsonUnmappedMemberHandling(Disallow)]</c>, which makes the binder record the error this filter turns into the answer.
/// </summary>
public sealed class RefuseUnknownFieldsAttribute : ActionFilterAttribute
{
    public RefuseUnknownFieldsAttribute() => Order = -3000;

    public override void OnActionExecuting(ActionExecutingContext context)
    {
        var unknown = context.ModelState.Values.SelectMany(v => v.Errors)
            .FirstOrDefault(e => (e.Exception?.Message ?? e.ErrorMessage).Contains("could not be mapped", StringComparison.Ordinal));
        if (unknown is not null)
            context.Result = new BadRequestObjectResult(new { error = "unknown_field", message = "The request has a field this form does not accept." });
    }
}
