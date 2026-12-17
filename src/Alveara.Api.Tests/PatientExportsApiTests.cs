using System.IO.Compression;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Xunit;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Patients.Portability.Package;
using Alveara.Api.Architecture.Permissions;
using Alveara.Api.Data;
using Session = Alveara.Api.Tests.SchedulingApiHarness.Session;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-018-C01, the export package through the real pipeline (real API, real SQL Server, cookie sessions and CSRF): each of the three downloads is its own permission, a POST that needs the CSRF token, and is
/// refused to an anonymous caller (401) and to every role that does not hold the permission (403); the downloads are sent with no-store and nosniff, carry the export id and result, and the bytes match the hash in the
/// header and in the history; a bad folder-naming value is 400; an unknown patient is 404 and a merged-away patient 409; the readable record is an attachment with a content-security policy; an audit store that is
/// down means nothing is sent (500 export_failed) and the row is Failed; permissions are separate (one patient's package does not open the bulk export) and an administrator can grant one without a code change; and the
/// history shows a person only their own exports unless they hold the bulk permission, while the overview explains the package before it is started.
/// </summary>
public class PatientExportsApiTests : IAsyncLifetime
{
    private readonly TestDatabaseFixture _fixture = new();
    private SchedulingTestSupport _s = null!;
    private SchedulingApiHarness _api = null!;
    private Guid _patient;
    private Session _admin = null!;
    private readonly Dictionary<string, Session> _others = new();

    public Task InitializeAsync() => _fixture.InitializeOwnerAsync(async () =>
    {
        _s = new SchedulingTestSupport(_fixture);
        _api = new SchedulingApiHarness(_fixture);
        await _s.ArrangeAsync();
        _patient = await _s.PatientAsync("Ann", "Rivera");
        _admin = await _api.SessionAsync("Admin");
        foreach (var role in new[] { "Dentist", "Hygienist", "Assistant", "FrontDesk", "Billing", "OfficeManager" }) _others[role] = await _api.SessionAsync(role);
    });

    public Task DisposeAsync() { _api.Dispose(); return _fixture.DisposeAsync(); }

    private string PackageUrl(Guid? id = null) => $"/api/patient-exports/patients/{id ?? _patient}/package";
    private const string AllUrl = "/api/patient-exports/all-patients/package";
    private string RecordUrl(Guid? id = null) => $"/api/patient-exports/patients/{id ?? _patient}/readable-record";

