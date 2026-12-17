using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Permissions;

namespace Alveara.Api.Controllers;

public record SaveOpeningDaysRequest(List<OpeningDayInput>? Days, int? CalendarVersion);
public record AddClosureRequest(string? Date, string? Label, int? CalendarVersion);
public record CalendarVersionRequest(int? CalendarVersion);
public record SaveConfirmationRemindersRequest(bool? Enabled, bool? IndividualEnabled, int? IndividualDays, bool? SummaryEnabled, int? SummaryDays, string? RowVersion);

/// <summary>
/// ALV-N031 (OD-34; brief rev2 sections 2 and 3): the practice calendar and the confirmation reminder settings. Every write needs
/// <see cref="Permission.ManagePracticeConfiguration"/> and the CSRF token, and is audited by its service. Reading the calendar is also open to FrontDesk accounts
/// (read-only), so the reminder screens can show whether reminders are paused. A rule failure returns its stable <c>error</c> code; a stale calendar version is 409
/// <c>calendar_changed</c>; a stale settings row version is the shared 409 concurrency shape.
/// </summary>
[ApiController]
[Route("api/config/practice")]
[Authorize]
public class PracticeCalendarController(PracticeCalendarService calendar, ConfirmationReminderSettingsService reminders, IEffectivePermissions permissions) : ControllerBase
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

    /// <summary>ManagePracticeConfiguration, or the FrontDesk role (read-only).</summary>
    [HttpGet("calendar")]
    public async Task<IActionResult> GetCalendar(CancellationToken ct)
    {
        if (!Enum.TryParse<Role>(User.FindFirstValue(ClaimTypes.Role), out var role)) return Unauthorized();
        if (role != Role.FrontDesk)
        {
            var refusal = PermissionResults.Refusal(await permissions.CheckAsync(role, Permission.ManagePracticeConfiguration, ct), nameof(Permission.ManagePracticeConfiguration));
            if (refusal is not null) return refusal;
        }
        return await Run(async () => Ok(await calendar.GetAsync(ct)));
    }

    [HttpPut("calendar/opening-days")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> SaveOpeningDays([FromBody] SaveOpeningDaysRequest request, CancellationToken ct) =>
        Run(async () => Ok(await calendar.SaveWeekAsync(request.Days, request.CalendarVersion, Actor, ct)));

    [HttpPost("calendar/closures")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> AddClosure([FromBody] AddClosureRequest request, CancellationToken ct) =>
        Run(async () => Ok(await calendar.AddClosureAsync(request.Date, request.Label, request.CalendarVersion, Actor, ct)));

    [HttpDelete("calendar/closures/{date}")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> RemoveClosure(string date, [FromQuery] int? calendarVersion, CancellationToken ct) =>
        Run(async () => Ok(await calendar.RemoveClosureAsync(date, calendarVersion, Actor, ct)));

    /// <summary>D-9: confirms the version the administrator reviewed (from the same GET snapshot); 409 <c>calendar_changed</c> when another edit won first.</summary>
    [HttpPost("calendar/confirm")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> ConfirmCalendar([FromBody] CalendarVersionRequest request, CancellationToken ct) =>
        Run(async () => Ok(await calendar.ConfirmAsync(request.CalendarVersion, Actor, ct)));

    [HttpGet("confirmation-reminders")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> GetConfirmationReminders(CancellationToken ct) => Run(async () => Ok(await reminders.GetAsync(ct)));

    [HttpPut("confirmation-reminders")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> SaveConfirmationReminders([FromBody] SaveConfirmationRemindersRequest r, CancellationToken ct) =>
        Run(async () => Ok(await reminders.SaveAsync(r.Enabled, r.IndividualEnabled, r.IndividualDays, r.SummaryEnabled, r.SummaryDays, r.RowVersion, Actor, ct)));
}
