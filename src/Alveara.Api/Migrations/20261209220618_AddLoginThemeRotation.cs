using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alveara.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddLoginThemeRotation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "RotationOrder",
                table: "LoginPresentationSettings",
                type: "nvarchar(10)",
                maxLength: 10,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RotationPeriod",
                table: "LoginPresentationSettings",
                type: "nvarchar(10)",
                maxLength: 10,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "RotationStartDate",
                table: "LoginPresentationSettings",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RotationWeekStartDay",
                table: "LoginPresentationSettings",
                type: "nvarchar(10)",
                maxLength: 10,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ThemeMode",
                table: "LoginPresentationSettings",
                type: "nvarchar(10)",
                maxLength: 10,
                nullable: false,
                defaultValue: "Manual");

            migrationBuilder.CreateTable(
                name: "LoginThemeRotationEntries",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Position = table.Column<int>(type: "int", nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    BundledKey = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    AddedImageId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    DisplayMode = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LoginThemeRotationEntries", x => x.Id);
                    table.CheckConstraint("CK_LoginThemeRotationEntries_BundledKey", "[BundledKey] IS NULL OR [BundledKey] COLLATE Latin1_General_BIN2 NOT LIKE '%[^a-z0-9-]%'");
                    table.CheckConstraint("CK_LoginThemeRotationEntries_Kind", "[Kind] COLLATE Latin1_General_CS_AS IN ('Bundled','Added')");
                    table.CheckConstraint("CK_LoginThemeRotationEntries_Mode", "[DisplayMode] COLLATE Latin1_General_CS_AS IN ('Tile','Stretch','Fill')");
                    table.CheckConstraint("CK_LoginThemeRotationEntries_Position", "[Position] BETWEEN 0 AND 11");
                    table.CheckConstraint("CK_LoginThemeRotationEntries_Shape", "([Kind] = 'Bundled' AND [BundledKey] IS NOT NULL AND [AddedImageId] IS NULL) OR ([Kind] = 'Added' AND [AddedImageId] IS NOT NULL AND [BundledKey] IS NULL)");
                    table.ForeignKey(
                        name: "FK_LoginThemeRotationEntries_LoginBackgroundImages_AddedImageId",
                        column: x => x.AddedImageId,
                        principalTable: "LoginBackgroundImages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "LoginThemeRotationEpochs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    StartDate = table.Column<DateOnly>(type: "date", nullable: false),
                    Seed = table.Column<byte[]>(type: "binary(16)", fixedLength: true, maxLength: 16, nullable: false),
                    PrecedingKind = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: true),
                    PrecedingBundledKey = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    PrecedingAddedImageId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    PrecedingDisplayMode = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LoginThemeRotationEpochs", x => x.Id);
                    table.CheckConstraint("CK_LoginThemeRotationEpochs_Preceding", "([PrecedingKind] IS NULL AND [PrecedingBundledKey] IS NULL AND [PrecedingAddedImageId] IS NULL AND [PrecedingDisplayMode] IS NULL) OR ([PrecedingDisplayMode] COLLATE Latin1_General_CS_AS IN ('Tile','Stretch','Fill') AND (([PrecedingKind] = 'Bundled' AND [PrecedingBundledKey] IS NOT NULL AND [PrecedingAddedImageId] IS NULL) OR ([PrecedingKind] = 'Added' AND [PrecedingAddedImageId] IS NOT NULL AND [PrecedingBundledKey] IS NULL)))");
                    table.CheckConstraint("CK_LoginThemeRotationEpochs_Seed", "DATALENGTH([Seed]) = 16");
                });

            migrationBuilder.UpdateData(
                table: "LoginPresentationSettings",
                keyColumn: "Id",
                keyValue: new Guid("00000000-0000-0000-0000-00000000c01a"),
                columns: new[] { "RotationOrder", "RotationPeriod", "RotationStartDate", "RotationWeekStartDay", "ThemeMode" },
                values: new object[] { null, null, null, null, "Manual" });

            migrationBuilder.AddCheckConstraint(
                name: "CK_LoginPresentationSettings_RotationOrder",
                table: "LoginPresentationSettings",
                sql: "[RotationOrder] IS NULL OR [RotationOrder] COLLATE Latin1_General_CS_AS IN ('Sequential','Random')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_LoginPresentationSettings_RotationPeriod",
                table: "LoginPresentationSettings",
                sql: "[RotationPeriod] IS NULL OR [RotationPeriod] COLLATE Latin1_General_CS_AS IN ('Daily','Weekly')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_LoginPresentationSettings_Scheduled",
                table: "LoginPresentationSettings",
                sql: "[ThemeMode] = 'Manual' OR ([RotationPeriod] IS NOT NULL AND [RotationOrder] IS NOT NULL AND [RotationStartDate] IS NOT NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_LoginPresentationSettings_ThemeMode",
                table: "LoginPresentationSettings",
                sql: "[ThemeMode] COLLATE Latin1_General_CS_AS IN ('Manual','Scheduled')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_LoginPresentationSettings_WeekStart",
                table: "LoginPresentationSettings",
                sql: "([RotationWeekStartDay] IS NULL AND ([RotationPeriod] IS NULL OR [RotationPeriod] = 'Daily')) OR ([RotationPeriod] = 'Weekly' AND [RotationWeekStartDay] COLLATE Latin1_General_CS_AS IN ('Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'))");

            migrationBuilder.CreateIndex(
                name: "IX_LoginThemeRotationEntries_AddedImageId",
                table: "LoginThemeRotationEntries",
                column: "AddedImageId",
                unique: true,
                filter: "[AddedImageId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_LoginThemeRotationEntries_BundledKey",
                table: "LoginThemeRotationEntries",
                column: "BundledKey",
                unique: true,
                filter: "[BundledKey] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_LoginThemeRotationEntries_Position",
                table: "LoginThemeRotationEntries",
                column: "Position",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_LoginThemeRotationEpochs_StartDate",
                table: "LoginThemeRotationEpochs",
                column: "StartDate",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "LoginThemeRotationEntries");

            migrationBuilder.DropTable(
                name: "LoginThemeRotationEpochs");

            migrationBuilder.DropCheckConstraint(
                name: "CK_LoginPresentationSettings_RotationOrder",
                table: "LoginPresentationSettings");

            migrationBuilder.DropCheckConstraint(
                name: "CK_LoginPresentationSettings_RotationPeriod",
                table: "LoginPresentationSettings");

            migrationBuilder.DropCheckConstraint(
                name: "CK_LoginPresentationSettings_Scheduled",
                table: "LoginPresentationSettings");

            migrationBuilder.DropCheckConstraint(
                name: "CK_LoginPresentationSettings_ThemeMode",
                table: "LoginPresentationSettings");

            migrationBuilder.DropCheckConstraint(
                name: "CK_LoginPresentationSettings_WeekStart",
                table: "LoginPresentationSettings");

            migrationBuilder.DropColumn(
                name: "RotationOrder",
                table: "LoginPresentationSettings");

            migrationBuilder.DropColumn(
                name: "RotationPeriod",
                table: "LoginPresentationSettings");

            migrationBuilder.DropColumn(
                name: "RotationStartDate",
                table: "LoginPresentationSettings");

            migrationBuilder.DropColumn(
                name: "RotationWeekStartDay",
                table: "LoginPresentationSettings");

            migrationBuilder.DropColumn(
                name: "ThemeMode",
                table: "LoginPresentationSettings");
        }
    }
}
