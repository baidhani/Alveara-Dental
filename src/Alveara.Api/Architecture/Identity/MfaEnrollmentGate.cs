using System.Security.Claims;
using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;

namespace Alveara.Api.Architecture.Identity;

/// <summary>
/// ALV-N030-C02 (brief 19.5 item 4): marks the only signed-in actions a caller may use while its account must enrol MFA. The set is frozen and a test asserts
/// it exactly: <c>GET /api/auth/permissions</c>, <c>GET /api/auth/csrf-token</c>, <c>POST /api/auth/mfa/enroll</c>, <c>POST /api/auth/mfa/confirm</c> and
/// <c>POST /api/auth/logout</c>.
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class AllowedWhileMfaEnrollmentRequiredAttribute : Attribute;

/// <summary>
/// ALV-N030-C02 (brief 19.5 item 4): the server-side MFA enrolment gate, the same pattern as <see cref="PasswordChangeGateMiddleware"/> and registered after it
/// (the password-change gate runs first; a Deployment Administrator is created with <c>MustChangePassword = false</c>). The cookie check (Program.cs,
/// OnValidatePrincipal) reads <see cref="UserAccount.MustEnrollMfa"/> in the query it already makes and hands it over in <see cref="HttpContext.Items"/>; this
/// middleware refuses every endpoint that needs a signed-in user (carries <see cref="IAuthorizeData"/>) and is not marked
/// <see cref="AllowedWhileMfaEnrollmentRequiredAttribute"/>, with 403 <c>mfa_enrollment_required</c>. Anonymous endpoints keep their existing metadata and
/// behaviour: the gate neither blocks them nor gives them anything. One <see cref="AuditEventTypes.MfaEnrollmentRequiredRefusal"/> row is written per session.
/// The client's redirect to the MFA page is presentation only; this is the control.
/// Failure behaviour: if the audit write fails the request is still refused (the refusal is the control); the failure is logged with its class, not swallowed.
/// </summary>
public sealed class MfaEnrollmentGateMiddleware(RequestDelegate next, ILogger<MfaEnrollmentGateMiddleware> logger)
{
    public const string ItemKey = "alveara.must_enroll_mfa";
    public const string ErrorCode = "mfa_enrollment_required";

    public async Task InvokeAsync(HttpContext context)
    {
        var endpoint = context.GetEndpoint();
        if (context.Items.ContainsKey(ItemKey)
            && endpoint?.Metadata.GetMetadata<IAuthorizeData>() is not null
            && endpoint.Metadata.GetMetadata<AllowedWhileMfaEnrollmentRequiredAttribute>() is null)
        {
            await RecordOncePerSessionAsync(context);
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            context.Response.Headers.CacheControl = "no-store";
            await context.Response.WriteAsJsonAsync(new { error = ErrorCode });
            return;
        }
        await next(context);
    }

    private async Task RecordOncePerSessionAsync(HttpContext context)
    {
        if (!Guid.TryParse(context.User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return;
        var sid = SessionCookies.SessionIdOf(context.User);
        try
        {
            var db = context.RequestServices.GetRequiredService<AlveraDbContext>();
            // Keyed on the session id (or the account, for a cookie without one): at most one row per session in the normal case.
            var key = sid ?? userId;
            if (await db.AuditLogEntries.AnyAsync(a => a.EventType == AuditEventTypes.MfaEnrollmentRequiredRefusal && a.TargetUserAccountId == key, context.RequestAborted)) return;
            AuditService.Record(db, AuditEventTypes.MfaEnrollmentRequiredRefusal, entityType: sid is null ? "UserAccount" : "AuditSession", key, userId,
                "A request was refused because the account must set up multi-factor authentication first.");
            await db.SaveChangesAsync(context.RequestAborted);
        }
        catch (Exception ex) when (ex is DbUpdateException or InvalidOperationException or Microsoft.Data.SqlClient.SqlException)
        {
            logger.LogWarning("mfa_enrollment_gate_audit_failed {ErrorClass}", ex.GetType().Name);
        }
    }
}
