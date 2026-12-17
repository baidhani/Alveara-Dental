using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace Alveara.Api.Architecture.Scheduling;

/// <summary>
/// ALV-N036 (brief rev3 section 3.1): the fingerprint of a replace request, over what the caller SENT (never the resolved defaults), so a later change to a default - a type's default
/// length, the original's room, start or note - can never turn an identical retry into a refusal. Optional fields that were absent or null are the marker <c>omitted</c>; the start stays
/// practice-local text (no UTC conversion, so a time-zone setting change cannot alter it). Each part is written as <c>&lt;length&gt;:&lt;value&gt;</c> and the parts are joined with
/// <c>|</c>: the length prefix makes the encoding unambiguous whatever characters a reason or note contains. The reason and note are hashed, never logged.
/// </summary>
internal static class ReplaceFingerprint
{
    public const string Omitted = "omitted";

    public static string Compute(Guid originalId, Guid appointmentTypeId, Guid providerId, int? durationMinutes, Guid? operatoryId, DateTime? startLocal, string reason, string? notes)
    {
        string[] parts =
        [
            Id(originalId), Id(appointmentTypeId), Id(providerId),
            durationMinutes?.ToString(CultureInfo.InvariantCulture) ?? Omitted,
            operatoryId is { } o ? Id(o) : Omitted,
            startLocal is { } s ? LocalText(s) : Omitted,
            Text(reason),
            notes is null ? Omitted : "text:" + Text(notes),
        ];
        var joined = string.Join("|", parts.Select(p => $"{p.Length.ToString(CultureInfo.InvariantCulture)}:{p}"));
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(joined)));
    }

    /// <summary>The practice-local start as submitted: minutes, plus seconds only when there are any.</summary>
    public static string LocalText(DateTime local) =>
        local.ToString(local.Second == 0 ? "yyyy-MM-ddTHH:mm" : "yyyy-MM-ddTHH:mm:ss", CultureInfo.InvariantCulture);

    /// <summary>Trimmed, CRLF as LF (the same normalisation the stored reason and note get).</summary>
    public static string Text(string value) => value.Replace("\r\n", "\n").Trim();

    private static string Id(Guid id) => id.ToString("D").ToLowerInvariant();
}
