using System.Security.Cryptography;

namespace Alveara.Api.Architecture.Identity;

/// <summary>ALV-N033 (brief 5.1, D-3): why an administrator reset or reissued. A closed list; there is no free text anywhere in the request or the audit.</summary>
public enum MfaResetReason { DeviceLostOrStolen, DeviceReplacedOrReset, AuthenticatorAppRemoved, SuspectedCompromise }

/// <summary>ALV-N033 (brief 5.1): how the administrator confirmed, in person, that the employee is who they say.</summary>
public enum MfaRecoveryVerificationMethod { InPersonPhotoId, InPersonKnownToAdministrator }

public enum MfaRecoveryHandoffKind { Reset, Reissue }

public enum MfaRecoveryVoidReason { Attempts, Reissued }

/// <summary>
/// ALV-N033 (brief 4.2): one in-person recovery code issued by an administrator reset or reissue. Only the SHA-256 of the code is stored. At most one row per account
/// is current (not completed, not voided): the filtered unique index <c>UX_MfaRecoveryHandoffs_OneCurrent</c> is the backstop.
/// <list type="bullet">
/// <item>Issued: not verified, before <see cref="ExpiresAtUtc"/>, not voided.</item>
/// <item>Verified: <see cref="VerifiedAtUtc"/> set and <see cref="BoundSessionId"/> names the one session that may enrol, until <see cref="BindingExpiresAtUtc"/>
/// or that session ends.</item>
/// <item>Completed: enrolment confirmed in the bound session. Voided: five wrong codes, or a reissue.</item>
/// </list>
/// </summary>
public class MfaRecoveryHandoff
{
    public Guid Id { get; set; }
    public Guid UserAccountId { get; set; }
    public required string CodeHash { get; set; }
    public DateTimeOffset IssuedAtUtc { get; set; }
    public DateTimeOffset ExpiresAtUtc { get; set; }
    public Guid IssuedByUserAccountId { get; set; }
    public MfaResetReason ReasonCode { get; set; }
    public MfaRecoveryVerificationMethod VerificationMethod { get; set; }
    public MfaRecoveryHandoffKind Kind { get; set; }
    public int FailedAttempts { get; set; }
    public DateTimeOffset? VerifiedAtUtc { get; set; }
    public Guid? BoundSessionId { get; set; }
    public DateTimeOffset? BindingExpiresAtUtc { get; set; }
    public DateTimeOffset? CompletedAtUtc { get; set; }
    public DateTimeOffset? VoidedAtUtc { get; set; }
    public MfaRecoveryVoidReason? VoidReason { get; set; }
}

/// <summary>ALV-N033 (brief 4.3, D-7): the recovery code itself and its fixed limits.</summary>
public static class MfaRecoveryHandoffCode
{
    /// <summary>32 characters with no 0, 1, I or O, so a code read aloud or from paper cannot be mistaken.</summary>
    public const string Alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    public const int Length = 12;
    public const int MaxFailedAttempts = 5;
    public static readonly TimeSpan Lifetime = TimeSpan.FromHours(24);
    public static readonly TimeSpan BindingLifetime = TimeSpan.FromMinutes(30);

    /// <summary>A new code from the cryptographic generator, grouped for reading: <c>K7MP-V4TX-9RDC</c> (about 60 bits).</summary>
    public static string Generate()
    {
        var chars = new char[Length];
        for (var i = 0; i < Length; i++) chars[i] = Alphabet[RandomNumberGenerator.GetInt32(Alphabet.Length)];
        var raw = new string(chars);
        return $"{raw[..4]}-{raw[4..8]}-{raw[8..]}";
    }

    /// <summary>Upper case, spaces and hyphens removed: what the employee types is compared in the same form the code was hashed in.</summary>
    public static string Normalize(string? code) =>
        new((code ?? string.Empty).ToUpperInvariant().Where(c => c is not (' ' or '-' or '\t')).ToArray());

    /// <summary>The stored form: SHA-256 of the normalized code. The code has high entropy, so no slow hash is needed (the setup-token pattern).</summary>
    public static string Hash(string? code) => DeploymentSetupService.Hash(Normalize(code));
}
