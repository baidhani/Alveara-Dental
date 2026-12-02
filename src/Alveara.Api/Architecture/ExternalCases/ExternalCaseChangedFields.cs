namespace Alveara.Api.Architecture.ExternalCases;

/// <summary>
/// ALV-N027 slice 5 Part E (N27-S5-14, Q-5br; owner ruling: a fixed field-name allowlist, never values): what an edit of a referral or a lab case changed,
/// named for the case history. Only fields whose stored value changed are named, from a fixed allowlist in a fixed order; a value is never written.
/// The text goes into the <c>Edited</c> event's note ("Changed: due date, shade."). The audit text is unchanged.
/// </summary>
public static class ExternalCaseChangedFields
{
    /// <summary>A referral's fields, in their fixed order.</summary>
    public static readonly IReadOnlyList<string> ReferralFields = ["referred to", "reason", "due date", "visit", "notes"];

    /// <summary>A lab case's fields, in their fixed order.</summary>
    public static readonly IReadOnlyList<string> LabFields = ["laboratory", "what is made", "due date", "tooth", "treatment plan item", "material", "shade", "notes"];

    public sealed record ReferralValues(Guid PartyId, string Reason, DateOnly? DueOn, Guid? EncounterId, string? Notes);
    public sealed record LabValues(Guid PartyId, string Title, DateOnly? DueOn, string? ToothKey, Guid? TreatmentPlanItemId, string? Material, string? Shade, string? Notes);

    public static IReadOnlyList<string> Referral(ReferralValues before, ReferralValues after) => Pick(ReferralFields,
        before.PartyId != after.PartyId, !Same(before.Reason, after.Reason), before.DueOn != after.DueOn, before.EncounterId != after.EncounterId, !Same(before.Notes, after.Notes));

    public static IReadOnlyList<string> Lab(LabValues before, LabValues after) => Pick(LabFields,
        before.PartyId != after.PartyId, !Same(before.Title, after.Title), before.DueOn != after.DueOn, !Same(before.ToothKey, after.ToothKey),
        before.TreatmentPlanItemId != after.TreatmentPlanItemId, !Same(before.Material, after.Material), !Same(before.Shade, after.Shade), !Same(before.Notes, after.Notes));

    /// <summary>The history note: "Changed: a, b." - or null when nothing changed (the service refuses an edit that changes nothing).</summary>
    public static string? Note(IReadOnlyList<string> fields) => fields.Count == 0 ? null : "Changed: " + string.Join(", ", fields) + ".";

    private static bool Same(string? a, string? b) => string.Equals(a, b, StringComparison.Ordinal);

    private static IReadOnlyList<string> Pick(IReadOnlyList<string> names, params bool[] changed)
    {
        if (changed.Length != names.Count) throw new ArgumentException("One flag per field.", nameof(changed));
        var picked = new List<string>();
        for (var i = 0; i < names.Count; i++) if (changed[i]) picked.Add(names[i]);
        return picked;
    }
}
