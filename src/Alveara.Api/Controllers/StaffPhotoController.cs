using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Permissions;

namespace Alveara.Api.Controllers;

/// <summary>
/// ALV-N035 (brief section 6): a staff member's photo, managed with ManagePracticeConfiguration (the photo is an ordinary field, D-N35-9, confirmed by
/// review R02). Uploads are multipart (<c>file</c>, <c>rowVersion</c>), bounded to the 5 MB limit plus form overhead and never written to disk. Every
/// response is <c>no-store</c>; the picture is served with its stored type and <c>nosniff</c>.
/// </summary>
[ApiController]
[Route("api/config/staff/{id:guid}/photo")]
[Authorize]
public class StaffPhotoController(StaffPhotoService photos, IEffectivePermissions permissions) : ControllerBase
{
    private const long UploadRequestLimit = StaffPhotoService.MaxInputBytes + 64 * 1024;

    private Guid Actor => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    public Task<IActionResult> Get(Guid id, CancellationToken ct) => StaffPhotoResponses.ServeAsync(this, () => photos.OpenAsync(id, ct));

    [HttpPut]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    [RequestSizeLimit(UploadRequestLimit)]
    [RequestFormLimits(MultipartBodyLengthLimit = UploadRequestLimit)]
    public Task<IActionResult> Replace(Guid id, [FromForm] IFormFile? file, [FromForm] string? rowVersion, CancellationToken ct) => Run(async () =>
    {
        if (file is null || file.Length == 0) return BadRequest(new { error = "photo_file_required", message = "Choose an image file." });
        if (file.Length > StaffPhotoService.MaxInputBytes) return StatusCode(413, new { error = "photo_too_large", message = "The image can be at most 5 MB." });
        using var buffer = new MemoryStream((int)file.Length);
        await file.CopyToAsync(buffer, ct);
        var (staff, changed) = await photos.ReplaceAsync(id, buffer.ToArray(), file.FileName, rowVersion, Actor, ct);
        return Ok(new { changed, view = StaffView.From(staff, await MaySeePrivateAsync(ct)) });
    });

    [HttpDelete]
    [RequirePermission(Permission.ManagePracticeConfiguration)]
    [RequireCsrfToken]
    public Task<IActionResult> Remove(Guid id, [FromQuery] string? rowVersion, CancellationToken ct) => Run(async () =>
        Ok(StaffView.From(await photos.RemoveAsync(id, rowVersion, Actor, ct), await MaySeePrivateAsync(ct))));

    private async Task<bool> MaySeePrivateAsync(CancellationToken ct) =>
        Enum.TryParse<Role>(User.FindFirstValue(ClaimTypes.Role), out var role) && await permissions.CheckAsync(role, Permission.ManageUsers, ct) == PermissionOutcome.Allowed;

    private async Task<IActionResult> Run(Func<Task<IActionResult>> action)
    {
        Response.Headers.CacheControl = "no-store";
        try
        {
            return await action();
        }
        catch (ConfigurationException ex)
        {
            return StatusCode(ex.StatusCode, new { error = ex.Code, message = ex.Message });
        }
        catch (ConcurrencyConflictException ex)
        {
            return Conflict(ex.ToProblem());
        }
    }
}

/// <summary>ALV-N035: serving a stored staff photo (shared by the configuration route and "My profile").</summary>
internal static class StaffPhotoResponses
{
    public static async Task<IActionResult> ServeAsync(ControllerBase c, Func<Task<StaffPhotoContent?>> open)
    {
        c.Response.Headers.CacheControl = "no-store";
        c.Response.Headers.XContentTypeOptions = "nosniff";
        var photo = await open();
        if (photo is null) return c.NotFound(new { error = "no_photo", message = "This staff member has no photo." });
        return c.File(photo.Content, photo.ContentType);
    }
}
