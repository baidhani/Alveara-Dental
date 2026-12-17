using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Documents;
using Alveara.Api.Architecture.Notifications;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N020 (F-021; migration decision Option A), the database on its own: the notification kind <c>staff.inactivation_failed</c> is accepted only with its
/// permitted shape (a source key; no patient, message or document), an unknown kind is still refused, and the migration
/// <c>AddStaffInactivationFailedNotification</c> rolls back and forward on an empty table and refuses to roll back (51275) once such a notification exists,
/// leaving it in place. Rows are written straight to the tables, around any service.
/// </summary>
public class StaffInactivationNotificationSchemaTests : SafetyTestBase
{
    private const string BeforeThisMigration = "20261029043602_AddReportBaselines";

    private async Task AddAsync(params object[] rows)
    {
        await using var db = Fixture.CreateContext();
        db.AddRange(rows);
        await db.SaveChangesAsync();
    }

    private static async Task<Microsoft.Data.SqlClient.SqlException> Refusal(Func<Task> action)
    {
        var e = await Assert.ThrowsAnyAsync<Exception>(action);
        return Assert.IsType<Microsoft.Data.SqlClient.SqlException>(e is DbUpdateException { InnerException: not null } d ? d.InnerException : e);
    }

    private Notification Alert(Action<Notification>? change = null)
    {
        var n = new Notification
        {
            Id = Guid.NewGuid(), RecipientUserId = Other, Kind = NotificationKinds.StaffInactivationFailed, Priority = NotificationPriorities.Urgent,
            SourceKey = InAppStaffInactivationAlert.SourceKeyFor(Guid.NewGuid()), CreatedAtUtc = DateTimeOffset.UtcNow,   // the real key, so the database checks its format
        };
        change?.Invoke(n);
        return n;
    }

    private async Task<int> AlertCountAsync()
    {
        await using var db = Fixture.CreateContext();
        return await db.Notifications.CountAsync(n => n.Kind == NotificationKinds.StaffInactivationFailed);
    }

    private static void ShapeRefused(Microsoft.Data.SqlClient.SqlException e) =>
        Assert.True(e.Number == 547 && e.Message.Contains("CK_Notifications_Shape"), $"expected the shape constraint, got {e.Number}: {e.Message}");

    [Fact]
    public async Task The_new_kind_is_accepted_with_only_a_source_key()
    {
        await AddAsync(Alert());
        Assert.Equal(1, await AlertCountAsync());
    }

    [Fact]
    public async Task The_new_kind_is_refused_with_a_patient_link()
    {
        ShapeRefused(await Refusal(() => AddAsync(Alert(n => n.RelatedPatientId = Ann))));
        Assert.Equal(0, await AlertCountAsync());
    }

    [Fact]
    public async Task The_new_kind_is_refused_with_a_message_link()
    {
        var id = Guid.NewGuid();
        await AddAsync(new Message
        {
            Id = id, SenderUserId = S.Actor, Subject = "Room 3", Body = "Please set up room 3.", Priority = NotificationPriorities.Urgent, ThreadId = id,
            CreatedAtUtc = DateTimeOffset.UtcNow, IdempotencyKey = $"k-{Guid.NewGuid():N}", RequestHash = new string('a', 64),
        }, new MessageRecipient { MessageId = id, RecipientUserId = Other });
        ShapeRefused(await Refusal(() => AddAsync(Alert(n => n.MessageId = id))));
        Assert.Equal(0, await AlertCountAsync());
    }

