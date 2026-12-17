using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alveara.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddStaffCreateRequestHash : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CreateRequestHash",
                table: "StaffProfiles",
                type: "char(64)",
                unicode: false,
                fixedLength: true,
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_StaffProfiles_CreateRequestHash",
                table: "StaffProfiles",
                sql: "[CreateRequestHash] IS NULL OR (LEN([CreateRequestHash]) = 64 AND [CreateRequestHash] COLLATE Latin1_General_BIN2 NOT LIKE '%[^0-9a-f]%')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_StaffProfiles_CreateRequestHash",
                table: "StaffProfiles");

            migrationBuilder.DropColumn(
                name: "CreateRequestHash",
                table: "StaffProfiles");
        }
    }
}
