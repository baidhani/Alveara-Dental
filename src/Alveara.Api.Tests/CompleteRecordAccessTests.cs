using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Xunit;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Patients;
using Alveara.Api.Architecture.Patients.Portability.Package;
using Alveara.Api.Architecture.Permissions;
using Alveara.Api.Architecture.Storage;
using Alveara.Api.Data;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N028 preflight G5, owner decision OD-10 (2026-12-12): the complete outputs - the one-patient package, the all-patients package and the clinical-record copy - stay complete. Someone who may not
/// see every data domain they carry is refused (403 complete_record_access_required) with nothing recorded and nothing made, never handed a thinner copy. Proven with the REAL authorization over a
/// controlled policy: an Office Manager granted every needed permission succeeds, and the same account with any ONE of them revoked is refused - for each permission in turn. A permission lost
/// while the package is built stops it before delivery: no file, the history row Failed and DataExportFailed audited.
/// </summary>
public class CompleteRecordAccessTests : TreatmentPlanTestBase
{
    private string _temp = null!;

    public override async Task InitializeAsync()
    {
        await base.InitializeAsync();
        _temp = Path.Combine(Path.GetTempPath(), $"alveara-od10-test-{Guid.NewGuid():N}");
        Directory.CreateDirectory(_temp);
    }

    public override async Task DisposeAsync()
    {
        await base.DisposeAsync();
        if (Directory.Exists(_temp)) Directory.Delete(_temp, recursive: true);
    }

    private async Task<Guid> ManagerAsync()
    {
        var id = Guid.NewGuid();
        await using var db = Fixture.CreateContext();
        db.UserAccounts.Add(new UserAccount { Id = id, Username = $"m-{Guid.NewGuid():N}", Role = Role.OfficeManager, CreatedAtUtc = DateTimeOffset.UtcNow });
        await db.SaveChangesAsync();
        return id;
    }

    /// <summary>The real authorization over a policy where the Office Manager is granted every permission in <paramref name="granted"/> and has <paramref name="revoked"/> (if any) explicitly revoked.</summary>
    private ExportAuthorization Authorization(IEnumerable<Permission> granted, Permission? revoked = null)
    {
        var source = new ControlledPolicySource { Version = 1 };
        foreach (var p in granted.Where(p => p != revoked)) source.Overrides.Add(PolicyTestSupport.Override(nameof(Role.OfficeManager), p.ToString(), OverrideEffects.Grant));
        if (revoked is { } r) source.Overrides.Add(PolicyTestSupport.Override(nameof(Role.OfficeManager), r.ToString(), OverrideEffects.Revoke));
        IEffectivePermissions permissions = new EffectivePermissionService(PolicyTestSupport.Store(source));
        var services = new ServiceCollection().AddScoped(_ => Fixture.CreateContext()).AddSingleton(permissions).BuildServiceProvider();
        return new ExportAuthorization(services.GetRequiredService<IServiceScopeFactory>());
    }

    private PatientDataPackageService Packages(AlveraDbContext db, IExportAuthorization authorization)
    {
        var services = new ServiceCollection().AddScoped(_ => Fixture.CreateContext()).BuildServiceProvider();
        var options = Options.Create(new DataExportOptions { TempDirectory = _temp });
        var documents = new PackageDocumentWriter(db, new LocalDiskBlobStorage(Path.Combine(_temp, "blobs")), options, NullLogger<PackageDocumentWriter>.Instance);
        var builder = new PatientDataPackageBuilder(db, Clock, options, new ReadableRecordLoader(db, Clock), documents, NullLogger<PatientDataPackageBuilder>.Instance);
        return new PatientDataPackageService(db, builder, authorization, Clock, new ExportFailureRecorder(services.GetRequiredService<IServiceScopeFactory>(), Clock, NullLogger<ExportFailureRecorder>.Instance));
    }

    private static readonly PackageChoices ManifestOnly = new(IncludeDocumentFiles: false);

