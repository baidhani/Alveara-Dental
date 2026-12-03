using Alveara.Api.Architecture.Identity;

namespace Alveara.Api.Architecture.Configuration;

/// <summary>The three specialty fields of a provider request (Addendum 05 rev 4, section 4.1): the new coded pair and the legacy text.</summary>
public sealed record SpecialtyRequest(string? Code, string? CustomText, string? Legacy)
{
    /// <summary>A request that sends only the legacy text (the form every existing caller uses).</summary>
    public static SpecialtyRequest FromLegacy(string? specialty) => new(null, null, specialty);
}

/// <summary>
/// ALV-N027 slice 6 Part B (Addendum 05 rev 4, section 5): who may be a provider, and the refusals for a provider that needs review. Eligible means
/// the staff profile has an account whose role is Dentist or Hygienist; a staff profile without an account is ineligible. Needs-review is worked out
/// when read, from the current account and role, never stored. Callers must load <c>StaffProfile.UserAccount</c>.
/// </summary>
public static class ProviderEligibility
{
    public const string IneligibleMessage = "Only a dentist or hygienist can be a provider. Give this staff member a Dentist or Hygienist account first.";
    public const string NeedsReviewMessage = "This provider needs review: only a dentist or hygienist can be a provider. Change the staff member's account role to Dentist or Hygienist first.";

    public static bool IsEligible(StaffProfile? staff) => staff?.UserAccount is { Role: Role.Dentist or Role.Hygienist };

    public static bool NeedsReview(ProviderProfile provider) => !IsEligible(provider.StaffProfile);

    /// <summary>Creating a provider profile for an ineligible staff profile: 400, reported on <c>staffProfileId</c>.</summary>
    public static ConfigurationException Ineligible() =>
        new("provider_role_ineligible", IneligibleMessage, 400, new Dictionary<string, string> { ["staffProfileId"] = IneligibleMessage });

    /// <summary>A specialty edit or a reactivation of a provider that needs review: 409.</summary>
    public static ConfigurationException NeedsReviewRefusal() => new("provider_needs_review", NeedsReviewMessage, 409);

    /// <summary>
    /// Resolves the request with <see cref="SpecialtyCatalogueV1.Resolve"/>. On refusal, the first error (code, then custom text, then legacy)
    /// gives the top-level code and message, and <c>fieldErrors</c> carries every field's message.
    /// </summary>
    public static (string Code, string? CustomText) ResolveSpecialty(SpecialtyRequest request)
    {
        var r = SpecialtyCatalogueV1.Resolve(request.Code, request.CustomText, request.Legacy);
        if (r.Succeeded) return (r.Code!, r.CustomText);
        var first = r.Errors[0];
        throw new ConfigurationException(first.Code, first.Message, 400, r.Errors.ToDictionary(e => e.Field, e => e.Message));
    }
}
