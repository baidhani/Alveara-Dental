using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Imaging;
using Alveara.Api.Architecture.Storage;
using Alveara.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Alveara.Api.Architecture.Identity;

public sealed record StaffPhotoContent(Stream Content, string ContentType, string Sha256);

/// <summary>
/// ALV-N035 (brief section 6, owner decision D-N35-8; review R02 check 2): a staff member's photo.
/// <para>Processing: the shared <see cref="ImageDerivativePipeline"/> with the staff photo limits (PNG or JPEG by content, at most 5 MB, each side 64 to 4,096 px,
/// stored at most 512 px on the long side, no metadata, the original bytes never kept). Refusals: 400/413/415 <c>photo_too_large</c>,
/// <c>photo_type_not_allowed</c>, <c>photo_dimensions</c>, <c>photo_unreadable</c>; nothing is written.</para>
/// <para>Replacing (brief 6.1): validate in memory; the same SHA-256 as the current photo is a no-op; store the new blob; update the row (row version checked)
/// in one save; only then delete the old blob. The old blob is never deleted before the row points at the new one.</para>
/// <para>Failure modes handled: a refused file (nothing stored); a failed blob write (nothing referenced); a stale row version (definite: the row was not
/// changed, so the new blob is deleted); an UNCERTAIN save (any other exception: the row is re-read, and only the blob the profile does not reference is
/// deleted; if the re-read also fails, nothing is deleted and the unreferenced file is left for the integrity sweep to report); a failed old-blob delete
/// after commit (logged with an error class; the sweep lists the file). Never swallowed: every failure is logged with an error class or rethrown. Not
/// handled: storage that loses a file after a successful write (the integrity check reports it).</para>
/// </summary>
public class StaffPhotoService(AlveraDbContext db, IBlobStorage blobs, ILogger<StaffPhotoService> logger)
{
    public const int MaxInputBytes = 5 * 1024 * 1024;

    public static readonly ImageDerivativeOptions Options = new(MaxInputBytes, MinSide: 64, MaxSide: 4096, MaxTotalPixels: 4096L * 4096L, MaxDerivativeLongSide: 512,
        JpegQuality: 90, AnimatedMessage: "Animated images cannot be used as a staff photo.");

    /// <summary>Test hooks (fault injection, tests only): run immediately before and after the row save.</summary>
    internal Func<Task>? TestHook_BeforeSave { get; set; }
    internal Func<Task>? TestHook_AfterSave { get; set; }

    public async Task<(StaffProfile Staff, bool Changed)> ReplaceAsync(Guid id, byte[] input, string? fileName, string? rowVersion, Guid actor, CancellationToken ct)
    {
        var derivative = Derive(input, fileName);
        var staff = await db.StaffProfiles.SingleOrDefaultAsync(s => s.Id == id, ct) ?? throw PracticeConfigurationService.NotFound("Staff profile");
        if (staff.PhotoBlobId is not null && staff.PhotoSha256 == derivative.Sha256) return (staff, false);   // the same picture again: no new blob

        ConfigurationWrite.ApplyExpectedVersion(db, staff, rowVersion);
        var stored = await blobs.StoreAsync(new MemoryStream(derivative.Bytes, writable: false), ct);         // a failure here leaves nothing referenced
        var old = staff.PhotoBlobId;
        staff.PhotoBlobId = stored.Id;
        staff.PhotoContentType = derivative.ContentType;
        staff.PhotoSha256 = derivative.Sha256;
        staff.PhotoWidth = derivative.Width;
        staff.PhotoHeight = derivative.Height;
        AuditService.Record(db, AuditEventTypes.StaffPhotoReplaced, nameof(StaffProfile), id, actor, $"Staff photo replaced; sha256 {derivative.Sha256}.");
        await SaveThenSettleAsync(id, current: old, proposed: stored.Id, ct);
        if (old is { } previous) await DeleteQuietlyAsync(previous, "old_photo", ct);
        return (staff, true);
    }

