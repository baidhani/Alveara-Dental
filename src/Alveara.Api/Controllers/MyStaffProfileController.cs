using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Data;

namespace Alveara.Api.Controllers;

/// <summary>
/// ALV-N035 (brief section 5, D-N35-7): "My profile". Any signed-in staff member reads their OWN linked staff profile, private fields included, and
/// nothing else; there is no edit route. An account with no linked profile (a Deployment Administrator) gets 404 <c>no_staff_profile</c>.
/// </summary>
[ApiController]
[Route("api/me/staff-profile")]
[Authorize]
public class MyStaffProfileController(AlveraDbContext db, StaffPhotoService photos) : ControllerBase
{
    private Guid Actor => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    private Task<StaffProfile?> MineAsync(CancellationToken ct) => db.StaffProfiles.AsNoTracking().SingleOrDefaultAsync(s => s.UserAccountId == Actor, ct);

    private NotFoundObjectResult NoProfile() => NotFound(new { error = "no_staff_profile", message = "This sign-in has no staff profile." });

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        Response.Headers.CacheControl = "no-store";
        return await MineAsync(ct) is { } mine ? Ok(StaffView.From(mine, includePrivate: true)) : NoProfile();
    }

    [HttpGet("photo")]
    public async Task<IActionResult> Photo(CancellationToken ct)
    {
        Response.Headers.CacheControl = "no-store";
        if (await MineAsync(ct) is not { } mine) return NoProfile();
        return await StaffPhotoResponses.ServeAsync(this, () => photos.OpenAsync(mine.Id, ct));
    }
}
