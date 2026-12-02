using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alveara.Api.Migrations
{
    /// <summary>
    /// ALV-N027 slice 5 Part D2 (F-136; Addendum 04 revision 4, review R04). Up: a DATALENGTH preflight refuses (51312) before any change if an audit type
    /// value is longer than 100 characters; each column's own collation is read from sys.columns and validated against sys.fn_helpcollations() (51313 if it
    /// cannot be read, before any change); both columns become nvarchar(100) with exactly that collation and their nullability; then the reviewed index.
    /// Down: the index goes, and both columns become nvarchar(max) again with their current collation, unconditionally. No collation is named anywhere:
    /// installations are created without naming a collation, so each keeps its own. These statements replace the AlterColumn/CreateIndex EF would generate
    /// (EF's AlterColumn would apply the database default collation). The application must not be in use while it runs (schema-modification locks on
    /// AuditLogEntries; a size-of-data operation); the pre-upgrade backup is the recovery point.
    /// </summary>
    public partial class IndexRecallPlanAudit : Migration
    {
        public const string Preflight = @"IF EXISTS (SELECT 1 FROM [AuditLogEntries] WHERE DATALENGTH([EntityType]) > 200 OR DATALENGTH([EventType]) > 200)
    THROW 51312, 'Upgrade refused: an audit entry has an EntityType or EventType longer than 100 characters. Nothing was changed. Contact support before upgrading.', 1;";

        /// <summary>Reads both columns' collations from <paramref name="table"/> and refuses (51313) unless each is a collation SQL Server lists. Public so a test can run the same statement against a stand-in table.</summary>
        public static string CollationGuard(string table) => $@"DECLARE @entityCollation sysname = (SELECT [collation_name] FROM sys.columns WHERE [object_id] = OBJECT_ID(N'[{table}]') AND [name] = N'EntityType');
DECLARE @eventCollation sysname = (SELECT [collation_name] FROM sys.columns WHERE [object_id] = OBJECT_ID(N'[{table}]') AND [name] = N'EventType');
IF @entityCollation IS NULL OR @eventCollation IS NULL
   OR NOT EXISTS (SELECT 1 FROM sys.fn_helpcollations() WHERE [name] = @entityCollation)
   OR NOT EXISTS (SELECT 1 FROM sys.fn_helpcollations() WHERE [name] = @eventCollation)
    THROW 51313, 'Upgrade refused: the collation of the audit type columns could not be read, so it cannot be preserved. Nothing was changed. Contact support before upgrading.', 1;";

        private static string Resize(string length) => $@"DECLARE @entityCollation sysname = (SELECT [collation_name] FROM sys.columns WHERE [object_id] = OBJECT_ID(N'[AuditLogEntries]') AND [name] = N'EntityType');
DECLARE @eventCollation sysname = (SELECT [collation_name] FROM sys.columns WHERE [object_id] = OBJECT_ID(N'[AuditLogEntries]') AND [name] = N'EventType');
EXEC (N'ALTER TABLE [AuditLogEntries] ALTER COLUMN [EntityType] nvarchar({length}) COLLATE ' + @entityCollation + N' NULL;');
EXEC (N'ALTER TABLE [AuditLogEntries] ALTER COLUMN [EventType] nvarchar({length}) COLLATE ' + @eventCollation + N' NOT NULL;');";

        public const string CreateIndex = @"CREATE NONCLUSTERED INDEX [IX_AuditLogEntries_EntityType_Target_EventType_Time]
ON [AuditLogEntries] ([EntityType], [TargetUserAccountId], [EventType], [TimestampUtc] DESC)
INCLUDE ([PerformedByUserAccountId]);";

        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(Preflight);
            migrationBuilder.Sql(CollationGuard("AuditLogEntries"));
            migrationBuilder.Sql(Resize("100"));
            migrationBuilder.Sql(CreateIndex);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP INDEX [IX_AuditLogEntries_EntityType_Target_EventType_Time] ON [AuditLogEntries];");
            migrationBuilder.Sql(Resize("max"));
        }
    }
}
