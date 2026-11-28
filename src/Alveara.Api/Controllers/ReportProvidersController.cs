using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Data;

namespace Alveara.Api.Controllers;

/// <summary>ALV-N027 (N27-S3-08, F-158): one provider as a report filter offers it - id, display name and whether active; nothing else.</summary>
public sealed record ReportProviderOption(Guid Id, string DisplayName, bool IsActive);

/// <summary>
/// ALV-N027 (N27-S3-08, F-158; decided in BR-8): the provider list for the report filters. The only other list, <c>GET /api/config/providers</c>, needs
/// ManagePracticeConfiguration, which report viewers do not hold, so their provider filter could not load. This one is open to a holder of any report permission
/// and returns exactly three fields per provider (no specialty, staff or account data). A read with no patient data: GET, no CSRF, not audited, <c>no-store</c>.
/// Ordered active first, then by name.
/// </summary>
[ApiController]
[Route("api/reports/providers")]
[Authorize]
[RequireAnyPermission(Permission.ViewOperationalReports, Permission.ViewClinicalReports, Permission.ViewFinancialReports)]
public class ReportProvidersController(AlveraDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(CancellationToken ct)
    {
        Response.Headers.CacheControl = "no-store";
        var providers = await db.ProviderProfiles.AsNoTracking()
            .Select(p => new ReportProviderOption(p.Id, p.StaffProfile!.DisplayName, p.IsActive))
            .ToListAsync(ct);
        return Ok(providers.OrderByDescending(p => p.IsActive).ThenBy(p => p.DisplayName, StringComparer.OrdinalIgnoreCase));
    }
}
