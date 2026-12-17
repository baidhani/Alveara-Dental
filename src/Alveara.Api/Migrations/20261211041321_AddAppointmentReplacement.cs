using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alveara.Api.Migrations
{
    /// <summary>
    /// ALV-N036 (OD-33, brief rev3 section 2): Replace appointment. Adds Appointments.ReplacesAppointmentId (self FK, Restrict; unique filtered index: an original is replaced at most once) and
    /// ReplaceRequestSha256 (set exactly with the link), refuses a self-link, widens CK_Appointments_CancelCategory to the system category 'replaced' and lets the Replaced/Replaces history
    /// events carry the M4 destination columns. No existing row is changed. Down is refused (51321) once any replacement exists, so no replacement link is lost.
    /// </summary>
    public partial class AddAppointmentReplacement : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Appointments_CancelCategory",
                table: "Appointments");

            migrationBuilder.DropCheckConstraint(
                name: "CK_AppointmentEvents_Destination",
                table: "AppointmentEvents");

            migrationBuilder.AddColumn<string>(
                name: "ReplaceRequestSha256",
                table: "Appointments",
                type: "char(64)",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ReplacesAppointmentId",
                table: "Appointments",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "UX_Appointments_ReplacesAppointmentId",
                table: "Appointments",
                column: "ReplacesAppointmentId",
                unique: true,
                filter: "[ReplacesAppointmentId] IS NOT NULL");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Appointments_CancelCategory",
                table: "Appointments",
                sql: "[CancelCategory] IS NULL OR ([Status] = 'Cancelled' AND [CancelCategory] COLLATE Latin1_General_CS_AS IN ('patient','office','provider','weather','other','replaced'))");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Appointments_ReplaceRequest",
                table: "Appointments",
                sql: "([ReplacesAppointmentId] IS NULL AND [ReplaceRequestSha256] IS NULL) OR ([ReplacesAppointmentId] IS NOT NULL AND [ReplaceRequestSha256] IS NOT NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Appointments_ReplacesNotSelf",
                table: "Appointments",
                sql: "[ReplacesAppointmentId] IS NULL OR [ReplacesAppointmentId] <> [Id]");

            migrationBuilder.AddCheckConstraint(
                name: "CK_AppointmentEvents_Destination",
                table: "AppointmentEvents",
                sql: "([NewStartUtc] IS NULL AND [NewProviderProfileId] IS NULL AND [NewOperatoryId] IS NULL) OR [EventType] IN ('Rescheduled','ProviderReassigned','RoomChanged','Replaced','Replaces')");

            migrationBuilder.AddForeignKey(
                name: "FK_Appointments_Appointments_ReplacesAppointmentId",
                table: "Appointments",
                column: "ReplacesAppointmentId",
                principalTable: "Appointments",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"IF EXISTS (SELECT 1 FROM [Appointments] WHERE [ReplacesAppointmentId] IS NOT NULL OR [CancelCategory] = 'replaced')
    THROW 51321, 'Appointments have been replaced, so this migration cannot be rolled back.', 1;");

            migrationBuilder.DropForeignKey(
                name: "FK_Appointments_Appointments_ReplacesAppointmentId",
                table: "Appointments");

            migrationBuilder.DropIndex(
                name: "UX_Appointments_ReplacesAppointmentId",
                table: "Appointments");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Appointments_CancelCategory",
                table: "Appointments");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Appointments_ReplaceRequest",
                table: "Appointments");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Appointments_ReplacesNotSelf",
                table: "Appointments");

            migrationBuilder.DropCheckConstraint(
                name: "CK_AppointmentEvents_Destination",
                table: "AppointmentEvents");

            migrationBuilder.DropColumn(
                name: "ReplaceRequestSha256",
                table: "Appointments");

            migrationBuilder.DropColumn(
                name: "ReplacesAppointmentId",
                table: "Appointments");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Appointments_CancelCategory",
                table: "Appointments",
                sql: "[CancelCategory] IS NULL OR ([Status] = 'Cancelled' AND [CancelCategory] COLLATE Latin1_General_CS_AS IN ('patient','office','provider','weather','other'))");

            migrationBuilder.AddCheckConstraint(
                name: "CK_AppointmentEvents_Destination",
                table: "AppointmentEvents",
                sql: "([NewStartUtc] IS NULL AND [NewProviderProfileId] IS NULL AND [NewOperatoryId] IS NULL) OR [EventType] IN ('Rescheduled','ProviderReassigned','RoomChanged')");
        }
    }
}
