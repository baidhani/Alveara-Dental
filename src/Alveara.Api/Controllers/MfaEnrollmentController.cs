using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Data;

namespace Alveara.Api.Controllers;

/// <summary>
/// MFA enrolment, self-service, for the current signed-in user: start and confirm. Moved out of <see cref="AuthController"/> unchanged by ALV-N033 (that file was
/// over the 500-line ceiling); the routes are the same (<c>api/auth/mfa/enroll</c>, <c>api/auth/mfa/confirm</c>).
/// </summary>
[ApiController]
[Route("api/auth")]
public class MfaEnrollmentController(AccountService accountService, AlveraDbContext db, ILogger<Alveara.Api.Architecture.Auditing.AuditSessionStore> sessionLogger,
    ILogger<MfaEnrollmentController> logger) : ControllerBase
{
    [HttpPost("mfa/enroll")]
    [AllowedWhileMfaEnrollmentRequired]
    [Authorize]
    [RequireCsrfToken]
    [EnableRateLimiting("AuthAttempts")]
    public async Task<IActionResult> EnrollMfa([FromBody] EnrollMfaRequest? request, CancellationToken cancellationToken)
    {
        var userId = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        try
        {
            var (secret, recoveryCodes) = await accountService.BeginMfaEnrollmentAsync(userId, request?.CurrentPassword, cancellationToken, SessionCookies.SessionIdOf(User));
            // ALV-N030-C02 Stage 1 (19.3): additive fields - the provisioning link and its locally generated QR picture. Never logged or audited;
            // no-store so no cache keeps the secret.
            var username = await db.UserAccounts.AsNoTracking().Where(u => u.Id == userId).Select(u => u.Username).SingleAsync(cancellationToken);
            var otpauthUri = MfaProvisioning.BuildUri(username, secret);
            string qrSvg;
            try
            {
                qrSvg = MfaProvisioning.BuildQrSvg(otpauthUri);
            }
            catch (QrGenerationException ex)
            {
                // The class and the account id only; the link holds the secret and is never logged.
                logger.LogError("{Event} {ErrorClass} for account {AccountId}: {InnerClass}", "mfa_qr_generation_failed", "QrGenerationError", userId, ex.InnerException?.GetType().Name);
                Response.Headers.CacheControl = "no-store";
                return StatusCode(StatusCodes.Status500InternalServerError, new { error = "qr_generation_failed" });
            }
            Response.Headers.CacheControl = "no-store";
            return Ok(new { base32Secret = secret, otpauthUri, qrSvg, recoveryCodes });
        }
        catch (CurrentPasswordRequiredToReplaceMfaException)
        {
            return StatusCode(StatusCodes.Status400BadRequest, new { error = "current_password_required", message = "Enter your current password to replace an existing MFA factor." });
        }
        catch (InvalidCurrentPasswordException)
        {
            return Unauthorized(new { error = "invalid_current_password" });
        }
        catch (AccountLockedOutException ex)
        {
            return StatusCode(StatusCodes.Status423Locked, new { error = "account_locked", lockedUntilUtc = ex.LockedOutUntilUtc });
        }
        catch (MfaRecoveryException ex)   // ALV-N033: mfa_recovery_verification_required, mfa_enrollment_state_changed (409)
        {
            Response.Headers.CacheControl = "no-store";
            return StatusCode(ex.StatusCode, new { error = ex.Code, message = ex.Message });
        }
    }

    [HttpPost("mfa/confirm")]
    [AllowedWhileMfaEnrollmentRequired]
    [Authorize]
    [RequireCsrfToken]
    public async Task<IActionResult> ConfirmMfa([FromBody] ConfirmMfaRequest request, CancellationToken cancellationToken)
    {
        var userId = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        try
        {
            var account = await accountService.ConfirmMfaEnrollmentAsync(userId, request.Code, cancellationToken, SessionCookies.SessionIdOf(User));
            // ALV-N009: confirmation rotates SecurityStamp (by design - it invalidates every OTHER
            // outstanding session), which would otherwise also invalidate the caller's own current
            // cookie on their very next request. Re-issuing the cookie here with the fresh stamp
            // keeps the confirming caller's own session genuinely valid, rather than silently
            // signing them out as a side effect of the action they just took.
            await SignInAsync(account);
            return Ok();
        }
        catch (InvalidMfaCodeException)
        {
            return BadRequest(new { error = "invalid_mfa_code" });
        }
        catch (MfaNotEnabledException)
        {
            return BadRequest(new { error = "no_pending_enrollment", message = "There is no MFA enrollment in progress to confirm." });
        }
        catch (MfaRecoveryException ex)   // ALV-N033: mfa_recovery_verification_required (409)
        {
            return StatusCode(ex.StatusCode, new { error = ex.Code, message = ex.Message });
        }
    }

    /// <summary>Issues the sign-in cookie (and its audit-only session row): see <see cref="SessionCookies.IssueAsync"/>.</summary>
    private Task SignInAsync(UserAccount account) => SessionCookies.IssueAsync(HttpContext, account, db, sessionLogger);
}