    /// <summary>R02 (review R01 item 3): either document-link field filled in is refused by the database itself, with a real document of a real patient.</summary>
    [Theory]
    [InlineData("RelatedDocumentId")]
    [InlineData("RelatedOtherDocumentId")]
    public async Task The_new_kind_is_refused_with_a_document_link(string field)
    {
        var doc = new PatientDocument
        {
            Id = Guid.NewGuid(), PatientId = Ann, CategoryId = DocumentCategorySeeds.Radiograph, DocumentDate = new DateOnly(2026, 10, 1), Description = "Bitewing.", OriginalFileName = "bitewing.png",
            DetectedType = "png", ContentType = "image/png", SizeBytes = 2048, Sha256 = new string('a', 64), BlobId = Guid.NewGuid(), ImportedByUserId = S.Actor, ImportedAtUtc = DateTimeOffset.UtcNow,
            IdempotencyKey = $"doc-{Guid.NewGuid():N}", RequestHash = new string('a', 64),
        };
        await AddAsync(doc);
        ShapeRefused(await Refusal(() => AddAsync(Alert(n =>
        {
            if (field == "RelatedDocumentId") n.RelatedDocumentId = doc.Id; else n.RelatedOtherDocumentId = doc.Id;
        }))));
        Assert.Equal(0, await AlertCountAsync());
    }

    [Fact]
    public async Task The_new_kind_is_refused_without_a_source_key()
    {
        ShapeRefused(await Refusal(() => AddAsync(Alert(n => n.SourceKey = null))));
        Assert.Equal(0, await AlertCountAsync());
    }

    [Fact]
    public async Task An_unknown_kind_is_still_refused()
    {
        var e = await Refusal(() => AddAsync(Alert(n => n.Kind = "staff.something_else")));
        Assert.True(e.Number == 547 && e.Message.Contains("CK_Notifications_Kind"), $"expected the kind constraint, got {e.Number}: {e.Message}");
    }

    [Fact]
    public async Task The_migration_rolls_back_and_forward_on_an_empty_table_and_refuses_to_roll_back_over_an_alert()
    {
        await using (var db = Fixture.CreateContext()) await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(BeforeThisMigration);
        // ALV-N031: on the rolled-back schema the alert goes in by plain SQL with the columns that schema has (the entity now carries later columns)
        var old = Alert();
        var refusedBefore = await Refusal(async () =>
        {
            await using var db = Fixture.CreateContext();
            await db.Database.ExecuteSqlRawAsync("INSERT INTO [Notifications] ([Id], [RecipientUserId], [Kind], [Priority], [SourceKey], [CreatedAtUtc]) VALUES ({0}, {1}, {2}, {3}, {4}, {5})",
                old.Id, old.RecipientUserId, old.Kind, old.Priority, old.SourceKey!, old.CreatedAtUtc);
        });                                                                                                 // the three-kind rules are back
        Assert.True(refusedBefore.Number == 547 && refusedBefore.Message.Contains("CK_Notifications_Kind"), $"{refusedBefore.Number}: {refusedBefore.Message}");

        await using (var db = Fixture.CreateContext()) await db.Database.MigrateAsync();                   // the upgrade
        await AddAsync(Alert());
        Assert.Equal(1, await AlertCountAsync());

        var e = await Refusal(async () => { await using var db = Fixture.CreateContext(); await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(BeforeThisMigration); });
        Assert.Equal(51275, e.Number);
        Assert.Equal(1, await AlertCountAsync());                                                          // immutable history is never deleted to make a rollback succeed
        // ALV-N021 A2: each migration rolls back in its own transaction, so the migrations AFTER this one were undone before this one refused (this test asserted "nothing pending"
        // and has failed since ALV-N020-C01 added a later migration). What must hold: this migration is still applied, and only the later ones are pending.
        await using (var db = Fixture.CreateContext())
        {
            var all = db.Database.GetMigrations().ToList();
            var pending = (await db.Database.GetPendingMigrationsAsync()).ToList();
            Assert.DoesNotContain(all.Single(m => m.EndsWith("_AddStaffInactivationFailedNotification")), pending);
            Assert.Equal(all.SkipWhile(m => !m.EndsWith("_AddStaffInactivationFailedNotification")).Skip(1), pending);
        }
    }
}
