using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alveara.Api.Migrations
{
    /// <summary>
    /// ALV-N027 slice 6 Part B (N27-S6-01, F-023/F-024; Addendum 05 revision 4, review R04). Provider specialties become catalogue-v1 codes.
    /// Up (one transaction): adds SpecialtyCode and SpecialtyCustomText; fills them from Specialty with this migration's OWN frozen copy of the
    /// catalogue-v1 rules (it never calls the runtime helper); makes the code NOT NULL and adds both CHECK constraints, which validate every row
    /// (a row that does not fit - for example a legacy blank value - fails with 547 and the whole migration rolls back); drops Specialty; and,
    /// when provider rows existed, writes one value-free audit row with the counts. Down: guard 51314 refuses before any change if a custom text is
    /// longer than 80 characters (never truncates); otherwise Specialty is rebuilt from the v1 label or the custom text (meaning, not bytes).
    /// W is built from numeric code points (WhitespaceSql); no invisible character appears in this file.
    /// </summary>
    public partial class CodeProviderSpecialties : Migration
    {
        /// <summary>W (Addendum 05 section 2), the frozen ordered 25 code points, as a visible one-line SQL construction.</summary>
        public const string WhitespaceSql = "CONCAT(NCHAR(9), NCHAR(10), NCHAR(11), NCHAR(12), NCHAR(13), NCHAR(32), NCHAR(133), NCHAR(160), NCHAR(5760), NCHAR(8192), NCHAR(8193), NCHAR(8194), NCHAR(8195), NCHAR(8196), NCHAR(8197), NCHAR(8198), NCHAR(8199), NCHAR(8200), NCHAR(8201), NCHAR(8202), NCHAR(8232), NCHAR(8233), NCHAR(8239), NCHAR(8287), NCHAR(12288))";

        /// <summary>The exact match expression of Addendum 05 section 2 (k = work row, c = catalogue term).</summary>
        public const string MatchExpression = @"k.MatchKey COLLATE Latin1_General_BIN2 NOT LIKE N'%[^ -~]%'
     AND UPPER(k.MatchKey COLLATE Latin1_General_BIN2) = UPPER(c.Term COLLATE Latin1_General_BIN2)";

        public const string CodeCheck = "[SpecialtyCode] COLLATE Latin1_General_BIN2 IN (N'GEN', N'HYG', N'ANES', N'DPH', N'ENDO', N'OMFP', N'OMFR', N'OMFS', N'OMED', N'OFP', N'ORTH', N'PED', N'PERIO', N'PROS', N'CUSTOM') AND DATALENGTH([SpecialtyCode]) = DATALENGTH(RTRIM([SpecialtyCode]))";

        public const string CustomCheck = "([SpecialtyCode] = N'CUSTOM' AND [SpecialtyCustomText] IS NOT NULL AND DATALENGTH([SpecialtyCustomText]) >= 2 AND DATALENGTH([SpecialtyCustomText]) = DATALENGTH(TRIM("
            + WhitespaceSql + " FROM [SpecialtyCustomText] COLLATE Latin1_General_BIN2))) OR ([SpecialtyCode] <> N'CUSTOM' AND [SpecialtyCustomText] IS NULL)";

        /// <summary>Catalogue-v1 labels and frozen aliases (not CUSTOM, which is not a match target).</summary>
        private const string Terms = @"(N'General Dentistry', N'GEN'), (N'General dentist', N'GEN'), (N'General', N'GEN'),
    (N'Dental Hygiene', N'HYG'), (N'Hygiene', N'HYG'), (N'Hygienist', N'HYG'),
    (N'Dental Anesthesiology', N'ANES'), (N'Dental Public Health', N'DPH'),
    (N'Endodontics', N'ENDO'), (N'Endodontist', N'ENDO'),
    (N'Oral and Maxillofacial Pathology', N'OMFP'), (N'Oral and Maxillofacial Radiology', N'OMFR'),
    (N'Oral and Maxillofacial Surgery', N'OMFS'), (N'Oral surgery', N'OMFS'), (N'Oral surgeon', N'OMFS'),
    (N'Oral Medicine', N'OMED'), (N'Orofacial Pain', N'OFP'),
    (N'Orthodontics and Dentofacial Orthopedics', N'ORTH'), (N'Orthodontics', N'ORTH'),
    (N'Pediatric Dentistry', N'PED'), (N'Pediatric', N'PED'), (N'Paediatric dentistry', N'PED'), (N'Pedodontics', N'PED'),
    (N'Periodontics', N'PERIO'), (N'Periodontist', N'PERIO'),
    (N'Prosthodontics', N'PROS'), (N'Prosthodontist', N'PROS')";

        /// <summary>The frozen SQL mapping: legacy text in [Specialty] to SpecialtyCode and SpecialtyCustomText. Public so the parity test can read it back.</summary>
        public const string Populate = @"DECLARE @terms TABLE ([Term] nvarchar(80) NOT NULL, [Code] nvarchar(16) NOT NULL);
INSERT INTO @terms ([Term], [Code]) VALUES " + Terms + @";
DECLARE @work TABLE ([Id] uniqueidentifier NOT NULL PRIMARY KEY, [Trimmed] nvarchar(80) NOT NULL, [MatchKey] nvarchar(80) NOT NULL);
INSERT INTO @work ([Id], [Trimmed], [MatchKey])
SELECT [Id], TRIM(" + WhitespaceSql + @" FROM [Specialty] COLLATE Latin1_General_BIN2), TRIM(" + WhitespaceSql + @" FROM [Specialty] COLLATE Latin1_General_BIN2)
FROM [ProviderProfiles];
DECLARE @w nvarchar(25) = " + WhitespaceSql + @";
DECLARE @i int = 1;
WHILE @i <= 25
BEGIN
    UPDATE @work SET [MatchKey] = REPLACE([MatchKey] COLLATE Latin1_General_BIN2, SUBSTRING(@w, @i, 1), NCHAR(32));
    SET @i += 1;
END;
WHILE EXISTS (SELECT 1 FROM @work WHERE CHARINDEX(N'  ', [MatchKey] COLLATE Latin1_General_BIN2) > 0)
    UPDATE @work SET [MatchKey] = REPLACE([MatchKey] COLLATE Latin1_General_BIN2, N'  ', N' ');
UPDATE p SET [SpecialtyCode] = ISNULL(m.[Code], N'CUSTOM'),
             [SpecialtyCustomText] = CASE WHEN m.[Code] IS NULL THEN k.[Trimmed] END
FROM [ProviderProfiles] p
JOIN @work k ON k.[Id] = p.[Id]
OUTER APPLY (SELECT TOP (1) c.[Code] FROM @terms c WHERE " + MatchExpression + @") m;";

        /// <summary>The count report (Addendum 05 section 7): one audit row, numbers only, written only when provider rows exist.</summary>
        public const string CountReport = @"IF EXISTS (SELECT 1 FROM [ProviderProfiles])
BEGIN
    DECLARE @review int = (SELECT COUNT(*) FROM [ProviderProfiles] p JOIN [StaffProfiles] s ON s.[Id] = p.[StaffProfileId]
                           LEFT JOIN [UserAccounts] u ON u.[Id] = s.[UserAccountId]
                           WHERE u.[Id] IS NULL OR u.[Role] NOT IN (0, 1));
    DECLARE @details nvarchar(max) = (SELECT CONCAT(N'Upgrade (ALV-N027 slice 6): provider specialties coded with catalogue version 1. ',
        N'GEN=', SUM(CASE WHEN [SpecialtyCode] = N'GEN' THEN 1 ELSE 0 END),
        N', HYG=', SUM(CASE WHEN [SpecialtyCode] = N'HYG' THEN 1 ELSE 0 END),
        N', ANES=', SUM(CASE WHEN [SpecialtyCode] = N'ANES' THEN 1 ELSE 0 END),
        N', DPH=', SUM(CASE WHEN [SpecialtyCode] = N'DPH' THEN 1 ELSE 0 END),
        N', ENDO=', SUM(CASE WHEN [SpecialtyCode] = N'ENDO' THEN 1 ELSE 0 END),
        N', OMFP=', SUM(CASE WHEN [SpecialtyCode] = N'OMFP' THEN 1 ELSE 0 END),
        N', OMFR=', SUM(CASE WHEN [SpecialtyCode] = N'OMFR' THEN 1 ELSE 0 END),
        N', OMFS=', SUM(CASE WHEN [SpecialtyCode] = N'OMFS' THEN 1 ELSE 0 END),
        N', OMED=', SUM(CASE WHEN [SpecialtyCode] = N'OMED' THEN 1 ELSE 0 END),
        N', OFP=', SUM(CASE WHEN [SpecialtyCode] = N'OFP' THEN 1 ELSE 0 END),
        N', ORTH=', SUM(CASE WHEN [SpecialtyCode] = N'ORTH' THEN 1 ELSE 0 END),
        N', PED=', SUM(CASE WHEN [SpecialtyCode] = N'PED' THEN 1 ELSE 0 END),
        N', PERIO=', SUM(CASE WHEN [SpecialtyCode] = N'PERIO' THEN 1 ELSE 0 END),
        N', PROS=', SUM(CASE WHEN [SpecialtyCode] = N'PROS' THEN 1 ELSE 0 END),
        N', CUSTOM=', SUM(CASE WHEN [SpecialtyCode] = N'CUSTOM' THEN 1 ELSE 0 END),
        N'. Providers needing review: ', @review, N'. Actor: system (upgrade).') FROM [ProviderProfiles]);
    INSERT INTO [AuditLogEntries] ([Id], [EventType], [TargetUserAccountId], [PerformedByUserAccountId], [Details], [TimestampUtc], [EntityType], [Reason], [CorrelationId])
    VALUES (NEWID(), N'ProviderSpecialtiesCoded', '00000000-0000-0000-0000-000000000000', NULL, @details, SYSDATETIMEOFFSET(), N'ProviderProfile', NULL, NULL);
END;";

        public const string DownGuard = @"IF EXISTS (SELECT 1 FROM [ProviderProfiles] WHERE [SpecialtyCode] = N'CUSTOM' AND DATALENGTH([SpecialtyCustomText]) > 160)   -- more than 80 UTF-16 code units (the old column's limit)
    THROW 51314, 'A custom provider specialty is longer than 80 characters; shorten it before rolling back.', 1;";

        private const string Rebuild = @"UPDATE [ProviderProfiles] SET [Specialty] = CASE [SpecialtyCode]
    WHEN N'GEN' THEN N'General Dentistry' WHEN N'HYG' THEN N'Dental Hygiene' WHEN N'ANES' THEN N'Dental Anesthesiology'
    WHEN N'DPH' THEN N'Dental Public Health' WHEN N'ENDO' THEN N'Endodontics' WHEN N'OMFP' THEN N'Oral and Maxillofacial Pathology'
    WHEN N'OMFR' THEN N'Oral and Maxillofacial Radiology' WHEN N'OMFS' THEN N'Oral and Maxillofacial Surgery' WHEN N'OMED' THEN N'Oral Medicine'
    WHEN N'OFP' THEN N'Orofacial Pain' WHEN N'ORTH' THEN N'Orthodontics and Dentofacial Orthopedics' WHEN N'PED' THEN N'Pediatric Dentistry'
    WHEN N'PERIO' THEN N'Periodontics' WHEN N'PROS' THEN N'Prosthodontics' WHEN N'CUSTOM' THEN [SpecialtyCustomText] END;";

        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("ALTER TABLE [ProviderProfiles] ADD [SpecialtyCode] nvarchar(16) NULL, [SpecialtyCustomText] nvarchar(100) NULL;");
            migrationBuilder.Sql(Populate);
            migrationBuilder.Sql("ALTER TABLE [ProviderProfiles] ALTER COLUMN [SpecialtyCode] nvarchar(16) NOT NULL;");
            migrationBuilder.Sql("ALTER TABLE [ProviderProfiles] WITH CHECK ADD CONSTRAINT [CK_ProviderProfiles_SpecialtyCode] CHECK (" + CodeCheck + ");");
            migrationBuilder.Sql("ALTER TABLE [ProviderProfiles] WITH CHECK ADD CONSTRAINT [CK_ProviderProfiles_SpecialtyCustom] CHECK (" + CustomCheck + ");");
            migrationBuilder.Sql("ALTER TABLE [ProviderProfiles] DROP COLUMN [Specialty];");
            migrationBuilder.Sql(CountReport);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(DownGuard);
            migrationBuilder.Sql("ALTER TABLE [ProviderProfiles] ADD [Specialty] nvarchar(80) NULL;");
            migrationBuilder.Sql(Rebuild);
            migrationBuilder.Sql("ALTER TABLE [ProviderProfiles] ALTER COLUMN [Specialty] nvarchar(80) NOT NULL;");
            migrationBuilder.Sql("ALTER TABLE [ProviderProfiles] DROP CONSTRAINT [CK_ProviderProfiles_SpecialtyCode], [CK_ProviderProfiles_SpecialtyCustom];");
            migrationBuilder.Sql("ALTER TABLE [ProviderProfiles] DROP COLUMN [SpecialtyCode], [SpecialtyCustomText];");
        }
    }
}
