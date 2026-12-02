namespace Alveara.Api.Architecture.Recall;

/// <summary>
/// ALV-N027 slice 5 Part D2 (F-136, Addendum 04 revision 4 §5): the value-free audit text of a patient's recall plan. A change names only the fields whose
/// stored value changed, from a fixed allowlist in a fixed order, never a value and never the patient id (the patient is the audit entry's id). Reading is
/// strict: only the exact new format, allowlisted names, the fixed order and no duplicates give field names; anything else - including every legacy,
/// value-bearing text - is treated as legacy and gives <c>null</c>. Legacy text is never parsed.
/// </summary>
public static class RecallAuditText
{
    public const string Interval = "interval";
    public const string OptOut = "opt-out";
    public const string OptOutReason = "opt-out reason";

    /// <summary>The allowlist, in its fixed order.</summary>
    public static readonly IReadOnlyList<string> Fields = [Interval, OptOut, OptOutReason];

    private const string Prefix = "Recall plan changed. Fields: ";
    private const string Suffix = ".";
    private const string Separator = ", ";

    /// <summary>The text of a reset (no values, no patient id).</summary>
    public const string Reset = "Recall plan reset to the practice default.";

    /// <summary>The fields whose stored value differs between the old plan (null when there was none) and the new one, in the fixed order.</summary>
    public static IReadOnlyList<string> Changed((int? IntervalDays, bool OptedOut, string? Reason)? old, (int? IntervalDays, bool OptedOut, string? Reason) now)
    {
        var (oldInterval, oldOptedOut, oldReason) = old ?? (null, false, null);
        var changed = new List<string>(3);
        if (oldInterval != now.IntervalDays) changed.Add(Interval);
        if (oldOptedOut != now.OptedOut) changed.Add(OptOut);
        if (!string.Equals(oldReason, now.Reason, StringComparison.Ordinal)) changed.Add(OptOutReason);
        return changed;
    }

    /// <summary>The audit text of a change. <paramref name="fields"/> must be a non-empty, ordered subset of <see cref="Fields"/>.</summary>
    public static string Format(IReadOnlyList<string> fields)
    {
        if (fields.Count == 0 || !IsOrderedSubset(fields)) throw new ArgumentException("The recall audit names one or more allowlisted fields, in order.", nameof(fields));
        return Prefix + string.Join(Separator, fields) + Suffix;
    }

    /// <summary>The field names of an exact new-format text; <c>null</c> for anything else (a legacy row, an unknown, duplicated, reordered or malformed token).</summary>
    public static IReadOnlyList<string>? Parse(string? details)
    {
        if (details is null || !details.StartsWith(Prefix, StringComparison.Ordinal) || !details.EndsWith(Suffix, StringComparison.Ordinal)) return null;
        var body = details[Prefix.Length..^Suffix.Length];
        if (body.Length == 0) return null;
        var tokens = body.Split(Separator);
        if (!IsOrderedSubset(tokens)) return null;
        return Format(tokens) == details ? tokens : null;                                                // round-trips exactly: no stray spaces or separators
    }

    private static bool IsOrderedSubset(IReadOnlyList<string> tokens)
    {
        var last = -1;
        foreach (var token in tokens)
        {
            var at = -1;
            for (var i = 0; i < Fields.Count; i++) if (string.Equals(Fields[i], token, StringComparison.Ordinal)) { at = i; break; }
            if (at <= last) return false;                                                                // unknown (-1), duplicated or out of order
            last = at;
        }
        return true;
    }
}
