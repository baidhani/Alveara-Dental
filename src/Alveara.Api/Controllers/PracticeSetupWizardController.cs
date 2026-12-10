using System.Security.Claims;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Alveara.Api.Controllers;

public record ChangePracticeSetupRequest(string? Action, int? Step);

/// <summary>
/// ALV-N034 (combined brief rev4, section 3): the guided Practice Setup wizard's progress. Signed-in callers only; the service allows the active Practice Owner
/// and refuses (403 <c>not_practice_owner</c>, audited) everyone else, including the Deployment Administrator. The change route is CSRF-protected. The wizard's
/// configuration writes go through the existing configuration routes and their own permission checks; nothing here grants a permission.
/// </summary>
[ApiController]
[Route("api/setup-wizard")]
[Authorize]
public class PracticeSetupWizardController(PracticeSetupWizardService wizard) : ControllerBase
{
    private Guid Actor => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet]
    public Task<IActionResult> Get(CancellationToken ct) => Run(async () => Ok(await wizard.GetAsync(Actor, ct)));

    [HttpPut]
    [RequireCsrfToken]
    public Task<IActionResult> Change([FromBody] ChangePracticeSetupRequest? request, CancellationToken ct) =>
        Run(async () => Ok(await wizard.ChangeAsync(Actor, request?.Action, request?.Step, ct)));

    private async Task<IActionResult> Run(Func<Task<IActionResult>> action)
    {
        Response.Headers.CacheControl = "no-store";
        try
        {
            return await action();
        }
        catch (NotPracticeOwnerException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "not_practice_owner", message = ex.Message });
        }
        catch (ConfigurationException ex)
        {
            return StatusCode(ex.StatusCode, new { error = ex.Code, message = ex.Message });
        }
    }
}
