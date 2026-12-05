using System.Globalization;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Architecture.Time;

namespace Alveara.Api.Controllers;

public record SavePracticeRequest(string? Name, string? Phone, string? AddressLine, string? RowVersion, string? DefaultCountry = null);   // ALV-N025: DefaultCountry optional (null keeps it)
public record SaveVisitWorkflowRequest(bool? ConfirmationRequired, bool? MarkReadyRequired, string? RowVersion);   // ALV-N021 A2 (OD-03, OD-04)
public record SaveDateFormatRequest(string? DateFormat, string? RowVersion);   // ALV-N027 slice 8 (PD-37, Amendment 01 A1)
public record SaveLocationRequest(string? Name, string? RowVersion);
public record SaveOperatoryRequest(string? Name, string? RowVersion);
public record SaveAppointmentTypeRequest(string? Name, int DefaultDurationMinutes, string? RowVersion);
/// <summary>ALV-N030: <see cref="UserAccountId"/> is no longer accepted; it is kept only so a request that still sends it is refused with 400 <c>link_not_editable</c>.</summary>
public record SaveStaffRequest(string? DisplayName, string? JobTitle, Guid? UserAccountId, string? RowVersion);
public record SavePrescriberDetailsRequest(string? CredentialLabel, string? LicenseNumber, string? LicenseJurisdiction, string? Npi, string? RowVersion);   // ALV-N026 S6
/// <summary>ALV-N027 slice 6 Part B (Addendum 05 rev 4, section 4.1): <c>Specialty</c> is the legacy text, kept for compatibility; the coded fields are additive.</summary>
public record SaveProviderRequest(Guid? StaffProfileId, string? Specialty, string? RowVersion, string? SpecialtyCode = null, string? SpecialtyCustomText = null);
public record SetActiveRequest(bool IsActive, string? RowVersion);
public record UnlinkStaffAccountRequest(string? Reason, string? RowVersion);
public record ReplaceAvailabilityRequest(List<AvailabilityWindow>? Windows, int? Revision);
public record AddBlockedTimeRequest(DateTime StartLocal, DateTime EndLocal, string? Reason, bool ConfirmOverlaps = false, string? CalendarLabel = null);   // ALV-N021 A2 (M5): CalendarLabel required on the route   // ALV-N021 A2 (OD-17): confirm a block over booked appointments

