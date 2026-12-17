using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alveara.Api.Migrations
{
    /// <summary>
    /// ALV-N032 (OD-35; brief rev2 sections 2, 5.1 and 8.1): one additive migration. PracticeSettings gains the late and no-show settings (late 10, no-show 30; automatic no-show
    /// and the fee OFF for the existing row, owner decision D-1; CHECKs). Notifications gains the kind appointment.late, its PHI-free shape and RelatedAppointmentStartUtc (only on
    /// that kind); TR_Notifications_Guard is re-created with that column fixed once written. AppointmentEvents gains Automatic (only on a no-show with no actor). BillingEntries
    /// gains the kind NoShowFee, AppointmentId (FK; one fee per appointment, ever), its shape CHECK, and RecordedByUserId becomes nullable (only a fee may have none);
    /// BillingAccounts.CreatedByUserId becomes nullable (an account the job opens, D-3). New trigger TR_BillingEntries_NoShowFee (51327) requires the appointment's patient to
    /// be the entry's. TR_BillingAllocations_Links and TR_BillingEntries_Reversals accept NoShowFee wherever they accept Charge (D-5): each definition is read back, the one
    /// expected Charge clause is replaced and the trigger altered; anything other than exactly one match stops the migration (51328), so a drifted trigger is never rewritten.
    /// Down refuses (51324) while a late notice, a no-show fee, an automatic no-show event or an account without its creator exists; otherwise it restores everything first.
    /// </summary>
    public partial class AddLateArrivalAndNoShow : Migration
    {
        private const string AllocationCharge = "c.Kind <> 'Charge'";
        private const string AllocationChargeable = "c.Kind NOT IN ('Charge', 'NoShowFee')";
        private const string ReversalCharge = "WHERE t.Kind = 'Charge' AND EXISTS";
        private const string ReversalChargeable = "WHERE t.Kind IN ('Charge', 'NoShowFee') AND EXISTS";

        /// <summary>The line break the ALV-N031 guard text was written with (its source file's), so the added line matches the rest of the stored definition.</summary>
        private static readonly string GuardLineBreak = AddConfirmationReminders.GuardWithConfirmationColumns.Contains("\r\n", StringComparison.Ordinal) ? "\r\n" : "\n";

        /// <summary>The ALV-N031 guard with RelatedAppointmentStartUtc added to its first rule.</summary>
        public static readonly string GuardWithLateStart = AddConfirmationReminders.GuardWithConfirmationColumns.Replace(
            "                  OR ISNULL(i.[RelatedRangeToDate], '0001-01-01') <> ISNULL(d.[RelatedRangeToDate], '0001-01-01'))",
            "                  OR ISNULL(i.[RelatedRangeToDate], '0001-01-01') <> ISNULL(d.[RelatedRangeToDate], '0001-01-01')" + GuardLineBreak
            + "                  OR ISNULL(i.[RelatedAppointmentStartUtc], '0001-01-01T00:00:00+00:00') <> ISNULL(d.[RelatedAppointmentStartUtc], '0001-01-01T00:00:00+00:00'))", StringComparison.Ordinal);

        /// <summary>Alters an existing trigger by replacing exactly one clause of its stored definition; refuses (51328) when the clause is missing or repeated.</summary>
        public static string RewriteTrigger(string trigger, string from, string to) => $@"DECLARE @d nvarchar(max) = OBJECT_DEFINITION(OBJECT_ID(N'[{trigger}]'));
DECLARE @from nvarchar(200) = N'{from.Replace("'", "''")}';
IF @d IS NULL OR (DATALENGTH(@d) - DATALENGTH(REPLACE(@d, @from, N''))) / DATALENGTH(@from) <> 1
    THROW 51328, 'A billing trigger does not have the expected definition; it was not rewritten.', 1;
SET @d = STUFF(@d, CHARINDEX(N'CREATE TRIGGER', @d), LEN(N'CREATE TRIGGER'), N'ALTER TRIGGER');
SET @d = REPLACE(@d, @from, N'{to.Replace("'", "''")}');
EXEC sp_executesql @d;";
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Notifications_AppointmentLink",
                table: "Notifications");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Notifications_Kind",
                table: "Notifications");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Notifications_Shape",
                table: "Notifications");

            migrationBuilder.DropCheckConstraint(
                name: "CK_BillingEntries_Kind",
                table: "BillingEntries");

            migrationBuilder.DropCheckConstraint(
                name: "CK_BillingEntries_Reason",
                table: "BillingEntries");

            migrationBuilder.DropCheckConstraint(
                name: "CK_BillingEntries_Sign",
                table: "BillingEntries");

            migrationBuilder.AddColumn<bool>(
                name: "AutoNoShowEnabled",
                table: "PracticeSettings",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "AutoNoShowEnabledAtUtc",
                table: "PracticeSettings",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "AutoNoShowEnabledByUserId",
                table: "PracticeSettings",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "LateThresholdMinutes",
                table: "PracticeSettings",
                type: "int",
                nullable: false,
                defaultValue: 10);

            migrationBuilder.AddColumn<decimal>(
                name: "NoShowFeeAmount",
                table: "PracticeSettings",
                type: "decimal(18,2)",
                precision: 18,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "NoShowFeeEnabled",
                table: "PracticeSettings",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "NoShowThresholdMinutes",
                table: "PracticeSettings",
                type: "int",
                nullable: false,
                defaultValue: 30);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "RelatedAppointmentStartUtc",
                table: "Notifications",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AlterColumn<Guid>(
                name: "RecordedByUserId",
                table: "BillingEntries",
                type: "uniqueidentifier",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uniqueidentifier");

            migrationBuilder.AddColumn<Guid>(
                name: "AppointmentId",
                table: "BillingEntries",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AlterColumn<Guid>(
                name: "CreatedByUserId",
                table: "BillingAccounts",
                type: "uniqueidentifier",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uniqueidentifier");

            migrationBuilder.AddColumn<bool>(
                name: "Automatic",
                table: "AppointmentEvents",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateIndex(
                name: "IX_PracticeSettings_AutoNoShowEnabledByUserId",
                table: "PracticeSettings",
                column: "AutoNoShowEnabledByUserId");

            migrationBuilder.AddCheckConstraint(
                name: "CK_PracticeSettings_AutoNoShowEnabled",
                table: "PracticeSettings",
                sql: "(([AutoNoShowEnabledAtUtc] IS NULL AND [AutoNoShowEnabledByUserId] IS NULL) OR ([AutoNoShowEnabledAtUtc] IS NOT NULL AND [AutoNoShowEnabledByUserId] IS NOT NULL)) AND ([AutoNoShowEnabled] = 0 OR [AutoNoShowEnabledAtUtc] IS NOT NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_PracticeSettings_LateNoShowThresholds",
                table: "PracticeSettings",
                sql: "[LateThresholdMinutes] BETWEEN 1 AND 120 AND [NoShowThresholdMinutes] > [LateThresholdMinutes] AND [NoShowThresholdMinutes] <= 240");

            migrationBuilder.AddCheckConstraint(
                name: "CK_PracticeSettings_NoShowFee",
                table: "PracticeSettings",
                sql: "([NoShowFeeAmount] IS NULL OR ([NoShowFeeAmount] > 0 AND [NoShowFeeAmount] <= 1000000.00)) AND ([NoShowFeeEnabled] = 0 OR [NoShowFeeAmount] IS NOT NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notifications_AppointmentLink",
                table: "Notifications",
                sql: "([Kind] COLLATE Latin1_General_CS_AS IN ('appointment.confirm_reminder', 'appointment.late') AND [RelatedAppointmentId] IS NOT NULL) OR ([Kind] COLLATE Latin1_General_CS_AS NOT IN ('appointment.confirm_reminder', 'appointment.late') AND [RelatedAppointmentId] IS NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notifications_AppointmentStart",
                table: "Notifications",
                sql: "([Kind] COLLATE Latin1_General_CS_AS = 'appointment.late' AND [RelatedAppointmentStartUtc] IS NOT NULL) OR ([Kind] COLLATE Latin1_General_CS_AS <> 'appointment.late' AND [RelatedAppointmentStartUtc] IS NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notifications_Kind",
                table: "Notifications",
                sql: "[Kind] COLLATE Latin1_General_CS_AS IN ('document.duplicate_added','message.received','followup.due','staff.inactivation_failed','appointment.provider_reassigned','backup.alert','appointment.confirm_reminder','appointment.confirm_summary','appointment.late')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notifications_Shape",
                table: "Notifications",
                sql: "([Kind] = 'message.received' AND [MessageId] IS NOT NULL AND [SourceKey] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'document.duplicate_added' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NOT NULL AND [RelatedDocumentId] IS NOT NULL AND [RelatedOtherDocumentId] IS NOT NULL AND [RelatedDocumentId] <> [RelatedOtherDocumentId]) OR ([Kind] = 'followup.due' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NOT NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'staff.inactivation_failed' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'appointment.provider_reassigned' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'backup.alert' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'appointment.confirm_reminder' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'appointment.confirm_summary' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'appointment.late' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL)");

            migrationBuilder.CreateIndex(
                name: "UX_BillingEntries_NoShowFee_Appointment",
                table: "BillingEntries",
                column: "AppointmentId",
                unique: true,
                filter: "[AppointmentId] IS NOT NULL");

            migrationBuilder.AddCheckConstraint(
                name: "CK_BillingEntries_Kind",
                table: "BillingEntries",
                sql: "[Kind] COLLATE Latin1_General_CS_AS IN ('Charge','Payment','Adjustment','Reversal','Refund','NoShowFee')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_BillingEntries_NoShowFee",
                table: "BillingEntries",
                sql: "([Kind] = 'NoShowFee' AND [AppointmentId] IS NOT NULL AND [ReversesEntryId] IS NULL AND [RefundsEntryId] IS NULL AND [ReplacesEntryId] IS NULL AND [PaidByPatientId] IS NULL) OR ([Kind] <> 'NoShowFee' AND [AppointmentId] IS NULL AND [RecordedByUserId] IS NOT NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_BillingEntries_Reason",
                table: "BillingEntries",
                sql: "([Kind] IN ('Adjustment', 'Reversal', 'Refund') AND [Reason] IS NOT NULL AND LEN(LTRIM(RTRIM([Reason]))) > 0) OR ([Kind] = 'Payment' AND ([Reason] IS NULL OR LEN(LTRIM(RTRIM([Reason]))) > 0)) OR ([Kind] IN ('Charge', 'NoShowFee') AND [Reason] IS NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_BillingEntries_Sign",
                table: "BillingEntries",
                sql: "([Kind] IN ('Charge', 'Refund', 'NoShowFee') AND [Amount] > 0) OR ([Kind] = 'Payment' AND [Amount] < 0) OR ([Kind] IN ('Adjustment', 'Reversal') AND [Amount] <> 0)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_AppointmentEvents_Automatic",
                table: "AppointmentEvents",
                sql: "[Automatic] = 0 OR ([EventType] = 'NoShow' AND [ActorUserId] IS NULL)");

            migrationBuilder.AddForeignKey(
                name: "FK_BillingEntries_Appointments_AppointmentId",
                table: "BillingEntries",
                column: "AppointmentId",
                principalTable: "Appointments",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_PracticeSettings_UserAccounts_AutoNoShowEnabledByUserId",
                table: "PracticeSettings",
                column: "AutoNoShowEnabledByUserId",
                principalTable: "UserAccounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.Sql(Alveara.Api.Data.BillingModel.NoShowFeeTriggerSql);
            migrationBuilder.Sql(RewriteTrigger("TR_BillingAllocations_Links", AllocationCharge, AllocationChargeable));
            migrationBuilder.Sql(RewriteTrigger("TR_BillingEntries_Reversals", ReversalCharge, ReversalChargeable));
            migrationBuilder.Sql("DROP TRIGGER [TR_Notifications_Guard];");
            migrationBuilder.Sql(GuardWithLateStart);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"IF EXISTS (SELECT 1 FROM [Notifications] WHERE [Kind] = 'appointment.late')
    OR EXISTS (SELECT 1 FROM [BillingEntries] WHERE [Kind] = 'NoShowFee' OR [RecordedByUserId] IS NULL)
    OR EXISTS (SELECT 1 FROM [AppointmentEvents] WHERE [Automatic] = 1)
    OR EXISTS (SELECT 1 FROM [BillingAccounts] WHERE [CreatedByUserId] IS NULL)
    THROW 51324, 'Late notices, automatic no-shows or no-show fees exist; this migration cannot be reversed without losing them.', 1;");
            migrationBuilder.Sql("DROP TRIGGER [TR_Notifications_Guard];");
            migrationBuilder.Sql(AddConfirmationReminders.GuardWithConfirmationColumns);
            migrationBuilder.Sql(RewriteTrigger("TR_BillingEntries_Reversals", ReversalChargeable, ReversalCharge));
            migrationBuilder.Sql(RewriteTrigger("TR_BillingAllocations_Links", AllocationChargeable, AllocationCharge));
            migrationBuilder.Sql($"DROP TRIGGER [{Alveara.Api.Data.BillingModel.NoShowFeeTrigger}];");
            migrationBuilder.DropForeignKey(
                name: "FK_BillingEntries_Appointments_AppointmentId",
                table: "BillingEntries");

            migrationBuilder.DropForeignKey(
                name: "FK_PracticeSettings_UserAccounts_AutoNoShowEnabledByUserId",
                table: "PracticeSettings");

            migrationBuilder.DropIndex(
                name: "IX_PracticeSettings_AutoNoShowEnabledByUserId",
                table: "PracticeSettings");

            migrationBuilder.DropCheckConstraint(
                name: "CK_PracticeSettings_AutoNoShowEnabled",
                table: "PracticeSettings");

            migrationBuilder.DropCheckConstraint(
                name: "CK_PracticeSettings_LateNoShowThresholds",
                table: "PracticeSettings");

            migrationBuilder.DropCheckConstraint(
                name: "CK_PracticeSettings_NoShowFee",
                table: "PracticeSettings");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Notifications_AppointmentLink",
                table: "Notifications");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Notifications_AppointmentStart",
                table: "Notifications");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Notifications_Kind",
                table: "Notifications");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Notifications_Shape",
                table: "Notifications");

            migrationBuilder.DropIndex(
                name: "UX_BillingEntries_NoShowFee_Appointment",
                table: "BillingEntries");

            migrationBuilder.DropCheckConstraint(
                name: "CK_BillingEntries_Kind",
                table: "BillingEntries");

            migrationBuilder.DropCheckConstraint(
                name: "CK_BillingEntries_NoShowFee",
                table: "BillingEntries");

            migrationBuilder.DropCheckConstraint(
                name: "CK_BillingEntries_Reason",
                table: "BillingEntries");

            migrationBuilder.DropCheckConstraint(
                name: "CK_BillingEntries_Sign",
                table: "BillingEntries");

            migrationBuilder.DropCheckConstraint(
                name: "CK_AppointmentEvents_Automatic",
                table: "AppointmentEvents");

            migrationBuilder.DropColumn(
                name: "AutoNoShowEnabled",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "AutoNoShowEnabledAtUtc",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "AutoNoShowEnabledByUserId",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "LateThresholdMinutes",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "NoShowFeeAmount",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "NoShowFeeEnabled",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "NoShowThresholdMinutes",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "RelatedAppointmentStartUtc",
                table: "Notifications");

            migrationBuilder.DropColumn(
                name: "AppointmentId",
                table: "BillingEntries");

            migrationBuilder.DropColumn(
                name: "Automatic",
                table: "AppointmentEvents");

            // no back-fill value: the refusal above guarantees there is no null to fill, and an UPDATE would be refused by the append-only ledger trigger
            migrationBuilder.AlterColumn<Guid>(
                name: "RecordedByUserId",
                table: "BillingEntries",
                type: "uniqueidentifier",
                nullable: false,
                oldClrType: typeof(Guid),
                oldType: "uniqueidentifier",
                oldNullable: true);

            migrationBuilder.AlterColumn<Guid>(
                name: "CreatedByUserId",
                table: "BillingAccounts",
                type: "uniqueidentifier",
                nullable: false,
                oldClrType: typeof(Guid),
                oldType: "uniqueidentifier",
                oldNullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notifications_AppointmentLink",
                table: "Notifications",
                sql: "([Kind] COLLATE Latin1_General_CS_AS = 'appointment.confirm_reminder' AND [RelatedAppointmentId] IS NOT NULL) OR ([Kind] COLLATE Latin1_General_CS_AS <> 'appointment.confirm_reminder' AND [RelatedAppointmentId] IS NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notifications_Kind",
                table: "Notifications",
                sql: "[Kind] COLLATE Latin1_General_CS_AS IN ('document.duplicate_added','message.received','followup.due','staff.inactivation_failed','appointment.provider_reassigned','backup.alert','appointment.confirm_reminder','appointment.confirm_summary')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notifications_Shape",
                table: "Notifications",
                sql: "([Kind] = 'message.received' AND [MessageId] IS NOT NULL AND [SourceKey] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'document.duplicate_added' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NOT NULL AND [RelatedDocumentId] IS NOT NULL AND [RelatedOtherDocumentId] IS NOT NULL AND [RelatedDocumentId] <> [RelatedOtherDocumentId]) OR ([Kind] = 'followup.due' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NOT NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'staff.inactivation_failed' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'appointment.provider_reassigned' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'backup.alert' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'appointment.confirm_reminder' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'appointment.confirm_summary' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_BillingEntries_Kind",
                table: "BillingEntries",
                sql: "[Kind] COLLATE Latin1_General_CS_AS IN ('Charge','Payment','Adjustment','Reversal','Refund')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_BillingEntries_Reason",
                table: "BillingEntries",
                sql: "([Kind] IN ('Adjustment', 'Reversal', 'Refund') AND [Reason] IS NOT NULL AND LEN(LTRIM(RTRIM([Reason]))) > 0) OR ([Kind] = 'Payment' AND ([Reason] IS NULL OR LEN(LTRIM(RTRIM([Reason]))) > 0)) OR ([Kind] = 'Charge' AND [Reason] IS NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_BillingEntries_Sign",
                table: "BillingEntries",
                sql: "([Kind] IN ('Charge', 'Refund') AND [Amount] > 0) OR ([Kind] = 'Payment' AND [Amount] < 0) OR ([Kind] IN ('Adjustment', 'Reversal') AND [Amount] <> 0)");
        }
    }
}
