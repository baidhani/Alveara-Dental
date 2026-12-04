using Alveara.Api.Architecture.Reporting;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alveara.Api.Migrations
{
    /// <summary>
    /// ALV-N027 slice 7 (F-216; brief §7 as amended by Amendment 01, review R02). Up: the backstop refuses (51315, a fixed message with no name, id or count)
    /// before any schema change while two baselines share a name (trimmed, any case) and period; otherwise it adds the persisted computed column NameKey and the
    /// ordinary unique index UX_ReportBaselines_NameKey_Period. Nothing is deleted, hidden or renamed. The append-only guard triggers fire on UPDATE/DELETE only,
    /// never on this DDL. Down: the index, then the column. The application must not be in use while it runs; the pre-upgrade backup is the recovery point.
    /// No separate upgrade preflight runs today (Amendment 01 A2): the read-only ReportBaselineDuplicateCheck is for the ALV-N013 upgrader.
    /// </summary>
    public partial class BaselineNameKeyUnique : Migration
    {
        /// <summary>The frozen refusal (Amendment 01 A1). Public so a test pins the exact text.</summary>
        public const string Backstop = @"IF EXISTS (SELECT 1 FROM [ReportBaselines] GROUP BY " + BaselineNameKey.Sql + @", [PeriodFrom], [PeriodTo] HAVING COUNT(*) > 1)
    THROW 51315, 'Upgrade refused: duplicate report baselines exist (code report_baseline_duplicates). Nothing was changed. Run the duplicate report.', 1;";

        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(Backstop);

            migrationBuilder.AddColumn<string>(
                name: "NameKey",
                table: "ReportBaselines",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true,
                computedColumnSql: BaselineNameKey.Sql,
                stored: true);

            migrationBuilder.CreateIndex(
                name: BaselineNameKey.IndexName,
                table: "ReportBaselines",
                columns: new[] { "NameKey", "PeriodFrom", "PeriodTo" },
                unique: true);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: BaselineNameKey.IndexName,
                table: "ReportBaselines");

            migrationBuilder.DropColumn(
                name: "NameKey",
                table: "ReportBaselines");
        }
    }
}
