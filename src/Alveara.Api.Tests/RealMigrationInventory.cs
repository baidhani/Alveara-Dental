namespace Alveara.Api.Tests;

/// <summary>How a test class is listed: where its database comes from, and why.</summary>
public enum RealMigrationReason
{
    /// <summary>Its subject is the migration pipeline starting from an EMPTY database, so its database must be created and migrated by the real path (no template).</summary>
    MigratesFromAnEmptyDatabase,

    /// <summary>It tests the fixture itself: initialisation and its failure paths, teardown, retries or file locations (no template).</summary>
    TestsTheFixtureItself,

    /// <summary>It rolls the schema back to an earlier migration and forward again THROUGH THE REAL MIGRATOR. Its database starts as a clone of the run's template (which the real migrations built and verified once), and the
    /// rollback and the upgrade it performs are the real Down and Up migrations. Listed by name so that its use of the real migrator stays visible and guarded.</summary>
    RollsTheSchemaBackAndForwardOnAClone,
}

/// <summary>One entry of the inventory.</summary>
public sealed record RealMigrationEntry(Type TestClass, RealMigrationReason Reason, bool CallsMigratorDirectly)
{
    /// <summary>True when the class bypasses the template: its database is created and migrated by the real create-and-migrate path.</summary>
    public bool UsesRealCreateAndMigrate => Reason != RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone;
}

