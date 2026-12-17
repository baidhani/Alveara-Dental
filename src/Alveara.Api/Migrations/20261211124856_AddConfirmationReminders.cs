using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Alveara.Api.Migrations
{
    /// <summary>
    /// ALV-N031 (OD-34; brief rev2 section 8): one additive migration. PracticeSettings gains the reminder settings (defaults On, N = 1, M = 1, CHECK N >= 1, M >= 1, N + M &lt;= 10),
    /// the practice calendar version (1) and an unconfirmed calendar confirmation (all null); PracticeOpeningDays (seeded with the upgrade defaults: Monday to Friday 08:00) and
    /// PracticeClosureDates (empty) are created; Notifications gains RelatedAppointmentId (FK, index) and the summary date range, the two new kinds, their PHI-free shapes and the
    /// two link checks. TR_Notifications_Guard is re-created with the three new columns in its first rule (they never change once written); its second rule is copied unchanged
    /// from 20261202124524. Down refuses while any confirmation reminder or summary exists (the ALV-N020 pattern), then restores the 20261202124524 trigger first and reverses the rest.
    /// </summary>
    public partial class AddConfirmationReminders : Migration
    {
        /// <summary>The trigger as this migration creates it: ReversibleNotificationVisibility.ReversibleGuard plus the three ALV-N031 columns in the first rule.</summary>
        public const string GuardWithConfirmationColumns = @"CREATE TRIGGER [TR_Notifications_Guard] ON [Notifications] AFTER UPDATE AS
BEGIN
    IF EXISTS (SELECT 1 FROM inserted i JOIN deleted d ON d.[Id] = i.[Id]
               WHERE i.[RecipientUserId] <> d.[RecipientUserId] OR i.[Kind] <> d.[Kind] OR i.[Priority] <> d.[Priority] OR i.[CreatedAtUtc] <> d.[CreatedAtUtc]
                  OR ISNULL(i.[MessageId], '00000000-0000-0000-0000-000000000000') <> ISNULL(d.[MessageId], '00000000-0000-0000-0000-000000000000')
                  OR ISNULL(i.[RelatedPatientId], '00000000-0000-0000-0000-000000000000') <> ISNULL(d.[RelatedPatientId], '00000000-0000-0000-0000-000000000000')
                  OR ISNULL(i.[RelatedDocumentId], '00000000-0000-0000-0000-000000000000') <> ISNULL(d.[RelatedDocumentId], '00000000-0000-0000-0000-000000000000')
                  OR ISNULL(i.[RelatedOtherDocumentId], '00000000-0000-0000-0000-000000000000') <> ISNULL(d.[RelatedOtherDocumentId], '00000000-0000-0000-0000-000000000000')
                  OR ISNULL(i.[SourceKey], N'') <> ISNULL(d.[SourceKey], N'')
                  OR ISNULL(i.[RelatedAppointmentId], '00000000-0000-0000-0000-000000000000') <> ISNULL(d.[RelatedAppointmentId], '00000000-0000-0000-0000-000000000000')
                  OR ISNULL(i.[RelatedRangeFromDate], '0001-01-01') <> ISNULL(d.[RelatedRangeFromDate], '0001-01-01')
                  OR ISNULL(i.[RelatedRangeToDate], '0001-01-01') <> ISNULL(d.[RelatedRangeToDate], '0001-01-01'))
        THROW 51199, 'A notification only ever gets a read time and a deleted time.', 1;
    IF EXISTS (SELECT 1 FROM inserted i JOIN deleted d ON d.[Id] = i.[Id]
               WHERE (d.[ReadAtUtc] IS NOT NULL AND (i.[ReadAtUtc] IS NULL OR i.[ReadAtUtc] <> d.[ReadAtUtc]))
                  OR (d.[DeletedAtUtc] IS NOT NULL AND i.[DeletedAtUtc] IS NOT NULL AND i.[DeletedAtUtc] <> d.[DeletedAtUtc]))
        THROW 51199, 'A read time is set once; a notification is hidden or shown again, never re-dated.', 1;
END";

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Notifications_Kind",
                table: "Notifications");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Notifications_Shape",
                table: "Notifications");

            migrationBuilder.AddColumn<int>(
                name: "ConfirmReminderIndividualDays",
                table: "PracticeSettings",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<bool>(
                name: "ConfirmReminderIndividualEnabled",
                table: "PracticeSettings",
                type: "bit",
                nullable: false,
                defaultValue: true);

            migrationBuilder.AddColumn<int>(
                name: "ConfirmReminderSummaryDays",
                table: "PracticeSettings",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<bool>(
                name: "ConfirmReminderSummaryEnabled",
                table: "PracticeSettings",
                type: "bit",
                nullable: false,
                defaultValue: true);

            migrationBuilder.AddColumn<bool>(
                name: "ConfirmRemindersEnabled",
                table: "PracticeSettings",
                type: "bit",
                nullable: false,
                defaultValue: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "PracticeCalendarConfirmedAtUtc",
                table: "PracticeSettings",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "PracticeCalendarConfirmedByUserId",
                table: "PracticeSettings",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "PracticeCalendarConfirmedVersion",
                table: "PracticeSettings",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "PracticeCalendarVersion",
                table: "PracticeSettings",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<Guid>(
                name: "RelatedAppointmentId",
                table: "Notifications",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "RelatedRangeFromDate",
                table: "Notifications",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "RelatedRangeToDate",
                table: "Notifications",
                type: "date",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "PracticeClosureDates",
                columns: table => new
                {
                    Date = table.Column<DateOnly>(type: "date", nullable: false),
                    Label = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    CreatedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    CreatedByUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PracticeClosureDates", x => x.Date);
                    table.CheckConstraint("CK_PracticeClosureDates_Label", "[Label] IS NULL OR (LEN(REPLACE(REPLACE(REPLACE(REPLACE([Label], N' ', N''), NCHAR(9), N''), NCHAR(10), N''), NCHAR(13), N'')) > 0 AND LEN([Label]) <= 80)");
                    table.ForeignKey(
                        name: "FK_PracticeClosureDates_UserAccounts_CreatedByUserId",
                        column: x => x.CreatedByUserId,
                        principalTable: "UserAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PracticeOpeningDays",
                columns: table => new
                {
                    DayOfWeek = table.Column<int>(type: "int", nullable: false),
                    IsOpen = table.Column<bool>(type: "bit", nullable: false),
                    OpensAt = table.Column<TimeOnly>(type: "time(0)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PracticeOpeningDays", x => x.DayOfWeek);
                    table.CheckConstraint("CK_PracticeOpeningDays_DayOfWeek", "[DayOfWeek] BETWEEN 0 AND 6");
                    table.CheckConstraint("CK_PracticeOpeningDays_OpensAt", "([IsOpen] = 1 AND [OpensAt] IS NOT NULL AND DATEPART(SECOND, [OpensAt]) = 0) OR ([IsOpen] = 0 AND [OpensAt] IS NULL)");
                });

            migrationBuilder.InsertData(
                table: "PracticeOpeningDays",
                columns: new[] { "DayOfWeek", "IsOpen", "OpensAt" },
                values: new object[,]
                {
                    { 0, false, null },
                    { 1, true, new TimeOnly(8, 0, 0) },
                    { 2, true, new TimeOnly(8, 0, 0) },
                    { 3, true, new TimeOnly(8, 0, 0) },
                    { 4, true, new TimeOnly(8, 0, 0) },
                    { 5, true, new TimeOnly(8, 0, 0) },
                    { 6, false, null }
                });

            migrationBuilder.CreateIndex(
                name: "IX_PracticeSettings_PracticeCalendarConfirmedByUserId",
                table: "PracticeSettings",
                column: "PracticeCalendarConfirmedByUserId");

            migrationBuilder.AddCheckConstraint(
                name: "CK_PracticeSettings_CalendarConfirmed",
                table: "PracticeSettings",
                sql: "[PracticeCalendarVersion] >= 1 AND (([PracticeCalendarConfirmedAtUtc] IS NULL AND [PracticeCalendarConfirmedByUserId] IS NULL AND [PracticeCalendarConfirmedVersion] IS NULL) OR ([PracticeCalendarConfirmedAtUtc] IS NOT NULL AND [PracticeCalendarConfirmedByUserId] IS NOT NULL AND [PracticeCalendarConfirmedVersion] BETWEEN 1 AND [PracticeCalendarVersion]))");

            migrationBuilder.AddCheckConstraint(
                name: "CK_PracticeSettings_ConfirmReminderDays",
                table: "PracticeSettings",
                sql: "[ConfirmReminderIndividualDays] >= 1 AND [ConfirmReminderSummaryDays] >= 1 AND [ConfirmReminderIndividualDays] + [ConfirmReminderSummaryDays] <= 10");

            migrationBuilder.CreateIndex(
                name: "IX_Notifications_RelatedAppointmentId",
                table: "Notifications",
                column: "RelatedAppointmentId");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notifications_AppointmentLink",
                table: "Notifications",
                sql: "([Kind] COLLATE Latin1_General_CS_AS = 'appointment.confirm_reminder' AND [RelatedAppointmentId] IS NOT NULL) OR ([Kind] COLLATE Latin1_General_CS_AS <> 'appointment.confirm_reminder' AND [RelatedAppointmentId] IS NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notifications_Kind",
                table: "Notifications",
                sql: "[Kind] COLLATE Latin1_General_CS_AS IN ('document.duplicate_added','message.received','followup.due','staff.inactivation_failed','appointment.provider_reassigned','backup.alert','appointment.confirm_reminder','appointment.confirm_summary')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notifications_Range",
                table: "Notifications",
                sql: "([Kind] COLLATE Latin1_General_CS_AS = 'appointment.confirm_summary' AND [RelatedRangeFromDate] IS NOT NULL AND [RelatedRangeToDate] IS NOT NULL AND [RelatedRangeFromDate] <= [RelatedRangeToDate]) OR ([Kind] COLLATE Latin1_General_CS_AS <> 'appointment.confirm_summary' AND [RelatedRangeFromDate] IS NULL AND [RelatedRangeToDate] IS NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notifications_Shape",
                table: "Notifications",
                sql: "([Kind] = 'message.received' AND [MessageId] IS NOT NULL AND [SourceKey] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'document.duplicate_added' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NOT NULL AND [RelatedDocumentId] IS NOT NULL AND [RelatedOtherDocumentId] IS NOT NULL AND [RelatedDocumentId] <> [RelatedOtherDocumentId]) OR ([Kind] = 'followup.due' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NOT NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'staff.inactivation_failed' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'appointment.provider_reassigned' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'backup.alert' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'appointment.confirm_reminder' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'appointment.confirm_summary' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL)");

            migrationBuilder.CreateIndex(
                name: "IX_PracticeClosureDates_CreatedByUserId",
                table: "PracticeClosureDates",
                column: "CreatedByUserId");

            migrationBuilder.AddForeignKey(
                name: "FK_Notifications_Appointments_RelatedAppointmentId",
                table: "Notifications",
                column: "RelatedAppointmentId",
                principalTable: "Appointments",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_PracticeSettings_UserAccounts_PracticeCalendarConfirmedByUserId",
                table: "PracticeSettings",
                column: "PracticeCalendarConfirmedByUserId",
                principalTable: "UserAccounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.Sql(Alveara.Api.Data.PracticeSettingsModel.OpeningDaysNoDeleteSql);
            migrationBuilder.Sql("DROP TRIGGER [TR_Notifications_Guard];");
            migrationBuilder.Sql(GuardWithConfirmationColumns);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"IF EXISTS (SELECT 1 FROM [Notifications] WHERE [Kind] IN ('appointment.confirm_reminder', 'appointment.confirm_summary'))
    THROW 51323, 'Confirmation reminders exist; this migration cannot be reversed without losing them.', 1;");
            migrationBuilder.Sql("DROP TRIGGER [TR_Notifications_Guard];");
            migrationBuilder.Sql(ReversibleNotificationVisibility.ReversibleGuard);
            migrationBuilder.DropForeignKey(
                name: "FK_Notifications_Appointments_RelatedAppointmentId",
                table: "Notifications");

            migrationBuilder.DropForeignKey(
                name: "FK_PracticeSettings_UserAccounts_PracticeCalendarConfirmedByUserId",
                table: "PracticeSettings");

            migrationBuilder.DropTable(
                name: "PracticeClosureDates");

            migrationBuilder.DropTable(
                name: "PracticeOpeningDays");

            migrationBuilder.DropIndex(
                name: "IX_PracticeSettings_PracticeCalendarConfirmedByUserId",
                table: "PracticeSettings");

            migrationBuilder.DropCheckConstraint(
                name: "CK_PracticeSettings_CalendarConfirmed",
                table: "PracticeSettings");

            migrationBuilder.DropCheckConstraint(
                name: "CK_PracticeSettings_ConfirmReminderDays",
                table: "PracticeSettings");

            migrationBuilder.DropIndex(
                name: "IX_Notifications_RelatedAppointmentId",
                table: "Notifications");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Notifications_AppointmentLink",
                table: "Notifications");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Notifications_Kind",
                table: "Notifications");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Notifications_Range",
                table: "Notifications");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Notifications_Shape",
                table: "Notifications");

            migrationBuilder.DropColumn(
                name: "ConfirmReminderIndividualDays",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "ConfirmReminderIndividualEnabled",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "ConfirmReminderSummaryDays",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "ConfirmReminderSummaryEnabled",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "ConfirmRemindersEnabled",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "PracticeCalendarConfirmedAtUtc",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "PracticeCalendarConfirmedByUserId",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "PracticeCalendarConfirmedVersion",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "PracticeCalendarVersion",
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "RelatedAppointmentId",
                table: "Notifications");

            migrationBuilder.DropColumn(
                name: "RelatedRangeFromDate",
                table: "Notifications");

            migrationBuilder.DropColumn(
                name: "RelatedRangeToDate",
                table: "Notifications");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notifications_Kind",
                table: "Notifications",
                sql: "[Kind] COLLATE Latin1_General_CS_AS IN ('document.duplicate_added','message.received','followup.due','staff.inactivation_failed','appointment.provider_reassigned','backup.alert')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notifications_Shape",
                table: "Notifications",
                sql: "([Kind] = 'message.received' AND [MessageId] IS NOT NULL AND [SourceKey] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'document.duplicate_added' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NOT NULL AND [RelatedDocumentId] IS NOT NULL AND [RelatedOtherDocumentId] IS NOT NULL AND [RelatedDocumentId] <> [RelatedOtherDocumentId]) OR ([Kind] = 'followup.due' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NOT NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'staff.inactivation_failed' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'appointment.provider_reassigned' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL) OR ([Kind] = 'backup.alert' AND [MessageId] IS NULL AND [SourceKey] IS NOT NULL AND [RelatedPatientId] IS NULL AND [RelatedDocumentId] IS NULL AND [RelatedOtherDocumentId] IS NULL)");
        }
    }
}
