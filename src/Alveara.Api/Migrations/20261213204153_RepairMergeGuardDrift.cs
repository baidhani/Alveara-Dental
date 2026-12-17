using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alveara.Api.Migrations
{
    /// <summary>
    /// U-125 (ALV-N028 preflight, owner decision 2026-12-13): repairs two patient-merge guards that later migrations left behind. No data is read or written.
    /// 1. TR_Notifications_Guard lost the merge stand-aside line when ALV-N027 S5 / ALV-N031 / ALV-N032 re-created it from fixed text, so a patient merge that moves a
    ///    notification's RelatedPatientId was refused (51199). Up puts back exactly the line AddPatientMerges (STORY-017) inserts into every immutable-record trigger,
    ///    between the same /*patient-merge*/ markers, after the trigger's AS; TR_Notifications_MergeScope still refuses every other column inside a merge.
    /// 2. Three merge-scope triggers miss columns added later (see ScopeColumns); first found: TR_Appointments_MergeScope does not list Appointments.ReplaceRequestSha256 (added by ALV-N036 S1), nor ReplacesAppointmentId (same story), so a merge-time change of those columns was not
    ///    refused (51234). Up adds each missing column to its trigger's column list, keeping every other rule (the retired-record guard included).
    /// Each step does nothing if it is already applied, and stops (51333) if the trigger is missing or has a shape it does not know. Down removes exactly what Up added.
    /// </summary>
    public partial class RepairMergeGuardDrift : Migration
    {
        internal const string StandAside = "/*patient-merge*/ IF CONVERT(int, SESSION_CONTEXT(N''alveara.patient_merge'')) = 1 AND ((EXISTS (SELECT 1 FROM inserted) AND EXISTS (SELECT 1 FROM deleted)) OR NOT (EXISTS (SELECT 1 FROM inserted) OR EXISTS (SELECT 1 FROM deleted))) RETURN; /*end patient-merge*/";
        /// <summary>The columns later stories added to merge-scoped tables without re-creating TR_&lt;table&gt;_MergeScope (ALV-N031 notifications ranges and appointment link,
        /// ALV-N032 late start and no-show fee appointment, ALV-N036 S1 replacement link and fingerprint).</summary>
        internal static readonly (string Table, string Column)[] ScopeColumns =
        [
            ("Appointments", "ReplacesAppointmentId"), ("Appointments", "ReplaceRequestSha256"),
            ("BillingEntries", "AppointmentId"),
            ("Notifications", "RelatedAppointmentId"), ("Notifications", "RelatedRangeFromDate"), ("Notifications", "RelatedRangeToDate"), ("Notifications", "RelatedAppointmentStartUtc"),
        ];

        private const string NotificationsUp = @"DECLARE @d nvarchar(max) = OBJECT_DEFINITION(OBJECT_ID(N'[TR_Notifications_Guard]')), @pos int;
IF @d IS NULL OR LEFT(@d, 14) <> N'CREATE TRIGGER ' THROW 51333, 'TR_Notifications_Guard is missing or has an unknown shape; it was not repaired.', 1;
IF @d NOT LIKE N'%/*patient-merge*/%'
BEGIN
    SET @pos = CHARINDEX(N' AS', @d, CHARINDEX(N' ON ', @d));
    IF @pos = 0 THROW 51333, 'TR_Notifications_Guard is missing or has an unknown shape; it was not repaired.', 1;
    SET @d = STUFF(STUFF(@d, @pos + 3, 0, NCHAR(10) + N'" + StandAside + @"'), 1, 6, N'ALTER');
    EXEC (@d);
END";

        private const string NotificationsDown = @"DECLARE @d nvarchar(max) = OBJECT_DEFINITION(OBJECT_ID(N'[TR_Notifications_Guard]'));
DECLARE @line nvarchar(max) = NCHAR(10) + N'" + StandAside + @"';
IF @d IS NOT NULL AND CHARINDEX(@line, @d) > 0
BEGIN
    SET @d = STUFF(REPLACE(@d, @line, N''), 1, 6, N'ALTER');
    EXEC (@d);
END";

        /// <summary>Puts "UPDATE([column]) OR " in front of the first listed column; nothing if the column is listed already or does not exist.</summary>
        private static string ScopeUp(string table, string column) => $@"DECLARE @d nvarchar(max) = OBJECT_DEFINITION(OBJECT_ID(N'[TR_{table}_MergeScope]')), @pos int;
IF @d IS NULL OR LEFT(@d, 14) <> N'CREATE TRIGGER ' THROW 51333, 'TR_{table}_MergeScope is missing or has an unknown shape; it was not repaired.', 1;
IF COL_LENGTH(N'{table}', N'{column}') IS NOT NULL AND CHARINDEX(N'UPDATE([{column}])', @d) = 0
BEGIN
    SET @pos = CHARINDEX(N'UPDATE([', @d);
    IF @pos = 0 THROW 51333, 'TR_{table}_MergeScope is missing or has an unknown shape; it was not repaired.', 1;
    SET @d = STUFF(STUFF(@d, @pos, 0, N'UPDATE([{column}]) OR '), 1, 6, N'ALTER');
    EXEC (@d);
END";

        private static string ScopeDown(string table, string column) => $@"DECLARE @d nvarchar(max) = OBJECT_DEFINITION(OBJECT_ID(N'[TR_{table}_MergeScope]'));
IF @d IS NOT NULL AND CHARINDEX(N'UPDATE([{column}]) OR ', @d) > 0
BEGIN
    SET @d = STUFF(REPLACE(@d, N'UPDATE([{column}]) OR ', N''), 1, 6, N'ALTER');
    EXEC (@d);
END";

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(NotificationsUp);
            foreach (var (table, column) in ScopeColumns) migrationBuilder.Sql(ScopeUp(table, column));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            foreach (var (table, column) in ScopeColumns.Reverse()) migrationBuilder.Sql(ScopeDown(table, column));
            migrationBuilder.Sql(NotificationsDown);
        }
    }
}
