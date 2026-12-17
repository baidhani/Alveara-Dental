using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.BackgroundWork;
using Alveara.Api.Architecture.Backup;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Measurement;
using Alveara.Api.Architecture.Storage;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;
using Microsoft.Extensions.DependencyInjection.Extensions;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.

const string LocalClientCorsPolicy = "LocalClientCorsPolicy";

builder.Services.AddControllers(options => options.Filters.Add<Alveara.Api.Architecture.Permissions.PolicyUnavailableFilter>());
// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();

// The client is a separate Vite dev server during development. Production
// deployment serves the built client from the same origin as this API, at
// which point this policy is not exercised, but it is kept scoped to
// localhost origins only rather than a wildcard.
builder.Services.AddCors(options =>
{
    options.AddPolicy(LocalClientCorsPolicy, policy =>
    {
        policy
            .WithOrigins("http://localhost:5173", "https://localhost:5173")
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

// --- ALV-N002: Core architecture wiring ---

// Server-owned database: this connection string exists only in this process's configuration and
// is never sent to the client. See tests/no-db-credentials-in-client-bundle for the check that
// enforces this.
var connectionString = builder.Configuration.GetConnectionString("Alveara")
    ?? "Server=.\\SQLEXPRESS;Database=AlveraDev;Trusted_Connection=True;TrustServerCertificate=True";
builder.Services.AddDbContext<AlveraDbContext>(options => options.UseSqlServer(connectionString));

// ALV-N030 (brief section 16, PD-38): one read decides this process's mode for its whole life, before the host is built (EF's design-time tools skip it).
// In every mode but Normal no application background service is registered and the /api routes are refused (StartupModeMiddleware); the API never migrates.
var startupMode = EF.IsDesignTime ? new Alveara.Api.Architecture.Startup.StartupModeState(Alveara.Api.Architecture.Startup.StartupMode.Normal, 0)
    : await Alveara.Api.Architecture.Startup.StartupModeProbe.DetectAsync(connectionString);
builder.Services.AddSingleton(startupMode);
builder.Services.AddSingleton<Alveara.Api.Architecture.Startup.ISetupRestart, Alveara.Api.Architecture.Startup.ProcessSetupRestart>();

// Practice time zone — configurable, defaults to America/Chicago. All appointment-local
// conversions go through this, never the server's own local time zone.
var practiceTimeZoneId = builder.Configuration["PracticeTimeZone"] ?? "America/Chicago";
// ALV-N021 A3 (briefing 4.1-1): the zone must have a canonical IANA id, because that is what clients are told to show times in; a zone without one stops start-up here
var practiceTimeZone = TimeZoneInfo.FindSystemTimeZoneById(practiceTimeZoneId);
PracticeZoneIds.CanonicalIanaId(practiceTimeZone);
builder.Services.AddSingleton<IPracticeClock>(_ => new PracticeClock(practiceTimeZone));

// Storage-root/blob abstraction seam (no document module yet — ALV-N010 consumes this).
var storageRoot = builder.Configuration["StorageRoot"]
    ?? Path.Combine(builder.Environment.ContentRootPath, "App_Data", "blobs");
builder.Services.AddSingleton<IBlobStorage>(_ => new LocalDiskBlobStorage(storageRoot));
builder.Services.AddSingleton(new Alveara.Api.Architecture.Storage.StorageRootInfo(storageRoot));   // ALV-N026 (D-06): System Status reads its reachability and free space
builder.Services.AddSingleton(_ => new Alveara.Api.Architecture.Imports.ImportFileStorage(Path.Combine(storageRoot, "imports")));
// ALV-N020-C01: the sign-in background derivatives, in their own folder and their own backup asset class (excluded from the documents class below).
var loginBackgroundsRoot = Path.Combine(storageRoot, Alveara.Api.Architecture.LoginPresentation.LoginBackgroundStore.FolderName);
builder.Services.AddSingleton(_ => new Alveara.Api.Architecture.LoginPresentation.LoginBackgroundStore(loginBackgroundsRoot));
builder.Services.AddScoped<Alveara.Api.Architecture.LoginPresentation.LoginPresentationService>();      // ALV-018-C02: import files, in a folder the document orphan scan does not look inside

// ALV-N003: practice/staff/provider/operatory/appointment-type/availability configuration, and
// the read model scheduling consumes.
builder.Services.AddScoped<PracticeConfigurationService>();
builder.Services.AddScoped<PracticeCalendarService>();                 // ALV-N031
builder.Services.AddScoped<ConfirmationReminderSettingsService>();     // ALV-N031
builder.Services.AddScoped<Alveara.Api.Architecture.LateNoShow.LateNoShowSettingsService>();   // ALV-N032
builder.Services.AddScoped<StaffProviderService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Scheduling.BlockedTimeGuard>();   // ALV-N021 A2 (OD-17)
builder.Services.AddScoped<Alveara.Api.Architecture.Scheduling.CalendarBlockedTimeReader>();   // ALV-N021 A2 (F-052): the calendar's blocked time, without reasons
builder.Services.AddScoped<StaffInactivationService>();                                              // ALV-N020 (F-021): inactivation also disables the linked login
builder.Services.AddScoped<IStaffInactivationAlert, InAppStaffInactivationAlert>();                 // ALV-N020: Urgent in-app alert (migration decision Option A)
builder.Services.AddScoped<SchedulingConfiguration>();
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.PatientDuplicateDetector>();
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Merge.PatientDuplicateScanner>();       // STORY-017
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Merge.PatientMergeService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Merge.PatientDuplicateReviewService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Merge.PatientUnmergeService>();       // ALV-017-C01
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.PatientRegistrationService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.PatientEditService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.PatientRelationshipService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.PatientDirectory>();
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Portability.PatientExportService>();      // STORY-018
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Portability.PatientImportService>();      // STORY-018
builder.Services.Configure<Alveara.Api.Architecture.Patients.Portability.Package.DataExportOptions>(builder.Configuration.GetSection(Alveara.Api.Architecture.Patients.Portability.Package.DataExportOptions.SectionName));     // ALV-018-C01
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Portability.Package.ReadableRecordLoader>();      // ALV-018-C01
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Portability.Package.PackageDocumentWriter>();           // ALV-018-C01
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Portability.Package.IExportAuthorization, Alveara.Api.Architecture.Patients.Portability.Package.ExportAuthorization>();      // ALV-018-C01
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Portability.Package.PatientDataPackageBuilder>();      // ALV-018-C01
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Portability.Package.ExportFailureRecorder>();      // ALV-018-C01
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Portability.Package.PatientReadableRecordService>();      // ALV-018-C01
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Portability.Package.ExportHistoryService>();      // ALV-018-C01
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Portability.Package.PatientDataPackageService>();
builder.Services.Configure<Alveara.Api.Architecture.Imports.ImportOptions>(builder.Configuration.GetSection(Alveara.Api.Architecture.Imports.ImportOptions.SectionName));      // ALV-018-C02
builder.Services.AddScoped<Alveara.Api.Architecture.Imports.ImportIntakeService>();      // ALV-018-C02
builder.Services.AddScoped<Alveara.Api.Architecture.Imports.ImportMappingService>();      // ALV-018-C02
builder.Services.AddScoped<Alveara.Api.Architecture.Imports.ImportDryRunService>();      // ALV-018-C02
builder.Services.AddScoped<Alveara.Api.Architecture.Imports.ImportDecisionService>();      // ALV-018-C02
builder.Services.AddScoped<Alveara.Api.Architecture.Imports.ImportCommitService>();      // ALV-018-C02
builder.Services.AddScoped<Alveara.Api.Architecture.Imports.ImportRetryService>();      // ALV-018-C02 slice 6: restart a stuck commit
builder.Services.AddScoped<Alveara.Api.Architecture.Imports.ImportReportService>();      // ALV-018-C02 slice 6: reconciliation and the error report
builder.Services.AddScoped<Alveara.Api.Architecture.Imports.ImportFileSweepService>();      // ALV-018-C02 slice 6: remove import files no batch refers to
builder.Services.Configure<Alveara.Api.Architecture.Reporting.ReportOptions>(builder.Configuration.GetSection(Alveara.Api.Architecture.Reporting.ReportOptions.SectionName));      // ALV-N006
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.ReportFilterResolver>();      // ALV-N006 slice 1: the operational reports
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.ScheduleReportService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.PatientFlowReportService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.ReportDrillService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.ProductionReportService>();      // ALV-N006 slice 2: the financial reports
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.CollectionsReportService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.FinancialDrillService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.BalancesReportService>();      // ALV-N006 slice 2b
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.BalancesDrillService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.TreatmentPlanStatusReportService>();      // ALV-N006 slice 3a: the clinical reports
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.CompletedProceduresReportService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.ClinicalDrillService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.ProviderActivityReportService>();      // ALV-N006 slice 3b
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.ProviderActivityDrillService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.FollowUpReportService>();      // ALV-N006 slice 4: follow-up and cancellations
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.FollowUpDrillService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.CancellationReportService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.CancellationDrillService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.MetricsService>();      // ALV-N006 slice 5a: measured metrics
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.MeasurementBaselineService>();      // ALV-N006 slice 5b: baselines and comparison
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.MeasurementComparisonService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Reporting.ReportExportService>();      // ALV-N006 slice 7: CSV export
builder.Services.AddSingleton<Alveara.Api.Architecture.Imports.IImportWorkScopeFactory, Alveara.Api.Architecture.Imports.ImportWorkScopeFactory>();      // ALV-018-C02: an independent scope for each appointment the commit schedules
builder.Services.AddScoped<IBackgroundJobHandler, Alveara.Api.Architecture.Imports.ImportCommitJobHandler>();      // ALV-018-C02: the commit runs on the durable job queue
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.PatientRegistrationSettingsService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Forms.FormTemplateService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Forms.PatientFormService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Forms.PatientFormReader>();
builder.Services.AddScoped<Alveara.Api.Architecture.Forms.CheckInReadinessService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Clinical.EncounterService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Clinical.EncounterReader>();
builder.Services.AddScoped<Alveara.Api.Architecture.Clinical.ClinicalRecordService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Clinical.ClinicalRecordReader>();
builder.Services.AddScoped<Alveara.Api.Architecture.Clinical.EncounterNoteService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Clinical.EncounterVitalsService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Clinical.EncounterSigningService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Clinical.NoteTemplateService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Safety.SafetyContextService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Safety.ISafetyContextProvider>(sp => sp.GetRequiredService<Alveara.Api.Architecture.Safety.SafetyContextService>());
builder.Services.AddScoped<Alveara.Api.Architecture.Safety.SafetyAlertService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Odontogram.OdontogramService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Periodontal.PerioService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Periodontal.PerioSessionService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Periodontal.PerioComparisonService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Clinical.DiagnosisService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Prescribing.PrescriptionService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Prescribing.PrescribingSafetyReader>();
builder.Services.AddScoped<Alveara.Api.Architecture.Prescribing.PrescriptionRecordReader>();
builder.Services.AddScoped<Alveara.Api.Architecture.Prescribing.PrescriptionDraftService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Prescribing.PrescriptionFinalizeService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Prescribing.PrescriptionLifecycleService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Prescribing.PrescriptionIssueService>();   // ALV-N026 S6
builder.Services.AddScoped<Alveara.Api.Architecture.Treatment.TreatmentPlanCopyIssueService>();   // ALV-N026 S7
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Portability.Package.ClinicalRecordCopyService>();   // ALV-N026 S8
builder.Services.AddScoped<Alveara.Api.Architecture.Documents.DocumentImportService>();
// ALV-N015: the notification center. The consumer is a hosted service (Notifications:ConsumerPollSeconds, 0 turns it off); the services are scoped.
builder.Services.AddScoped<Alveara.Api.Architecture.Notifications.NotificationService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Notifications.MessageService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Notifications.NotificationLinkService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Notifications.NotificationAdminService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Notifications.NotificationConsumer>();
builder.Services.AddHostedService<Alveara.Api.Architecture.Notifications.NotificationConsumerHostedService>();
// ALV-N017: the one effective-permission seam: a process-wide store of the current policy snapshot and one decision service per request
builder.Services.TryAddSingleton(TimeProvider.System);
builder.Services.AddHttpContextAccessor();
builder.Services.AddSingleton<Alveara.Api.Architecture.Permissions.IPolicyDataSource, Alveara.Api.Architecture.Permissions.SqlPolicyDataSource>();
builder.Services.AddSingleton<Alveara.Api.Architecture.Permissions.PermissionPolicyStore>();
builder.Services.AddHostedService<Alveara.Api.Architecture.Permissions.PolicyReportDrain>();                         // ALV-017-C01 R02: a stopping host waits for the invalid-row report in flight
builder.Services.AddScoped<Alveara.Api.Architecture.Permissions.IEffectivePermissions, Alveara.Api.Architecture.Permissions.EffectivePermissionService>();
builder.Services.AddSingleton<Alveara.Api.Architecture.Permissions.IPolicyObserver, Alveara.Api.Architecture.Permissions.AuditingPolicyObserver>();
builder.Services.AddScoped<Alveara.Api.Architecture.Permissions.PolicyAdminService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Permissions.PolicyWriteService>();
builder.Services.AddScoped<Alveara.Api.Architecture.FollowUps.FollowUpService>();   // STORY-009
builder.Services.AddScoped<Alveara.Api.Architecture.FollowUps.IReminderChannel, Alveara.Api.Architecture.FollowUps.InAppReminderChannel>();
builder.Services.AddScoped<Alveara.Api.Architecture.FollowUps.FollowUpReminderService>();
builder.Services.AddScoped<IBackgroundJobHandler, Alveara.Api.Architecture.FollowUps.FollowUpReminderJobHandler>();   // ALV-009-C01: reminder delivery runs on the durable job queue
builder.Services.AddHostedService<Alveara.Api.Architecture.FollowUps.FollowUpReminderHostedService>();
builder.Services.AddScoped<Alveara.Api.Architecture.ConfirmationReminders.ConfirmationReminderService>();          // ALV-N031
builder.Services.AddScoped<Alveara.Api.Architecture.ConfirmationReminders.ConfirmationListService>();             // ALV-N031
builder.Services.AddHostedService<Alveara.Api.Architecture.ConfirmationReminders.ConfirmationReminderHostedService>();   // ALV-N031
builder.Services.AddScoped<Alveara.Api.Architecture.LateNoShow.LateNoShowService>();          // ALV-N032
builder.Services.AddHostedService<Alveara.Api.Architecture.LateNoShow.LateNoShowHostedService>();   // ALV-N032
builder.Services.AddHostedService<Alveara.Api.Architecture.Auditing.AuditSessionExpiryHostedService>();   // ALV-N025 (BR-01): the session-expiry pass
// ALV-009-C01: recall and accepted-treatment tasks, as durable background jobs (ALV-N002)
builder.Services.AddScoped<Alveara.Api.Architecture.Recall.RecallScheduler>();
builder.Services.AddScoped<Alveara.Api.Architecture.Recall.UnscheduledTreatmentScheduler>();
builder.Services.AddScoped<Alveara.Api.Architecture.Recall.RecallAdminService>();
builder.Services.AddScoped<IBackgroundJobHandler, Alveara.Api.Architecture.Recall.RecallTaskJobHandler>();
builder.Services.AddScoped<IBackgroundJobHandler, Alveara.Api.Architecture.Recall.UnscheduledTreatmentJobHandler>();
builder.Services.AddScoped<IBackgroundJobHandler, Alveara.Api.Architecture.Recall.UnscheduledTreatmentCloseJobHandler>();
builder.Services.AddScoped<Alveara.Api.Architecture.ExternalCases.ExternalPartyService>();
builder.Services.AddScoped<Alveara.Api.Architecture.ExternalCases.ExternalCaseService>();
builder.Services.AddScoped<Alveara.Api.Architecture.ExternalCases.ExternalCaseTaskScheduler>();
builder.Services.AddScoped<IBackgroundJobHandler, Alveara.Api.Architecture.ExternalCases.ExternalCaseTaskJobHandler>();
builder.Services.AddScoped<IBackgroundJobHandler, Alveara.Api.Architecture.ExternalCases.ExternalCaseTaskCloseJobHandler>();
builder.Services.AddHostedService<Alveara.Api.Architecture.Recall.FollowUpWorkHostedService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Documents.DocumentLibraryService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Documents.DocumentAccess>();
builder.Services.AddScoped<Alveara.Api.Architecture.Patients.Portability.Package.ReadableRecordAccessResolver>();   // ALV-N028 preflight G5 (U-116): what a readable-record reader may see   // ALV-N026 (PD-24): who may read which documents
builder.Services.AddScoped<Alveara.Api.Architecture.Documents.DocumentEditService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Documents.DocumentStatusService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Documents.DocumentIntegrityService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Documents.DocumentSettingsService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Odontogram.ConditionTypeService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Procedures.IProcedureUsageSource, Alveara.Api.Architecture.Procedures.FindingLinkProcedureUsageSource>();
builder.Services.AddScoped<Alveara.Api.Architecture.Procedures.IProcedureUsageSource, Alveara.Api.Architecture.Treatment.TreatmentPlanProcedureUsageSource>();
builder.Services.AddScoped<Alveara.Api.Architecture.Procedures.ProcedureCatalogService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Billing.BillingService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Billing.IProcedureCharging>(sp => sp.GetRequiredService<Alveara.Api.Architecture.Billing.BillingService>());   // the contract ALV-008-C01 calls
builder.Services.AddScoped<Alveara.Api.Architecture.Treatment.TreatmentPlanService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Completion.CompletedProcedureService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Treatment.DiagnosisReconciliationService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Safety.ClearanceService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Scheduling.AppointmentScheduler>();
builder.Services.AddScoped<Alveara.Api.Architecture.Scheduling.PatientAppointmentsReader>();   // ALV-N027 (F-083)
builder.Services.AddScoped<Alveara.Api.Architecture.Configuration.PracticeSetupWizardService>();   // ALV-N034
builder.Services.AddScoped<Alveara.Api.Architecture.Identity.UserPreferenceService>();       // ALV-N027 (N27-S3-10)
builder.Services.AddScoped<Alveara.Api.Architecture.Scheduling.AppointmentManager>();
builder.Services.AddScoped<Alveara.Api.Architecture.Scheduling.AppointmentReplacementService>();   // ALV-N036
builder.Services.AddScoped<Alveara.Api.Architecture.Scheduling.AppointmentFlowService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Scheduling.VisitAssignmentService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Scheduling.VisitBoardService>();
builder.Services.AddScoped<Alveara.Api.Architecture.Scheduling.VisitActionsService>();   // ALV-N021 A2: available actions (reads only)
builder.Services.AddScoped<Alveara.Api.Architecture.Scheduling.Checkout.CheckoutEvaluator>();   // ALV-N021 A2: checkout readiness (reads only)
builder.Services.AddScoped<Alveara.Api.Architecture.Scheduling.Checkout.CheckoutRecorder>();

// Measurement events.
builder.Services.AddScoped<IMeasurementEventSink, MeasurementEventSink>();

// Durable background-work mechanism.
builder.Services.AddScoped<IBackgroundJobQueue, BackgroundJobQueue>();
builder.Services.AddScoped<BackgroundJobRunner>();
builder.Services.AddSingleton<BackgroundJobRunnerHeartbeat>();
builder.Services.AddHostedService<BackgroundJobHostedService>();

// STORY-001/ALV-001-C01: authentication + RBAC. Cookie-based session, since the client is served
// same-origin (see the static-file-serving block below) — no bearer-token plumbing needed for a
// LAN-only app. The default challenge/forbid behavior redirects to a login *page*, which makes
// no sense for a JSON API, so both are overridden to return plain status codes instead.
builder.Services.AddScoped<AccountService>();
builder.Services.AddScoped<MfaRecoveryService>();   // ALV-N033: administrator-assisted MFA reset, reissue and the employee's verification
builder.Services.AddScoped<DeploymentSetupService>();   // ALV-N030: first-run setup (token CLI and setup route)
builder.Services.AddScoped<DeploymentRecoveryService>();   // ALV-N030-C01 (brief 18.6): Deployment Administrator recovery (token CLI and recovery route)
builder.Services.AddScoped<StaffPhotoService>();       // ALV-N035: staff photos
builder.Services.AddScoped<StaffMemberService>();      // ALV-N030: Add staff member and legacy login
builder.Services.AddScoped<PracticeOwnerService>();    // ALV-N030: the Practice Owner designation
builder.Services.AddScoped<PracticeOwnerTransferService>();    // ALV-N030-C01 (brief 18.5): ownership transfer
builder.Services.AddScoped<AccountPermissionService>();                                              // ALV-N020-C01: account-scoped permissions

// Data Protection backs both the MFA-secret-at-rest protector and the short-lived MFA challenge
// token. Keys are persisted to disk (not the default in-memory/user-profile location) so a
// restart doesn't invalidate every enrolled MFA secret or in-flight challenge.
var dataProtectionKeysPath = builder.Configuration["DataProtectionKeysPath"]
    ?? Path.Combine(builder.Environment.ContentRootPath, "App_Data", "keys");
var dataProtection = builder.Services.AddDataProtection().PersistKeysToFileSystem(new DirectoryInfo(dataProtectionKeysPath));
// ALV-N004 R02 (review finding ALV-N004-R01-03): the application name is deliberately NOT forced. Existing MFA secrets
// were protected under the framework's default discriminator (the content-root path), and changing it would make
// them unreadable. An installation that must survive a move to another folder/server sets DataProtection:ApplicationName
// (backups record the effective value, and a restore says exactly what to set); leaving it unset keeps the legacy
// default, so existing payloads keep working untouched.
var dataProtectionApplicationName = builder.Configuration["DataProtection:ApplicationName"];
if (!string.IsNullOrWhiteSpace(dataProtectionApplicationName)) dataProtection.SetApplicationName(dataProtectionApplicationName);

// ALV-N004: encrypted full-state backup, verification, restore and recovery. Every on-disk location
// is server-owned configuration (never user input).
var backupRoot = builder.Configuration["Backup:Root"] ?? Path.Combine(builder.Environment.ContentRootPath, "App_Data", "backup");
var backupPaths = new BackupPaths(
    DefaultBackupDirectory: builder.Configuration["Backup:Directory"] ?? Path.Combine(backupRoot, "sets"),
    StagingRoot: builder.Configuration["Backup:StagingRoot"] ?? Path.Combine(backupRoot, "staging"),
    RestoreRoot: builder.Configuration["Backup:RestoreRoot"] ?? Path.Combine(backupRoot, "restore"),
    NotificationDirectory: builder.Configuration["Backup:NotificationDirectory"] ?? Path.Combine(backupRoot, "notifications"),
    ConnectionString: connectionString,
    DatabaseName: new Microsoft.Data.SqlClient.SqlConnectionStringBuilder(connectionString).InitialCatalog,
    ImportDirectory: builder.Configuration["Backup:ImportDirectory"] ?? Path.Combine(backupRoot, "import"));
builder.Services.AddSingleton(backupPaths);
builder.Services.AddSingleton<IBackupSnapshotProvider>(_ => new SqlServerBackupSnapshotProvider(connectionString, backupPaths.DatabaseName));
builder.Services.AddSingleton<IDatabaseRestoreProvider>(_ => new SqlServerRestoreProvider(connectionString));
builder.Services.AddSingleton<FileDropBackupNotifier>();
// ALV-N026 (PD-25): every channel - the file drop always, and the administrators' inbox for failures and restore results
builder.Services.AddSingleton<IBackupNotifier, CompositeBackupNotifier>();
builder.Services.AddScoped<InAppBackupAlert>();
builder.Services.AddScoped<BackupAlertService>();
builder.Services.AddScoped<BackupHealth>();
// ALV-N026 S4: the server-side PDF engine (readiness at startup and before renders; no fallback; nothing else depends on it)
builder.Services.Configure<Alveara.Api.Architecture.Pdf.PdfOptions>(builder.Configuration.GetSection(Alveara.Api.Architecture.Pdf.PdfOptions.SectionName));
builder.Services.AddSingleton<Alveara.Api.Architecture.Pdf.PdfEngine>();
builder.Services.AddHostedService<Alveara.Api.Architecture.Pdf.PdfEngineStartupCheck>();
builder.Services.AddSingleton<IDeploymentSettingsProvider, RuntimeDeploymentSettingsProvider>();
builder.Services.AddSingleton<DeploymentInvariantStatus>();
builder.Services.AddHostedService<DeploymentInvariantMonitor>();
builder.Services.AddSingleton<IBackupAssetSource, DeploymentConfigurationSource>();
// One source per persistent asset class except the database (handled with SQL Server's own BACKUP).
// A later story that adds a new on-disk store registers another IBackupAssetSource and adds its
// class to ManagedAssetClasses.
builder.Services.AddSingleton<IBackupAssetSource>(_ => new FileTreeAssetSource(ManagedAssetClasses.Documents, storageRoot, relative => relative.Contains(".tmp-", StringComparison.Ordinal)
    || relative.StartsWith(Alveara.Api.Architecture.LoginPresentation.LoginBackgroundStore.FolderName + Path.DirectorySeparatorChar, StringComparison.Ordinal)
    || relative.StartsWith(Alveara.Api.Architecture.LoginPresentation.LoginBackgroundStore.FolderName + '/', StringComparison.Ordinal)));
builder.Services.AddSingleton<IBackupAssetSource>(_ => new FileTreeAssetSource(ManagedAssetClasses.LoginBackgrounds, loginBackgroundsRoot, relative => relative.Contains(".tmp-", StringComparison.Ordinal)));
builder.Services.AddSingleton<IBackupAssetSource>(_ => new FileTreeAssetSource(ManagedAssetClasses.DataProtectionKeys, dataProtectionKeysPath));
builder.Services.AddScoped<BackupService>();
builder.Services.AddScoped<BackupRestoreService>();
builder.Services.AddScoped<BackupScheduler>();
builder.Services.AddScoped<IBackgroundJobHandler, ScheduledBackupJobHandler>();
builder.Services.AddHostedService<BackupSchedulerHostedService>();

// CSRF protection for cookie-authenticated state-changing calls (ALV-001-C01 requirement). A
// double-submit pattern: the client reads the token from a non-HttpOnly cookie the antiforgery
// middleware sets and echoes it back in this header on any state-changing request.
builder.Services.AddAntiforgery(options =>
{
    options.HeaderName = "X-CSRF-Token";
    options.Cookie.Name = "Alveara-CSRF";
});

builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(options =>
    {
        // Deployment-appropriate cookie attributes: HttpOnly is the ASP.NET Core cookie-auth
        // default already; Secure and SameSite are set explicitly here rather than left implicit.
        options.Cookie.HttpOnly = true;
        options.Cookie.SameSite = SameSiteMode.Strict;
        options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
            ? CookieSecurePolicy.SameAsRequest // dev also runs over plain HTTP on localhost
            : CookieSecurePolicy.Always;

        // ALV-N009 R03 (review finding ALV-N009-R02-01): explicitly non-sliding. The default
        // (true) silently renews ExpiresUtc on any authenticated request once past the renewal
        // midpoint - including background client polling that exists purely to *observe* session
        // state (see AuthContext.tsx's revalidation poll), not to represent genuine user activity.
        // With sliding renewal on, that observation traffic itself would keep an otherwise-idle
        // session alive indefinitely, defeating the admin-configured SessionTimeoutMinutes. Fixed
        // ExpiresUtc (set once at sign-in in SignInAsync, below) makes the configured timeout an
        // honest, deterministic deadline regardless of what polls or observes the session.
        options.SlidingExpiration = false;

        options.Events.OnRedirectToLogin = context =>
        {
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return Task.CompletedTask;
        };
        options.Events.OnRedirectToAccessDenied = context =>
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            return Task.CompletedTask;
        };

        // ALV-001-C01 "explicit sign-out/revocation": a session's SecurityStamp claim is checked
        // against the account's current value on every request. Rotating the stamp (password
        // reset, role change, disable, MFA change, or an explicit "revoke all sessions" call)
        // invalidates every cookie issued before the rotation — real server-side revocation
        // without a server-side session store.
        options.Events.OnValidatePrincipal = async context =>
        {
            var stampClaim = context.Principal?.FindFirst("security_stamp")?.Value;
            var userIdClaim = context.Principal?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            if (stampClaim is null || userIdClaim is null || !Guid.TryParse(userIdClaim, out var userId))
            {
                context.RejectPrincipal();
                return;
            }

            // ALV-N017: the permission policy version rides on the query this check already makes for every request, so deciding permissions later in the same request costs no extra database round trip
            var db = context.HttpContext.RequestServices.GetRequiredService<AlveraDbContext>();
            var current = await db.UserAccounts
                .Where(u => u.Id == userId)
                .Select(u => new { u.SecurityStamp, u.MustChangePassword, u.MustEnrollMfa, u.MfaRecoveryRequired, PolicyVersion = db.PermissionPolicyStates.Select(s => (long?)s.Version).FirstOrDefault() })
                .SingleOrDefaultAsync();

            if (current is null || current.SecurityStamp.ToString() != stampClaim)
            {
                context.RejectPrincipal();
                return;
            }
            // ALV-N030: the forced-change gate reads the flag from this same query (no extra round trip); PasswordChangeGateMiddleware enforces it
            if (current.MustChangePassword) context.HttpContext.Items[PasswordChangeGateMiddleware.ItemKey] = true;
            // ALV-N030-C02 / ALV-N033 (4.5): the enrolment key, or the recovery key for a session of an account in recovery that is not the live bound session
            await MfaRecoveryGateMiddleware.ClassifyAsync(context.HttpContext, db, context.Principal!, userId, current.MustEnrollMfa, current.MfaRecoveryRequired, current.MustChangePassword);
            if (current.PolicyVersion is { } policyVersion) context.HttpContext.Items[Alveara.Api.Architecture.Permissions.PolicyVersionHandoff.Key] = policyVersion;
        };
    });
builder.Services.AddAuthorization();

// ALV-001-C01 "rate-limit/throttle repeated authentication attempts": distinct from per-account
// lockout (AccountService.LoginAsync) - this throttles by caller IP address, so it also protects
// register/bootstrap/mfa-challenge/reset-password against distributed attempts spread across many
// different usernames, which per-account lockout alone cannot. Sliding window, no queueing (an
// over-limit caller is rejected immediately with 429, never made to wait server-side).
var authAttemptsPermitLimit = builder.Configuration.GetValue<int?>("AuthAttemptRateLimit:PermitLimit") ?? 10;
var authAttemptsWindow = TimeSpan.FromSeconds(builder.Configuration.GetValue<int?>("AuthAttemptRateLimit:WindowSeconds") ?? 60);
builder.Services.AddRateLimiter(options =>
{
    options.OnRejected = (context, cancellationToken) =>
    {
        context.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        return ValueTask.CompletedTask;
    };
    // ALV-N020-C01: the two anonymous sign-in presentation reads; generous for real use, a ceiling against load from one address.
    options.AddPolicy(Alveara.Api.Controllers.LoginPresentationController.ReadRateLimitPolicy, httpContext => RateLimitPartition.GetFixedWindowLimiter(
        partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        factory: _ => new FixedWindowRateLimiterOptions { PermitLimit = 120, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
    options.AddPolicy("AuthAttempts", httpContext => RateLimitPartition.GetSlidingWindowLimiter(
        partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        factory: _ => new SlidingWindowRateLimiterOptions
        {
            PermitLimit = authAttemptsPermitLimit,
            Window = authAttemptsWindow,
            SegmentsPerWindow = 4,
            QueueLimit = 0,
        }));
    // ALV-N030: first-run setup gets its own, stricter window on top of the token's five-failure limit
    options.AddPolicy(Alveara.Api.Controllers.SetupController.RateLimitPolicy, httpContext => RateLimitPartition.GetFixedWindowLimiter(
        partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        factory: _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = builder.Configuration.GetValue<int?>("SetupAttemptRateLimit:PermitLimit") ?? 5,
            Window = TimeSpan.FromSeconds(builder.Configuration.GetValue<int?>("SetupAttemptRateLimit:WindowSeconds") ?? 300),
            QueueLimit = 0,
        }));
});

// ALV-N030 (brief 16.2): outside Normal mode, none of this application's background services is registered (the framework's own, such as the web server, stay).
if (startupMode.Mode != Alveara.Api.Architecture.Startup.StartupMode.Normal)
{
    var appHosted = builder.Services.Where(d => d.ServiceType == typeof(Microsoft.Extensions.Hosting.IHostedService)
        && (d.ImplementationType ?? d.ImplementationInstance?.GetType() ?? d.ImplementationFactory?.Method.DeclaringType)?.Assembly == typeof(Program).Assembly).ToList();
    foreach (var d in appHosted) builder.Services.Remove(d);
}

var app = builder.Build();
app.Logger.LogInformation("startup_mode {Mode} {PendingMigrations}", startupMode.Mode, startupMode.PendingMigrations);   // never the connection string

// ALV-N030: the installer's command `setup issue-token` issues a first-run setup token, prints it to the console only and exits without serving requests.
if (SetupCommand.Matches(args))
{
    Environment.ExitCode = await SetupCommand.RunAsync(app.Services, Console.Out, Console.Error, builder.Configuration["SetupPageUrl"] ?? "http://localhost:5173/setup");
    return;
}

// ALV-N030-C01 (brief 18.6): the installer's command `recovery issue-token` issues a Deployment Administrator recovery token, prints it to the console only and exits.
if (RecoveryCommand.Matches(args))
{
    Environment.ExitCode = await RecoveryCommand.RunAsync(app.Services, Console.Out, Console.Error, builder.Configuration["RecoveryPageUrl"] ?? "http://localhost:5173/recovery");
    return;
}

// Configure the HTTP request pipeline.

// N002-R03-02: registered first so no unhandled exception (including a raw SQL/EF exception
// carrying literal database values) reaches the built-in developer-exception-page/hosting
// diagnostics logger before this safe summary does.
app.UseMiddleware<Alveara.Api.Architecture.Logging.SafeExceptionHandlingMiddleware>();
app.UseMiddleware<Alveara.Api.Architecture.Startup.StartupModeMiddleware>();   // ALV-N030: outside Normal mode, /api answers 503 except what the mode allows

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();

app.UseCors(LocalClientCorsPolicy);

app.UseAuthentication();
app.UseMiddleware<PasswordChangeGateMiddleware>();   // ALV-N030: 403 password_change_required for a signed-in account that must change its password first
app.UseMiddleware<MfaRecoveryGateMiddleware>();      // ALV-N033: then 403 mfa_recovery_verification_required for a session of an account in MFA recovery that has not verified
app.UseMiddleware<MfaEnrollmentGateMiddleware>();    // ALV-N030-C02: then 403 mfa_enrollment_required for a Deployment Administrator that must enrol MFA first
app.UseAuthorization();
app.UseAntiforgery();
app.UseRateLimiter();

// ALV-N004 R02: refuse domain API calls while the deployment settings do not match what the data was created under.
app.UseMiddleware<DeploymentGuardMiddleware>();

app.MapControllers();

// N002-R02-01/N002-R03-01: this is what makes "a LAN client can use the production shell with no
// public internet" a real, single-process topology rather than an API-only demonstration. The
// built React client is served as static files from this same Kestrel process, with an SPA
// fallback so client-side routes (e.g. /system-status) resolve to index.html on a direct request
// or refresh.
//
// The default path is `wwwroot` under the content root — the same directory `dotnet publish`
// actually populates (see Alveara.Api.csproj's CopyClientBuildToPublishOutput target), so a real
// published server output serves the shell without any extra manual step. During ordinary
// repository-layout development (no publish, client normally served separately by Vite — see
// vite.config.ts's dev proxy), this also transparently picks up a `dist/` a developer built
// directly into `src/alveara-client/` if `wwwroot` doesn't exist, so nothing about the dev
// workflow breaks. Either way, this path only activates when a build actually exists.
var clientBuildPath = builder.Configuration["ClientBuildPath"];
if (string.IsNullOrEmpty(clientBuildPath))
{
    var wwwroot = Path.Combine(builder.Environment.ContentRootPath, "wwwroot");
    var repoLayoutDist = Path.Combine(builder.Environment.ContentRootPath, "..", "alveara-client", "dist");
    clientBuildPath = File.Exists(Path.Combine(wwwroot, "index.html")) ? wwwroot : repoLayoutDist;
}
clientBuildPath = Path.GetFullPath(clientBuildPath);

if (Directory.Exists(clientBuildPath) && File.Exists(Path.Combine(clientBuildPath, "index.html")))
{
    var clientFileProvider = new Microsoft.Extensions.FileProviders.PhysicalFileProvider(clientBuildPath);
    app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = clientFileProvider });
    app.UseStaticFiles(new StaticFileOptions { FileProvider = clientFileProvider });
    // ALV-N027 F6 Addendum 02 Revision 4 (approved R04, 2026-11-30; U-075): no fallback ENDPOINT (a fallback endpoint takes part in method matching and
    // turned API 405s into 404s). After routing and before the endpoint runs, the client page answers only a GET/HEAD that matched nothing, outside /api,
    // not file-like; every API answer is therefore the same with and without a client build.
    app.UseMiddleware<Alveara.Api.Architecture.Hosting.ClientShellMiddleware>(clientFileProvider);
}

app.Run();

// Exposed so the API's test project can spin up an in-memory instance
// without duplicating Program.cs.
public partial class Program { }
