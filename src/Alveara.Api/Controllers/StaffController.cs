using System.Security.Claims;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Permissions;
using Alveara.Api.Data;

namespace Alveara.Api.Controllers;

/// <summary>
/// ALV-N030 / ALV-N035: the profile-details edit. Names and job title always; <see cref="Private"/> only from a caller holding ManageUsers as well (absent
/// keeps the stored values). <see cref="UserAccountId"/> is kept only so a request that still sends it is refused with 400 <c>link_not_editable</c>.
/// </summary>
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public record SaveStaffRequest(string? FirstName, string? MiddleInitial, string? LastName, string? JobTitle, StaffPrivateFields? Private, string? RowVersion,
    Guid? UserAccountId = null);
public record SavePrescriberDetailsRequest(string? CredentialLabel, string? LicenseNumber, string? LicenseJurisdiction, string? Npi, string? RowVersion);   // ALV-N026 S6
public record UnlinkStaffAccountRequest(string? Reason, string? RowVersion);

/// <summary>
/// The staff routes of the configuration API, moved out of ConfigurationController by ALV-N035 (same paths, same permissions). Everything needs
/// ManagePracticeConfiguration, as before. ALV-N035 (brief section 5, owner decision D-N35-5):
/// <list type="bullet">
/// <item>a staff member's private fields (phone, email, date of birth, emergency contact) are returned and accepted only for a caller who also holds
/// ManageUsers; for anyone else the <c>private</c> property is absent from every response, and a request carrying it is refused 403
/// <c>private_fields_not_permitted</c> with nothing written;</item>
/// <item>refusals on the staff read routes and private-field refusals are audited (<see cref="AuditEventTypes.StaffProfileAccessRefused"/>, ids and the
/// route only).</item>
/// </list>
/// There is deliberately no DELETE: staff are inactivated, so everything that referenced them keeps resolving.
/// </summary>
[ApiController]
[Route("api/config")]
[Authorize]
public class StaffController(StaffProviderService staffProviders, StaffInactivationService staffInactivation, IEffectivePermissions permissions, AlveraDbContext db)
    : ControllerBase
{
    private Guid Actor => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    private async Task<IActionResult?> RefusalAsync(Permission permission, CancellationToken ct)
    {
        if (!Enum.TryParse<Role>(User.FindFirstValue(ClaimTypes.Role), out var role)) return Unauthorized();
        return PermissionResults.Refusal(await permissions.CheckAsync(role, permission, ct), permission.ToString());
    }

    private async Task<bool> MaySeePrivateAsync(CancellationToken ct) => await RefusalAsync(Permission.ManageUsers, ct) is null;

    private async Task<IActionResult> AuditedRefusalAsync(IActionResult refusal, string route, Guid? staffId, CancellationToken ct)
    {
        if (refusal is ObjectResult { StatusCode: StatusCodes.Status403Forbidden } && User.FindFirstValue(ClaimTypes.NameIdentifier) is { } id && Guid.TryParse(id, out var actor))
        {
            AuditService.Record(db, AuditEventTypes.StaffProfileAccessRefused, nameof(StaffProfile), staffId ?? Guid.Empty, actor, $"Refused: {route}.");
            await db.SaveChangesAsync(ct);
            db.ChangeTracker.Clear();
        }
        return refusal;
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

    private async Task<IActionResult> OkView(Task<StaffProfile> work, CancellationToken ct)
    {
        var staff = await work;
        return Ok(StaffView.From(staff, await MaySeePrivateAsync(ct)));
    }

    // ---------- Reads (refusals audited) ----------

    [HttpGet("staff")]
    public Task<IActionResult> ListStaff([FromQuery] bool includeInactive, CancellationToken ct) =>
        Run(async () =>
        {
            if (await RefusalAsync(Permission.ManagePracticeConfiguration, ct) is { } refused) return await AuditedRefusalAsync(refused, "staff list", null, ct);
            var includePrivate = await MaySeePrivateAsync(ct);
            return Ok((await staffProviders.ListStaffAsync(includeInactive, ct)).Select(s => StaffView.From(s, includePrivate)).ToList());
        });

    [HttpGet("staff/{id:guid}")]
    public Task<IActionResult> GetStaff(Guid id, CancellationToken ct) =>
        Run(async () =>
        {
            if (await RefusalAsync(Permission.ManagePracticeConfiguration, ct) is { } refused) return await AuditedRefusalAsync(refused, "staff profile", id, ct);
            return await OkView(staffProviders.GetStaffAsync(id, ct), ct);
        });

    // ---------- Writes ----------

    [HttpPut("staff/{id:guid}")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    [RefuseUnknownFields]
    public Task<IActionResult> UpdateStaff(Guid id, [FromBody] SaveStaffRequest request, CancellationToken ct) =>
        Run(async () =>
        {
            if (request.UserAccountId is not null)
                return BadRequest(new { error = "link_not_editable", message = "A staff member's login cannot be changed here." });
            if (request.Private is not null && !await MaySeePrivateAsync(ct))
                return await AuditedRefusalAsync(StatusCode(StatusCodes.Status403Forbidden, new
                {
                    error = "private_fields_not_permitted",
                    message = "Changing a staff member's contact details, date of birth or emergency contact also needs the Manage users permission.",
                }), "private fields edit", id, ct);
            return await OkView(staffProviders.UpdateStaffDetailsAsync(id, new StaffNameFields(request.FirstName, request.MiddleInitial, request.LastName), request.Private,
                request.JobTitle, request.RowVersion, Actor, ct), ct);
        });

    /// <summary>ALV-N026 S6 (PD-11): a staff member's optional prescriber details. Administrators only, by role. Never requires the ALV-N035 fields.</summary>
    [HttpPut("staff/{id:guid}/prescriber")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [Authorize(Roles = nameof(Role.Admin))]
    [RequireCsrfToken]
    public Task<IActionResult> SetPrescriberDetails(Guid id, [FromBody] SavePrescriberDetailsRequest request, CancellationToken ct) =>
        Run(() => OkView(staffProviders.SetPrescriberDetailsAsync(id, request.CredentialLabel, request.LicenseNumber, request.LicenseJurisdiction, request.Npi,
            request.RowVersion, Actor, ct), ct));

    [HttpPut("staff/{id:guid}/active")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> SetStaffActive(Guid id, [FromBody] SetActiveRequest request, CancellationToken ct) =>
        Run(async () =>
        {
            if (request.IsActive) return await OkView(staffProviders.SetStaffActiveAsync(id, true, request.RowVersion, Actor, ct), ct);   // reactivation never re-enables the login
            // ALV-N020 (F-021): inactivating disables a login and ends its sessions, so it needs ManageUsers as well
            if (await RefusalAsync(Permission.ManageUsers, ct) is { } refused) return refused;
            return await OkView(staffInactivation.InactivateAsync(id, request.RowVersion, Actor, ct), ct);
        });

    /// <summary>ALV-N020 (F-021): an administrator removes the login link from an inactive staff profile, with a reason. Needs ManageUsers as well.</summary>
    [HttpPut("staff/{id:guid}/unlink-account")]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> UnlinkStaffAccount(Guid id, [FromBody] UnlinkStaffAccountRequest request, CancellationToken ct) =>
        Run(async () =>
        {
            if (await RefusalAsync(Permission.ManageUsers, ct) is { } refused) return refused;
            return await OkView(staffProviders.UnlinkAccountFromInactiveStaffAsync(id, request.Reason, request.RowVersion, Actor, ct), ct);
        });
}
