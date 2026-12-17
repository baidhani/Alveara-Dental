using System.IO.Compression;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Xunit;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Architecture.Patients.Portability.Package;
using Alveara.Api.Architecture.Storage;
using Alveara.Api.Data;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N028 preflight G5 (owner order after OD-10): the package's messages domain against the approved messaging policy (decision D12: message content only to participants and through the audited
/// one-message break-glass review; "no bulk access ... no content export"). Synthetic messages about the patient, with marker text in the subject and body, are exported in a one-patient and an
/// all-patients package: no file in either package holds the subject, the body, the content hash or the replay key, the manifest names the left-out columns with the reason, and the metadata
/// (sender, recipients, priority, thread, patient link, times, notifications and their read state) is still there.
/// </summary>
public class MessageContentExportTests : TreatmentPlanTestBase
{
    private const string SubjectMarker = "SYNTH-SUBJECT-7f3a";
    private const string BodyMarker = "SYNTH-BODY-c21e lab result attached";
    private const string KeyMarker = "SYNTH-REPLAYKEY-91bd";
    private string _temp = null!;

    public override async Task InitializeAsync()
    {
        await base.InitializeAsync();
        _temp = Path.Combine(Path.GetTempPath(), $"alveara-msgexport-test-{Guid.NewGuid():N}");
        Directory.CreateDirectory(_temp);
    }

    public override async Task DisposeAsync()
    {
        await base.DisposeAsync();
        if (Directory.Exists(_temp)) Directory.Delete(_temp, recursive: true);
    }

    private async Task<Guid> AccountAsync(Role role)
    {
        var id = Guid.NewGuid();
        await using var db = Fixture.CreateContext();
        db.UserAccounts.Add(new UserAccount { Id = id, Username = $"u-{Guid.NewGuid():N}", Role = role, CreatedAtUtc = DateTimeOffset.UtcNow });
        await db.SaveChangesAsync();
        return id;
    }

    private record Seeded(Guid MessageId, Guid ReplyId, Guid Sender, Guid Recipient, string Hash);

