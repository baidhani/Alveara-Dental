namespace Alveara.Api.Architecture.Identity;

/// <summary>
/// ALV-N033: a refused MFA recovery step. <see cref="Code"/> is the stable API code, <see cref="StatusCode"/> its HTTP status. Codes (brief sections 4.4, 5 and 6):
/// <c>actor_mfa_required</c> 403, <c>mfa_not_enabled</c> 409, <c>mfa_recovery_not_required</c> 409, <c>mfa_recovery_not_pending</c> 409,
/// <c>mfa_recovery_code_invalid</c> 400, <c>mfa_recovery_expired</c> 410, <c>mfa_recovery_verification_required</c> 409, <c>mfa_enrollment_state_changed</c> 409,
/// <c>mfa_recovery_unavailable</c> 503.
/// </summary>
public sealed class MfaRecoveryException(string code, string message, int statusCode) : Exception(message)
{
    public string Code { get; } = code;
    public int StatusCode { get; } = statusCode;

    public const string ActorMfaRequired = "actor_mfa_required";
    public const string MfaNotEnabled = "mfa_not_enabled";
    public const string NotRequired = "mfa_recovery_not_required";
    public const string NotPending = "mfa_recovery_not_pending";
    public const string CodeInvalid = "mfa_recovery_code_invalid";
    public const string Expired = "mfa_recovery_expired";
    public const string VerificationRequired = "mfa_recovery_verification_required";
    public const string EnrollmentStateChanged = "mfa_enrollment_state_changed";
    public const string Unavailable = "mfa_recovery_unavailable";

    internal static MfaRecoveryException ActorNeedsMfa() => new(ActorMfaRequired, "Set up your own authenticator before resetting another account's MFA.", 403);
    internal static MfaRecoveryException NotEnabled() => new(MfaNotEnabled, "This account has no active authenticator to reset.", 409);
    internal static MfaRecoveryException NotInRecovery() => new(NotRequired, "This account is not in MFA recovery.", 409);
    internal static MfaRecoveryException NothingPending() => new(NotPending, "There is no recovery code waiting to be used. Ask your administrator for a new code.", 409);
    internal static MfaRecoveryException WrongCode() => new(CodeInvalid, "That recovery code is not correct.", 400);
    internal static MfaRecoveryException CodeExpired() => new(Expired, "That recovery code has expired. Ask your administrator for a new code.", 410);
    internal static MfaRecoveryException NeedsVerification() => new(VerificationRequired, "Enter the recovery code from your administrator first.", 409);
    internal static MfaRecoveryException StateChanged() => new(EnrollmentStateChanged, "Your account changed while setting up the authenticator. Start again.", 409);
    internal static MfaRecoveryException ServiceUnavailable() => new(Unavailable, "Recovery could not be completed right now. Try again in a moment.", 503);
}

/// <summary>ALV-N033 target rules (brief section 3.2); the codes are recorded on the refusal row.</summary>
public static class MfaResetTargetRules
{
    public const string SelfReset = "self_mfa_reset";
    public const string DeploymentAdministratorConsoleOnly = "deployment_administrator_console_recovery_only";
    public const string RequiresDeploymentAdministrator = "mfa_reset_requires_deployment_administrator";

    /// <summary>Returns the failed rule, or null when the actor may reset the target's MFA.</summary>
    public static string? Evaluate(UserAccount actor, UserAccount target, bool targetIsPracticeOwner)
    {
        if (actor.Id == target.Id) return SelfReset;
        if (target.AccountKind == AccountKind.DeploymentAdministrator) return DeploymentAdministratorConsoleOnly;
        var actorIsDeploymentAdministrator = actor.AccountKind == AccountKind.DeploymentAdministrator && !actor.IsDisabled;
        if ((targetIsPracticeOwner || target.Role == Role.Admin) && !actorIsDeploymentAdministrator) return RequiresDeploymentAdministrator;
        return null;
    }
}

/// <summary>What the administrator sends with a reset or reissue (brief section 5.1). The controller has already validated the two enums.</summary>
public sealed record MfaRecoveryRequest(string? CurrentPassword, string? MfaCode, MfaResetReason ReasonCode, MfaRecoveryVerificationMethod VerificationMethod);

/// <summary>The reset answer: <c>Changed = false</c> (account already in recovery) carries no code.</summary>
public sealed record MfaResetResult(bool Changed, string? RecoveryCode, DateTimeOffset? ExpiresAtUtc);

/// <summary>The reissue answer.</summary>
public sealed record MfaReissueResult(string RecoveryCode, DateTimeOffset ExpiresAtUtc);

/// <summary>A committed verification: the controller signs the cookie for exactly this session (brief 4.4 b).</summary>
public sealed record MfaRecoveryVerified(UserAccount Account, Guid SessionId, DateTimeOffset SessionExpiresAtUtc);

/// <summary>The account row as read under the recovery lock (account first, then handoff, then sessions).</summary>
public sealed record AccountRecoveryLock(Guid SecurityStamp, bool MfaRecoveryRequired);

/// <summary>The derived handoff states (brief section 4.3), computed from the row at the service clock.</summary>
public enum MfaRecoveryHandoffState { Issued, Expired, Voided, Bound, Lapsed, Completed }

/// <summary>
/// ALV-N033 (brief section 7): the account list's <c>mfaState</c> - a label only, no secret, code or count. Enabled | NotSetUp | RecoveryCodeIssued (code waiting,
/// not expired) | RecoveryInProgress (code verified, enrolment not finished) | RecoveryCodeExpiredOrVoid (in recovery with no usable code: expired, voided or missing).
/// </summary>
public static class MfaStates
{
    public static string Of(bool mfaEnabled, bool mfaRecoveryRequired, DateTimeOffset? currentVerifiedAtUtc, DateTimeOffset? currentExpiresAtUtc, DateTimeOffset now)
    {
        if (!mfaRecoveryRequired) return mfaEnabled ? "Enabled" : "NotSetUp";
        if (currentVerifiedAtUtc is not null) return "RecoveryInProgress";
        if (currentExpiresAtUtc is { } expires && expires > now) return "RecoveryCodeIssued";
        return "RecoveryCodeExpiredOrVoid";
    }
}

/// <summary>Thrown only by the test hooks, to inject a fault inside a recovery transaction.</summary>
public sealed class MfaRecoveryTestFaultException() : Exception("Injected test fault.");