    private Task<DataPackageFile> OnePatientAsync(Guid actor, IExportAuthorization authorization) => WithDb(db => Packages(db, authorization).ExportPatientAsync(Ann, actor, default, ManifestOnly));
    private Task<DataPackageFile> AllPatientsAsync(Guid actor, IExportAuthorization authorization) => WithDb(db => Packages(db, authorization).ExportAllAsync(actor, default, ManifestOnly));
    private Task<IssuedRecordCopy> CopyAsync(Guid actor, IExportAuthorization authorization) =>
        WithDb(db => new ClinicalRecordCopyService(db, new ReadableRecordLoader(db, Clock), Clock, NullLogger<ClinicalRecordCopyService>.Instance, authorization).IssueAsync(Ann, $"k-{Guid.NewGuid():N}", null, actor, default));

    private Task<int> HistoryRowsAsync(Guid actor) => WithDb(db => db.DataExportHistory.CountAsync(h => h.RequestedByUserId == actor));
    private Task<int> CopyRowsAsync(Guid actor) => WithDb(db => db.ClinicalRecordCopyIssues.CountAsync(i => i.IssuedByUserId == actor));

    [Fact]
    public void Every_package_domain_is_mapped_to_permissions_and_nothing_else_is()
    {
        Assert.Equal(ExportDomainCatalog.Domains.Select(d => d.Key).OrderBy(k => k), CompleteRecordAccess.PackageDomains.Keys.OrderBy(k => k));
        Assert.All(CompleteRecordAccess.PackageDomains.Values, p => Assert.NotEmpty(p));
        Assert.Contains(Permission.ExportPatientData, CompleteRecordAccess.ForPackage(Permission.ExportPatientData));
        Assert.Contains(Permission.ExportAllPatientData, CompleteRecordAccess.ForPackage(Permission.ExportAllPatientData));
        // the copy carries every readable-record section: each section gate's permission (and the export and patient-record permissions) is required
        Assert.Equal(new[] { Permission.ExportPatientReadableRecord, Permission.ViewPatientRecords, Permission.ViewClinicalDocumentation, Permission.ViewPrescriptions, Permission.ViewSchedule,
            Permission.ViewBilling, Permission.ViewFollowUps, Permission.ViewSignedForms, Permission.ViewExternalCases, Permission.ViewDocuments }.OrderBy(p => p), CompleteRecordAccess.ForRecordCopy.OrderBy(p => p));
    }

    [Fact]
    public async Task One_patient_package_is_refused_when_any_single_domain_permission_is_revoked_and_made_complete_with_all()
    {
        var manager = await ManagerAsync();
        var required = CompleteRecordAccess.ForPackage(Permission.ExportPatientData);
        foreach (var revoked in required)
        {
            var e = await Assert.ThrowsAsync<PatientException>(() => OnePatientAsync(manager, Authorization(required, revoked)));
            Assert.True(("complete_record_access_required", 403) == (e.Code, e.StatusCode), $"{revoked}: {e.Code}");
        }
        Assert.Equal(0, await HistoryRowsAsync(manager));                                                       // refused before anything is recorded

        await using var file = await OnePatientAsync(manager, Authorization(required));
        Assert.Equal("Complete", file.Result);
        Assert.Equal(1, await HistoryRowsAsync(manager));
    }

    [Fact]
    public async Task All_patients_package_is_refused_when_any_single_domain_permission_is_revoked_and_made_complete_with_all()
    {
        var manager = await ManagerAsync();
        var required = CompleteRecordAccess.ForPackage(Permission.ExportAllPatientData);
        foreach (var revoked in required)
        {
            var e = await Assert.ThrowsAsync<PatientException>(() => AllPatientsAsync(manager, Authorization(required, revoked)));
            Assert.True(("complete_record_access_required", 403) == (e.Code, e.StatusCode), $"{revoked}: {e.Code}");
        }
        Assert.Equal(0, await HistoryRowsAsync(manager));

        await using var file = await AllPatientsAsync(manager, Authorization(required));
        Assert.Equal("Complete", file.Result);
    }

