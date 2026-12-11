using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Documents;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using SkiaSharp;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N035 (brief section 6 and 6.1; acceptance 5; review R02 check 2): the staff photo against a real database and a real on-disk store.
/// Upload, re-encode without metadata, same-bytes no-op, replace, remove, each refusal, and the failed replacements: a refused file, a stale row version
/// (definite), an uncertain save that did not commit, an uncertain save that did commit, and an uncertain save whose re-read also fails. In every failure the
/// current photo's row values, served bytes and blob are unchanged, and the integrity sweep never lists it.
/// </summary>
public class StaffPhotoTests : DocumentTestBase
{
    private Guid _staff;

    public override async Task InitializeAsync()
    {
        await base.InitializeAsync();
        _staff = Guid.NewGuid();
        await WithDb(async db =>
        {
            db.StaffProfiles.Add(new StaffProfile { Id = _staff, DisplayName = $"Photo Person {Guid.NewGuid():N}"[..24], IsActive = true, CreatedAtUtc = DateTimeOffset.UtcNow });
            return await db.SaveChangesAsync();
        });
    }

    private StaffPhotoService Photos(AlveraDbContext db) => new(db, _blobs, NullLogger<StaffPhotoService>.Instance);

    private Task<StaffProfile> RowAsync() => WithDb(db => db.StaffProfiles.AsNoTracking().SingleAsync(s => s.Id == _staff));

    private static string Version(StaffProfile s) => Convert.ToBase64String(s.RowVersion);

    private async Task<StaffProfile> ReplaceAsync(byte[] image, string name = "face.png", Action<StaffPhotoService>? arrange = null)
    {
        var row = await RowAsync();
        await using var db = Fixture.CreateContext();
        var service = Photos(db);
        arrange?.Invoke(service);
        return (await service.ReplaceAsync(_staff, image, name, Version(row), S.Actor, default)).Staff;
    }

    private async Task<byte[]> ServedAsync()
    {
        await using var db = Fixture.CreateContext();
        var photo = await Photos(db).OpenAsync(_staff, default) ?? throw new InvalidOperationException("no photo");
        await using var s = photo.Content;
        using var copy = new MemoryStream();
        await s.CopyToAsync(copy);
        return copy.ToArray();
    }

    private string PathOf(Guid blobId) => Path.Combine(_storageRoot, blobId.ToString("N"));

    private async Task<IReadOnlyList<Guid>> OrphansAfterAgeingAsync()
    {
        foreach (var file in Directory.GetFiles(_storageRoot)) File.SetLastWriteTimeUtc(file, DateTime.UtcNow.AddHours(-3));
        return (await WithDb(db => new DocumentIntegrityService(db, _blobs, Clock).ListOrphansAsync(default))).Select(o => o.BlobId).ToList();
    }

    /// <summary>Asserts the current photo is exactly <paramref name="expected"/>: same row values, same served bytes, its file present and not an orphan.</summary>
    private async Task AssertCurrentPhotoIsAsync(StaffProfile expected, byte[] expectedBytes)
    {
        var now = await RowAsync();
        Assert.Equal((expected.PhotoBlobId, expected.PhotoSha256, expected.PhotoContentType, expected.PhotoWidth), (now.PhotoBlobId, now.PhotoSha256, now.PhotoContentType, now.PhotoWidth));
        Assert.Equal(expectedBytes, await ServedAsync());
        Assert.True(File.Exists(PathOf(now.PhotoBlobId!.Value)));
        Assert.DoesNotContain(now.PhotoBlobId!.Value, await OrphansAfterAgeingAsync());
        await using var db = Fixture.CreateContext();
        Assert.Equal(OrphanOutcomes.StillReferenced,
            (await new DocumentIntegrityService(db, _blobs, Clock).RemoveOrphansAsync([now.PhotoBlobId!.Value], S.Actor, default)).Results.Single().Outcome);
    }