/// <summary>
/// ALV-N016: the explicit, named inventory of the test classes whose relation to the real migration path is not the default. A class is here because its subject is the migration pipeline or the fixture itself
/// (it bypasses the template and keeps the real create-and-migrate path), or because it rolls the schema back and forward through the real migrator (it starts from a clone and the real Down and Up migrations
/// still run). Every other test restores a clone of the run's template. <c>RealMigrationInventoryTests</c> proves the list is complete (no class outside it uses the real path, no class that calls the migrator is
/// missing from it) and that each entry is in the group it is listed in.
/// </summary>
public static class RealMigrationInventory
{
    public static readonly IReadOnlyList<RealMigrationEntry> All =
    [
        // Real create-and-migrate path: the migration pipeline from an empty database.
        new(typeof(MigrationTests), RealMigrationReason.MigratesFromAnEmptyDatabase, true),
        new(typeof(MigrationUpgradeTests), RealMigrationReason.MigratesFromAnEmptyDatabase, true),
        new(typeof(AlternateCollationAuditMigrationTests), RealMigrationReason.MigratesFromAnEmptyDatabase, true),   // ALV-N027 slice 5 Part D2: a database with another default collation, from empty
        new(typeof(HistoryRecordSequenceMigrationTests), RealMigrationReason.MigratesFromAnEmptyDatabase, true),   // ALV-N028 preflight G9 (U-123): AddHistoryRecordSequence on a populated database; listed by G8
        new(typeof(RepairMergeGuardDriftMigrationTests), RealMigrationReason.MigratesFromAnEmptyDatabase, true),   // ALV-N028 preflight G9 (U-125): RepairMergeGuardDrift up and down; listed by G8

        // Real create-and-migrate path: the fixture itself (initialisation and its failures, teardown, retries, file locations).
        new(typeof(TestDatabaseInitFailureCleanupTests), RealMigrationReason.TestsTheFixtureItself, false),
        new(typeof(TestDatabaseLocationTests), RealMigrationReason.TestsTheFixtureItself, false),
        new(typeof(TestDatabaseTeardownTests), RealMigrationReason.TestsTheFixtureItself, false),
        new(typeof(TestDatabaseInUseTests), RealMigrationReason.TestsTheFixtureItself, false),
        new(typeof(TestDatabaseTransientRetryTests), RealMigrationReason.TestsTheFixtureItself, false),

        // Starts from a clone; calls IMigrator.MigrateAsync with an earlier target and then Database.MigrateAsync: the real Down and Up migrations.
        new(typeof(BillingRefundMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(CompletedProcedureMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(CompletionAdoptionSchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(CompletionChartEvidenceTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(DiagnosisMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(DiagnosisStructureMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(DocumentLibrarySchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(DocumentSchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(FollowUpSchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(WorkQueueSchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(ExternalCaseSchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(PatientMergeSchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(PatientDuplicateReviewTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(RetiredRecordGuardTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(PatientUnmergeSchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(NotificationSchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(StaffInactivationNotificationSchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(LoginPresentationSchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(VisitCheckoutMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N021 A2: migrations M1 to M3
        new(typeof(AppointmentMoveDestinationMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N021 A2: migration M4
        new(typeof(BlockedTimeCalendarLabelMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N021 A2: migration M5
        new(typeof(AppointmentMergeScopeMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N021 A2: migration M6
        new(typeof(DiagnosisFinalizedGuardMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N022 A2-R02: diagnosis finalized-encounter guard
        new(typeof(TypedLinkGuardMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N022 A3: typed clearance-document and perio-diagnosis links
        new(typeof(TreatmentPlanAppointmentLinkMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N023: appointment links of treatment-plan items (51291-51293)
        new(typeof(BillingDocumentReplacementMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N024: receipt replacement and payer eligibility (51294-51297, 51142)
        new(typeof(AccountBootstrapMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N030: account kind, setup tokens, Practice Owner (51311)
        new(typeof(MustEnrollMfaMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N030-C02: UserAccounts.MustEnrollMfa (S51)
        new(typeof(TemporaryPasswordExpiryMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N027 slice 1: AddTemporaryPasswordExpiry (U-047); listed by U-083
        new(typeof(UserPreferencesApiTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N027 slice 3: AddUserPreferences (N27-S3-10); listed by U-083
        new(typeof(ReversibleNotificationVisibilityMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(IndexRecallPlanAuditMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N027 slice 5 Part D2: audit type columns nvarchar(100) and the recall index (Addendum 04 rev 4)   // ALV-N027 slice 5 Part B: TR_Notifications_Guard allows show-again (Addendum 03)
        new(typeof(CodeProviderSpecialtiesMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N027 slice 6 Part B: provider specialty codes, guard 51314 (Addendum 05 rev 4)
        new(typeof(BaselineNameKeyMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N027 slice 7: report baseline uniqueness, guard 51315 (Amendment 01)
        new(typeof(PracticeDateFormatMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N027 slice 8 step 1: practice date format (PD-37), exact-code CHECK
        new(typeof(PrintIssueVersionsMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N027 slice 8 step 4a: print-version CHECKs widened (amendment 02), guard 51316
        new(typeof(MfaRecoveryMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N033: MFA recovery flag and handoffs, refused-rollback guard 51317
        new(typeof(LoginThemeRotationMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N029: sign-in theme schedule columns, rotation list and epochs
        new(typeof(StaffProfileMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N035: staff profile fields, non-unique DisplayName, refused-rollback guard 51320
        new(typeof(AppointmentReplacementMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N036: replacement link and fingerprint, refused-rollback guard 51321
        new(typeof(MrnMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N025 slice 3 (listed by ALV-N030, U-036)
        new(typeof(DemographicsMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N025 slice 4 (listed by ALV-N030, U-036)
        new(typeof(PatientAccessTrailTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N025 slice 5: proves a rollback past AddPatientAccessAudit is refused (listed by ALV-N030, U-036)
        new(typeof(MergeTriggerIntegrityTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N025 merge-integrity repairs (listed by ALV-N030, U-036)
        new(typeof(PermissionPolicySchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(OdontogramCatalogueMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(PerioMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(PrescriptionSchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(PrescriptionWorkflowSchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(TreatmentPlanRevisionMigrationTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),
        new(typeof(ConfirmationReminderSchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N031 S1: AddConfirmationReminders down and up (missing from the list since 2e41954; found by G8)
        new(typeof(LateNoShowSchemaTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N032 S1: AddLateArrivalAndNoShow down and up (missing since aed3fd1; found by G8)
        new(typeof(N026MigrationRollbackGuardTests), RealMigrationReason.RollsTheSchemaBackAndForwardOnAClone, true),   // ALV-N028 Stage 1 C2: L054 rollback guards 51304/51306/51308/51310, classification, link merge after upgrade
    ];

    /// <summary>
    /// Classes that call the migrator but never use <c>TestDatabaseFixture</c>: they create and drop their own database (with their own migrations assembly), so the template is not involved at all.
    /// </summary>
    public static readonly IReadOnlyList<Type> OwnDatabaseNotAFixtureUser = [typeof(MigrationFailureTests)];
}