    public async Task<StaffProfile> RemoveAsync(Guid id, string? rowVersion, Guid actor, CancellationToken ct)
    {
        var staff = await db.StaffProfiles.SingleOrDefaultAsync(s => s.Id == id, ct) ?? throw PracticeConfigurationService.NotFound("Staff profile");
        if (staff.PhotoBlobId is not { } old) return staff;
        ConfigurationWrite.ApplyExpectedVersion(db, staff, rowVersion);
        var sha = staff.PhotoSha256;
        staff.PhotoBlobId = null;
        staff.PhotoContentType = null;
        staff.PhotoSha256 = null;
        staff.PhotoWidth = null;
        staff.PhotoHeight = null;
        AuditService.Record(db, AuditEventTypes.StaffPhotoRemoved, nameof(StaffProfile), id, actor, $"Staff photo removed; sha256 {sha}.");
        await SaveThenSettleAsync(id, current: old, proposed: null, ct);
        await DeleteQuietlyAsync(old, "removed_photo", ct);
        return staff;
    }

    public async Task<StaffPhotoContent?> OpenAsync(Guid staffId, CancellationToken ct)
    {
        var row = await db.StaffProfiles.AsNoTracking().Where(s => s.Id == staffId && s.PhotoBlobId != null)
            .Select(s => new { BlobId = s.PhotoBlobId!.Value, s.PhotoContentType, s.PhotoSha256 }).SingleOrDefaultAsync(ct);
        if (row is null) return null;
        return new StaffPhotoContent(await blobs.OpenReadAsync(row.BlobId, ct), row.PhotoContentType ?? "application/octet-stream", row.PhotoSha256 ?? "");
    }

    private static ImageDerivative Derive(byte[] input, string? fileName)
    {
        try
        {
            return ImageDerivativePipeline.Process(input, fileName, Options);
        }
        catch (ImageRefusedException ex)
        {
            var code = ex.Kind switch
            {
                ImageRefusal.TooLarge => "photo_too_large",
                ImageRefusal.TypeRefused or ImageRefusal.TypeMismatch or ImageRefusal.Animated => "photo_type_not_allowed",
                ImageRefusal.Dimensions or ImageRefusal.TooManyPixels => "photo_dimensions",
                _ => "photo_unreadable",
            };
            throw new ConfigurationException(code, ex.Message, ex.StatusCode);
        }
    }

    /// <summary>
    /// Saves the row. On a definite failure (stale row version) the proposed blob is deleted. On an uncertain one, the row is re-read first: if it references
    /// the proposed blob the save did happen and the method returns normally; if it references the current one, the proposed blob is deleted and the error
    /// rethrown; if the re-read fails, nothing is deleted.
    /// </summary>
    private async Task SaveThenSettleAsync(Guid id, Guid? current, Guid? proposed, CancellationToken ct)
    {
        try
        {
            if (TestHook_BeforeSave is { } before) await before();
            await ConfigurationWrite.SaveAsync(db, nameof(StaffProfile), id, ct);
            if (TestHook_AfterSave is { } after) await after();
        }
        catch (ConcurrencyConflictException)
        {
            db.ChangeTracker.Clear();
            if (proposed is { } p) await DeleteQuietlyAsync(p, "unsaved_photo", ct);
            throw;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            Guid? referenced;
            try
            {
                db.ChangeTracker.Clear();
                referenced = await db.StaffProfiles.AsNoTracking().Where(s => s.Id == id).Select(s => s.PhotoBlobId).SingleAsync(CancellationToken.None);
            }
            catch (Exception readEx)
            {
                logger.LogError("staff_photo_outcome_unknown staff_id={StaffId} error_class={ErrorClass} reread_error_class={ReadErrorClass}",
                    id, ex.GetType().Name, readEx.GetType().Name);
                throw;
            }
            if (referenced == proposed && proposed != current)
            {
                logger.LogWarning("staff_photo_saved_despite_error staff_id={StaffId} error_class={ErrorClass}", id, ex.GetType().Name);
                return;                                                                                    // it did commit: carry on as a success
            }
            logger.LogWarning("staff_photo_not_saved staff_id={StaffId} error_class={ErrorClass}", id, ex.GetType().Name);
            if (proposed is { } p && referenced != p) await DeleteQuietlyAsync(p, "unsaved_photo", ct);
            throw;
        }
    }

    private async Task DeleteQuietlyAsync(Guid blobId, string what, CancellationToken ct)
    {
        try
        {
            await blobs.DeleteAsync(blobId, CancellationToken.None);
        }
        catch (Exception ex)
        {
            // Not swallowed: logged with its class; the now-unreferenced file is listed by the document integrity sweep for a reviewer to remove.
            logger.LogError("staff_photo_blob_not_deleted blob_id={BlobId} which={Which} error_class={ErrorClass}", blobId, what, ex.GetType().Name);
        }
    }
}
