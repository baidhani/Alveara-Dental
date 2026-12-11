using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alveara.Api.Migrations
{
    /// <summary>
    /// ALV-N035 (brief section 2.2): the staff profile fields, all nullable, and the DisplayName index made non-unique (D-N35-2). No data update: every
    /// existing value, DisplayName included, is untouched, and DisplayNameDerived stays null on existing rows (they keep their names for ever, D-N35-3).
    /// Down drops the columns and restores the unique index; once two staff share a name it refuses (error 51320, naming the names) before changing anything.
    /// </summary>
    public partial class AddStaffProfileFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_StaffProfiles_DisplayName",
                table: "StaffProfiles");

            migrationBuilder.AddColumn<DateOnly>(
                name: "DateOfBirth",
                table: "StaffProfiles",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "DisplayNameDerived",
                table: "StaffProfiles",
                type: "bit",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Email",
                table: "StaffProfiles",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EmergencyContactName",
                table: "StaffProfiles",
                type: "nvarchar(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EmergencyContactPhone",
                table: "StaffProfiles",
                type: "nvarchar(40)",
                maxLength: 40,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EmergencyContactRelationship",
                table: "StaffProfiles",
                type: "nvarchar(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "FirstName",
                table: "StaffProfiles",
                type: "nvarchar(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "LastName",
                table: "StaffProfiles",
                type: "nvarchar(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "MiddleInitial",
                table: "StaffProfiles",
                type: "nchar(1)",
                fixedLength: true,
                maxLength: 1,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Phone",
                table: "StaffProfiles",
                type: "nvarchar(40)",
                maxLength: 40,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "PhotoBlobId",
                table: "StaffProfiles",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PhotoContentType",
                table: "StaffProfiles",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "PhotoHeight",
                table: "StaffProfiles",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PhotoSha256",
                table: "StaffProfiles",
                type: "char(64)",
                unicode: false,
                fixedLength: true,
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "PhotoWidth",
                table: "StaffProfiles",
                type: "int",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_StaffProfiles_DisplayName",
                table: "StaffProfiles",
                column: "DisplayName");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
IF EXISTS (SELECT 1 FROM [StaffProfiles] GROUP BY [DisplayName] HAVING COUNT(*) > 1)
BEGIN
    DECLARE @names nvarchar(2000) = (SELECT STRING_AGG([DisplayName], N', ') FROM (SELECT DISTINCT TOP (20) [DisplayName] FROM [StaffProfiles] GROUP BY [DisplayName] HAVING COUNT(*) > 1) d);
    DECLARE @message nvarchar(2048) = CONCAT(N'ALV-N035 rollback refused: these staff display names are shared by more than one profile: ', @names, N'. Rename them first.');
    THROW 51320, @message, 1;
END");

            migrationBuilder.DropIndex(
                name: "IX_StaffProfiles_DisplayName",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "DateOfBirth",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "DisplayNameDerived",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "Email",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "EmergencyContactName",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "EmergencyContactPhone",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "EmergencyContactRelationship",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "FirstName",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "LastName",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "MiddleInitial",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "Phone",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "PhotoBlobId",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "PhotoContentType",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "PhotoHeight",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "PhotoSha256",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "PhotoWidth",
                table: "StaffProfiles");

            migrationBuilder.CreateIndex(
                name: "IX_StaffProfiles_DisplayName",
                table: "StaffProfiles",
                column: "DisplayName",
                unique: true);
        }
    }
}
