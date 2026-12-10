using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.BackgroundWork;
using Alveara.Api.Architecture.Backup;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Clinical;
using Alveara.Api.Architecture.Forms;
using Alveara.Api.Architecture.Idempotency;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Measurement;
using Alveara.Api.Architecture.Patients;
using Alveara.Api.Architecture.Safety;
using Alveara.Api.Architecture.Scheduling;

namespace Alveara.Api.Data;

/// <summary>
/// The single EF Core DbContext for Alveara. Per ALV-N002's server-owned-database-topology rule,
/// this type is only ever constructed inside the API process — LAN/browser clients have no
/// connection string and no direct database access; they only ever call the HTTP API.
/// </summary>
public partial class AlveraDbContext(DbContextOptions<AlveraDbContext> options) : DbContext(options)
{
    public DbSet<UserAccount> UserAccounts => Set<UserAccount>();
    public DbSet<StaffProfile> StaffProfiles => Set<StaffProfile>();
    public DbSet<ProviderProfile> ProviderProfiles => Set<ProviderProfile>();
    public DbSet<AuditLogEntry> AuditLogEntries => Set<AuditLogEntry>();
    public DbSet<Architecture.Auditing.AuditSession> AuditSessions => Set<Architecture.Auditing.AuditSession>();             // ALV-N025 (PD-20, BR-01)
    public DbSet<Architecture.Auditing.PatientRecordOpen> PatientRecordOpens => Set<Architecture.Auditing.PatientRecordOpen>(); // ALV-N025 (PD-20)
    public DbSet<MfaRecoveryCode> MfaRecoveryCodes => Set<MfaRecoveryCode>();
    public DbSet<PasswordResetToken> PasswordResetTokens => Set<PasswordResetToken>();
    public DbSet<BootstrapState> BootstrapStates => Set<BootstrapState>();
    public DbSet<SetupToken> SetupTokens => Set<SetupToken>();
    public DbSet<PracticeOwnerDesignation> PracticeOwnerDesignations => Set<PracticeOwnerDesignation>();
    public DbSet<MfaChallenge> MfaChallenges => Set<MfaChallenge>();
    // ALV-N020-C01: account-scoped permissions and the sign-in presentation (model in LoginPresentationModel).
    public DbSet<AccountPermissionGrant> AccountPermissionGrants => Set<AccountPermissionGrant>();
    public DbSet<Alveara.Api.Architecture.LoginPresentation.LoginPresentationSettings> LoginPresentationSettings => Set<Alveara.Api.Architecture.LoginPresentation.LoginPresentationSettings>();
    public DbSet<Alveara.Api.Architecture.LoginPresentation.LoginBackgroundImage> LoginBackgroundImages => Set<Alveara.Api.Architecture.LoginPresentation.LoginBackgroundImage>();

    public DbSet<BackgroundJob> BackgroundJobs => Set<BackgroundJob>();
    public DbSet<BackgroundJobEffectReceipt> BackgroundJobEffectReceipts => Set<BackgroundJobEffectReceipt>();
    public DbSet<MeasurementEvent> MeasurementEvents => Set<MeasurementEvent>();
    public DbSet<IdempotencyReceipt> IdempotencyReceipts => Set<IdempotencyReceipt>();

    // ALV-N003: practice/scheduling configuration.
    public DbSet<PracticeSettings> PracticeSettings => Set<PracticeSettings>();
    public DbSet<PracticeSetupProgress> PracticeSetupProgress => Set<PracticeSetupProgress>();   // ALV-N034
    public DbSet<PracticeLocation> PracticeLocations => Set<PracticeLocation>();
    public DbSet<Operatory> Operatories => Set<Operatory>();
    public DbSet<AppointmentType> AppointmentTypes => Set<AppointmentType>();
    public DbSet<ProviderWeeklyAvailability> ProviderWeeklyAvailabilities => Set<ProviderWeeklyAvailability>();
    public DbSet<ProviderBlockedTime> ProviderBlockedTimes => Set<ProviderBlockedTime>();

    // ALV-N004: backup and recovery.
    public DbSet<BackupSettings> BackupSettings => Set<BackupSettings>();
    public DbSet<BackupRecord> BackupRecords => Set<BackupRecord>();
    public DbSet<RestoreDrillRecord> RestoreDrills => Set<RestoreDrillRecord>();
    public DbSet<BackupNotificationRecord> BackupNotifications => Set<BackupNotificationRecord>();
    public DbSet<BackupAlertAcknowledgement> BackupAlertAcknowledgements => Set<BackupAlertAcknowledgement>();   // ALV-N026 (PD-25)
    public DbSet<DeploymentInvariantRecord> DeploymentInvariants => Set<DeploymentInvariantRecord>();

