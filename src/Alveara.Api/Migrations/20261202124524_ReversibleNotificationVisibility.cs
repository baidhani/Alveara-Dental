using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alveara.Api.Migrations
{
    /// <summary>
    /// ALV-N027 slice 5 Part B (Addendum 03 revision 2, review R02): a hidden notification can be shown again. Only the body of TR_Notifications_Guard changes:
    /// its first rule (nothing but the read and deleted times may change) is copied unchanged; its second rule now lets DeletedAtUtc go null -> value (hide) and
    /// value -> null (show again), and still refuses re-dating a set DeletedAtUtc and any change to a set ReadAtUtc. No table, column, constraint or index
    /// changes; TR_Notifications_NoDelete and CK_Notifications_Times stay as they are. Down re-creates the original trigger text of 20261023035521 exactly and
    /// unconditionally: it reads no row and no audit history (every current row is valid under the original rule, which constrains only later updates).
    /// </summary>
    public partial class ReversibleNotificationVisibility : Migration
    {
        /// <summary>The trigger as this migration creates it.</summary>
        public const string ReversibleGuard = @"CREATE TRIGGER [TR_Notifications_Guard] ON [Notifications] AFTER UPDATE AS
BEGIN
    IF EXISTS (SELECT 1 FROM inserted i JOIN deleted d ON d.[Id] = i.[Id]
               WHERE i.[RecipientUserId] <> d.[RecipientUserId] OR i.[Kind] <> d.[Kind] OR i.[Priority] <> d.[Priority] OR i.[CreatedAtUtc] <> d.[CreatedAtUtc]
                  OR ISNULL(i.[MessageId], '00000000-0000-0000-0000-000000000000') <> ISNULL(d.[MessageId], '00000000-0000-0000-0000-000000000000')
                  OR ISNULL(i.[RelatedPatientId], '00000000-0000-0000-0000-000000000000') <> ISNULL(d.[RelatedPatientId], '00000000-0000-0000-0000-000000000000')
                  OR ISNULL(i.[RelatedDocumentId], '00000000-0000-0000-0000-000000000000') <> ISNULL(d.[RelatedDocumentId], '00000000-0000-0000-0000-000000000000')
                  OR ISNULL(i.[RelatedOtherDocumentId], '00000000-0000-0000-0000-000000000000') <> ISNULL(d.[RelatedOtherDocumentId], '00000000-0000-0000-0000-000000000000')
                  OR ISNULL(i.[SourceKey], N'') <> ISNULL(d.[SourceKey], N''))
        THROW 51199, 'A notification only ever gets a read time and a deleted time.', 1;
    IF EXISTS (SELECT 1 FROM inserted i JOIN deleted d ON d.[Id] = i.[Id]
               WHERE (d.[ReadAtUtc] IS NOT NULL AND (i.[ReadAtUtc] IS NULL OR i.[ReadAtUtc] <> d.[ReadAtUtc]))
                  OR (d.[DeletedAtUtc] IS NOT NULL AND i.[DeletedAtUtc] IS NOT NULL AND i.[DeletedAtUtc] <> d.[DeletedAtUtc]))
        THROW 51199, 'A read time is set once; a notification is hidden or shown again, never re-dated.', 1;
END";

        /// <summary>The original trigger of 20261023035521_AddNotificationCenter, character for character.</summary>
        public const string OriginalGuard = @"CREATE TRIGGER [TR_Notifications_Guard] ON [Notifications] AFTER UPDATE AS
BEGIN
    IF EXISTS (SELECT 1 FROM inserted i JOIN deleted d ON d.[Id] = i.[Id]
               WHERE i.[RecipientUserId] <> d.[RecipientUserId] OR i.[Kind] <> d.[Kind] OR i.[Priority] <> d.[Priority] OR i.[CreatedAtUtc] <> d.[CreatedAtUtc]
                  OR ISNULL(i.[MessageId], '00000000-0000-0000-0000-000000000000') <> ISNULL(d.[MessageId], '00000000-0000-0000-0000-000000000000')
                  OR ISNULL(i.[RelatedPatientId], '00000000-0000-0000-0000-000000000000') <> ISNULL(d.[RelatedPatientId], '00000000-0000-0000-0000-000000000000')
                  OR ISNULL(i.[RelatedDocumentId], '00000000-0000-0000-0000-000000000000') <> ISNULL(d.[RelatedDocumentId], '00000000-0000-0000-0000-000000000000')
                  OR ISNULL(i.[RelatedOtherDocumentId], '00000000-0000-0000-0000-000000000000') <> ISNULL(d.[RelatedOtherDocumentId], '00000000-0000-0000-0000-000000000000')
                  OR ISNULL(i.[SourceKey], N'') <> ISNULL(d.[SourceKey], N''))
        THROW 51199, 'A notification only ever gets a read time and a deleted time.', 1;
    IF EXISTS (SELECT 1 FROM inserted i JOIN deleted d ON d.[Id] = i.[Id]
               WHERE (d.[ReadAtUtc] IS NOT NULL AND (i.[ReadAtUtc] IS NULL OR i.[ReadAtUtc] <> d.[ReadAtUtc]))
                  OR (d.[DeletedAtUtc] IS NOT NULL AND (i.[DeletedAtUtc] IS NULL OR i.[DeletedAtUtc] <> d.[DeletedAtUtc])))
        THROW 51199, 'A read time and a deleted time are set once and never change.', 1;
END";

        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP TRIGGER [TR_Notifications_Guard];");
            migrationBuilder.Sql(ReversibleGuard);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP TRIGGER [TR_Notifications_Guard];");
            migrationBuilder.Sql(OriginalGuard);
        }
    }
}