    [Fact]
    public async Task A_photo_is_stored_as_a_small_clean_derivative_served_back_replaced_and_removed()
    {
        var saved = await ReplaceAsync(LoginTestImages.JpegWithExifXmpIptc(1600, 1200), "camera.jpg");
        var row = await RowAsync();
        Assert.Equal(("image/jpeg", 512, 384), (row.PhotoContentType, row.PhotoWidth, row.PhotoHeight));
        var bytes = await ServedAsync();
        Assert.Equal(row.PhotoSha256, Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(bytes)).ToLowerInvariant());
        foreach (var marker in new[] { "Exif", "http://ns.adobe.com/xap", "Photoshop 3.0" })
            Assert.DoesNotContain(marker, System.Text.Encoding.Latin1.GetString(bytes));
        Assert.DoesNotContain(row.PhotoBlobId!.Value, await OrphansAfterAgeingAsync());                          // a staff photo is a reference

        // The same picture again: no new blob, nothing changed.
        var stored = _blobs.Stored;
        await using (var db = Fixture.CreateContext())
            Assert.False((await Photos(db).ReplaceAsync(_staff, LoginTestImages.JpegWithExifXmpIptc(1600, 1200), "again.jpg", Version(row), S.Actor, default)).Changed);
        Assert.Equal(stored, _blobs.Stored);

        // Replace: the new one is current, the old file is deleted after the save.
        var old = row.PhotoBlobId!.Value;
        await ReplaceAsync(LoginTestImages.Png(300, 300), "new.png");
        var replaced = await RowAsync();
        Assert.Equal(("image/png", 300), (replaced.PhotoContentType, replaced.PhotoWidth));
        Assert.False(File.Exists(PathOf(old)));

