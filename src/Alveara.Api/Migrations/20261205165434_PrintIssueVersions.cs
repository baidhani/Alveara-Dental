using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alveara.Api.Migrations
{
    /// <summary>
    /// ALV-N027 slice 8 step 4a (brief amendment 02, revision 2; reviews R01-R05). Widens the three issue tables' template-version CHECKs so new issues can
    /// record the slice 8 print versions (prescription p3, treatment-plan copy v3, clinical-record copy v2). Each new predicate is the OLD predicate verbatim
    /// OR the exact new value, so every row the old constraint accepted stays valid (the tables are append-only: a row is never changed) and Up cannot fail on
    /// existing data. Nothing else changes: no column, row, trigger or index.
    /// Up and Down are each ONE frozen batch under SET XACT_ABORT ON, inside EF's migration transaction: any failure rolls the whole migration back, so no table
    /// is ever left without its CHECK and the migration is not recorded. Down refuses with 51316 (code print_versions_in_use), BEFORE any change, while any row
    /// records a new version: the old CHECKs would reject it and append-only rows cannot be changed - the recovery point is the pre-upgrade backup. The refusal
    /// carries only a code (no value, id, name or count). Failure modes: none expected for Up; for Down, only the 51316 refusal above.
    /// The SQL is FROZEN here and never refers to the model (the live model's text is Architecture/Pdf/PrintIssueVersionChecks; a test compares them).
    /// </summary>
    public partial class PrintIssueVersions : Migration
    {
        public const string PrescriptionCheck = "[TemplateVersion] = 'p2' OR ([TemplateVersion] COLLATE Latin1_General_BIN2 = N'p3' AND DATALENGTH([TemplateVersion]) = 4)";
        public const string TreatmentPlanCopyCheck = "[TemplateVersion] = 'v2' OR ([TemplateVersion] COLLATE Latin1_General_BIN2 = N'v3' AND DATALENGTH([TemplateVersion]) = 4)";
        public const string ClinicalRecordCopyCheck = "[TemplateVersion] = 'v1' OR ([TemplateVersion] COLLATE Latin1_General_BIN2 = N'v2' AND DATALENGTH([TemplateVersion]) = 4)";

        /// <summary>The marker the atomic-rollback test splices its fault at (after the second table's ADD). A comment: it does nothing in the product.</summary>
        public const string AfterSecondTableMarker = "/* after-second-table */";

        public const string UpSql = @"SET XACT_ABORT ON;
ALTER TABLE [PrescriptionIssues] DROP CONSTRAINT [CK_PrescriptionIssues_Template];
ALTER TABLE [PrescriptionIssues] ADD CONSTRAINT [CK_PrescriptionIssues_Template] CHECK (" + PrescriptionCheck + @");
ALTER TABLE [TreatmentPlanCopyIssues] DROP CONSTRAINT [CK_TreatmentPlanCopyIssues_Template];
ALTER TABLE [TreatmentPlanCopyIssues] ADD CONSTRAINT [CK_TreatmentPlanCopyIssues_Template] CHECK (" + TreatmentPlanCopyCheck + @");
" + AfterSecondTableMarker + @"
ALTER TABLE [ClinicalRecordCopyIssues] DROP CONSTRAINT [CK_ClinicalRecordCopyIssues_Template];
ALTER TABLE [ClinicalRecordCopyIssues] ADD CONSTRAINT [CK_ClinicalRecordCopyIssues_Template] CHECK (" + ClinicalRecordCopyCheck + @");";

        /// <summary>The frozen refusal (amendment 02 A4); a test pins that 51316 occurs exactly once in the migrations.</summary>
        public const string DownRefusal = @"IF EXISTS (SELECT 1 FROM [PrescriptionIssues] WHERE [TemplateVersion] = 'p3')
    OR EXISTS (SELECT 1 FROM [TreatmentPlanCopyIssues] WHERE [TemplateVersion] = 'v3')
    OR EXISTS (SELECT 1 FROM [ClinicalRecordCopyIssues] WHERE [TemplateVersion] = 'v2')
    THROW 51316, 'Rollback refused: documents issued with the slice 8 print versions exist (code print_versions_in_use). Nothing was changed. Restore the pre-upgrade backup to roll back.', 1;";

        public const string DownSql = @"SET XACT_ABORT ON;
" + DownRefusal + @"
ALTER TABLE [PrescriptionIssues] DROP CONSTRAINT [CK_PrescriptionIssues_Template];
ALTER TABLE [PrescriptionIssues] ADD CONSTRAINT [CK_PrescriptionIssues_Template] CHECK ([TemplateVersion] = 'p2');
ALTER TABLE [TreatmentPlanCopyIssues] DROP CONSTRAINT [CK_TreatmentPlanCopyIssues_Template];
ALTER TABLE [TreatmentPlanCopyIssues] ADD CONSTRAINT [CK_TreatmentPlanCopyIssues_Template] CHECK ([TemplateVersion] = 'v2');
ALTER TABLE [ClinicalRecordCopyIssues] DROP CONSTRAINT [CK_ClinicalRecordCopyIssues_Template];
ALTER TABLE [ClinicalRecordCopyIssues] ADD CONSTRAINT [CK_ClinicalRecordCopyIssues_Template] CHECK ([TemplateVersion] = 'v1');";

        protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql(UpSql);

        protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.Sql(DownSql);
    }
}
