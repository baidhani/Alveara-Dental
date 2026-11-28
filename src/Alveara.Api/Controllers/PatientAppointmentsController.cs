using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Scheduling;

namespace Alveara.Api.Controllers;

/// <summary>
/// ALV-N027 (N27-S3-12, F-083): <c>GET /api/patients/{id}/appointments?page=1&amp;pageSize=25</c> - the patient's appointments for the workspace Appointments sub-tab,
/// under <see cref="Permission.ViewSchedule"/> (the permission the scheduler already uses). 404 <c>patient_not_found</c> for an unknown patient. A read: no CSRF, not audited,
/// <c>no-store</c>.
/// </summary>
[ApiController]
[Route("api/patients/{patientId:guid}/appointments")]
[Authorize]
[RequirePermission(Permission.ViewSchedule)]
public class PatientAppointmentsController(PatientAppointmentsReader reader) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(Guid patientId, [FromQuery] int page = 1, [FromQuery] int pageSize = PatientAppointmentsReader.DefaultPageSize, CancellationToken ct = default)
    {
        Response.Headers.CacheControl = "no-store";
        var result = await reader.ReadAsync(patientId, page, pageSize, ct);
        return result is null ? NotFound(new { error = "patient_not_found" }) : Ok(result);
    }
}