        // Remove.
        await using (var db = Fixture.CreateContext())
            await Photos(db).RemoveAsync(_staff, Version(replaced), S.Actor, default);
        var removed = await RowAsync();
        Assert.Null(removed.PhotoBlobId);
        Assert.False(File.Exists(PathOf(replaced.PhotoBlobId!.Value)));
        await using (var db = Fixture.CreateContext())
            Assert.Null(await Photos(db).OpenAsync(_staff, default));
        var audit = await WithDb(db => db.AuditLogEntries.AsNoTracking().Where(a => a.EventType == AuditEventTypes.StaffPhotoReplaced || a.EventType == AuditEventTypes.StaffPhotoRemoved)
            .Select(a => a.Details).ToListAsync());
        Assert.Equal(3, audit.Count);
        Assert.All(audit, d => Assert.Matches("sha256 [0-9a-f]{64}\\.$", d));
    }

    public static TheoryData<string, byte[], string> Refusals() => new()
    {
        { "photo_too_large", new byte[StaffPhotoService.MaxInputBytes + 1], "big.png" },
        { "photo_type_not_allowed", "GIF89a.........."u8.ToArray(), "a.gif" },
        { "photo_type_not_allowed", LoginTestImages.Png(100, 100), "a.jpg" },
        { "photo_type_not_allowed", LoginTestImages.AnimatedPng(100, 100), "a.png" },
        { "photo_dimensions", LoginTestImages.Png(63, 200), "a.png" },
        { "photo_dimensions", LoginTestImages.Png(4097, 64), "a.png" },
        { "photo_unreadable", LoginTestImages.Truncated(LoginTestImages.Jpeg(200, 200)), "a.jpg" },
        { "photo_unreadable", [], "a.png" },
    };

    [Theory]
    [MemberData(nameof(Refusals))]
    public async Task A_refused_file_writes_nothing_and_leaves_the_current_photo(string code, byte[] input, string name)
    {
        if (code == "photo_too_large") input[0] = 0x89;
        await ReplaceAsync(LoginTestImages.Png(200, 200), "current.png");
        var current = await RowAsync();
        var currentBytes = await ServedAsync();
        var stored = _blobs.Stored;

        var ex = await Assert.ThrowsAsync<ConfigurationException>(() => ReplaceAsync(input, name));
        Assert.Equal(code, ex.Code);
        Assert.Equal(stored, _blobs.Stored);
        await AssertCurrentPhotoIsAsync(current, currentBytes);
    }

    [Fact]
    public async Task A_stale_row_version_is_a_definite_failure_the_new_blob_is_deleted_and_the_current_photo_stays()
    {
        await ReplaceAsync(LoginTestImages.Png(200, 200, SKColors.Teal), "current.png");
        var current = await RowAsync();
        var currentBytes = await ServedAsync();
        var files = FilesOnDisk();

        await using (var db = Fixture.CreateContext())
            await Assert.ThrowsAsync<ConcurrencyConflictException>(() =>
                Photos(db).ReplaceAsync(_staff, LoginTestImages.Png(220, 220, SKColors.Orange), "next.png", Convert.ToBase64String(new byte[8]), S.Actor, default));
        Assert.Equal(files, FilesOnDisk());                                                                  // the new blob was written, then deleted
        await AssertCurrentPhotoIsAsync(current, currentBytes);
    }

    [Fact]
    public async Task An_uncertain_save_that_did_not_commit_is_checked_by_re_reading_and_only_the_unreferenced_new_blob_is_deleted()
    {
        await ReplaceAsync(LoginTestImages.Png(200, 200, SKColors.Teal), "current.png");
        var current = await RowAsync();
        var currentBytes = await ServedAsync();
        var files = FilesOnDisk();

        await Assert.ThrowsAsync<TimeoutException>(() => ReplaceAsync(LoginTestImages.Png(220, 220, SKColors.Orange), "next.png",
            s => s.TestHook_BeforeSave = () => throw new TimeoutException("connection lost")));
        Assert.Equal(files, FilesOnDisk());
        await AssertCurrentPhotoIsAsync(current, currentBytes);
    }

    [Fact]
    public async Task An_uncertain_save_that_did_commit_is_recognised_and_the_new_photo_stays_current()
    {
        await ReplaceAsync(LoginTestImages.Png(200, 200, SKColors.Teal), "current.png");
        var old = (await RowAsync()).PhotoBlobId!.Value;

        await ReplaceAsync(LoginTestImages.Png(220, 220, SKColors.Orange), "next.png", s => s.TestHook_AfterSave = () => throw new TimeoutException("answer lost"));
        var now = await RowAsync();
        Assert.NotEqual(old, now.PhotoBlobId);
        Assert.Equal(220, now.PhotoWidth);
        Assert.True(File.Exists(PathOf(now.PhotoBlobId!.Value)));
        Assert.False(File.Exists(PathOf(old)));
    }

    [Fact]
    public async Task When_the_re_read_also_fails_no_file_is_deleted_and_the_current_photo_stays()
    {
        await ReplaceAsync(LoginTestImages.Png(200, 200, SKColors.Teal), "current.png");
        var current = await RowAsync();
        var currentBytes = await ServedAsync();
        var files = FilesOnDisk();

        var row = await RowAsync();
        var db = Fixture.CreateContext();
        var service = Photos(db);
        service.TestHook_BeforeSave = async () => { await db.DisposeAsync(); throw new TimeoutException("connection lost"); };   // the re-read cannot run either
        await Assert.ThrowsAnyAsync<Exception>(() => service.ReplaceAsync(_staff, LoginTestImages.Png(220, 220, SKColors.Orange), "next.png", Version(row), S.Actor, default));

        Assert.Equal(files + 1, FilesOnDisk());                                                              // nothing deleted: the unreferenced new file is left for the sweep
        var orphans = await OrphansAfterAgeingAsync();
        Assert.Single(orphans);
        Assert.NotEqual(current.PhotoBlobId, orphans[0]);
        await AssertCurrentPhotoIsAsync(current, currentBytes);
    }

    [Fact]
    public async Task A_failed_old_blob_delete_after_commit_keeps_the_new_photo_and_the_old_file_is_listed_for_review()
    {
        await ReplaceAsync(LoginTestImages.Png(200, 200, SKColors.Teal), "current.png");
        var old = (await RowAsync()).PhotoBlobId!.Value;
        _blobs.FailDelete = true;
        await ReplaceAsync(LoginTestImages.Png(220, 220, SKColors.Orange), "next.png");
        _blobs.FailDelete = false;

        var now = await RowAsync();
        Assert.Equal(220, now.PhotoWidth);
        Assert.Equal([old], await OrphansAfterAgeingAsync());
    }
}
