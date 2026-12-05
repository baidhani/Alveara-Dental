using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alveara.Api.Migrations
{
    /// <summary>
    /// ALV-N027 slice 8 (PD-37; brief section 8 as amended by Amendment 01; implementation plan revision 3, review R03). Up: the column
    /// PracticeSettings.DateFormat (nvarchar(8), NOT NULL, default N'MDY' - which fills the existing singleton row) and the CHECK
    /// CK_PracticeSettings_DateFormat, which holds it to exactly MDY, YMD or DMY on any database collation. Down: the CHECK, then the column.
    /// Nothing else changes. Failure modes: none expected - the default satisfies the CHECK, so adding it cannot fail on existing data; a failure
    /// leaves the migration unapplied (each migration runs in its own transaction), and the pre-upgrade backup is the recovery point.
    /// </summary>
    public partial class PracticeDateFormat : Migration
    {
        /// <summary>
        /// The CHECK as this migration installs it, FROZEN here (implementation plan review R02 finding 1): it never refers to the model, so a later edit to
        /// the model cannot change what this historical migration installs. COLLATE Latin1_General_BIN2 makes the comparison case-sensitive on any database
        /// collation; DATALENGTH = 6 (three nvarchar characters) refuses trailing spaces, which SQL Server ignores in comparisons. A test requires the live model's
        /// expression to equal this text exactly, and separately pins the definition SQL Server installs (it stores IN (...) as an OR chain, so the two texts
        /// differ); their equivalence is proved by behaviour - direct SQL that stores exactly the three codes and refuses everything else.
        /// </summary>
        public const string CheckSql = "[DateFormat] COLLATE Latin1_General_BIN2 IN (N'MDY', N'YMD', N'DMY') AND DATALENGTH([DateFormat]) = 6";

        public const string CheckName = "CK_PracticeSettings_DateFormat";

        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "DateFormat",
                table: "PracticeSettings",
                type: "nvarchar(8)",
                maxLength: 8,
                nullable: false,
                defaultValue: "MDY");

            migrationBuilder.AddCheckConstraint(
                name: CheckName,
                table: "PracticeSettings",
                sql: CheckSql);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: CheckName,
                table: "PracticeSettings");

            migrationBuilder.DropColumn(
                name: "DateFormat",
                table: "PracticeSettings");
        }
    }
}