    // STORY-003: patient registration.
    public DbSet<Patient> Patients => Set<Patient>();
    public DbSet<Household> Households => Set<Household>();
    public DbSet<PatientHistoryEntry> PatientHistory => Set<PatientHistoryEntry>();
    public DbSet<PatientRegistrationSettings> PatientRegistrationSettings => Set<PatientRegistrationSettings>();
    public DbSet<Appointment> Appointments => Set<Appointment>();
    public DbSet<AppointmentEvent> AppointmentEvents => Set<AppointmentEvent>();
    public DbSet<VisitCheckoutOutcome> VisitCheckoutOutcomes => Set<VisitCheckoutOutcome>();   // ALV-N021 A2 (M3)
    public DbSet<FormTemplate> FormTemplates => Set<FormTemplate>();
    public DbSet<FormTemplateVersion> FormTemplateVersions => Set<FormTemplateVersion>();
    public DbSet<PatientForm> PatientForms => Set<PatientForm>();
    public DbSet<SignedFormSnapshot> SignedFormSnapshots => Set<SignedFormSnapshot>();
    public DbSet<PatientFormEvent> PatientFormEvents => Set<PatientFormEvent>();
    // STORY-005: clinical documentation (encounters with structured history, allergies and medications; addenda; history).
    public DbSet<Encounter> Encounters => Set<Encounter>();
    public DbSet<EncounterEntry> EncounterEntries => Set<EncounterEntry>();
    public DbSet<EncounterSectionMark> EncounterSectionMarks => Set<EncounterSectionMark>();
    public DbSet<EncounterAddendum> EncounterAddenda => Set<EncounterAddendum>();
    public DbSet<EncounterEvent> EncounterEvents => Set<EncounterEvent>();
    public DbSet<ClinicalRecordItem> ClinicalRecordItems => Set<ClinicalRecordItem>();
    public DbSet<ClinicalRecordItemVersion> ClinicalRecordItemVersions => Set<ClinicalRecordItemVersion>();
    public DbSet<ClinicalSectionReview> ClinicalSectionReviews => Set<ClinicalSectionReview>();
    public DbSet<ClinicalRecordEvent> ClinicalRecordEvents => Set<ClinicalRecordEvent>();
    public DbSet<EncounterNote> EncounterNotes => Set<EncounterNote>();
    public DbSet<EncounterVitals> EncounterVitals => Set<EncounterVitals>();
    public DbSet<NoteTemplate> NoteTemplates => Set<NoteTemplate>();
    public DbSet<NoteTemplateSection> NoteTemplateSections => Set<NoteTemplateSection>();
    public DbSet<SafetyAlert> SafetyAlerts => Set<SafetyAlert>();
    public DbSet<SafetyAlertVersion> SafetyAlertVersions => Set<SafetyAlertVersion>();
    public DbSet<SafetyAlertAcknowledgement> SafetyAlertAcknowledgements => Set<SafetyAlertAcknowledgement>();
    public DbSet<Clearance> Clearances => Set<Clearance>();
    public DbSet<ClearanceVersion> ClearanceVersions => Set<ClearanceVersion>();
    public DbSet<Architecture.Odontogram.ToothFinding> ToothFindings => Set<Architecture.Odontogram.ToothFinding>();
    public DbSet<Architecture.Odontogram.ToothFindingVersion> ToothFindingVersions => Set<Architecture.Odontogram.ToothFindingVersion>();
    public DbSet<Architecture.Odontogram.ConditionType> ConditionTypes => Set<Architecture.Odontogram.ConditionType>();
    public DbSet<Architecture.Odontogram.ConditionTypeEvent> ConditionTypeEvents => Set<Architecture.Odontogram.ConditionTypeEvent>();
    public DbSet<Architecture.Odontogram.ToothFindingLink> ToothFindingLinks => Set<Architecture.Odontogram.ToothFindingLink>();
    public DbSet<Architecture.Procedures.ProcedureDefinition> ProcedureDefinitions => Set<Architecture.Procedures.ProcedureDefinition>();
    public DbSet<Architecture.Procedures.ProcedureVersion> ProcedureVersions => Set<Architecture.Procedures.ProcedureVersion>();
    public DbSet<Architecture.Procedures.ProcedureEvent> ProcedureEvents => Set<Architecture.Procedures.ProcedureEvent>();
    public DbSet<Architecture.Treatment.TreatmentPlan> TreatmentPlans => Set<Architecture.Treatment.TreatmentPlan>();
    public DbSet<Architecture.Treatment.TreatmentPlanItem> TreatmentPlanItems => Set<Architecture.Treatment.TreatmentPlanItem>();
    public DbSet<Architecture.Treatment.TreatmentPlanEvent> TreatmentPlanEvents => Set<Architecture.Treatment.TreatmentPlanEvent>();
    public DbSet<Architecture.Treatment.TreatmentPlanRevision> TreatmentPlanRevisions => Set<Architecture.Treatment.TreatmentPlanRevision>();
    public DbSet<Architecture.Treatment.TreatmentPlanRevisionPhase> TreatmentPlanRevisionPhases => Set<Architecture.Treatment.TreatmentPlanRevisionPhase>();
    public DbSet<Architecture.Treatment.TreatmentPlanRevisionItem> TreatmentPlanRevisionItems => Set<Architecture.Treatment.TreatmentPlanRevisionItem>();
    public DbSet<Architecture.Treatment.TreatmentPlanItemState> TreatmentPlanItemStates => Set<Architecture.Treatment.TreatmentPlanItemState>();
    public DbSet<Architecture.Treatment.TreatmentPlanItemAppointmentLink> TreatmentPlanItemAppointmentLinks => Set<Architecture.Treatment.TreatmentPlanItemAppointmentLink>();   // ALV-N023
    public DbSet<Architecture.Billing.BillingAccount> BillingAccounts => Set<Architecture.Billing.BillingAccount>();
    public DbSet<Architecture.Billing.BillingEntry> BillingEntries => Set<Architecture.Billing.BillingEntry>();
    public DbSet<Architecture.Billing.BillingAllocation> BillingAllocations => Set<Architecture.Billing.BillingAllocation>();
    public DbSet<Architecture.Billing.BillingResponsibility> BillingResponsibilities => Set<Architecture.Billing.BillingResponsibility>();
    public DbSet<Architecture.Billing.BillingPaymentMethod> BillingPaymentMethods => Set<Architecture.Billing.BillingPaymentMethod>();
    public DbSet<Architecture.Billing.BillingAllocationRelease> BillingAllocationReleases => Set<Architecture.Billing.BillingAllocationRelease>();
    public DbSet<Architecture.Billing.FinancialDocument> FinancialDocuments => Set<Architecture.Billing.FinancialDocument>();
    public DbSet<Architecture.Completion.CompletionSet> CompletionSets => Set<Architecture.Completion.CompletionSet>();
    public DbSet<Architecture.Completion.CompletedProcedure> CompletedProcedures => Set<Architecture.Completion.CompletedProcedure>();
    public DbSet<Architecture.Completion.CompletedProcedureAmendment> CompletedProcedureAmendments => Set<Architecture.Completion.CompletedProcedureAmendment>();
    public DbSet<Architecture.Treatment.DiagnosisPlanResolution> DiagnosisPlanResolutions => Set<Architecture.Treatment.DiagnosisPlanResolution>();
    public DbSet<Architecture.Clinical.DiagnosisLink> DiagnosisLinks => Set<Architecture.Clinical.DiagnosisLink>();
    public DbSet<Architecture.Periodontal.PerioExam> PerioExams => Set<Architecture.Periodontal.PerioExam>();
    public DbSet<Architecture.Periodontal.PerioReading> PerioReadings => Set<Architecture.Periodontal.PerioReading>();
    public DbSet<Architecture.Periodontal.PerioToothRecord> PerioToothRecords => Set<Architecture.Periodontal.PerioToothRecord>();
    public DbSet<Architecture.Periodontal.PerioSession> PerioSessions => Set<Architecture.Periodontal.PerioSession>();
    public DbSet<Architecture.Periodontal.PerioSessionReading> PerioSessionReadings => Set<Architecture.Periodontal.PerioSessionReading>();
    public DbSet<Architecture.Periodontal.PerioSessionTooth> PerioSessionTeeth => Set<Architecture.Periodontal.PerioSessionTooth>();
    public DbSet<Architecture.Periodontal.PerioExamLink> PerioExamLinks => Set<Architecture.Periodontal.PerioExamLink>();
    public DbSet<Architecture.Clinical.Diagnosis> Diagnoses => Set<Architecture.Clinical.Diagnosis>();
    public DbSet<Architecture.Prescribing.Prescription> Prescriptions => Set<Architecture.Prescribing.Prescription>();
    public DbSet<Architecture.Prescribing.PrescriptionDraft> PrescriptionDrafts => Set<Architecture.Prescribing.PrescriptionDraft>();
    public DbSet<Architecture.Prescribing.PrescriptionDetail> PrescriptionDetails => Set<Architecture.Prescribing.PrescriptionDetail>();
    public DbSet<Architecture.Prescribing.PrescriptionEvent> PrescriptionEvents => Set<Architecture.Prescribing.PrescriptionEvent>();
    public DbSet<Architecture.Prescribing.PrescriptionIssue> PrescriptionIssues => Set<Architecture.Prescribing.PrescriptionIssue>();
    public DbSet<Architecture.Treatment.TreatmentPlanCopyIssue> TreatmentPlanCopyIssues => Set<Architecture.Treatment.TreatmentPlanCopyIssue>();   // ALV-N026 S7
    public DbSet<Architecture.Patients.Portability.Package.ClinicalRecordCopyIssue> ClinicalRecordCopyIssues => Set<Architecture.Patients.Portability.Package.ClinicalRecordCopyIssue>();   // ALV-N026 S8
    public DbSet<Architecture.Documents.DocumentCategory> DocumentCategories => Set<Architecture.Documents.DocumentCategory>();
    public DbSet<Architecture.Documents.PatientDocument> Documents => Set<Architecture.Documents.PatientDocument>();
    public DbSet<Architecture.Documents.DocumentIntegrity> DocumentIntegrity => Set<Architecture.Documents.DocumentIntegrity>();
    public DbSet<Architecture.Documents.DocumentStatusChange> DocumentStatusChanges => Set<Architecture.Documents.DocumentStatusChange>();
    public DbSet<Architecture.Documents.DocumentEvent> DocumentEvents => Set<Architecture.Documents.DocumentEvent>();
    public DbSet<Architecture.Documents.DocumentEventCounter> DocumentEventCounters => Set<Architecture.Documents.DocumentEventCounter>();
    public DbSet<Architecture.Documents.DocumentSettings> DocumentSettings => Set<Architecture.Documents.DocumentSettings>();
    public DbSet<Architecture.Documents.BlockedFileExtension> BlockedFileExtensions => Set<Architecture.Documents.BlockedFileExtension>();
    public DbSet<Architecture.Notifications.Message> Messages => Set<Architecture.Notifications.Message>();
    public DbSet<Architecture.Notifications.MessageRecipient> MessageRecipients => Set<Architecture.Notifications.MessageRecipient>();
    public DbSet<Architecture.Notifications.Notification> Notifications => Set<Architecture.Notifications.Notification>();
    public DbSet<Architecture.Notifications.NotificationCursor> NotificationCursors => Set<Architecture.Notifications.NotificationCursor>();
    public DbSet<Architecture.Permissions.RolePermissionOverride> RolePermissionOverrides => Set<Architecture.Permissions.RolePermissionOverride>();
    public DbSet<Architecture.Permissions.RolePermissionHistory> RolePermissionHistories => Set<Architecture.Permissions.RolePermissionHistory>();
    public DbSet<Architecture.Permissions.PermissionDelegation> PermissionDelegations => Set<Architecture.Permissions.PermissionDelegation>();
    public DbSet<Architecture.FollowUps.FollowUpTask> FollowUpTasks => Set<Architecture.FollowUps.FollowUpTask>();
    public DbSet<Architecture.FollowUps.FollowUpTaskEvent> FollowUpTaskEvents => Set<Architecture.FollowUps.FollowUpTaskEvent>();
    public DbSet<Architecture.FollowUps.FollowUpReminderDelivery> FollowUpReminderDeliveries => Set<Architecture.FollowUps.FollowUpReminderDelivery>();
    public DbSet<Architecture.Recall.RecallSettings> RecallSettings => Set<Architecture.Recall.RecallSettings>();
    public DbSet<Architecture.Recall.PatientRecallPlan> PatientRecallPlans => Set<Architecture.Recall.PatientRecallPlan>();
    public DbSet<Architecture.ExternalCases.ExternalParty> ExternalParties => Set<Architecture.ExternalCases.ExternalParty>();
    public DbSet<Architecture.ExternalCases.ReferralCase> ReferralCases => Set<Architecture.ExternalCases.ReferralCase>();
    public DbSet<Architecture.ExternalCases.LabCase> LabCases => Set<Architecture.ExternalCases.LabCase>();
    public DbSet<Architecture.ExternalCases.ExternalCaseEvent> ExternalCaseEvents => Set<Architecture.ExternalCases.ExternalCaseEvent>();
    public DbSet<Architecture.ExternalCases.ExternalCaseDocument> ExternalCaseDocuments => Set<Architecture.ExternalCases.ExternalCaseDocument>();
    public DbSet<Architecture.Patients.Merge.PatientMerge> PatientMerges => Set<Architecture.Patients.Merge.PatientMerge>();
    public DbSet<Architecture.Patients.Merge.PatientMergeMove> PatientMergeMoves => Set<Architecture.Patients.Merge.PatientMergeMove>();
    public DbSet<Architecture.Patients.Merge.PatientMergeResolution> PatientMergeResolutions => Set<Architecture.Patients.Merge.PatientMergeResolution>();
    public DbSet<Architecture.Patients.Merge.PatientDuplicateDismissal> PatientDuplicateDismissals => Set<Architecture.Patients.Merge.PatientDuplicateDismissal>();
    public DbSet<Architecture.Patients.Merge.PatientMergeMovedRow> PatientMergeMovedRows => Set<Architecture.Patients.Merge.PatientMergeMovedRow>();
    public DbSet<Architecture.Patients.Merge.PatientUnmerge> PatientUnmerges => Set<Architecture.Patients.Merge.PatientUnmerge>();
    public DbSet<Architecture.Patients.Portability.Package.DataExportHistory> DataExportHistory => Set<Architecture.Patients.Portability.Package.DataExportHistory>();
    public DbSet<Architecture.Imports.ImportBatch> ImportBatches => Set<Architecture.Imports.ImportBatch>();
    public DbSet<Architecture.Imports.ImportBatchRow> ImportBatchRows => Set<Architecture.Imports.ImportBatchRow>();
    public DbSet<Architecture.Reporting.ReportBaseline> ReportBaselines => Set<Architecture.Reporting.ReportBaseline>();      // ALV-N006 slice 5b
    public DbSet<Architecture.Reporting.ReportBaselineMetric> ReportBaselineMetrics => Set<Architecture.Reporting.ReportBaselineMetric>();
    public DbSet<Architecture.Permissions.PermissionPolicyState> PermissionPolicyStates => Set<Architecture.Permissions.PermissionPolicyState>();
    public DbSet<Architecture.Clinical.DiagnosisVersion> DiagnosisVersions => Set<Architecture.Clinical.DiagnosisVersion>();
    public DbSet<UserPreference> UserPreferences => Set<UserPreference>();                                                     // ALV-N027 (N27-S3-10)

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ConfigureMfaRecovery(modelBuilder);   // ALV-N033: in AlveraDbContext.MfaRecovery.cs (this file is over the size ceiling)
        modelBuilder.Entity<UserAccount>(e =>
        {
            e.HasIndex(u => u.Username).IsUnique();
            // ALV-N017: the database backstop of the last-enabled-administrator rule (error 51207, busy 51208): raw SQL and bulk updates cannot leave the practice without an enabled administrator
            e.ToTable(t => t.HasTrigger("TR_UserAccounts_LastAdmin"));
            // ALV-N030: the account kind (tinyint) and the forced-password-change flag; at most one Deployment Administrator
            e.Property(u => u.AccountKind).HasConversion<byte>().HasDefaultValue(AccountKind.Staff);
            e.Property(u => u.MustChangePassword).HasDefaultValue(false);
            e.Property(u => u.MustEnrollMfa).HasDefaultValue(false);   // ALV-N030-C02: existing rows get 0 (brief 19.5 item 1)
            e.HasIndex(u => u.AccountKind).IsUnique().HasFilter("[AccountKind] = 1").HasDatabaseName("UX_UserAccounts_OneDeploymentAdministrator");
        });
        // ALV-N027 slice 5 Part D2 (F-136; Addendum 04 revision 4, review R04): the audit type columns are 100 characters so they can be index keys, and one index
        // serves per-entity reads by event type (the recall timeline). No collation is configured: each installation keeps its own (migration IndexRecallPlanAudit).
        modelBuilder.Entity<AuditLogEntry>(e =>
        {
            e.Property(a => a.EntityType).HasMaxLength(100);
            e.Property(a => a.EventType).HasMaxLength(100);
            e.HasIndex(a => new { a.EntityType, a.TargetUserAccountId, a.EventType, a.TimestampUtc })
                .IsDescending(false, false, false, true)
                .IncludeProperties(a => a.PerformedByUserAccountId)
                .HasDatabaseName("IX_AuditLogEntries_EntityType_Target_EventType_Time");
        });

