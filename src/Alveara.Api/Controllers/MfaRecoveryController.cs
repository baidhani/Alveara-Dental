using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Alveara.Api.Architecture.Identity;

namespace Alveara.Api.Controllers;

/// <summary>The administrator's reset or reissue body (brief 5.1). The two enums arrive as their names; anything else is 400 before the service runs.</summary>
public sealed record MfaRecoveryActionRequest(string? CurrentPassword, string? MfaCode, string? ReasonCode, string? VerificationMethod);

/// <summary>The employee's verification body (brief 4.4).</summary>
public sealed record MfaRecoveryVerifyRequest(string? Code);

/// <summary>
/// ALV-N033 (U-051): administrator-assisted staff MFA reset. Reset and reissue need <see cref="Permission.ResetAccountMfa"/> (AdminOnly), a CSRF token, the
/// AuthAttempts rate limit and fresh step-up; verification is the employee's own route, reachable through the recovery gate. Every answer is <c>no-store</c>
/// (the code is returned once and never logged). Error mapping follows the refusal-layer table (brief section 6).
/// </summary>
[ApiController]
[Route("api/auth")]
public class MfaRecoveryController(MfaRecoveryService recovery) : ControllerBase
{
    [HttpPost("{userId:guid}/mfa/reset")]
    [Authorize]
    [RequirePermission(Permission.ResetAccountMfa)]
    [RequireCsrfToken]
    [EnableRateLimiting("AuthAttempts")]
    public Task<IActionResult> Reset(Guid userId, [FromBody] MfaRecoveryActionRequest? request, CancellationToken ct) =>
        RunAdministratorActionAsync(request, async valid =>
        {
            var result = await recovery.ResetAsync(ActorId, userId, valid, ct);
            return result.Changed
                ? Ok(new { changed = true, recoveryCode = result.RecoveryCode, expiresAtUtc = result.ExpiresAtUtc })
                : Ok(new { changed = false });
        });

    [HttpPost("{userId:guid}/mfa/recovery/reissue")]
    [Authorize]
    [RequirePermission(Permission.ResetAccountMfa)]
    [RequireCsrfToken]
    [EnableRateLimiting("AuthAttempts")]
    public Task<IActionResult> Reissue(Guid userId, [FromBody] MfaRecoveryActionRequest? request, CancellationToken ct) =>
        RunAdministratorActionAsync(request, async valid =>
        {
            var result = await recovery.ReissueAsync(ActorId, userId, valid, ct);
            return Ok(new { recoveryCode = result.RecoveryCode, expiresAtUtc = result.ExpiresAtUtc });
        });

    [HttpPost("mfa/recovery/verify")]
    [AllowedWhileMfaRecoveryVerificationRequired]
    [Authorize]
    [RequireCsrfToken]
    [EnableRateLimiting("AuthAttempts")]
    public async Task<IActionResult> Verify([FromBody] MfaRecoveryVerifyRequest? request, CancellationToken ct)
    {
        Response.Headers.CacheControl = "no-store";
        if (string.IsNullOrWhiteSpace(request?.Code)) return BadRequest(new { error = "invalid_request", message = "Enter the recovery code." });
        try
        {
            var verified = await recovery.VerifyAsync(ActorId, request.Code, ct);
            // brief 4.4 b: the binding and the session row are committed; only now the cookie, for exactly that session (strict issuer, no fallback)
            await SessionCookies.IssueForCommittedSessionAsync(HttpContext, verified.Account, verified.SessionId, verified.SessionExpiresAtUtc);
            return Ok(new { verified = true });
        }
        catch (MfaRecoveryException ex) { return StatusCode(ex.StatusCode, new { error = ex.Code, message = ex.Message }); }
        catch (AccountNotFoundException) { return NotFound(new { error = "account_not_found" }); }
        catch (SessionNotCommittedException)
        {
            // committed but the session row is gone or ended before the cookie (brief 4.4 c: the same as a lost response; recovery is by reissue)
            var unavailable = MfaRecoveryException.ServiceUnavailable();
            return StatusCode(unavailable.StatusCode, new { error = unavailable.Code, message = unavailable.Message });
        }
    }

    private Guid ActorId => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    private async Task<IActionResult> RunAdministratorActionAsync(MfaRecoveryActionRequest? request, Func<MfaRecoveryRequest, Task<IActionResult>> action)
    {
        Response.Headers.CacheControl = "no-store";
        if (!TryParseExact<MfaResetReason>(request?.ReasonCode, out var reason) || !TryParseExact<MfaRecoveryVerificationMethod>(request?.VerificationMethod, out var method))
            return BadRequest(new { error = "invalid_request", message = "Choose a reason and how you verified the employee in person." });
        try
        {
            return await action(new MfaRecoveryRequest(request!.CurrentPassword, request.MfaCode, reason, method));
        }
        catch (MfaRecoveryException ex) { return StatusCode(ex.StatusCode, new { error = ex.Code, message = ex.Message }); }
        catch (InvalidCurrentPasswordException) { return BadRequest(new { error = "invalid_current_password", message = "Your current password was not accepted." }); }
        catch (MfaStepUpRequiredException ex) { return StatusCode(StatusCodes.Status403Forbidden, new { error = "mfa_required", message = ex.Message }); }
        catch (InvalidMfaCodeException) { return StatusCode(StatusCodes.Status403Forbidden, new { error = "invalid_mfa_code", message = "That authenticator code is not correct." }); }
        catch (AccountLockedOutException ex) { return StatusCode(StatusCodes.Status423Locked, new { error = "account_locked", lockedUntilUtc = ex.LockedOutUntilUtc }); }
        catch (AccountTargetNotAllowedException ex) { return StatusCode(StatusCodes.Status403Forbidden, new { error = "account_target_not_allowed", rule = ex.Rule, message = ex.Message }); }
        catch (AdminGuardBusyException) { return StatusCode(StatusCodes.Status503ServiceUnavailable, new { error = "admin_guard_busy", message = "The administrator guard is busy. Try again." }); }
        catch (AccountNotFoundException) { return NotFound(new { error = "account_not_found" }); }
    }

    /// <summary>Accepts only the exact enum NAME (no numbers, no case folding), so a typo or a number cannot select a value.</summary>
    private static bool TryParseExact<T>(string? value, out T parsed) where T : struct, Enum
    {
        parsed = default;
        return value is not null && Enum.GetNames<T>().Contains(value, StringComparer.Ordinal) && Enum.TryParse(value, ignoreCase: false, out parsed);
    }
}
