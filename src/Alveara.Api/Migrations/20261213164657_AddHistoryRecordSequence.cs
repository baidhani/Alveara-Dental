using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alveara.Api.Migrations
{
    /// <inheritdoc />
    /// <summary>
    /// U-123 (ALV-N028 preflight, owner approval 2026-12-13): three append-only histories record the order their rows were written in. One SQL sequence issues
    /// <c>RecordedSequence</c> as the column default, so the number is taken by the database at insert time (atomic, so two simultaneous writers never share one).
    /// Existing rows keep NULL: their recording order was never stored and is not invented; their times are untouched. New rows must carry a number
    /// (TR_*_RecordedSequence, errors 51330-51332). The existing append-only triggers still refuse any update, including of this column.
    /// Down drops the triggers, the columns (the numbers are lost: rows and times stay) and the sequence.
    /// </summary>
    public partial class AddHistoryRecordSequence : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateSequence(
                name: "HistoryRecordSequence");

            migrationBuilder.AddColumn<long>(
                name: "RecordedSequence",
                table: "FollowUpTaskEvents",
                type: "bigint",
                nullable: true,
                defaultValueSql: "NEXT VALUE FOR [HistoryRecordSequence]");

            migrationBuilder.AddColumn<long>(
                name: "RecordedSequence",
                table: "ExternalCaseEvents",
                type: "bigint",
                nullable: true,
                defaultValueSql: "NEXT VALUE FOR [HistoryRecordSequence]");

            migrationBuilder.AddColumn<long>(
                name: "RecordedSequence",
                table: "DocumentStatusChanges",
                type: "bigint",
                nullable: true,
                defaultValueSql: "NEXT VALUE FOR [HistoryRecordSequence]");

            migrationBuilder.Sql(@"CREATE TRIGGER [TR_DocumentStatusChanges_RecordedSequence] ON [DocumentStatusChanges] AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (SELECT 1 FROM inserted WHERE [RecordedSequence] IS NULL)
        THROW 51330, 'U-123: a new DocumentStatusChanges row takes its RecordedSequence from HistoryRecordSequence; it is never inserted without one.', 1;
END");
            migrationBuilder.Sql(@"CREATE TRIGGER [TR_ExternalCaseEvents_RecordedSequence] ON [ExternalCaseEvents] AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (SELECT 1 FROM inserted WHERE [RecordedSequence] IS NULL)
        THROW 51331, 'U-123: a new ExternalCaseEvents row takes its RecordedSequence from HistoryRecordSequence; it is never inserted without one.', 1;
END");
            migrationBuilder.Sql(@"CREATE TRIGGER [TR_FollowUpTaskEvents_RecordedSequence] ON [FollowUpTaskEvents] AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (SELECT 1 FROM inserted WHERE [RecordedSequence] IS NULL)
        THROW 51332, 'U-123: a new FollowUpTaskEvents row takes its RecordedSequence from HistoryRecordSequence; it is never inserted without one.', 1;
END");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP TRIGGER IF EXISTS [TR_DocumentStatusChanges_RecordedSequence];");
            migrationBuilder.Sql("DROP TRIGGER IF EXISTS [TR_ExternalCaseEvents_RecordedSequence];");
            migrationBuilder.Sql("DROP TRIGGER IF EXISTS [TR_FollowUpTaskEvents_RecordedSequence];");
            migrationBuilder.DropColumn(
                name: "RecordedSequence",
                table: "FollowUpTaskEvents");

            migrationBuilder.DropColumn(
                name: "RecordedSequence",
                table: "ExternalCaseEvents");

            migrationBuilder.DropColumn(
                name: "RecordedSequence",
                table: "DocumentStatusChanges");

            migrationBuilder.DropSequence(
                name: "HistoryRecordSequence");
        }
    }
}
