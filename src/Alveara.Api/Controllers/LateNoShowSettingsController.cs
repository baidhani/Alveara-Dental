using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.LateNoShow;

namespace Alveara.Api.Controllers;

public record SaveLateNoShowRequest(int? LateMinutes, int? NoShowMinutes, bool? AutoNoShowEnabled, bool? FeeEnabled, decimal? FeeAmount, string? RowVersion);

/// <summary>
/// ALV-N032 (OD-35; brief rev2 section 2): the late and no-show settings. Reading and writing need <see cref="Permission.ManagePracticeConfiguration"/>; a write also needs the
/// CSRF token and is audited by the service. A rule failure returns its stable <c>error</c> code with field errors; a stale row version is the shared 409 concurrency shape.
/// </summary>
[ApiController]
[Route("api/config/practice/late-and-no-show")]
[Authorize]
public class LateNoShowSettingsController(LateNoShowSettingsService settings) : ControllerBase
{
    private Guid Actor => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    private async Task<IActionResult> Run(Func<Task<IActionResult>> action)
    {
        try
        {
            return await action();
        }
        catch (ConfigurationException ex)
        {
            return ex.FieldErrors is null
                ? StatusCode(ex.StatusCode, new { error = ex.Code, message = ex.Message })
                : StatusCode(ex.StatusCode, new { error = ex.Code, message = ex.Message, fieldErrors = ex.FieldErrors });
        }
        catch (ConcurrencyConflictException ex)
        {
            return Conflict(ex.ToProblem());
        }
    }

    [HttpGet]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> Get(CancellationToken ct) => Run(async () => Ok(await settings.GetAsync(ct)));

    [HttpPut]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> Save([FromBody] SaveLateNoShowRequest r, CancellationToken ct) =>
        Run(async () => Ok(await settings.SaveAsync(r.LateMinutes, r.NoShowMinutes, r.AutoNoShowEnabled, r.FeeEnabled, r.FeeAmount, r.RowVersion, Actor, ct)));
}