    /// <summary>A message about the patient and a reply in its thread, each with a recipient and a notification (the first one read).</summary>
    private async Task<Seeded> SeedAsync()
    {
        var sender = await AccountAsync(Role.Dentist); var recipient = await AccountAsync(Role.FrontDesk);
        var hash = Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(BodyMarker)));
        var first = Guid.NewGuid(); var reply = Guid.NewGuid(); var now = DateTimeOffset.UtcNow;
        await using var db = Fixture.CreateContext();
        db.Messages.Add(new Message { Id = first, SenderUserId = sender, Subject = SubjectMarker, Body = BodyMarker, Priority = NotificationPriorities.Important, RelatedPatientId = Ann, ThreadId = first, CreatedAtUtc = now, IdempotencyKey = KeyMarker, RequestHash = hash });
        db.Messages.Add(new Message { Id = reply, SenderUserId = recipient, Subject = null, Body = BodyMarker + " reply", Priority = NotificationPriorities.Normal, RelatedPatientId = Ann, InReplyToMessageId = first, ThreadId = first, CreatedAtUtc = now.AddMinutes(1), IdempotencyKey = KeyMarker + "-r", RequestHash = hash });
        await db.SaveChangesAsync();
        db.MessageRecipients.Add(new MessageRecipient { MessageId = first, RecipientUserId = recipient });
        db.MessageRecipients.Add(new MessageRecipient { MessageId = reply, RecipientUserId = sender });
        db.Notifications.Add(new Notification { Id = Guid.NewGuid(), RecipientUserId = recipient, Kind = NotificationKinds.MessageReceived, Priority = NotificationPriorities.Important, MessageId = first, RelatedPatientId = Ann, CreatedAtUtc = now, ReadAtUtc = now.AddMinutes(2) });
        db.Notifications.Add(new Notification { Id = Guid.NewGuid(), RecipientUserId = sender, Kind = NotificationKinds.MessageReceived, Priority = NotificationPriorities.Normal, MessageId = reply, RelatedPatientId = Ann, CreatedAtUtc = now.AddMinutes(1) });
        await db.SaveChangesAsync();
        return new(first, reply, sender, recipient, hash);
    }

    private async Task<Dictionary<string, byte[]>> ExportAsync(bool allPatients)
    {
        var admin = await AccountAsync(Role.Admin);
        var services = new ServiceCollection().AddScoped(_ => Fixture.CreateContext()).AddSingleton(PolicyTestSupport.Defaults()).BuildServiceProvider();
        await using var db = Fixture.CreateContext();
        var options = Options.Create(new DataExportOptions { TempDirectory = _temp });
        var documents = new PackageDocumentWriter(db, new LocalDiskBlobStorage(Path.Combine(_temp, "blobs")), options, NullLogger<PackageDocumentWriter>.Instance);
        var builder = new PatientDataPackageBuilder(db, Clock, options, new ReadableRecordLoader(db, Clock), documents, NullLogger<PatientDataPackageBuilder>.Instance);
        var service = new PatientDataPackageService(db, builder, new ExportAuthorization(services.GetRequiredService<IServiceScopeFactory>()), Clock,
            new ExportFailureRecorder(services.GetRequiredService<IServiceScopeFactory>(), Clock, NullLogger<ExportFailureRecorder>.Instance));
        var choices = new PackageChoices(IncludeDocumentFiles: false);
        await using var file = allPatients ? await service.ExportAllAsync(admin, default, choices) : await service.ExportPatientAsync(Ann, admin, default, choices);
        Assert.Equal("Complete", file.Result);
        file.Content.Position = 0;
        using var archive = new ZipArchive(file.Content, ZipArchiveMode.Read, leaveOpen: true);
        return archive.Entries.Where(e => e.Length > 0 || !e.FullName.EndsWith('/')).ToDictionary(e => e.FullName, e => { using var s = e.Open(); using var m = new MemoryStream(); s.CopyTo(m); return m.ToArray(); });
    }

    /// <summary>Every row of <paramref name="table"/> in any file of the package (the domain file holds an object per table name).</summary>
    private static List<JsonElement> Rows(Dictionary<string, byte[]> entries, string table)
    {
        var rows = new List<JsonElement>();
        void Walk(JsonElement e)
        {
            if (e.ValueKind == JsonValueKind.Object)
                foreach (var p in e.EnumerateObject())
                {
                    if (p.Name == table && p.Value.ValueKind == JsonValueKind.Array) rows.AddRange(p.Value.EnumerateArray().Select(r => r.Clone()));
                    else Walk(p.Value);
                }
            else if (e.ValueKind == JsonValueKind.Array) foreach (var x in e.EnumerateArray()) Walk(x);
        }
        foreach (var (name, bytes) in entries.Where(e => e.Key.EndsWith(".json")))
            Walk(JsonDocument.Parse(bytes).RootElement);
        return rows;
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Message_subjects_bodies_and_their_hash_and_key_are_in_no_file_and_the_manifest_says_so(bool allPatients)
    {
        var seeded = await SeedAsync();
        var entries = await ExportAsync(allPatients);

        foreach (var (name, bytes) in entries)
        {
            var text = Encoding.UTF8.GetString(bytes);
            foreach (var marker in new[] { SubjectMarker, "SYNTH-BODY-c21e", KeyMarker, seeded.Hash })
                Assert.False(text.Contains(marker, StringComparison.OrdinalIgnoreCase), $"{name} holds restricted message content ({marker[..10]}...)");
        }

        var messages = Rows(entries, "Messages");
        Assert.Equal(2, messages.Count(m => m.GetProperty("RelatedPatientId").GetGuid() == Ann));
        Assert.All(messages, m => Assert.DoesNotContain(m.EnumerateObject(), p => p.Name is "Subject" or "Body" or "RequestHash" or "IdempotencyKey"));

        using var manifest = JsonDocument.Parse(entries["manifest.json"]);
        var excluded = manifest.RootElement.GetProperty("excludedColumns").EnumerateArray().Single();
        Assert.Equal(("message_content", "Messages"), (excluded.GetProperty("key").GetString(), excluded.GetProperty("table").GetString()));
        Assert.Equal(new[] { "Subject", "Body", "RequestHash", "IdempotencyKey" }, excluded.GetProperty("columns").EnumerateArray().Select(c => c.GetString()));
        Assert.Contains("break-glass", excluded.GetProperty("reason").GetString());
    }

    [Fact]
    public async Task Message_and_notification_metadata_is_kept()
    {
        var seeded = await SeedAsync();
        var entries = await ExportAsync(allPatients: false);

        var first = Rows(entries, "Messages").Single(m => m.GetProperty("Id").GetGuid() == seeded.MessageId);
        Assert.Equal((seeded.Sender, "Important", seeded.MessageId, Ann), (first.GetProperty("SenderUserId").GetGuid(), first.GetProperty("Priority").GetString(), first.GetProperty("ThreadId").GetGuid(), first.GetProperty("RelatedPatientId").GetGuid()));
        Assert.True(first.TryGetProperty("CreatedAtUtc", out _));
        var reply = Rows(entries, "Messages").Single(m => m.GetProperty("Id").GetGuid() == seeded.ReplyId);
        Assert.Equal((seeded.MessageId, seeded.MessageId), (reply.GetProperty("InReplyToMessageId").GetGuid(), reply.GetProperty("ThreadId").GetGuid()));

        var recipients = Rows(entries, "MessageRecipients");
        Assert.Contains(recipients, r => r.GetProperty("MessageId").GetGuid() == seeded.MessageId && r.GetProperty("RecipientUserId").GetGuid() == seeded.Recipient);
        var notifications = Rows(entries, "Notifications").Where(n => n.GetProperty("RelatedPatientId").GetGuid() == Ann).ToList();
        Assert.Equal(2, notifications.Count);
        Assert.Single(notifications, n => n.GetProperty("ReadAtUtc").ValueKind == JsonValueKind.String);   // read state kept
    }

    [Fact]
    public void The_left_out_columns_are_real_columns_of_an_included_table()
    {
        using var db = Fixture.CreateContext();
        foreach (var group in ExportDomainCatalog.ExcludedColumns)
        {
            Assert.Contains(group.Table, ExportDomainCatalog.IncludedTables);
            var entity = db.Model.GetEntityTypes().Single(t => t.GetTableName() == group.Table);
            var columns = entity.GetProperties().Select(p => p.GetColumnName()).ToHashSet();
            Assert.All(group.Columns, c => Assert.Contains(c, columns));
        }
    }
}
