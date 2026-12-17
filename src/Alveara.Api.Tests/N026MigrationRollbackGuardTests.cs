using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Architecture.Backup;
using Alveara.Api.Architecture.Documents;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Architecture.Patients.Merge;
using Alveara.Api.Architecture.Prescribing;
using Alveara.Api.Architecture.Treatment;
using Alveara.Api.Data;
using Xunit;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N028 Stage 1 C2 (R02 review, owner Option A 2026-12-14): the ALV-N026 migrations of ledger row L054, against real SQL Server, through the real migrator on a populated clone.
/// - The four refused rollbacks that no test proved before: 51304 AddBackupAlerts (a backup alert notification, or an acknowledgement), 51306 AddPrescriptionIssuesAndPrescriberDetails (an issue, or
///   prescriber details on a staff profile), 51308 AddTreatmentPlanCopyIssues and 51310 AddClinicalRecordCopyIssues. Each refusal leaves the migration applied with its table, trigger and the row
///   that caused it, and the database then upgrades back to head with nothing lost.
/// - The empty path: with none of that data, all six L054 migrations roll back and apply again.
/// - L054's data transformations: the classification of the built-in document categories (and a practice-added category) on upgrade, and an appointment link that existed before
///   AddTreatmentPlanItemAppointmentLinksMergeScope being moved by a merge after the upgrade.
/// A rollback runs the later migrations' Downs first, each in its own transaction, so after a refusal the history ends at the refusing migration; every test then upgrades to head again.
/// </summary>
public class N026MigrationRollbackGuardTests : TreatmentPlanTestBase
{
    private const string BeforeClassification = "20261120125553_AddPatientAccessAudit";
    private const string Classification = "20261121172403_AddDocumentClassificationAndManageDocuments";
    private const string BackupAlerts = "20261121191310_AddBackupAlerts";
    private const string PrescriptionIssues = "20261121235742_AddPrescriptionIssuesAndPrescriberDetails";
    private const string PlanCopyIssues = "20261122014701_AddTreatmentPlanCopyIssues";
    private const string RecordCopyIssues = "20261122025201_AddClinicalRecordCopyIssues";
    private const string LinkMergeScope = "20261122140138_AddTreatmentPlanItemAppointmentLinksMergeScope";