        // ALV-N027 (N27-S3-10, brief 5.4): one row per account; the layout is from an allow-list, enforced by a CHECK as well
        modelBuilder.Entity<UserPreference>(e =>
        {
            e.HasKey(p => p.UserAccountId);
            e.HasOne<UserAccount>().WithOne().HasForeignKey<UserPreference>(p => p.UserAccountId).OnDelete(DeleteBehavior.Cascade);
            e.Property(p => p.WorkspaceTabLayout).HasMaxLength(32).HasDefaultValue(WorkspaceTabLayouts.Grouped);
            e.ToTable(t => t.HasCheckConstraint("CK_UserPreferences_WorkspaceTabLayout", "[WorkspaceTabLayout] IN (N'Grouped', N'AllTabs')"));
        });

        // ALV-N030: first-run setup tokens (hash only) and the Practice Owner designation
        modelBuilder.Entity<SetupToken>(e =>
        {
            e.Property(t => t.TokenHash).HasMaxLength(64).IsUnicode(false);
            e.HasIndex(t => t.TokenHash).IsUnique();
        });
        modelBuilder.Entity<PracticeOwnerDesignation>(e =>
        {
            e.HasOne(d => d.StaffProfile).WithMany().HasForeignKey(d => d.StaffProfileId).OnDelete(DeleteBehavior.Restrict);
            e.Property(d => d.Method).HasConversion<string>().HasMaxLength(40);
            e.Property(d => d.Slot).HasDefaultValue((byte)1);
            e.HasIndex(d => d.Slot).IsUnique().HasFilter("[EndedAtUtc] IS NULL").HasDatabaseName("UX_PracticeOwnerDesignations_OneActive");
            e.HasIndex(d => d.StaffProfileId);
            // ALV-N030: the database refuses deletes and every change except ending an active designation (51311)
            e.ToTable(t => t.HasTrigger("TR_PracticeOwnerDesignations_Protected"));
        });

