using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;
using Microsoft.AspNetCore.Authorization;

namespace Alveara.Api.Architecture.Identity;

/// <summary>
/// ALV-N033 (brief 4.5): marks the only signed-in actions a session may use while its account is in MFA recovery and the session is NOT the live bound session.
/// The set is frozen and a test asserts it exactly: <c>GET /api/auth/permissions</c>, <c>GET /api/auth/csrf-token</c>, <c>POST /api/auth/mfa/recovery/verify</c>
/// and <c>POST /api/auth/logout</c>.
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class AllowedWhileMfaRecoveryVerificationRequiredAttribute : Attribute;

/// <summary>
/// ALV-N033 (brief 4.5): the MFA recovery gate, registered after the password-change gate and before the enrolment gate. The cookie check decides per request
/// (<see cref="ClassifyAsync"/>): an account in recovery whose request comes from the live bound session gets the existing enrolment gate (its route set includes
/// enrol and confirm); any other session of that account gets THIS gate, which refuses every endpoint that needs a signed-in user and is not marked
/// <see cref="AllowedWhileMfaRecoveryVerificationRequiredAttribute"/>, with 403 <c>mfa_recovery_verification_required</c> and one
/// <see cref="AuditEventTypes.MfaRecoveryVerificationRequiredRefusal"/> row per session. Anonymous endpoints are untouched.
/// Failure behaviour: as the enrolment gate - a failed audit write is logged with its class and the request is still refused.
/// </summary>
public sealed class MfaRecoveryGateMiddleware(RequestDelegate next, ILogger<MfaRecoveryGateMiddleware> logger)
{
    public const string ItemKey = "alveara.mfa_recovery_verification_required";
    public const string ErrorCode = "mfa_recovery_verification_required";

    public async Task InvokeAsync(HttpContext context)
    {
        var endpoint = context.GetEndpoint();
        if (context.Items.ContainsKey(ItemKey)
            && endpoint?.Metadata.GetMetadata<IAuthorizeData>() is not null
            && endpoint.Metadata.GetMetadata<AllowedWhileMfaRecoveryVerificationRequiredAttribute>() is null)
        {
            await GateRefusalAudit.RecordOncePerSessionAsync(context, AuditEventTypes.MfaRecoveryVerificationRequiredRefusal,
                "A request was refused because the account is in MFA recovery and this session has not verified the recovery code.", logger, "mfa_recovery_gate_audit_failed");
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            context.Response.Headers.CacheControl = "no-store";
            await context.Response.WriteAsJsonAsync(new { error = ErrorCode });
            return;
        }
        await next(context);
    }

    /// <summary>
    /// Called from the cookie check with the flags its query already read. Sets at most one of the two gate keys: the recovery key for a session of an account in
    /// recovery that is not the live bound session, otherwise the enrolment key when the account must enrol (the bound session, or an ordinary forced enrolment).
    /// The session id comes from the principal being validated (<see cref="HttpContext.User"/> is not set yet at that point).
    /// Precedence (brief 4.6): an account in recovery that must also change its password gets NEITHER key - the password-change gate alone governs, so only its
    /// routes answer. The change re-issues the session without that flag, and from the next request the recovery gate applies: verification is still required
    /// before enrolment.
    /// </summary>
    public static async Task ClassifyAsync(HttpContext http, AlveraDbContext db, System.Security.Claims.ClaimsPrincipal principal, Guid userId, bool mustEnrollMfa, bool mfaRecoveryRequired,
        bool mustChangePassword)
    {
        if (mfaRecoveryRequired && mustChangePassword) return;
        if (mfaRecoveryRequired)
        {
            var now = http.RequestServices.GetService<IPracticeClock>()?.UtcNow ?? DateTimeOffset.UtcNow;
            var live = await MfaRecoveryService.IsLiveBoundSessionAsync(db, userId, SessionCookies.SessionIdOf(principal), now, http.RequestAborted);
            if (!live)
            {
                http.Items[ItemKey] = true;
                return;
            }
        }
        if (mustEnrollMfa) http.Items[MfaEnrollmentGateMiddleware.ItemKey] = true;
    }
}