/// <summary>
/// ALV-N003: the configuration API. Reads and writes of practice configuration require
/// <see cref="Permission.ManagePracticeConfiguration"/>; the scheduling read model requires only
/// <see cref="Permission.ViewSchedule"/>. There is deliberately no DELETE route for staff,
/// providers, operatories, locations, or appointment types - they are inactivated, so anything that
/// referenced them keeps resolving. Every failure returns a stable <c>error</c> code the UI maps to
/// an inline message; a stale edit returns the shared 409 concurrency-conflict shape.
/// </summary>
[ApiController]
[Route("api/config")]
[Authorize]
public class ConfigurationController(
    PracticeConfigurationService practice,
    StaffProviderService staffProviders,
    SchedulingConfiguration scheduling,
    StaffInactivationService staffInactivation,
    Alveara.Api.Architecture.Permissions.IEffectivePermissions permissions) : ControllerBase
{
    private Guid Actor => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    /// <summary>ALV-N020 (F-021, review decision 1): inactivating a staff profile disables a login and ends its sessions, and unlinking a login is account
    /// administration, so both need ManageUsers as well as the configuration permission. Checked before anything changes, with the same refusal shapes the
    /// permission filter uses (403 <c>permission_denied</c> naming ManageUsers, or the policy-unavailable answers).</summary>
    private async Task<IActionResult?> RequireManageUsersAsync(CancellationToken ct)
    {
        if (!Enum.TryParse<Role>(User.FindFirstValue(ClaimTypes.Role), out var role)) return Unauthorized();
        return Alveara.Api.Architecture.Permissions.PermissionResults.Refusal(await permissions.CheckAsync(role, Permission.ManageUsers, ct), nameof(Permission.ManageUsers));
    }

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

    private static string Version(byte[] rowVersion) => Convert.ToBase64String(rowVersion);

    // ---------- Practice + location ----------

    [HttpGet("practice")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> GetPractice(CancellationToken ct) => Run(async () => Ok(await practice.GetPracticeAsync(ct)));

    [HttpPut("practice")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> SavePractice([FromBody] SavePracticeRequest request, CancellationToken ct) =>
        Run(async () => Ok(await practice.SavePracticeAsync(request.Name, request.Phone, request.AddressLine, request.RowVersion, Actor, ct, request.DefaultCountry)));

    /// <summary>ALV-N021 A2 (OD-03, OD-04): whether confirmation and marking ready are required; read with GET practice.</summary>
    [HttpPut("visit-workflow")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> SaveVisitWorkflow([FromBody] SaveVisitWorkflowRequest request, CancellationToken ct) =>
        Run(async () => Ok(await practice.SaveVisitWorkflowAsync(request.ConfirmationRequired, request.MarkReadyRequired, request.RowVersion, Actor, ct)));

    /// <summary>ALV-N027 slice 8 (PD-37, Amendment 01 A1): the practice's screen date format (MDY, YMD or DMY); read with GET practice and in the identity call.</summary>
    [HttpPut("practice/date-format")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> SaveDateFormat([FromBody] SaveDateFormatRequest request, CancellationToken ct) =>
        Run(async () => Ok(await practice.SaveDateFormatAsync(request.DateFormat, request.RowVersion, Actor, ct)));

    private static object LocationDto(PracticeLocation l) => new { l.Id, l.Name, l.IsActive, rowVersion = Version(l.RowVersion) };

    [HttpGet("locations")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> ListLocations([FromQuery] bool includeInactive, CancellationToken ct) =>
        Run(async () => Ok((await practice.ListLocationsAsync(includeInactive, ct)).Select(LocationDto)));

    [HttpGet("locations/{id:guid}")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> GetLocation(Guid id, CancellationToken ct) => Run(async () => Ok(LocationDto(await practice.GetLocationAsync(id, ct))));

    [HttpPost("locations")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> CreateLocation([FromBody] SaveLocationRequest request, CancellationToken ct) =>
        Run(async () => StatusCode(StatusCodes.Status201Created, LocationDto(await practice.CreateLocationAsync(request.Name, Actor, ct))));

    [HttpPut("locations/{id:guid}")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> UpdateLocation(Guid id, [FromBody] SaveLocationRequest request, CancellationToken ct) =>
        Run(async () => Ok(LocationDto(await practice.UpdateLocationAsync(id, request.Name, request.RowVersion, Actor, ct))));

    [HttpPut("locations/{id:guid}/active")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> SetLocationActive(Guid id, [FromBody] SetActiveRequest request, CancellationToken ct) =>
        Run(async () => Ok(LocationDto(await practice.SetLocationActiveAsync(id, request.IsActive, request.RowVersion, Actor, ct))));

    // ---------- Operatories ----------

    private static object OperatoryDto(Operatory o) => new { o.Id, o.LocationId, o.Name, o.IsActive, rowVersion = Version(o.RowVersion) };

    [HttpGet("operatories")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> ListOperatories([FromQuery] bool includeInactive, CancellationToken ct) =>
        Run(async () => Ok((await practice.ListOperatoriesAsync(includeInactive, ct)).Select(OperatoryDto)));

    [HttpGet("operatories/{id:guid}")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> GetOperatory(Guid id, CancellationToken ct) => Run(async () => Ok(OperatoryDto(await practice.GetOperatoryAsync(id, ct))));

    [HttpPost("operatories")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> CreateOperatory([FromBody] SaveOperatoryRequest request, CancellationToken ct) =>
        Run(async () => StatusCode(StatusCodes.Status201Created, OperatoryDto(await practice.CreateOperatoryAsync(request.Name, Actor, ct))));

    [HttpPut("operatories/{id:guid}")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> UpdateOperatory(Guid id, [FromBody] SaveOperatoryRequest request, CancellationToken ct) =>
        Run(async () => Ok(OperatoryDto(await practice.UpdateOperatoryAsync(id, request.Name, request.RowVersion, Actor, ct))));

    [HttpPut("operatories/{id:guid}/active")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> SetOperatoryActive(Guid id, [FromBody] SetActiveRequest request, CancellationToken ct) =>
        Run(async () => Ok(OperatoryDto(await practice.SetOperatoryActiveAsync(id, request.IsActive, request.RowVersion, Actor, ct))));

    // ---------- Appointment types ----------

    private static object TypeDto(AppointmentType t) => new { t.Id, t.Name, t.DefaultDurationMinutes, t.IsActive, rowVersion = Version(t.RowVersion) };

    [HttpGet("appointment-types")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> ListAppointmentTypes([FromQuery] bool includeInactive, CancellationToken ct) =>
        Run(async () => Ok((await practice.ListAppointmentTypesAsync(includeInactive, ct)).Select(TypeDto)));

    [HttpGet("appointment-types/{id:guid}")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> GetAppointmentType(Guid id, CancellationToken ct) => Run(async () => Ok(TypeDto(await practice.GetAppointmentTypeAsync(id, ct))));

    [HttpPost("appointment-types")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> CreateAppointmentType([FromBody] SaveAppointmentTypeRequest request, CancellationToken ct) =>
        Run(async () => StatusCode(StatusCodes.Status201Created, TypeDto(await practice.CreateAppointmentTypeAsync(request.Name, request.DefaultDurationMinutes, Actor, ct))));

    [HttpPut("appointment-types/{id:guid}")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> UpdateAppointmentType(Guid id, [FromBody] SaveAppointmentTypeRequest request, CancellationToken ct) =>
        Run(async () => Ok(TypeDto(await practice.UpdateAppointmentTypeAsync(id, request.Name, request.DefaultDurationMinutes, request.RowVersion, Actor, ct))));

    [HttpPut("appointment-types/{id:guid}/active")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> SetAppointmentTypeActive(Guid id, [FromBody] SetActiveRequest request, CancellationToken ct) =>
        Run(async () => Ok(TypeDto(await practice.SetAppointmentTypeActiveAsync(id, request.IsActive, request.RowVersion, Actor, ct))));

    // ---------- Staff ----------

    private static object StaffDto(StaffProfile s) => new { s.Id, s.DisplayName, s.JobTitle, s.UserAccountId, s.IsActive, s.CredentialLabel, s.LicenseNumber, s.LicenseJurisdiction, s.Npi, rowVersion = Version(s.RowVersion) };

    /// <summary>ALV-N026 S6 (PD-11): a staff member's optional prescriber details. Administrators only, by role.</summary>
    [HttpPut("staff/{id:guid}/prescriber")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [Authorize(Roles = nameof(Role.Admin))]
    [RequireCsrfToken]
    public Task<IActionResult> SetPrescriberDetails(Guid id, [FromBody] SavePrescriberDetailsRequest request, CancellationToken ct) =>
        Run(async () => Ok(StaffDto(await staffProviders.SetPrescriberDetailsAsync(id, request.CredentialLabel, request.LicenseNumber, request.LicenseJurisdiction, request.Npi, request.RowVersion, Actor, ct))));

    [HttpGet("staff")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> ListStaff([FromQuery] bool includeInactive, CancellationToken ct) =>
        Run(async () => Ok((await staffProviders.ListStaffAsync(includeInactive, ct)).Select(StaffDto)));

    [HttpGet("staff/{id:guid}")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> GetStaff(Guid id, CancellationToken ct) => Run(async () => Ok(StaffDto(await staffProviders.GetStaffAsync(id, ct))));

    // ALV-N030 (R01 CR-1): no profile-only create and no linkable-accounts list. New staff come from POST /api/config/staff-members (profile and login
    // together, StaffMembersController); a legacy profile without a login gets one through .../legacy-login. An edit can never make or change a link.

    [HttpPut("staff/{id:guid}")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> UpdateStaff(Guid id, [FromBody] SaveStaffRequest request, CancellationToken ct) =>
        Run(async () =>
        {
            if (request.UserAccountId is not null)
                return BadRequest(new { error = "link_not_editable", message = "A staff member's login cannot be changed here." });
            return Ok(StaffDto(await staffProviders.UpdateStaffDetailsAsync(id, request.DisplayName, request.JobTitle, request.RowVersion, Actor, ct)));
        });

    [HttpPut("staff/{id:guid}/active")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> SetStaffActive(Guid id, [FromBody] SetActiveRequest request, CancellationToken ct) =>
        Run(async () =>
        {
            if (request.IsActive) return Ok(StaffDto(await staffProviders.SetStaffActiveAsync(id, true, request.RowVersion, Actor, ct)));   // reactivation never re-enables the login
            if (await RequireManageUsersAsync(ct) is { } refused) return refused;
            return Ok(StaffDto(await staffInactivation.InactivateAsync(id, request.RowVersion, Actor, ct)));
        });

    /// <summary>ALV-N020 (F-021): an administrator removes the login link from an inactive staff profile, with a reason.</summary>
    [HttpPut("staff/{id:guid}/unlink-account")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> UnlinkStaffAccount(Guid id, [FromBody] UnlinkStaffAccountRequest request, CancellationToken ct) =>
        Run(async () =>
        {
            if (await RequireManageUsersAsync(ct) is { } refused) return refused;
            return Ok(StaffDto(await staffProviders.UnlinkAccountFromInactiveStaffAsync(id, request.Reason, request.RowVersion, Actor, ct)));
        });

    // ---------- Providers ----------

    private static object ProviderDto(ProviderProfile p) => new
    {
        p.Id, p.StaffProfileId, displayName = p.StaffProfile?.DisplayName, specialty = SpecialtyCatalogueV1.Display(p.SpecialtyCode, p.SpecialtyCustomText),
        specialtyCode = p.SpecialtyCode, specialtyCustomText = p.SpecialtyCustomText, needsReview = ProviderEligibility.NeedsReview(p), p.IsActive, rowVersion = Version(p.RowVersion),
    };

    [HttpGet("providers")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> ListProviders([FromQuery] bool includeInactive, CancellationToken ct) =>
        Run(async () => Ok((await staffProviders.ListProvidersAsync(includeInactive, ct)).Select(ProviderDto)));

    [HttpGet("providers/{id:guid}")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> GetProvider(Guid id, CancellationToken ct) => Run(async () => Ok(ProviderDto(await staffProviders.GetProviderAsync(id, ct))));

    [HttpPost("providers")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> CreateProvider([FromBody] SaveProviderRequest request, CancellationToken ct) =>
        Run(async () =>
        {
            if (request.StaffProfileId is null)
                throw new ConfigurationException("staff_not_found", "Select the staff member this provider profile belongs to.");
            return StatusCode(StatusCodes.Status201Created, ProviderDto(await staffProviders.CreateProviderAsync(request.StaffProfileId.Value, new SpecialtyRequest(request.SpecialtyCode, request.SpecialtyCustomText, request.Specialty), Actor, ct)));
        });

    [HttpPut("providers/{id:guid}")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> UpdateProvider(Guid id, [FromBody] SaveProviderRequest request, CancellationToken ct) =>
        Run(async () => Ok(ProviderDto(await staffProviders.UpdateProviderAsync(id, new SpecialtyRequest(request.SpecialtyCode, request.SpecialtyCustomText, request.Specialty), request.RowVersion, Actor, ct))));

    /// <summary>ALV-N027 slice 6 Part B: catalogue v1's selectable specialties in table order (CUSTOM last), so the client offers exactly the server's list.</summary>
    [HttpGet("provider-specialties")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public IActionResult ListProviderSpecialties() =>
        Ok(SpecialtyCatalogueV1.Selectable.Select(e => new { code = e.Code, label = e.Label, requiresText = e.RequiresText }));

    [HttpPut("providers/{id:guid}/active")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> SetProviderActive(Guid id, [FromBody] SetActiveRequest request, CancellationToken ct) =>
        Run(async () => Ok(ProviderDto(await staffProviders.SetProviderActiveAsync(id, request.IsActive, request.RowVersion, Actor, ct))));

    // ---------- Availability + blocked time ----------

    private static object WindowDto(ProviderWeeklyAvailability a) => new { dayOfWeek = (int)a.DayOfWeek, startLocal = a.StartLocal.ToString("HH:mm", CultureInfo.InvariantCulture), endLocal = a.EndLocal.ToString("HH:mm", CultureInfo.InvariantCulture) };

    private static object ScheduleDto(ProviderAvailabilitySchedule s) => new { revision = s.Revision, windows = s.Windows.Select(WindowDto) };

    [HttpGet("providers/{id:guid}/availability")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> GetAvailability(Guid id, CancellationToken ct) =>
        Run(async () => Ok(ScheduleDto(await staffProviders.GetAvailabilityScheduleAsync(id, ct))));

    [HttpPut("providers/{id:guid}/availability")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> ReplaceAvailability(Guid id, [FromBody] ReplaceAvailabilityRequest request, CancellationToken ct) =>
        Run(async () => Ok(ScheduleDto(await staffProviders.ReplaceAvailabilityAsync(id, request.Windows ?? [], request.Revision, Actor, ct))));

    private object BlockedDto(ProviderBlockedTime b, IPracticeClock clock) => new
    {
        b.Id, b.StartUtc, b.EndUtc, b.Reason, b.CalendarLabel,
        startLocal = clock.ToPracticeLocal(b.StartUtc).ToString("yyyy-MM-dd'T'HH:mm", CultureInfo.InvariantCulture),
        endLocal = clock.ToPracticeLocal(b.EndUtc).ToString("yyyy-MM-dd'T'HH:mm", CultureInfo.InvariantCulture),
    };

    [HttpGet("providers/{id:guid}/blocked-time")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> ListBlockedTime(Guid id, [FromServices] IPracticeClock clock, CancellationToken ct) =>
        Run(async () => Ok((await staffProviders.ListBlockedTimeAsync(id, ct)).Select(b => BlockedDto(b, clock))));

    [HttpPost("providers/{id:guid}/blocked-time")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> AddBlockedTime(Guid id, [FromBody] AddBlockedTimeRequest request, [FromServices] IPracticeClock clock, [FromServices] BlockedTimeGuard guard, CancellationToken ct) =>
        Run(async () =>
        {
            try
            {
                // ALV-N021 A2 (OD-17): never over a visit under way; over booked appointments only with confirmation and a reason
                return StatusCode(StatusCodes.Status201Created, BlockedDto(await guard.AddAsync(id, request.StartLocal, request.EndLocal, request.Reason, request.ConfirmOverlaps, Actor, ct, request.CalendarLabel), clock));
            }
            catch (BlockedTimeRefusedException ex)
            {
                return StatusCode(ex.StatusCode, new { error = ex.Code, message = ex.Message, overlaps = ex.Overlaps });
            }
        });

    [HttpDelete("providers/{id:guid}/blocked-time/{blockId:guid}")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> RemoveBlockedTime(Guid id, Guid blockId, CancellationToken ct) =>
        Run(async () =>
        {
            await staffProviders.RemoveBlockedTimeAsync(id, blockId, Actor, ct);
            return NoContent();
        });

    // ---------- Scheduling consumption seam ----------

    [HttpGet("scheduling")]
    [RequirePermission(Permission.ViewSchedule)]
    public Task<IActionResult> GetSchedulingSnapshot(CancellationToken ct) => Run(async () => Ok(await scheduling.GetSnapshotAsync(ct)));

    [HttpGet("scheduling/availability-check")]
    [RequirePermission(Permission.ViewSchedule)]
    public Task<IActionResult> CheckAvailability([FromQuery] Guid providerId, [FromQuery] DateTimeOffset startUtc, [FromQuery] int durationMinutes, CancellationToken ct) =>
        Run(async () => Ok(await scheduling.CheckProviderAvailabilityAsync(providerId, startUtc, durationMinutes, ct)));
}