    private static async Task<HttpResponseMessage> PostAsync(Session session, string url, object? body = null, bool csrf = true)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, url);
        if (csrf) request.Headers.Add("X-CSRF-Token", session.Csrf);
        if (body is not null) request.Content = JsonContent.Create(body);
        return await session.Client.SendAsync(request);
    }

    private static Dictionary<string, byte[]> Unzip(byte[] bytes)
    {
        using var archive = new ZipArchive(new MemoryStream(bytes), ZipArchiveMode.Read);
        return archive.Entries.ToDictionary(e => e.FullName, e => { using var s = e.Open(); using var m = new MemoryStream(); s.CopyTo(m); return m.ToArray(); });
    }

    private async Task<List<DataExportHistory>> HistoryRowsAsync() { await using var db = _fixture.CreateContext(); return await db.DataExportHistory.AsNoTracking().OrderBy(h => h.RequestedAtUtc).ToListAsync(); }

    private async Task<int> AuditCountAsync(string eventType) { await using var db = _fixture.CreateContext(); return await db.AuditLogEntries.CountAsync(a => a.EventType == eventType); }

    [Fact]
    public async Task The_administrator_downloads_a_package_that_no_cache_may_keep_and_the_bytes_match_the_hash_and_the_history()
    {
        var response = await PostAsync(_admin, PackageUrl());
        var bytes = await response.Content.ReadAsByteArrayAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("application/zip", response.Content.Headers.ContentType?.MediaType);
        Assert.Matches(@"^dentalkeep-patient-package-[0-9a-f]{32}\.zip$", response.Content.Headers.ContentDisposition?.FileNameStar ?? response.Content.Headers.ContentDisposition?.FileName?.Trim('"'));
        Assert.Contains("no-store", response.Headers.CacheControl?.ToString());
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
        var exportId = Guid.Parse(response.Headers.GetValues("X-Export-Id").Single());
        Assert.Equal("Complete", response.Headers.GetValues("X-Export-Result").Single());
        Assert.Equal("0", response.Headers.GetValues("X-Export-Problems").Single());
        var sha = Convert.ToHexStringLower(SHA256.HashData(bytes));
        Assert.Equal(sha, response.Headers.GetValues("X-Package-Sha256").Single());
        var row = Assert.Single(await HistoryRowsAsync());
        Assert.Equal((exportId, sha, bytes.Length, DataExportResult.Complete, _admin.UserId), (row.ExportId, row.Sha256, (int)row.SizeBytes, row.Result, row.RequestedByUserId));
        var manifest = JsonDocument.Parse(Unzip(bytes)["manifest.json"]).RootElement;
        Assert.Equal(("OnePatient", exportId), (manifest.GetProperty("scope").GetProperty("kind").GetString(), manifest.GetProperty("exportId").GetGuid()));
        Assert.Equal(1, await AuditCountAsync(AuditEventTypes.PatientDataPackageExported));
    }

    [Fact]
    public async Task The_request_may_leave_out_the_document_files_and_choose_the_folder_naming_and_a_bad_choice_is_400()
    {
        var response = await PostAsync(_admin, PackageUrl(), new { includeDocumentFiles = false, folderNaming = "NameAndId" });
        var manifest = JsonDocument.Parse(Unzip(await response.Content.ReadAsByteArrayAsync())["manifest.json"]).RootElement;

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.False(manifest.GetProperty("documentFilesIncluded").GetBoolean());
        Assert.Equal("NameAndId", manifest.GetProperty("folderNaming").GetString());
        Assert.False((await HistoryRowsAsync()).Single().IncludesDocumentFiles);

        var bad = await _admin.SendAsync(HttpMethod.Post, PackageUrl(), new { folderNaming = "names" });
        Assert.Equal((HttpStatusCode.BadRequest, "invalid_folder_naming"), (bad.Status, bad.Body.GetProperty("error").GetString()));
        var wrongType = await _admin.SendAsync(HttpMethod.Post, PackageUrl(), new { includeDocumentFiles = "yes" });
        Assert.Equal(HttpStatusCode.BadRequest, wrongType.Status);
        Assert.Single(await HistoryRowsAsync());                                                                    // neither refusal left a row
    }

    [Fact]
    public async Task The_administrator_downloads_every_patients_package()
    {
        var response = await PostAsync(_admin, AllUrl, new { includeDocumentFiles = false });
        var bytes = await response.Content.ReadAsByteArrayAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.StartsWith("dentalkeep-all-patients-package-", response.Content.Headers.ContentDisposition?.FileNameStar ?? response.Content.Headers.ContentDisposition?.FileName?.Trim('"'));
        var entries = Unzip(bytes);
        var manifest = JsonDocument.Parse(entries["manifest.json"]).RootElement;
        Assert.Equal("AllPatients", manifest.GetProperty("scope").GetProperty("kind").GetString());
        Assert.True(entries.ContainsKey($"readable-records/{_patient:D}.html"));
        var row = Assert.Single(await HistoryRowsAsync());
        Assert.Equal((DataExportScope.AllPatients, (Guid?)null), (row.Scope, row.SubjectRecordId));
        Assert.Equal(1, await AuditCountAsync(AuditEventTypes.AllPatientDataPackageExported));
    }

    [Fact]
    public async Task The_readable_record_is_an_attachment_the_page_cannot_script_and_it_is_recorded_as_a_readable_record()
    {
        var response = await PostAsync(_admin, RecordUrl());
        var page = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
        Assert.Matches(@"^dentalkeep-readable-record-[0-9a-f]{32}\.html$", response.Content.Headers.ContentDisposition?.FileNameStar ?? response.Content.Headers.ContentDisposition?.FileName?.Trim('"'));
        Assert.Equal("attachment", response.Content.Headers.ContentDisposition?.DispositionType);
        Assert.Contains("no-store", response.Headers.CacheControl?.ToString());
        Assert.Contains("sandbox", response.Headers.GetValues("Content-Security-Policy").Single());
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Contains("<h1>Ann Rivera</h1>", page);
        var row = Assert.Single(await HistoryRowsAsync());
        Assert.Equal((DataExportKind.ReadableRecord, _patient, DataExportResult.Complete), (row.Kind, row.SubjectRecordId, row.Result));
        Assert.Equal(Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(page))), row.Sha256);
        Assert.Equal(1, await AuditCountAsync(AuditEventTypes.PatientReadableRecordExported));
    }

    [Fact]
    public async Task Every_download_and_both_reads_are_refused_to_an_anonymous_caller_and_to_every_role_without_the_permission()
    {
        using var anonymous = _api.Factory.CreateClient();
        foreach (var url in new[] { PackageUrl(), AllUrl, RecordUrl() })
            Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.PostAsync(url, null)).StatusCode);
        foreach (var url in new[] { "/api/patient-exports/history", "/api/patient-exports/overview" })
            Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync(url)).StatusCode);

        foreach (var (role, session) in _others)
        {
            foreach (var url in new[] { PackageUrl(), AllUrl, RecordUrl() })
                Assert.True(HttpStatusCode.Forbidden == (await PostAsync(session, url)).StatusCode, $"{role} must not POST {url}");
            foreach (var url in new[] { "/api/patient-exports/history", "/api/patient-exports/overview" })
                Assert.True(HttpStatusCode.Forbidden == (await session.Client.GetAsync(url)).StatusCode, $"{role} must not read {url}");
        }

        Assert.Empty(await HistoryRowsAsync());                                                                    // nothing was exported, so nothing was recorded
    }

    [Fact]
    public async Task A_download_without_the_csrf_token_is_refused_and_nothing_is_recorded()
    {
        foreach (var url in new[] { PackageUrl(), AllUrl, RecordUrl() })
        {
            var refused = await _admin.SendAsync(HttpMethod.Post, url, csrf: false);
            Assert.Equal((HttpStatusCode.BadRequest, "csrf_token_invalid"), (refused.Status, refused.Body.GetProperty("error").GetString()));
        }

        Assert.Empty(await HistoryRowsAsync());
        var link = await _admin.Client.GetAsync(PackageUrl());                                                        // a plain link cannot start an export (the host answers an unknown GET with the front page)
        Assert.NotEqual("application/zip", link.Content.Headers.ContentType?.MediaType);
        Assert.Empty(await HistoryRowsAsync());
    }

    [Fact]
    public async Task An_unknown_patient_is_404_and_a_patient_merged_away_is_409_and_neither_is_recorded()
    {
        var unknown = await _admin.SendAsync(HttpMethod.Post, PackageUrl(Guid.NewGuid()));
        var unknownRecord = await _admin.SendAsync(HttpMethod.Post, RecordUrl(Guid.NewGuid()));
        Assert.Equal(("patient_not_found", "patient_not_found"), (unknown.Body.GetProperty("error").GetString(), unknownRecord.Body.GetProperty("error").GetString()));
        Assert.Equal((HttpStatusCode.NotFound, HttpStatusCode.NotFound), (unknown.Status, unknownRecord.Status));

        var survivor = await _s.PatientAsync("Cy", "Kim");
        var preview = (await _admin.SendAsync(HttpMethod.Get, $"/api/patient-merges/preview?sourceId={_patient}&survivorId={survivor}")).Body;
        var merge = await _admin.SendAsync(HttpMethod.Post, "/api/patient-merges", new
        {
            sourcePatientId = _patient, survivorPatientId = survivor, reason = "Registered twice",
            sourceRowVersion = preview.GetProperty("sourceRowVersion").GetString(), survivorRowVersion = preview.GetProperty("survivorRowVersion").GetString(),
            fieldChoices = preview.GetProperty("conflicts").EnumerateArray().ToDictionary(c => c.GetProperty("field").GetString()!, _ => "Source"), confirmed = true, confirmIdentityDifference = true,
        }, "merge-for-exports");
        Assert.Equal(HttpStatusCode.OK, merge.Status);

        var merged = await _admin.SendAsync(HttpMethod.Post, PackageUrl());
        var mergedRecord = await _admin.SendAsync(HttpMethod.Post, RecordUrl());
        Assert.Equal((HttpStatusCode.Conflict, "patient_merged"), (merged.Status, merged.Body.GetProperty("error").GetString()));
        Assert.Equal((HttpStatusCode.Conflict, "patient_merged"), (mergedRecord.Status, mergedRecord.Body.GetProperty("error").GetString()));
        Assert.Empty(await HistoryRowsAsync());
    }

    [Fact]
    public async Task When_the_audit_store_is_down_nothing_is_sent_the_answer_is_a_stable_code_and_the_row_is_failed()
    {
        await using (var db = _fixture.CreateContext())
            await db.Database.ExecuteSqlRawAsync("CREATE TRIGGER [TR_TestFault] ON [AuditLogEntries] AFTER INSERT AS BEGIN IF EXISTS (SELECT 1 FROM inserted WHERE [EventType] IN ('PatientReadableRecordExported', 'PatientDataPackageExported')) THROW 59034, 'the audit store is down', 1; END");
        try
        {
            foreach (var url in new[] { RecordUrl(), PackageUrl() })
            {
                var response = await PostAsync(_admin, url);
                var text = await response.Content.ReadAsStringAsync();
                Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
                Assert.Equal("export_failed", JsonDocument.Parse(text).RootElement.GetProperty("error").GetString());
                Assert.DoesNotContain("Rivera", text);                                                              // no page and no package left
                Assert.False(response.Headers.Contains("X-Export-Id"));
            }

            Assert.All(await HistoryRowsAsync(), r => Assert.Equal(DataExportResult.Failed, r.Result));
            Assert.Equal(2, await AuditCountAsync(AuditEventTypes.DataExportFailed));
        }
        finally
        {
            await using var db = _fixture.CreateContext();
            await db.Database.ExecuteSqlRawAsync("DROP TRIGGER [TR_TestFault]");
        }
    }

    [Fact]
    public async Task The_three_permissions_are_separate_and_an_administrator_can_grant_one_without_a_code_change()
    {
        await GrantAsync("Dentist", Permission.ExportPatientData);
        // ALV-N028 OD-10: the export permission alone no longer makes a complete package for someone who may not see every domain - refused, nothing recorded
        var refused = await PostAsync(_others["Dentist"], PackageUrl());
        Assert.Equal((HttpStatusCode.Forbidden, "complete_record_access_required"), (refused.StatusCode, (await JsonDocument.ParseAsync(await refused.Content.ReadAsStreamAsync())).RootElement.GetProperty("error").GetString()));
        Assert.Empty(await HistoryRowsAsync());
        await GrantFullPackageAccessAsync("Dentist");

        Assert.Equal(HttpStatusCode.OK, (await PostAsync(_others["Dentist"], PackageUrl())).StatusCode);              // the granted one
        Assert.Equal(HttpStatusCode.Forbidden, (await PostAsync(_others["Dentist"], AllUrl)).StatusCode);              // does not open the bulk export
        Assert.Equal(HttpStatusCode.Forbidden, (await PostAsync(_others["Dentist"], RecordUrl())).StatusCode);         // nor the stand-alone readable record
        Assert.Equal(_others["Dentist"].UserId, (await HistoryRowsAsync()).Single().RequestedByUserId);
    }

    [Fact]
    public async Task The_history_shows_a_person_only_their_own_exports_unless_they_hold_the_bulk_permission_and_has_no_patient_detail()
    {
        await GrantAsync("Dentist", Permission.ExportPatientData);
        await GrantFullPackageAccessAsync("Dentist");                                                                   // OD-10: a complete package needs every domain's permission
        Assert.Equal(HttpStatusCode.OK, (await PostAsync(_admin, PackageUrl())).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await PostAsync(_others["Dentist"], PackageUrl())).StatusCode);

        var asDentist = await _others["Dentist"].SendAsync(HttpMethod.Get, "/api/patient-exports/history");
        var asAdmin = await _admin.SendAsync(HttpMethod.Get, "/api/patient-exports/history");

        Assert.Equal(HttpStatusCode.OK, asDentist.Status);
        Assert.Equal(1, asDentist.Body.GetArrayLength());
        Assert.Equal(2, asAdmin.Body.GetArrayLength());
        Assert.Equal("Complete", asAdmin.Body[0].GetProperty("result").GetString());
        Assert.False(asAdmin.Body[0].GetProperty("interrupted").GetBoolean());
        Assert.Equal(_patient, asAdmin.Body[0].GetProperty("patientId").GetGuid());
        Assert.DoesNotContain("Rivera", asAdmin.Body.GetRawText());
        var invalid = await _admin.SendAsync(HttpMethod.Get, "/api/patient-exports/history?limit=0");
        Assert.Equal((HttpStatusCode.BadRequest, "invalid_limit"), (invalid.Status, invalid.Body.GetProperty("error").GetString()));
        Assert.Equal(1, (await _admin.SendAsync(HttpMethod.Get, "/api/patient-exports/history?limit=1")).Body.GetArrayLength());
    }

    [Fact]
    public async Task The_overview_explains_the_package_before_it_is_started()
    {
        var overview = await _admin.SendAsync(HttpMethod.Get, "/api/patient-exports/overview");

        Assert.Equal(HttpStatusCode.OK, overview.Status);
        Assert.Equal(ExportDomainCatalog.Domains.Count, overview.Body.GetProperty("domains").GetArrayLength());
        Assert.Equal(ExportDomainCatalog.Excluded.Count, overview.Body.GetProperty("excluded").GetArrayLength());
        Assert.Equal(5000, overview.Body.GetProperty("maxPatients").GetInt32());
        Assert.Equal("IdOnly", overview.Body.GetProperty("defaultFolderNaming").GetString());
        Assert.Equal("TableByTable", overview.Body.GetProperty("allPatientsReadMode").GetString());
        Assert.True(overview.Body.GetProperty("patientCount").GetInt32() >= 1);
        Assert.True(overview.Body.GetProperty("allPatientsWithinLimits").GetBoolean());
        Assert.False(string.IsNullOrWhiteSpace(overview.Body.GetProperty("practiceTimeZone").GetString()));
    }

    // ---------- ALV-N028 preflight G5 (U-019, OD-2): the readable record's "Documents" section follows the exporter's PD-24 read scope ----------

    private static readonly Guid ClinicalCategory = Alveara.Api.Architecture.Documents.DocumentCategorySeeds.Radiograph;
    private static readonly Guid NonClinicalCategory = Alveara.Api.Architecture.Documents.DocumentCategorySeeds.InsuranceCard;
    private static readonly Guid OddCategory = Alveara.Api.Architecture.Documents.DocumentCategorySeeds.Other;
    private const string ClinicalName = "u019-clinical-xray-film.pdf";
    private const string NonClinicalName = "u019-insurance-card-front.pdf";

    private async Task SeedDocumentsAsync()
    {
        await using var db = _fixture.CreateContext();
        // classified here, not taken from the seeds, so the test says exactly what it relies on; "Unknown" is an unrecognized class (read as Clinical)
        await db.Database.ExecuteSqlAsync($"UPDATE [DocumentCategories] SET [Classification] = 'Clinical' WHERE [Id] = {ClinicalCategory}");
        await db.Database.ExecuteSqlAsync($"UPDATE [DocumentCategories] SET [Classification] = 'NonClinical' WHERE [Id] = {NonClinicalCategory}");
        foreach (var (category, name) in new[] { (ClinicalCategory, ClinicalName), (NonClinicalCategory, NonClinicalName) })
            db.Add(new Alveara.Api.Architecture.Documents.PatientDocument
            {
                Id = Guid.NewGuid(), PatientId = _patient, CategoryId = category, DocumentDate = new DateOnly(2030, 1, 10), OriginalFileName = name, Description = name + " description", DetectedType = "pdf",
                ContentType = "application/pdf", SizeBytes = 10, Sha256 = new string('a', 64), BlobId = Guid.NewGuid(), ImportedByUserId = _admin.UserId, ImportedAtUtc = DateTimeOffset.UtcNow,
                IdempotencyKey = $"u019-{Guid.NewGuid():N}", RequestHash = new string('b', 64),
            });
        await db.SaveChangesAsync();
    }

    private async Task<string> ReadableRecordAsync(Session session)
    {
        var response = await PostAsync(session, RecordUrl());
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.Content.ReadAsStringAsync();
    }

    [Fact]
    public async Task The_readable_record_lists_clinical_documents_only_for_an_exporter_who_may_read_them()
    {
        await SeedDocumentsAsync();
        await GrantAsync("FrontDesk", Permission.ExportPatientReadableRecord);   // ViewDocuments, no ViewClinicalDocumentation
        await GrantAsync("Dentist", Permission.ExportPatientReadableRecord);     // ViewDocuments and ViewClinicalDocumentation

        var full = await ReadableRecordAsync(_admin);
        var dentist = await ReadableRecordAsync(_others["Dentist"]);
        foreach (var page in new[] { full, dentist })
        {
            Assert.Contains(ClinicalName, page);
            Assert.Contains(NonClinicalName, page);
        }
        var desk = await ReadableRecordAsync(_others["FrontDesk"]);
        Assert.Contains(NonClinicalName, desk);
        Assert.DoesNotContain(ClinicalName, desk);                          // neither its file name nor its description, anywhere on the page
        Assert.DoesNotContain("u019-clinical", desk);
        // both seeded documents carry the same SHA-256: one listed document row on the reader's page, two for the full reader (no stray row, no hash of the hidden one)
        Assert.Equal(1, Regex.Count(desk, new string('a', 64)));
        Assert.Equal(2, Regex.Count(full, new string('a', 64)));
        Assert.Contains("Documents you may read are listed here.", desk);   // says the list follows the reader, never that something was left out
        Assert.Equal(3, await HistoryRowsCompleteAsync());                  // each export is still recorded as before
    }

    [Fact]
    public async Task An_exporter_without_ViewDocuments_sees_no_document_and_a_category_cannot_hold_an_unrecognized_class()
    {
        await SeedDocumentsAsync();
        // PD-24's other rule: a class that is neither Clinical nor NonClinical cannot be stored (the code would read it as Clinical; the database refuses it first)
        await using (var db = _fixture.CreateContext())
            Assert.Contains("CK_DocumentCategories_Classification", (await Assert.ThrowsAnyAsync<Microsoft.Data.SqlClient.SqlException>(() =>
                db.Database.ExecuteSqlAsync($"UPDATE [DocumentCategories] SET [Classification] = 'Unknown' WHERE [Id] = {OddCategory}"))).Message);

        await GrantAsync("Billing", Permission.ExportPatientReadableRecord);
        await OverrideAsync("Billing", Permission.ViewDocuments, "Revoke");   // reads no document at all (DocumentReadScope.None)
        var billing = await ReadableRecordAsync(_others["Billing"]);
        foreach (var name in new[] { ClinicalName, NonClinicalName }) Assert.DoesNotContain(name, billing);
        Assert.Equal(0, Regex.Count(billing, new string('a', 64)));
        Assert.DoesNotContain("id=\"s-documents\"", billing);                 // U-116: a reader of no document gets no Documents section at all
        Assert.Contains("Left out: ", billing);
    }

    // ---------- ALV-N028 preflight G5 (U-116, owner decision 2026-12-12, option 2): every section follows the exporter's effective permissions ----------

    private static ReadableRecordAccess DefaultAccess(Role role)
    {
        bool Has(Permission p) => PermissionMatrix.RoleHas(role, p);
        var documents = Has(Permission.ViewDocuments);
        return new ReadableRecordAccess(Has(Permission.ViewClinicalDocumentation), Has(Permission.ViewPrescriptions), Has(Permission.ViewSchedule), Has(Permission.ViewBilling),
            Has(Permission.ViewFollowUps), Has(Permission.ViewSignedForms), Has(Permission.ViewExternalCases),
            new Alveara.Api.Architecture.Documents.DocumentReadScope(documents, documents && Has(Permission.ViewClinicalDocumentation)));
    }

    private static string FileNameOf(HttpResponseMessage r) => r.Content.Headers.ContentDisposition?.FileNameStar ?? r.Content.Headers.ContentDisposition!.FileName!.Trim('"');

    [Theory]
    [InlineData("Dentist")]
    [InlineData("Hygienist")]
    [InlineData("Assistant")]
    [InlineData("FrontDesk")]
    [InlineData("Billing")]
    [InlineData("OfficeManager")]
    public async Task Each_role_given_the_export_gets_exactly_the_sections_its_permissions_open(string roleName)
    {
        await GrantAsync(roleName, Permission.ExportPatientReadableRecord);
        var access = DefaultAccess(Enum.Parse<Role>(roleName));
        var response = await PostAsync(_others[roleName], RecordUrl());
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var page = await response.Content.ReadAsStringAsync();

        foreach (var (key, gate) in ReadableRecordAccess.Gates)
            Assert.True(gate(access) == page.Contains($"id=\"s-{key}\""), $"{roleName}: section {key} expected {(gate(access) ? "shown" : "left out")}");
        Assert.Equal(!access.IsFull, page.Contains("Permission-filtered record: this is NOT the complete patient record."));
        Assert.Equal(!access.IsFull, FileNameOf(response).StartsWith("dentalkeep-readable-record-filtered-", StringComparison.Ordinal));
        Assert.Contains("<h1>Ann Rivera</h1>", page);
    }

    [Fact]
    public async Task One_revoked_permission_removes_its_section_and_marks_the_record_filtered_and_full_access_is_unmarked()
    {
        await GrantAsync("Dentist", Permission.ExportPatientReadableRecord);
        var before = await PostAsync(_others["Dentist"], RecordUrl());                     // the Dentist holds every section's permission: the complete record
        var full = await before.Content.ReadAsStringAsync();
        Assert.Contains("id=\"s-billing\"", full);
        Assert.DoesNotContain("Permission-filtered", full);
        Assert.Matches(@"^dentalkeep-readable-record-[0-9a-f]{32}\.html$", FileNameOf(before));

        await OverrideAsync("Dentist", Permission.ViewBilling, "Revoke");
        var after = await PostAsync(_others["Dentist"], RecordUrl());
        var page = await after.Content.ReadAsStringAsync();
        Assert.DoesNotContain("id=\"s-billing\"", page);
        Assert.DoesNotContain("href=\"#s-billing\"", page);
        Assert.Contains("Left out: Billing entries.", page);
        Assert.Contains("id=\"s-diagnoses\"", page);                                      // everything else stays
        Assert.StartsWith("dentalkeep-readable-record-filtered-", FileNameOf(after));
        await using var db = _fixture.CreateContext();
        Assert.Contains(await db.AuditLogEntries.AsNoTracking().Where(a => a.EventType == AuditEventTypes.PatientReadableRecordExported).Select(a => a.Details).ToListAsync(),
            d => d.Contains("permission-filtered: 1 part(s) left out"));

        var admin = await ReadableRecordAsync(_admin);                                        // the Administrator: complete and unmarked
        Assert.DoesNotContain("Permission-filtered", admin);
    }

    [Fact]
    public async Task Without_ViewPatientRecords_nothing_is_made_or_recorded()
    {
        await GrantAsync("Hygienist", Permission.ExportPatientReadableRecord);
        await OverrideAsync("Hygienist", Permission.ViewPatientRecords, "Revoke");
        var before = (await HistoryRowsAsync()).Count;
        var refused = await PostAsync(_others["Hygienist"], RecordUrl());
        Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
        Assert.Contains("patient_record_access_required", await refused.Content.ReadAsStringAsync());
        Assert.DoesNotContain("Ann", await refused.Content.ReadAsStringAsync());
        Assert.Equal(before, (await HistoryRowsAsync()).Count);
    }

    private async Task<int> HistoryRowsCompleteAsync()
    {
        await using var db = _fixture.CreateContext();
        return await db.DataExportHistory.CountAsync(h => h.Kind == DataExportKind.ReadableRecord && h.Result == DataExportResult.Complete);
    }

    private Task GrantAsync(string role, Permission permission) => OverrideAsync(role, permission, "Grant");

    /// <summary>ALV-N028 OD-10: grants a role every domain permission a one-patient package needs that it does not hold by default.</summary>
    private async Task GrantFullPackageAccessAsync(string role)
    {
        foreach (var p in CompleteRecordAccess.ForPackage(Permission.ExportPatientData).Where(p => p != Permission.ExportPatientData && !PermissionMatrix.RoleHas(Enum.Parse<Role>(role), p)))
            await GrantAsync(role, p);
    }

    private async Task OverrideAsync(string role, Permission permission, string effect)
    {
        await using var db = _fixture.CreateContext();
        await using var tx = await db.Database.BeginTransactionAsync();
        await db.Database.ExecuteSqlAsync($"UPDATE [PermissionPolicyState] SET [Version] = [Version] + 1, [UpdatedAtUtc] = SYSDATETIMEOFFSET() WHERE [Id] = 1");
        db.RolePermissionOverrides.Add(new RolePermissionOverride
        {
            Id = Guid.NewGuid(), Role = role, Permission = permission.ToString(), Effect = effect, Reason = "controlled setup", ChangedByUserId = _admin.UserId, ChangedAtUtc = DateTimeOffset.UtcNow,
        });
        await db.SaveChangesAsync();
        await tx.CommitAsync();
    }
}