    private async Task MigrateToAsync(string? target)
    {
        await using var db = Fixture.CreateContext();
        if (target is null) await db.Database.MigrateAsync();
        else await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target);
    }

    private Task<int> ScalarAsync(string sql) => WithDb(db => db.Database.SqlQuery<int>(System.Runtime.CompilerServices.FormattableStringFactory.Create(sql)).SingleAsync());
    private Task<string> LastMigrationAsync() => WithDb(db => db.Database.SqlQuery<string>($"SELECT TOP 1 [MigrationId] AS [Value] FROM [__EFMigrationsHistory] ORDER BY [MigrationId] DESC").SingleAsync());
    private Task<int> HistoryCountAsync() => ScalarAsync("SELECT COUNT(*) AS [Value] FROM [__EFMigrationsHistory]");
    private async Task<int> Number(Func<Task> action) => Assert.IsType<SqlException>((await Assert.ThrowsAnyAsync<Exception>(action)) switch { DbUpdateException d => d.InnerException, var e => e }).Number;
    private Task<int> ObjectsAsync(string names) => ScalarAsync($"SELECT COUNT(*) AS [Value] FROM sys.objects WHERE name IN ({names})");

    /// <summary>The refusal: the guard number, the history ending at the refusing migration, its objects and the causing row kept; then the upgrade to head restores the full history.</summary>
    private async Task AssertRefusedAsync(string migration, string before, int guard, string objects, int objectCount, string rowCheck)
    {
        var head = await HistoryCountAsync();
        Assert.Equal(guard, await Number(() => MigrateToAsync(before)));
        Assert.Equal(migration, await LastMigrationAsync());
        Assert.Equal(objectCount, await ObjectsAsync(objects));
        Assert.Equal(1, await ScalarAsync(rowCheck));
        await MigrateToAsync(null);
        Assert.Equal(head, await HistoryCountAsync());
        Assert.Equal(objectCount, await ObjectsAsync(objects));
        Assert.Equal(1, await ScalarAsync(rowCheck));
    }

    private async Task<Guid> BackupAlertRecordAsync()
    {
        var id = Guid.NewGuid();
        await WithDb(async db =>
        {
            db.BackupNotifications.Add(new BackupNotificationRecord { Id = id, Kind = BackupAlertKinds.BackupFailed, Message = "Backup failed for a test.", CreatedAtUtc = DateTimeOffset.UtcNow, Delivery = BackupNotificationDelivery.Delivered });
            return await db.SaveChangesAsync();
        });
        return id;
    }

    [Fact]
    public async Task AddBackupAlerts_refuses_to_roll_back_over_a_backup_alert_notification_with_51304_and_nothing_is_lost()
    {
        var alert = await BackupAlertRecordAsync();
        await WithDb(async db =>
        {
            db.Notifications.Add(new Notification { Id = Guid.NewGuid(), RecipientUserId = S.Actor, Kind = NotificationKinds.BackupAlert, Priority = BackupAlertKinds.PriorityOf(BackupAlertKinds.BackupFailed), SourceKey = InAppBackupAlert.SourceKeyFor(alert), CreatedAtUtc = DateTimeOffset.UtcNow });
            return await db.SaveChangesAsync();
        });
        Assert.Equal(0, await ScalarAsync("SELECT COUNT(*) AS [Value] FROM [BackupAlertAcknowledgements]"));
        await AssertRefusedAsync(BackupAlerts, Classification, 51304, "'BackupAlertAcknowledgements','TR_BackupAlertAcknowledgements_Immutable'", 2,
            $"SELECT COUNT(*) AS [Value] FROM [Notifications] WHERE [Kind] = 'backup.alert' AND [SourceKey] = '{InAppBackupAlert.SourceKeyFor(alert)}'");
    }

    [Fact]
    public async Task AddBackupAlerts_refuses_to_roll_back_over_an_acknowledgement_alone_with_51304_and_nothing_is_lost()
    {
        var alert = await BackupAlertRecordAsync();
        await WithDb(db => new BackupAlertService(db).AcknowledgeAsync(alert, S.Actor, default));
        Assert.Equal(0, await ScalarAsync("SELECT COUNT(*) AS [Value] FROM [Notifications] WHERE [Kind] = 'backup.alert'"));
        await AssertRefusedAsync(BackupAlerts, Classification, 51304, "'BackupAlertAcknowledgements','TR_BackupAlertAcknowledgements_Immutable'", 2,
            $"SELECT COUNT(*) AS [Value] FROM [BackupAlertAcknowledgements] WHERE [BackupNotificationRecordId] = '{alert}'");
    }

    [Fact]
    public async Task AddPrescriptionIssuesAndPrescriberDetails_refuses_to_roll_back_over_an_issue_with_51306_and_nothing_is_lost()
    {
        var saved = await WithDb(db => new PrescriptionService(db, Clock, new Alveara.Api.Architecture.Safety.SafetyContextService(db, Clock)).RecordAsync(Ann,
            new PrescriptionInput("Ibuprofen", 400m, "mg", "Three times daily", "Reviewed with the patient.", $"rx-{Guid.NewGuid():N}"), S.Actor, default));
        var issue = Guid.NewGuid();
        await WithDb(async db =>
        {
            db.PrescriptionIssues.Add(new PrescriptionIssue
            {
                Id = issue, PrescriptionId = saved.Prescription.Id, IssueKind = PrescriptionIssueKinds.RecordCopy, IssuedAtUtc = DateTimeOffset.UtcNow, IssuedByUserId = S.Actor, TemplateVersion = "p2",
                StatusAtIssue = PrescriptionStatuses.Active, EnvelopeJson = "{}", IdempotencyKey = "guard-1", CorrelationId = Guid.NewGuid(),
            });
            return await db.SaveChangesAsync();
        });
        Assert.Equal(0, await ScalarAsync("SELECT COUNT(*) AS [Value] FROM [StaffProfiles] WHERE [CredentialLabel] IS NOT NULL OR [LicenseNumber] IS NOT NULL OR [LicenseJurisdiction] IS NOT NULL"));
        await AssertRefusedAsync(PrescriptionIssues, BackupAlerts, 51306, "'PrescriptionIssues','TR_PrescriptionIssues_Immutable'", 2,
            $"SELECT COUNT(*) AS [Value] FROM [PrescriptionIssues] WHERE [Id] = '{issue}'");
    }

    [Fact]
    public async Task AddPrescriptionIssuesAndPrescriberDetails_refuses_to_roll_back_over_prescriber_details_alone_with_51306_and_nothing_is_lost()
    {
        await WithDb(db => db.Database.ExecuteSqlRawAsync("UPDATE [StaffProfiles] SET [LicenseNumber] = N'D-12345', [LicenseJurisdiction] = N'TX' WHERE [UserAccountId] = {0}", S.Actor));
        Assert.Equal(0, await ScalarAsync("SELECT COUNT(*) AS [Value] FROM [PrescriptionIssues]"));
        await AssertRefusedAsync(PrescriptionIssues, BackupAlerts, 51306, "'PrescriptionIssues','TR_PrescriptionIssues_Immutable'", 2,
            "SELECT COUNT(*) AS [Value] FROM [StaffProfiles] WHERE [LicenseNumber] = N'D-12345' AND [LicenseJurisdiction] = N'TX'");
    }

    [Fact]
    public async Task AddTreatmentPlanCopyIssues_refuses_to_roll_back_over_an_issue_with_51308_and_nothing_is_lost()
    {
        var (plan, _, _) = await SimplePlanAsync();
        // A copy issued by today's service records the newer print version, so PrintIssueVersions refuses first (51316, proven in PrintIssueVersionsMigrationTests). The row here is the
        // version AddTreatmentPlanCopyIssues itself wrote ('v2'), as a copy issued before the later upgrade would be.
        var issue = Guid.NewGuid();
        await WithDb(db => db.Database.ExecuteSqlRawAsync(
            "INSERT INTO [TreatmentPlanCopyIssues] ([Id],[PlanId],[RevisionNumber],[ItemStateCutoffJson],[IssuedAtUtc],[IssuedByUserId],[TemplateVersion],[EnvelopeJson],[IdempotencyKey],[CorrelationId]) " +
            "VALUES ({0}, {1}, 1, N'{{}}', SYSDATETIMEOFFSET(), {2}, N'v2', N'{{}}', N'guard-1', NEWID())", issue, plan.Id, S.Actor));
        await AssertRefusedAsync(PlanCopyIssues, PrescriptionIssues, 51308, "'TreatmentPlanCopyIssues','TR_TreatmentPlanCopyIssues_Immutable'", 2,
            $"SELECT COUNT(*) AS [Value] FROM [TreatmentPlanCopyIssues] WHERE [Id] = '{issue}' AND [PlanId] = '{plan.Id}'");
    }

    // 'v1' is the version AddClinicalRecordCopyIssues itself accepts (a newer one would be refused first by PrintIssueVersions, 51316).
    [Fact]
    public async Task AddClinicalRecordCopyIssues_refuses_to_roll_back_over_a_copy_with_51310_and_nothing_is_lost()
    {
        var copy = Guid.NewGuid();
        await WithDb(db => db.Database.ExecuteSqlRawAsync(
            "INSERT INTO [ClinicalRecordCopyIssues] ([Id],[PatientId],[GeneratedAsOfUtc],[IssuedByUserId],[TemplateVersion],[IdempotencyKey],[CorrelationId]) VALUES ({0}, {1}, SYSDATETIMEOFFSET(), {2}, N'v1', N'guard-1', NEWID())",
            copy, Ann, S.Actor));
        await AssertRefusedAsync(RecordCopyIssues, PlanCopyIssues, 51310, "'ClinicalRecordCopyIssues','TR_ClinicalRecordCopyIssues_Immutable','TR_ClinicalRecordCopyIssues_MergeScope'", 3,
            $"SELECT COUNT(*) AS [Value] FROM [ClinicalRecordCopyIssues] WHERE [Id] = '{copy}' AND [PatientId] = '{Ann}'");
    }

    [Fact]
    public async Task Without_their_data_all_six_L054_migrations_roll_back_and_apply_again_with_every_earlier_row_kept()
    {
        var head = await HistoryCountAsync();
        var patients = await ScalarAsync("SELECT COUNT(*) AS [Value] FROM [Patients]");
        await MigrateToAsync(BeforeClassification);
        Assert.Equal(BeforeClassification, await LastMigrationAsync());
        Assert.Equal(0, await ObjectsAsync("'BackupAlertAcknowledgements','PrescriptionIssues','TreatmentPlanCopyIssues','ClinicalRecordCopyIssues','TR_TreatmentPlanItemAppointmentLinks_MergeScope'"));
        await MigrateToAsync(null);
        Assert.Equal(head, await HistoryCountAsync());
        Assert.Equal(5, await ObjectsAsync("'BackupAlertAcknowledgements','PrescriptionIssues','TreatmentPlanCopyIssues','ClinicalRecordCopyIssues','TR_TreatmentPlanItemAppointmentLinks_MergeScope'"));
        Assert.Equal(patients, await ScalarAsync("SELECT COUNT(*) AS [Value] FROM [Patients]"));
    }

    [Fact]
    public async Task Upgrading_classifies_the_built_in_categories_by_the_approved_map_and_a_practice_added_category_as_clinical()
    {
        await MigrateToAsync(BeforeClassification);
        var added = Guid.NewGuid();
        await WithDb(db => db.Database.ExecuteSqlRawAsync("INSERT INTO [DocumentCategories] ([Id],[Code],[Name],[SortOrder],[IsActive]) VALUES ({0}, N'practice_consent', N'Consent forms', 50, 1)", added));
        await MigrateToAsync(null);
        var stored = await WithDb(db => db.DocumentCategories.AsNoTracking().ToDictionaryAsync(c => c.Id, c => c.Classification));
        foreach (var (id, expected) in DocumentClassifications.Seeds) Assert.Equal((id, expected), (id, stored[id]));
        Assert.Equal(2, DocumentClassifications.Seeds.Count(s => s.Value == DocumentClassifications.NonClinical));
        Assert.Equal(DocumentClassifications.Clinical, stored[added]);
        Assert.Equal(DocumentClassifications.Seeds.Count + 1, stored.Count);
    }

    [Fact]
    public async Task An_appointment_link_that_existed_before_the_merge_scope_upgrade_is_moved_by_a_merge_after_it_and_back_by_the_undo()
    {
        var proc = await ProcedureAsync(code: $"LOCAL-{Guid.NewGuid():N}"[..14]);
        var plan = await CreateAsync([Item(await DiagnosisAsync(Ann), proc.Summary.Id)], patient: Ann);
        plan = await Svc(s => s.DecideItemAsync(plan.Id, plan.Items[0].Id, "Accepted", null, null, plan.RowVersion, S.Actor, default));
        var appointment = await AppointmentAsync(Ann);
        await Svc(s => s.LinkAppointmentAsync(plan.Id, plan.Items[0].Id, appointment, S.Actor, default));
        var item = plan.Items[0].Id;
        var link = await WithDb(db => db.TreatmentPlanItemAppointmentLinks.AsNoTracking().SingleAsync(l => l.ItemId == item));

        await MigrateToAsync(RecordCopyIssues);                                                           // the link now predates the merge-scope migration
        Assert.Equal(0, await ObjectsAsync("'TR_TreatmentPlanItemAppointmentLinks_MergeScope'"));
        await MigrateToAsync(null);
        Assert.Equal(1, await ObjectsAsync("'TR_TreatmentPlanItemAppointmentLinks_MergeScope'"));
        var upgraded = await WithDb(db => db.TreatmentPlanItemAppointmentLinks.AsNoTracking().SingleAsync(l => l.ItemId == item));
        Assert.Equal((link.Id, link.PatientId, link.AppointmentId, link.Sequence, link.Action, link.RecordedAtUtc), (upgraded.Id, upgraded.PatientId, upgraded.AppointmentId, upgraded.Sequence, upgraded.Action, upgraded.RecordedAtUtc));

        var preview = await WithDb(db => new PatientMergeService(db, Clock).PreviewAsync(Ann, Bo, default));
        Assert.True(preview.CanMerge, string.Join("; ", preview.Blockers.Select(b => b.Message)));
        var done = await WithDb(db => new PatientMergeService(db, Clock).MergeAsync(S.Actor, new MergeRequest(Ann, Bo, "Registered twice", preview.SourceRowVersion, preview.SurvivorRowVersion,
            preview.Conflicts.ToDictionary(c => c.Field, _ => "Survivor"), true, true), Guid.NewGuid().ToString("N"), default));
        var moved = await WithDb(db => db.TreatmentPlanItemAppointmentLinks.AsNoTracking().SingleAsync(l => l.ItemId == item));
        Assert.Equal(Bo, moved.PatientId);
        Assert.Equal((link.Id, link.PlanId, link.AppointmentId, link.Sequence, link.Action, link.RecordedAtUtc), (moved.Id, moved.PlanId, moved.AppointmentId, moved.Sequence, moved.Action, moved.RecordedAtUtc));

        var undo = await WithDb(db => new PatientUnmergeService(db, Clock).PreviewAsync(done.MergeId, default));
        await WithDb(db => new PatientUnmergeService(db, Clock).UnmergeAsync(S.Actor, new UnmergeRequest(done.MergeId, "They are different people", undo.SourceRowVersion, undo.SurvivorRowVersion, true), "undo-1", default));
        Assert.Equal(Ann, (await WithDb(db => db.TreatmentPlanItemAppointmentLinks.AsNoTracking().SingleAsync(l => l.ItemId == item))).PatientId);
    }
}
