using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Alveara.Api.Architecture.ConfirmationReminders;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Notifications;

namespace Alveara.Api.Controllers;

/// <summary>
/// ALV-N031 (brief rev2 section 6): where a confirmation notification goes, and the confirmation list it opens. Both need <see cref="Permission.ViewSchedule"/>.
/// The link resolves only the caller's own confirmation summary or reminder (anything else is 404 <c>notification_not_found</c>); a summary's link carries exactly the
/// date range stored on it. The list returns each appointment in the range with its state now; a bad range is 400 <c>invalid_range</c>.
/// </summary>
[ApiController]
[Authorize]
[Route("api")]
public class ConfirmationListController(ConfirmationListService confirmations, NotificationService notifications) : ControllerBase
{
    private Guid Actor => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    private async Task<IActionResult> Run(Func<Task<IActionResult>> action)
    {
        try
        {
            return await action();
        }
        catch (NotificationException ex)
        {
            return StatusCode(ex.StatusCode, new { error = ex.Code, message = ex.Message, problems = ex.Problems });
        }
    }

    [HttpGet("notifications/{id:guid}/confirmation-link")]
    [RequirePermission(Permission.ViewSchedule)]
    public Task<IActionResult> Link(Guid id, CancellationToken ct) => Run(async () => Ok(await confirmations.LinkAsync(Actor, id, ct)));

    /// <summary>ALV-N032 R02: a late notice opens the Visit board on the day of its stored start (<see cref="Permission.ViewSchedule"/>, own late notice only).</summary>
    [HttpGet("notifications/{id:guid}/board-link")]
    [RequirePermission(Permission.ViewSchedule)]
    public Task<IActionResult> BoardLink(Guid id, CancellationToken ct) => Run(async () => Ok(await notifications.BoardLinkAsync(Actor, id, ct)));

    [HttpGet("schedule/confirmations")]
    [RequirePermission(Permission.ViewSchedule)]
    public Task<IActionResult> List([FromQuery] string? from, [FromQuery] string? to, CancellationToken ct) => Run(async () => Ok(await confirmations.ListAsync(from, to, ct)));
}