    [Fact]
    public async Task Clinical_record_copy_is_refused_when_any_single_section_permission_is_revoked_and_issued_with_all()
    {
        var manager = await ManagerAsync();
        foreach (var revoked in CompleteRecordAccess.ForRecordCopy)
        {
            var e = await Assert.ThrowsAsync<PatientException>(() => CopyAsync(manager, Authorization(CompleteRecordAccess.ForRecordCopy, revoked)));
            Assert.True(("complete_record_access_required", 403) == (e.Code, e.StatusCode), $"{revoked}: {e.Code}");
        }
        Assert.Equal(0, await CopyRowsAsync(manager));

        var issued = await CopyAsync(manager, Authorization(CompleteRecordAccess.ForRecordCopy));
        Assert.False(issued.Issue.Id == Guid.Empty);
        Assert.Equal(1, await CopyRowsAsync(manager));
    }

    [Fact]
    public async Task A_disabled_or_unknown_account_and_an_unreadable_policy_are_refused()
    {
        var manager = await ManagerAsync();
        var required = CompleteRecordAccess.ForPackage(Permission.ExportPatientData);
        var unknown = await Assert.ThrowsAsync<PatientException>(() => OnePatientAsync(Guid.NewGuid(), Authorization(required)));
        Assert.Equal(("complete_record_access_required", 403), (unknown.Code, unknown.StatusCode));

        var failing = new ControlledPolicySource { Version = 1, Failing = true };
        var services = new ServiceCollection().AddScoped(_ => Fixture.CreateContext()).AddSingleton<IEffectivePermissions>(new EffectivePermissionService(PolicyTestSupport.Store(failing))).BuildServiceProvider();
        var outage = await Assert.ThrowsAsync<PatientException>(() => OnePatientAsync(manager, new ExportAuthorization(services.GetRequiredService<IServiceScopeFactory>())));
        Assert.Equal(("permission_policy_unavailable", 503), (outage.Code, outage.StatusCode));
        Assert.Equal(0, await HistoryRowsAsync(manager));
    }

    /// <summary>Allows the first full-access check (before the build) and refuses the second (before delivery), as if the permission were revoked while the package was being built.</summary>
    private sealed class RevokedDuringBuild(IExportAuthorization inner) : IExportAuthorization
    {
        private int _fullChecks;
        public Task EnsureStillAllowedAsync(Guid actor, Permission permission, CancellationToken ct) => inner.EnsureStillAllowedAsync(actor, permission, ct);
        public Task EnsureFullAccessAsync(Guid actor, IReadOnlyCollection<Permission> required, CancellationToken ct) =>
            Interlocked.Increment(ref _fullChecks) == 1 ? inner.EnsureFullAccessAsync(actor, required, ct) : throw ExportAuthorization.NotFullAccess();
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task A_permission_lost_during_the_build_stops_delivery_marks_the_row_failed_and_audits_it(bool allPatients)
    {
        var manager = await ManagerAsync();
        var auth = new RevokedDuringBuild(Authorization(CompleteRecordAccess.ForPackage(allPatients ? Permission.ExportAllPatientData : Permission.ExportPatientData)));
        var e = await Assert.ThrowsAsync<PatientException>(() => allPatients ? AllPatientsAsync(manager, auth) : OnePatientAsync(manager, auth));
        Assert.Equal("complete_record_access_required", e.Code);

        var row = await WithDb(db => db.DataExportHistory.AsNoTracking().SingleAsync(h => h.RequestedByUserId == manager));
        Assert.Equal(DataExportResult.Failed, row.Result);
        Assert.True(await WithDb(db => db.AuditLogEntries.AnyAsync(a => a.EventType == AuditEventTypes.DataExportFailed && a.PerformedByUserAccountId == manager)));
        Assert.False(await WithDb(db => db.AuditLogEntries.AnyAsync(a => a.PerformedByUserAccountId == manager &&
            (a.EventType == AuditEventTypes.PatientDataPackageExported || a.EventType == AuditEventTypes.AllPatientDataPackageExported))));
        Assert.Empty(Directory.EnumerateFiles(_temp, "*.zip", SearchOption.AllDirectories));                    // nothing left behind to deliver
    }
}