        modelBuilder.Entity<StaffProfile>(e =>
        {
            e.HasOne(s => s.UserAccount)
                .WithMany()
                .HasForeignKey(s => s.UserAccountId)
                .OnDelete(DeleteBehavior.SetNull);
            // ALV-002-C01: SQL Server rowversion - the database, not application code, maintains
            // this on every UPDATE, and EF Core includes it in the WHERE clause of any UPDATE it
            // generates, so a save against a stale-read row affects zero rows and EF raises
            // DbUpdateConcurrencyException (translated by ConcurrencySaveGuard). See
            // StaffProfile.RowVersion's own doc comment for why StaffProfile, not UserAccount, is
            // this story's representative record.
            e.Property(s => s.RowVersion).IsRowVersion();

            // ALV-N003: a staff profile is inactivated, never deleted. Names are unique (a small
            // practice disambiguates, and it makes create idempotent), and a login account links to
            // at most one staff profile.
            e.Property(s => s.IsActive).HasDefaultValue(true);
            e.Property(s => s.DisplayName).HasMaxLength(120);
            e.Property(s => s.JobTitle).HasMaxLength(80);
            // ALV-N026 S6 (PD-11): optional prescriber details; an NPI is exactly 10 digits when present
            e.Property(s => s.CredentialLabel).HasMaxLength(40);
            e.Property(s => s.LicenseNumber).HasMaxLength(40);
            e.Property(s => s.LicenseJurisdiction).HasMaxLength(40);
            e.Property(s => s.Npi).HasMaxLength(10);
            e.ToTable(t => t.HasCheckConstraint("CK_StaffProfiles_Npi", "[Npi] IS NULL OR ([Npi] NOT LIKE '%[^0-9]%' AND LEN([Npi]) = 10)"));
            e.HasIndex(s => s.DisplayName).IsUnique();
            e.HasIndex(s => s.UserAccountId).IsUnique().HasFilter("[UserAccountId] IS NOT NULL");
        });

        modelBuilder.Entity<ProviderProfile>(e =>
        {
            e.HasOne(p => p.StaffProfile)
                .WithMany()
                .HasForeignKey(p => p.StaffProfileId)
                .OnDelete(DeleteBehavior.Restrict);
            e.Property(p => p.IsActive).HasDefaultValue(true);
            e.Property(p => p.SpecialtyCode).HasMaxLength(16);
            e.Property(p => p.SpecialtyCustomText).HasMaxLength(100);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_ProviderProfiles_SpecialtyCode", ProviderSpecialtyConstraints.Code);
                t.HasCheckConstraint("CK_ProviderProfiles_SpecialtyCustom", ProviderSpecialtyConstraints.Custom);
            });
            e.Property(p => p.RowVersion).IsRowVersion();
            e.Property(p => p.AvailabilityRevision).IsConcurrencyToken().HasDefaultValue(0);
            e.HasIndex(p => p.StaffProfileId).IsUnique(); // one provider profile per staff member
        });

        // ALV-N003 configuration. Every foreign key into configuration is Restrict: referenced
        // configuration can only be inactivated, never destructively deleted out from under history.
        // ALV-N034: one practice-level row; the state list and step range are also checked by the database
        modelBuilder.Entity<PracticeSetupProgress>(e =>
        {
            e.ToTable("PracticeSetupProgress", t =>
            {
                t.HasCheckConstraint("CK_PracticeSetupProgress_State", "[State] IN (N'NotStarted', N'InProgress', N'Completed', N'Dismissed')");
                t.HasCheckConstraint("CK_PracticeSetupProgress_LastStep", "[LastStep] IS NULL OR ([LastStep] >= 1 AND [LastStep] <= 7)");
                t.HasCheckConstraint("CK_PracticeSetupProgress_Singleton", "[Id] = '00000000-0000-0000-0000-00000000a534'");
            });
            e.HasKey(p => p.Id);
            e.Property(p => p.Id).ValueGeneratedNever();
            e.Property(p => p.State).HasMaxLength(16);
        });
        modelBuilder.Entity<PracticeSettings>(e =>
        {
            e.Property(s => s.Name).HasMaxLength(120);
            e.Property(s => s.Phone).HasMaxLength(40);
            e.Property(s => s.AddressLine).HasMaxLength(200);
            e.Property(s => s.DefaultCountry).HasMaxLength(2).IsFixedLength().IsUnicode(false);   // ALV-N025
            e.Property(s => s.RowVersion).IsRowVersion();
            // ALV-N021 A2 (M1): both visit settings default to required, for the existing row too
            e.Property(s => s.ConfirmationRequired).HasDefaultValue(true);
            e.Property(s => s.MarkReadyRequired).HasDefaultValue(true);
            // ALV-N027 slice 8 (PD-37): the screen date format, MDY for the existing row too, held to the three codes by a CHECK on any collation
            e.Property(s => s.DateFormat).HasMaxLength(8).HasDefaultValue(PracticeDateFormats.Mdy);
            e.ToTable(t => t.HasCheckConstraint(PracticeDateFormats.CheckName, PracticeDateFormats.CheckSql));
        });

        modelBuilder.Entity<PracticeLocation>(e =>
        {
            e.Property(l => l.Name).HasMaxLength(120);
            e.Property(l => l.RowVersion).IsRowVersion();
            e.HasIndex(l => l.Name).IsUnique();
            // First release supports exactly one ACTIVE location: a unique index over IsActive,
            // filtered to active rows, makes a second active location impossible at the database
            // even if the service's friendly check were bypassed or raced.
            e.HasIndex(l => l.IsActive).IsUnique().HasFilter("[IsActive] = 1").HasDatabaseName("UX_PracticeLocations_SingleActive");
        });

        modelBuilder.Entity<Operatory>(e =>
        {
            e.Property(o => o.Name).HasMaxLength(120);
            e.Property(o => o.RowVersion).IsRowVersion();
            e.HasOne(o => o.Location).WithMany().HasForeignKey(o => o.LocationId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(o => new { o.LocationId, o.Name }).IsUnique();
        });

        modelBuilder.Entity<AppointmentType>(e =>
        {
            e.Property(t => t.Name).HasMaxLength(120);
            e.Property(t => t.RowVersion).IsRowVersion();
            e.HasIndex(t => t.Name).IsUnique();
        });

        modelBuilder.Entity<ProviderWeeklyAvailability>(e =>
        {
            e.HasOne(a => a.ProviderProfile).WithMany().HasForeignKey(a => a.ProviderProfileId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(a => new { a.ProviderProfileId, a.DayOfWeek });
        });

        modelBuilder.Entity<ProviderBlockedTime>(e =>
        {
            e.Property(b => b.Reason).HasMaxLength(200);
            // ALV-N021 A2 (M5): the calendar label is one of the controlled codes (case-sensitive) or null on a block added before M5
            e.Property(b => b.CalendarLabel).HasMaxLength(20);
            e.ToTable(t => t.HasCheckConstraint("CK_ProviderBlockedTimes_CalendarLabel",
                "[CalendarLabel] IS NULL OR [CalendarLabel] COLLATE Latin1_General_CS_AS IN ('lunch','meeting','training','unavailable','other')"));
            e.HasOne(b => b.ProviderProfile).WithMany().HasForeignKey(b => b.ProviderProfileId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(b => new { b.ProviderProfileId, b.StartUtc });
        });

        // ALV-N004: backup history is append-mostly and never deleted by the application (a purged
        // backup keeps its row, status Purged). Statuses are stored as strings so history stays readable.
        modelBuilder.Entity<BackupSettings>(e =>
        {
            e.Property(s => s.RowVersion).IsRowVersion();
            e.Property(s => s.DestinationDirectory).HasMaxLength(500);
            e.Property(s => s.RecoveryKeyFingerprint).HasMaxLength(64);
        });

        modelBuilder.Entity<BackupRecord>(e =>
        {
            e.Property(r => r.Kind).HasConversion<string>().HasMaxLength(20);
            e.Property(r => r.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(r => r.VerificationStatus).HasConversion<string>().HasMaxLength(30);
            e.Property(r => r.IdempotencyKey).HasMaxLength(200);
            e.Property(r => r.FileName).HasMaxLength(200);
            e.Property(r => r.DestinationDirectory).HasMaxLength(500);
            e.Property(r => r.Sha256).HasMaxLength(64);
            e.Property(r => r.IncludedAssetClasses).HasMaxLength(200);
            e.Property(r => r.SchemaMigration).HasMaxLength(200);
            e.Property(r => r.AppVersion).HasMaxLength(100);
            e.Property(r => r.RecoveryKeyFingerprint).HasMaxLength(64);
            e.Property(r => r.FailureCode).HasMaxLength(60);
            e.Property(r => r.FailureMessage).HasMaxLength(500);
            e.Property(r => r.VerificationFailureCode).HasMaxLength(60);
            e.HasIndex(r => r.IdempotencyKey).IsUnique(); // the same slot/job can never create two backups
            e.HasIndex(r => r.StartedAtUtc);
        });

        modelBuilder.Entity<RestoreDrillRecord>(e =>
        {
            e.Property(d => d.Outcome).HasMaxLength(20);
            e.Property(d => d.FailureCode).HasMaxLength(60);
            e.Property(d => d.FailureMessage).HasMaxLength(500);
            e.Property(d => d.TargetDatabase).HasMaxLength(100);
            e.Property(d => d.TargetDirectory).HasMaxLength(500);
            e.Property(d => d.SourceKind).HasMaxLength(20).HasDefaultValue("History");
            e.Property(d => d.ArchiveFileName).HasMaxLength(200);
            e.Property(d => d.ArchiveSha256).HasMaxLength(64);
            e.HasOne<BackupRecord>().WithMany().HasForeignKey(d => d.BackupRecordId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(d => d.StartedAtUtc);
        });

        modelBuilder.Entity<DeploymentInvariantRecord>(e =>
        {
            e.Property(d => d.PracticeTimeZoneId).HasMaxLength(100);
            e.Property(d => d.DataProtectionApplicationName).HasMaxLength(500);
        });

        modelBuilder.Entity<BackupNotificationRecord>(e =>
        {
            e.Property(n => n.Kind).HasMaxLength(60);
            e.Property(n => n.Message).HasMaxLength(1000);
            e.Property(n => n.Delivery).HasConversion<string>().HasMaxLength(20);
            e.Property(n => n.DeliveryFailureCode).HasMaxLength(60);
            e.HasIndex(n => n.CreatedAtUtc);
        });

        // ALV-N026 (PD-25): one append-only acknowledgement per backup alert (TR_BackupAlertAcknowledgements_Immutable refuses a change or a deletion)
        modelBuilder.Entity<BackupAlertAcknowledgement>(e =>
        {
            e.ToTable("BackupAlertAcknowledgements", t => t.HasTrigger("TR_BackupAlertAcknowledgements_Immutable"));
            e.HasIndex(a => a.BackupNotificationRecordId).IsUnique();
            e.HasOne<BackupNotificationRecord>().WithMany().HasForeignKey(a => a.BackupNotificationRecordId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<UserAccount>().WithMany().HasForeignKey(a => a.AcknowledgedByUserId).OnDelete(DeleteBehavior.Restrict);
        });

        // STORY-003: patients are registered, never deleted by the application. The unique DuplicateKey
        // is the database-level guarantee behind "duplicate entry" and concurrent double-registration.
        // ALV-N025 (PD-20, BR-01): the audit-only session lifecycle and the once-per-session record opens
        modelBuilder.Entity<Architecture.Auditing.AuditSession>(e =>
        {
            e.HasKey(s => s.SessionId);
            e.Property(s => s.EndKind).HasMaxLength(20);
            e.HasIndex(s => new { s.EndedAtUtc, s.ExpiresAtUtc });
            e.HasIndex(s => s.UserId);
        });
        modelBuilder.Entity<Architecture.Auditing.PatientRecordOpen>(e =>
        {
            e.HasKey(o => new { o.SessionId, o.PatientId });
            e.HasIndex(o => o.PatientId);
        });

        modelBuilder.Entity<Patient>(e =>
        {
            e.Property(p => p.FirstName).HasMaxLength(80);
            e.Property(p => p.MiddleName).HasMaxLength(80);
            e.Property(p => p.LastName).HasMaxLength(80);
            e.Property(p => p.Sex).HasMaxLength(30);
            e.Property(p => p.Phone).HasMaxLength(40);
            e.Property(p => p.Email).HasMaxLength(200);
            e.Property(p => p.AddressLine1).HasMaxLength(200);
            e.Property(p => p.AddressLine2).HasMaxLength(200);
            e.Property(p => p.City).HasMaxLength(100);
            e.Property(p => p.State).HasMaxLength(50);
            e.Property(p => p.PostalCode).HasMaxLength(20);
            e.Property(p => p.Country).HasMaxLength(2).IsFixedLength().IsUnicode(false).HasDefaultValue(Demographics.UnitedStates);   // ALV-N025
            e.Property(p => p.DuplicateKey).HasMaxLength(260);
            e.Property(p => p.RowVersion).IsRowVersion();
            e.Property(p => p.RegistrationKey).HasMaxLength(100);
            e.HasIndex(p => p.DuplicateKey).IsUnique();
            e.HasIndex(p => p.RegistrationKey).IsUnique().HasFilter("[RegistrationKey] IS NOT NULL");
            e.HasIndex(p => p.LastName);
            // ALV-003-C01: relationships are Restrict - a household or guarantor can never be deleted out from under a patient.
            e.Property(p => p.IsActive).HasDefaultValue(true);
            e.Property(p => p.HouseholdRelationship).HasMaxLength(30);
            e.HasOne(p => p.Household).WithMany().HasForeignKey(p => p.HouseholdId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(p => p.Guarantor).WithMany().HasForeignKey(p => p.GuarantorPatientId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(p => p.HouseholdId);
            e.HasIndex(p => p.GuarantorPatientId);
            e.HasIndex(p => p.DateOfBirth);
            // ALV-N025 (PD-21): unique and immutable - EF refuses to send a changed MRN, and guard 51298 refuses one sent any other way
            e.HasIndex(p => p.Mrn).IsUnique().HasDatabaseName(PatientMrn.IndexName);
            e.Property(p => p.Mrn).Metadata.SetAfterSaveBehavior(Microsoft.EntityFrameworkCore.Metadata.PropertySaveBehavior.Throw);
        });

        modelBuilder.Entity<PatientRegistrationSettings>(e =>
        {
            e.Property(x => x.RowVersion).IsRowVersion();
            e.HasIndex(x => x.Singleton).IsUnique();
        });

        modelBuilder.Entity<PatientHistoryEntry>(e =>
        {
            e.Property(h => h.ChangeType).HasMaxLength(40);
            e.Property(h => h.FieldName).HasMaxLength(40);
            e.Property(h => h.OldValue).HasMaxLength(400);
            e.Property(h => h.NewValue).HasMaxLength(400);
            e.HasOne<Patient>().WithMany().HasForeignKey(h => h.PatientId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(h => new { h.PatientId, h.ChangedAtUtc });
        });

        // STORY-004: appointments. Every relationship is Restrict (a provider, operatory, type or patient with appointments can
        // never be deleted out from under them). The period indexes serve the overlap checks; the unique ScheduleKey makes a
        // retried request unable to book twice; the check constraint is a last line of defence against an inverted period.
        modelBuilder.Entity<Appointment>(e =>
        {
            e.Property(a => a.Status).HasMaxLength(20);
            e.Property(a => a.ScheduleKey).HasMaxLength(100);
            e.Property(a => a.RowVersion).IsRowVersion();
            e.HasOne<Patient>().WithMany().HasForeignKey(a => a.PatientId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<ProviderProfile>().WithMany().HasForeignKey(a => a.ProviderProfileId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Operatory>().WithMany().HasForeignKey(a => a.OperatoryId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<AppointmentType>().WithMany().HasForeignKey(a => a.AppointmentTypeId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(a => new { a.ProviderProfileId, a.StartUtc });
            e.HasIndex(a => new { a.OperatoryId, a.StartUtc });
            e.HasIndex(a => new { a.PatientId, a.StartUtc });
            e.HasIndex(a => a.ScheduleKey).IsUnique().HasFilter("[ScheduleKey] IS NOT NULL");
            e.ToTable(t => t.HasCheckConstraint("CK_Appointments_Period", "[EndUtc] > [StartUtc]"));
            // ALV-004-C01
            e.Property(a => a.Notes).HasMaxLength(1000);
            e.Property(a => a.CancelReason).HasMaxLength(400);
            e.HasIndex(a => new { a.Status, a.StartUtc });
            // STORY-011: patient flow. The database refuses an unknown flow state, and refuses any flow beyond Scheduled on an appointment
            // that is Cancelled or NoShow (last line of defence behind the service's rule).
            e.Property(a => a.FlowState).HasMaxLength(20).HasDefaultValue(PatientFlowStates.Scheduled);
            e.ToTable(t =>
            {
                // ALV-011-C01 widened this from STORY-011's four states to the full visit chain (the original four keep their values)
                // Case-sensitive on purpose: the database's default collation ignores case, which would let 'completed' in - a value the application treats as unknown.
                t.HasCheckConstraint("CK_Appointments_FlowState",
                    "[FlowState] COLLATE Latin1_General_CS_AS IN ('Scheduled','Confirmed','CheckedIn','Ready','Seated','InTreatment','CheckedOut','Completed')");
                t.HasCheckConstraint("CK_Appointments_FlowNeedsScheduled", "[FlowState] = 'Scheduled' OR [Status] = 'Scheduled'");
            });
            // ALV-011-C01: the visit-time provider and operatory (Restrict like every relationship), and the index the live board and the occupancy check read.
            e.HasOne<ProviderProfile>().WithMany().HasForeignKey(a => a.VisitProviderProfileId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Operatory>().WithMany().HasForeignKey(a => a.VisitOperatoryId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(a => new { a.FlowState, a.StartUtc });
            // ALV-N021 A2 (M1, OD-19): the cancel category is one of the controlled list (case-sensitive), and only a cancelled appointment may carry one
            e.Property(a => a.CancelCategory).HasMaxLength(20);
            e.ToTable(t => t.HasCheckConstraint("CK_Appointments_CancelCategory",
                $"[CancelCategory] IS NULL OR ([Status] = '{AppointmentStatuses.Cancelled}' AND [CancelCategory] COLLATE Latin1_General_CS_AS IN ({PrescriptionModel.In(AppointmentCancelCategories.All)}))"));
        });

        // ALV-004-C01: an appointment's history. Append-only; Restrict like every other relationship.
        modelBuilder.Entity<AppointmentEvent>(e =>
        {
            e.Property(v => v.EventType).HasMaxLength(20);
            e.Property(v => v.Detail).HasMaxLength(400);
            // ALV-N021 A2 (M1): the reason and category of a move (reason never blank when given)
            e.Property(v => v.Reason).HasMaxLength(500);
            e.Property(v => v.Category).HasMaxLength(20);
            // ALV-N021 A2 (M4): a move's destination - an id always with its non-blank name, and only on the three move events
            e.Property(v => v.NewProviderName).HasMaxLength(MoveDestination.NameMaxLength);
            e.Property(v => v.NewOperatoryName).HasMaxLength(MoveDestination.NameMaxLength);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_AppointmentEvents_Reason", "[Reason] IS NULL OR LEN(LTRIM(RTRIM([Reason]))) > 0");
                t.HasCheckConstraint("CK_AppointmentEvents_NewProvider",
                    "([NewProviderProfileId] IS NULL AND [NewProviderName] IS NULL) OR ([NewProviderProfileId] IS NOT NULL AND [NewProviderName] IS NOT NULL AND LEN(LTRIM(RTRIM([NewProviderName]))) > 0)");
                t.HasCheckConstraint("CK_AppointmentEvents_NewOperatory",
                    "([NewOperatoryId] IS NULL AND [NewOperatoryName] IS NULL) OR ([NewOperatoryId] IS NOT NULL AND [NewOperatoryName] IS NOT NULL AND LEN(LTRIM(RTRIM([NewOperatoryName]))) > 0)");
                t.HasCheckConstraint("CK_AppointmentEvents_Destination",
                    "([NewStartUtc] IS NULL AND [NewProviderProfileId] IS NULL AND [NewOperatoryId] IS NULL) OR [EventType] IN ('Rescheduled','ProviderReassigned','RoomChanged')");
            });
            e.HasOne<Appointment>().WithMany().HasForeignKey(v => v.AppointmentId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(v => new { v.AppointmentId, v.OccurredAtUtc });
        });

        // ALV-N010: versioned forms. Versions and signed snapshots are never updated or deleted (see the SaveChanges guard and the
        // database triggers in the AddVersionedForms migration); every relationship is Restrict. The unique indexes are the
        // database-level guarantees: one version number per template, one signed snapshot per form, one open draft per
        // patient per template.
        modelBuilder.Entity<FormTemplate>(e =>
        {
            e.Property(t => t.Key).HasMaxLength(60);
            e.Property(t => t.Category).HasMaxLength(30);
            e.Property(t => t.RowVersion).IsRowVersion();
            e.HasIndex(t => t.Key).IsUnique();
            e.Property(t => t.RequiredAtCheckIn).HasDefaultValue(false); // ALV-011-C01
        });
        modelBuilder.Entity<FormTemplateVersion>(e =>
        {
            e.Property(v => v.Title).HasMaxLength(200);
            e.Property(v => v.ContentHash).HasMaxLength(64);
            e.Property(v => v.ChangeNote).HasMaxLength(400);
            e.HasOne<FormTemplate>().WithMany().HasForeignKey(v => v.TemplateId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(v => new { v.TemplateId, v.VersionNumber }).IsUnique();
        });
        modelBuilder.Entity<PatientForm>(e =>
        {
            e.Property(f => f.Status).HasMaxLength(10);
            e.Property(f => f.VoidReason).HasMaxLength(400);
            e.Property(f => f.RowVersion).IsRowVersion();
            e.HasOne<Patient>().WithMany().HasForeignKey(f => f.PatientId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<FormTemplate>().WithMany().HasForeignKey(f => f.TemplateId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<FormTemplateVersion>().WithMany().HasForeignKey(f => f.TemplateVersionId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(f => new { f.PatientId, f.StartedAtUtc });
            e.HasIndex(f => new { f.PatientId, f.TemplateId }).IsUnique().HasFilter("[Status] = 'Draft'");
        });
        modelBuilder.Entity<SignedFormSnapshot>(e =>
        {
            e.Property(s => s.TemplateKey).HasMaxLength(60);
            e.Property(s => s.Category).HasMaxLength(30);
            e.Property(s => s.Title).HasMaxLength(200);
            e.Property(s => s.SignerName).HasMaxLength(200);
            e.Property(s => s.SignerRelationship).HasMaxLength(30);
            e.Property(s => s.SignerRelationshipNote).HasMaxLength(200);
            e.Property(s => s.SignatureMethod).HasMaxLength(30);
            e.Property(s => s.SignatureText).HasMaxLength(200);
            e.Property(s => s.Attestation).HasMaxLength(1000);
            e.Property(s => s.SnapshotHash).HasMaxLength(64);
            e.HasOne<PatientForm>().WithMany().HasForeignKey(s => s.PatientFormId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Patient>().WithMany().HasForeignKey(s => s.PatientId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(s => s.PatientFormId).IsUnique();
            e.HasIndex(s => new { s.PatientId, s.SignedAtUtc });
        });
        modelBuilder.Entity<PatientFormEvent>(e =>
        {
            e.Property(v => v.EventType).HasMaxLength(20);
            e.Property(v => v.Detail).HasMaxLength(400);
            e.HasOne<PatientForm>().WithMany().HasForeignKey(v => v.PatientFormId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(v => new { v.PatientFormId, v.OccurredAtUtc });
        });

        // STORY-005: clinical documentation. Check constraints are case-sensitive on purpose (the default collation would accept 'finalized', which the
        // application treats as unknown), and the triggers (created in the migration) make a finalized encounter, an addendum and the history immutable at the
        // database as well as in the application. EF is told about the triggers so it reads generated values back without an OUTPUT clause on those tables.
        modelBuilder.Entity<Encounter>(e =>
        {
            e.Property(x => x.Status).HasMaxLength(10);
            e.Property(x => x.StartKey).HasMaxLength(100);
            e.Property(x => x.TemplateName).HasMaxLength(120);
            e.Property(x => x.RowVersion).IsRowVersion();
            e.HasOne<Patient>().WithMany().HasForeignKey(x => x.PatientId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<NoteTemplate>().WithMany().HasForeignKey(x => x.TemplateId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Appointment>().WithMany().HasForeignKey(x => x.AppointmentId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => x.StartKey).IsUnique().HasFilter("[StartKey] IS NOT NULL");
            e.HasIndex(x => new { x.PatientId, x.EncounterAtUtc });
            e.HasIndex(x => x.AppointmentId).IsUnique().HasFilter("[AppointmentId] IS NOT NULL");
            e.ToTable(t =>
            {
                t.HasTrigger("TR_Encounters_FinalizedImmutable");
                t.HasTrigger("TR_Encounters_NoDelete");
                t.HasCheckConstraint("CK_Encounters_Status", "[Status] COLLATE Latin1_General_CS_AS IN ('Draft','Finalized')");
                t.HasCheckConstraint("CK_Encounters_SignedStamp", "([SignedAtUtc] IS NULL AND [SignedByUserId] IS NULL) OR ([SignedAtUtc] IS NOT NULL AND [SignedByUserId] IS NOT NULL)");
                t.HasCheckConstraint("CK_Encounters_FinalizedStamp",
                    "([Status] = 'Finalized' AND [FinalizedAtUtc] IS NOT NULL AND [FinalizedByUserId] IS NOT NULL) OR ([Status] = 'Draft' AND [FinalizedAtUtc] IS NULL AND [FinalizedByUserId] IS NULL)");
            });
        });
        modelBuilder.Entity<EncounterEntry>(e =>
        {
            e.Property(x => x.Kind).HasMaxLength(20);
            e.Property(x => x.Name).HasMaxLength(200);
            e.Property(x => x.Detail).HasMaxLength(1000);
            e.Property(x => x.Reaction).HasMaxLength(200);
            e.Property(x => x.Severity).HasMaxLength(10);
            e.Property(x => x.Dose).HasMaxLength(100);
            e.Property(x => x.Frequency).HasMaxLength(100);
            e.HasOne<Encounter>().WithMany().HasForeignKey(x => x.EncounterId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.EncounterId, x.Kind });
            e.ToTable(t =>
            {
                t.HasTrigger("TR_EncounterEntries_FinalizedImmutable");
                t.HasTrigger("TR_EncounterEntries_NoDelete");
                t.HasCheckConstraint("CK_EncounterEntries_Kind", "[Kind] COLLATE Latin1_General_CS_AS IN ('MedicalHistory','DentalHistory','Allergy','Medication')");
                t.HasCheckConstraint("CK_EncounterEntries_Severity", "[Severity] IS NULL OR [Severity] COLLATE Latin1_General_CS_AS IN ('Mild','Moderate','Severe')");
                t.HasCheckConstraint("CK_EncounterEntries_NameNotBlank", "LEN(LTRIM(RTRIM([Name]))) > 0");
            });
        });
        modelBuilder.Entity<EncounterSectionMark>(e =>
        {
            e.Property(x => x.Section).HasMaxLength(20);
            e.Property(x => x.State).HasMaxLength(20);
            e.HasOne<Encounter>().WithMany().HasForeignKey(x => x.EncounterId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.EncounterId, x.Section }).IsUnique();
            e.ToTable(t =>
            {
                t.HasTrigger("TR_EncounterSectionMarks_FinalizedImmutable");
                t.HasCheckConstraint("CK_EncounterSectionMarks_Section", "[Section] COLLATE Latin1_General_CS_AS IN ('MedicalHistory','DentalHistory','Allergy','Medication')");
                t.HasCheckConstraint("CK_EncounterSectionMarks_State", "[State] COLLATE Latin1_General_CS_AS IN ('NoneReported')");
            });
        });
        modelBuilder.Entity<EncounterAddendum>(e =>
        {
            e.Property(x => x.Text).HasMaxLength(4000);
            e.Property(x => x.ClientKey).HasMaxLength(100);
            e.Property(x => x.Section).HasMaxLength(30);
            e.HasOne<Encounter>().WithMany().HasForeignKey(x => x.EncounterId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.EncounterId, x.ClientKey }).IsUnique();
            e.HasIndex(x => new { x.EncounterId, x.CreatedAtUtc });
            e.ToTable(t =>
            {
                t.HasTrigger("TR_EncounterAddenda_OnlyAfterFinalize");
                t.HasTrigger("TR_EncounterAddenda_Immutable");
                t.HasCheckConstraint("CK_EncounterAddenda_TextNotBlank", "LEN(LTRIM(RTRIM([Text]))) > 0");
            });
        });
        modelBuilder.Entity<EncounterEvent>(e =>
        {
            e.Property(x => x.EventType).HasMaxLength(20);
            e.Property(x => x.Detail).HasMaxLength(400);
            e.HasOne<Encounter>().WithMany().HasForeignKey(x => x.EncounterId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Patient>().WithMany().HasForeignKey(x => x.PatientId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.EncounterId, x.OccurredAtUtc });
            e.ToTable(t => t.HasTrigger("TR_EncounterEvents_Immutable"));
        });
        ClinicalRecordModel.Configure(modelBuilder);
        SafetyModel.Configure(modelBuilder);
        OdontogramModel.Configure(modelBuilder);
        PerioModel.Configure(modelBuilder);
        PerioSessionModel.Configure(modelBuilder);
        DiagnosisModel.Configure(modelBuilder);
        ProcedureModel.Configure(modelBuilder);
        TreatmentPlanModel.Configure(modelBuilder);
        BillingModel.Configure(modelBuilder);
        FinancialDocumentModel.Configure(modelBuilder);
        CompletionModel.Configure(modelBuilder);
        PrescriptionModel.Configure(modelBuilder);
        PrescriptionWorkflowModel.Configure(modelBuilder);
        DocumentModel.Configure(modelBuilder);
        NotificationModel.Configure(modelBuilder);
        PermissionPolicyModel.Configure(modelBuilder);
        LoginPresentationModel.Configure(modelBuilder);
        FollowUpModel.Configure(modelBuilder);
        RecallModel.Configure(modelBuilder);
        ExternalCaseModel.Configure(modelBuilder);
        PatientDuplicateDismissalModel.Configure(modelBuilder);
        DataExportHistoryModel.Configure(modelBuilder);
        ImportBatchModel.Configure(modelBuilder);
        ReportBaselineModel.Configure(modelBuilder);
        VisitCheckoutModel.Configure(modelBuilder);         // ALV-N021 A2 (M3)
        PatientMergeModel.Configure(modelBuilder);          // last: it declares a trigger on every table the registry lists, so every other table must be configured first

        modelBuilder.Entity<BackgroundJob>(e =>
        {
            e.HasIndex(j => j.IdempotencyKey).IsUnique();
        });

        modelBuilder.Entity<BackgroundJobEffectReceipt>(e =>
        {
            e.HasKey(r => r.JobId);
        });

        modelBuilder.Entity<MfaRecoveryCode>(e =>
        {
            e.HasIndex(r => r.UserAccountId);
        });

        modelBuilder.Entity<PasswordResetToken>(e =>
        {
            e.HasIndex(t => t.UserAccountId);
        });

        modelBuilder.Entity<MfaChallenge>(e =>
        {
            e.HasIndex(c => c.UserAccountId);
        });

        modelBuilder.Entity<IdempotencyReceipt>(e =>
        {
            // ALV-002-C01: the real duplicate-command guarantee - a database-enforced unique
            // constraint, not an application-level check-then-act race (see IdempotencyGuard).
            e.HasIndex(r => new { r.CommandType, r.IdempotencyKey }).IsUnique();
        });
    }

    // STORY-002 Trust requirement (generalized by ALV-002-C01's shared AuditService, which writes
    // through this same table): audit log entries are immutable. Enforced here against every
    // CHANGE-TRACKED SaveChanges/SaveChangesAsync call - which is how every ordinary caller writes
    // (AuditService.Record, AccountService, and every browser-facing API path never have direct
    // database access per ALV-N002's server-owned-database-topology rule) - so no future service,
    // script, or admin tool using the normal EF Core change tracker can accidentally (or
    // deliberately) update or delete an existing entry, no matter what permission it holds. This
    // does NOT cover EF Core bulk operations (ExecuteUpdateAsync/ExecuteDeleteAsync) or raw SQL
    // issued directly against this table, which bypass the change tracker entirely - no code path
    // in this codebase does either against AuditLogEntries today, and adding one would need its own
    // explicit safeguard, not an assumption that this guard already covers it.
    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        ThrowIfAuditLogEntryMutationAttempted();
        var fresh = PatientMrn.Unassigned(ChangeTracker);
        if (fresh.Count == 0) return base.SaveChanges(acceptAllChangesOnSuccess);
        var start = PatientMrn.SecondsOf(DateTimeOffset.UtcNow);
        PatientMrn.Assign(fresh, start, PatientMrn.Taken(this, start, fresh.Count));
        for (var attempt = 1; ; attempt++)
        {
            try { return base.SaveChanges(acceptAllChangesOnSuccess); }
            catch (DbUpdateException ex) when (PatientMrn.IsCollision(ex))
            {
                if (attempt >= PatientMrn.MaxAttempts) throw PatientMrn.Busy();
                PatientMrn.StepForward(fresh);
            }
        }
    }

    /// <summary>
    /// ALV-N025 (PD-21): a patient added without an MRN gets one here - the current second, stepped past the numbers taken - and a unique-index collision with a
    /// concurrent registration adds one and saves again, at most <see cref="PatientMrn.MaxAttempts"/> times, then <c>503 mrn_busy</c>. Inside a caller's
    /// transaction EF rolls the failed attempt back to its savepoint, so a retry never leaves half a save behind.
    /// </summary>
    public override async Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        ThrowIfAuditLogEntryMutationAttempted();
        var fresh = PatientMrn.Unassigned(ChangeTracker);
        if (fresh.Count == 0) return await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
        var start = PatientMrn.SecondsOf(DateTimeOffset.UtcNow);
        PatientMrn.Assign(fresh, start, await PatientMrn.TakenAsync(this, start, fresh.Count, cancellationToken));
        for (var attempt = 1; ; attempt++)
        {
            try { return await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken); }
            catch (DbUpdateException ex) when (PatientMrn.IsCollision(ex))
            {
                if (attempt >= PatientMrn.MaxAttempts) throw PatientMrn.Busy();
                PatientMrn.StepForward(fresh);
            }
        }
    }

    private void ThrowIfAuditLogEntryMutationAttempted()
    {
        var attemptedMutation = ChangeTracker.Entries<AuditLogEntry>()
            .Any(e => e.State is EntityState.Modified or EntityState.Deleted);
        if (attemptedMutation)
        {
            throw new AuditLogImmutableException();
        }

        // ALV-N010: a published template version or a signed snapshot can be added but never changed or removed.
        if (ChangeTracker.Entries().Any(e => (e.Entity is SignedFormSnapshot or FormTemplateVersion) && (e.State is EntityState.Modified or EntityState.Deleted)))
        {
            throw new SignedRecordImmutableException();
        }
    }
}
