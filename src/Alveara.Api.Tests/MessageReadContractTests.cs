using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Xunit;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Notifications;
using Session = Alveara.Api.Tests.SchedulingApiHarness.Session;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 5 Part A, Addendum 02 (review R01): the two additive read fields. <c>MessageView.SenderUserId</c> is returned only on participant reads;
/// <c>MessageListItem.Recipients</c> names who a SENT message went to and when each read it (ordered by name, then id; at most 25) and is always empty in the
/// inbox; <c>RecipientCount</c> and <c>ReadCount</c> keep their meaning. "Read" is the recipient's MessageReceived notice read time, so Mark all read counts.
/// Also Q-5bw (the subject is optional) and Q-5by (one notice per recipient). Real API, real SQL Server, a signed-in session per role.
/// </summary>
public class MessageReadContractTests : IAsyncLifetime
{
    private readonly TestDatabaseFixture _fixture = new();
    private SchedulingTestSupport _s = null!;
    private SchedulingApiHarness _api = null!;

    public Task InitializeAsync() => _fixture.InitializeOwnerAsync(async () =>
    {
        _s = new SchedulingTestSupport(_fixture);
        _api = new SchedulingApiHarness(_fixture);
        await _s.ArrangeAsync();
    });
    public Task DisposeAsync() { _api.Dispose(); return _fixture.DisposeAsync(); }

    private static string Key() => $"k-{Guid.NewGuid():N}";

    private static async Task<Guid> SendAsync(Session by, IEnumerable<Guid> to, string? subject = "Room 3")
    {
        var r = await by.SendAsync(HttpMethod.Post, "/api/messages", new { recipientUserIds = to.ToArray(), subject, body = "Please set up room 3.", priority = "Normal" }, Key());
        Assert.Equal(HttpStatusCode.Created, r.Status);
        return r.Body.GetProperty("message").GetProperty("id").GetGuid();
    }

    /// <summary>Enabled accounts made directly (they only need to be able to receive), each with a staff display name when one is given.</summary>
    private async Task<List<Guid>> AccountsAsync(params string?[] displayNames) => await AccountsWithUsernamesAsync(displayNames.Select(n => (n, (string?)null)).ToArray());

    /// <summary>As <see cref="AccountsAsync"/>, with a chosen username where one is given (display names are unique, so a name tie is a display name and another account's username).</summary>
    private async Task<List<Guid>> AccountsWithUsernamesAsync(params (string? DisplayName, string? Username)[] people)
    {
        var ids = new List<Guid>();
        await using var db = _fixture.CreateContext();
        foreach (var (name, username) in people)
        {
            var id = Guid.NewGuid();
            db.UserAccounts.Add(new UserAccount { Id = id, Username = username ?? $"r-{Guid.NewGuid():N}", Role = Role.Dentist, CreatedAtUtc = DateTimeOffset.UtcNow });
            if (name is not null) db.StaffProfiles.Add(new StaffProfile { Id = Guid.NewGuid(), UserAccountId = id, DisplayName = name, CreatedAtUtc = DateTimeOffset.UtcNow });
            ids.Add(id);
        }
        await db.SaveChangesAsync();
        return ids;
    }

    private static JsonElement Row(JsonElement page, Guid id) => page.GetProperty("items").EnumerateArray().Single(i => i.GetProperty("id").GetGuid() == id);
    private static string[] Names(JsonElement row) => row.GetProperty("recipients").EnumerateArray().Select(r => r.GetProperty("name").GetString()!).ToArray();

    [Fact]
    public async Task SenderUserId_is_the_sender_on_every_participant_read_and_a_non_participant_still_gets_not_found()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");
        var outsider = await _api.SessionAsync("Hygienist");
        var send = await dentist.SendAsync(HttpMethod.Post, "/api/messages", new { recipientUserIds = new[] { desk.UserId }, subject = "S", body = "B", priority = "Normal" }, "same-key");
        Assert.Equal(dentist.UserId, send.Body.GetProperty("message").GetProperty("senderUserId").GetGuid());                     // the send result
        var replay = await dentist.SendAsync(HttpMethod.Post, "/api/messages", new { recipientUserIds = new[] { desk.UserId }, subject = "S", body = "B", priority = "Normal" }, "same-key");
        Assert.Equal(dentist.UserId, replay.Body.GetProperty("message").GetProperty("senderUserId").GetGuid());                   // the replay
        var id = send.Body.GetProperty("message").GetProperty("id").GetGuid();
        var thread = send.Body.GetProperty("message").GetProperty("threadId").GetGuid();

        foreach (var who in new[] { dentist, desk })
        {
            Assert.Equal(dentist.UserId, (await who.SendAsync(HttpMethod.Get, $"/api/messages/{id}")).Body.GetProperty("senderUserId").GetGuid());
            Assert.Equal(dentist.UserId, (await who.SendAsync(HttpMethod.Get, $"/api/messages/threads/{thread}")).Body[0].GetProperty("senderUserId").GetGuid());
        }
        Assert.Equal(HttpStatusCode.NotFound, (await outsider.SendAsync(HttpMethod.Get, $"/api/messages/{id}")).Status);           // unchanged
        Assert.Equal(HttpStatusCode.NotFound, (await outsider.SendAsync(HttpMethod.Get, $"/api/messages/threads/{thread}")).Status);
    }

    [Fact]
    public async Task The_sent_list_names_each_recipient_in_order_with_their_read_time_and_the_counts_keep_their_meaning()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");                                                    // a session (no profile: named by username)
        var tie = $"tie-{Guid.NewGuid():N}"[..12];
        var others = await AccountsWithUsernamesAsync(("Zed Zane", null), ("amy adams", null), (tie.ToUpperInvariant(), null), (null, tie));   // case-insensitive order, and a name tie (display name vs username)
        var id = await SendAsync(dentist, others.Append(desk.UserId));
        Assert.Equal(HttpStatusCode.OK, (await desk.SendAsync(HttpMethod.Get, $"/api/messages/{id}")).Status);   // the front desk reads it

        var row = Row((await dentist.SendAsync(HttpMethod.Get, "/api/messages?box=sent")).Body, id);
        var recipients = row.GetProperty("recipients").EnumerateArray().ToArray();
        var expected = recipients.Select(r => (Name: r.GetProperty("name").GetString()!, Id: r.GetProperty("userId").GetGuid()))
            .OrderBy(r => r.Name, StringComparer.OrdinalIgnoreCase).ThenBy(r => r.Id).ToArray();
        Assert.Equal(expected.Select(e => e.Id), recipients.Select(r => r.GetProperty("userId").GetGuid()));    // name (ignoring case), then id
        Assert.Equal(new[] { "amy adams", tie.ToUpperInvariant(), tie, "Zed Zane" }.OrderBy(n => n, StringComparer.OrdinalIgnoreCase).Select(n => n.ToLowerInvariant()),
            Names(row).Where(n => !n.StartsWith("user-")).Select(n => n.ToLowerInvariant()));          // the two tied names sit together, ordered by id (checked above)
        Assert.Equal(desk.UserId, recipients.Single(r => r.GetProperty("readAtUtc").ValueKind != JsonValueKind.Null).GetProperty("userId").GetGuid());
        Assert.Equal(recipients.Length, row.GetProperty("recipientCount").GetInt32());                         // the counts still mean what they meant
        Assert.Equal(recipients.Count(r => r.GetProperty("readAtUtc").ValueKind != JsonValueKind.Null), row.GetProperty("readCount").GetInt32());
        Assert.Equal((5, 1), (row.GetProperty("recipientCount").GetInt32(), row.GetProperty("readCount").GetInt32()));
    }

    [Fact]
    public async Task An_inbox_row_carries_an_empty_recipient_list_even_when_the_caller_is_one_of_several()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");
        var manager = await _api.SessionAsync("OfficeManager");
        var id = await SendAsync(dentist, [desk.UserId, manager.UserId]);
        await manager.SendAsync(HttpMethod.Get, $"/api/messages/{id}");                                     // someone else has read it
        var row = Row((await desk.SendAsync(HttpMethod.Get, "/api/messages?box=inbox")).Body, id);
        Assert.Equal(JsonValueKind.Array, row.GetProperty("recipients").ValueKind);
        Assert.Equal(0, row.GetProperty("recipients").GetArrayLength());                                  // the server sends none, not a hidden list
        Assert.Equal(2, row.GetProperty("recipientCount").GetInt32());                                     // the existing counts are unchanged
        var raw = row.GetRawText();
        Assert.DoesNotContain(manager.UserId.ToString(), raw);                                               // no other recipient's id anywhere in the row
    }

    [Fact]
    public async Task A_disabled_recipient_is_still_named_and_keeps_their_read_state()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var named = (await AccountsAsync("Dr. Gone"))[0];
        var id = await SendAsync(dentist, [named]);
        await using (var db = _fixture.CreateContext())
            await db.UserAccounts.Where(u => u.Id == named).ExecuteUpdateAsync(s => s.SetProperty(u => u.IsDisabled, true));
        var row = Row((await dentist.SendAsync(HttpMethod.Get, "/api/messages?box=sent")).Body, id);
        Assert.Equal(new[] { "Dr. Gone" }, Names(row));
        Assert.Equal(JsonValueKind.Null, row.GetProperty("recipients")[0].GetProperty("readAtUtc").ValueKind);
    }

    [Fact]
    public async Task Mark_all_read_by_a_recipient_counts_as_read_in_the_senders_row_as_it_always_has()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");
        var id = await SendAsync(dentist, [desk.UserId]);
        Assert.Equal(HttpStatusCode.OK, (await desk.SendAsync(HttpMethod.Post, "/api/notifications/read-all")).Status);   // the message itself is never opened
        var row = Row((await dentist.SendAsync(HttpMethod.Get, "/api/messages?box=sent")).Body, id);
        Assert.NotEqual(JsonValueKind.Null, row.GetProperty("recipients")[0].GetProperty("readAtUtc").ValueKind);
        Assert.Equal(1, row.GetProperty("readCount").GetInt32());
    }

    [Fact]
    public async Task Twenty_five_recipients_come_back_in_full_without_duplicates_and_the_inbox_still_has_none()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");
        var others = await AccountsAsync(Enumerable.Range(1, 24).Select(i => (string?)$"Person {i:D2}").ToArray());
        var id = await SendAsync(dentist, others.Append(desk.UserId));
        var row = Row((await dentist.SendAsync(HttpMethod.Get, "/api/messages?box=sent")).Body, id);
        var ids = row.GetProperty("recipients").EnumerateArray().Select(r => r.GetProperty("userId").GetGuid()).ToList();
        Assert.Equal(25, ids.Count);
        Assert.Equal(25, row.GetProperty("recipientCount").GetInt32());
        Assert.Equal(25, ids.Distinct().Count());                                                           // no duplicate ids
        Assert.Equal(others.Append(desk.UserId).OrderBy(g => g), ids.OrderBy(g => g));
        Assert.Equal(0, Row((await desk.SendAsync(HttpMethod.Get, "/api/messages?box=inbox")).Body, id).GetProperty("recipients").GetArrayLength());
    }

    [Fact]
    public async Task The_subject_is_optional_and_an_empty_one_is_stored_as_none()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");
        foreach (var subject in new string?[] { null, "", "   " })
        {
            var id = await SendAsync(dentist, [desk.UserId], subject);
            Assert.Equal(JsonValueKind.Null, (await desk.SendAsync(HttpMethod.Get, $"/api/messages/{id}")).Body.GetProperty("subject").ValueKind);
        }
    }

    [Fact]
    public async Task Each_recipient_gets_exactly_one_message_notice_and_the_sender_none()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var recipients = await AccountsAsync("One", "Two", "Three");
        var id = await SendAsync(dentist, recipients);
        await using var db = _fixture.CreateContext();
        var notices = await db.Notifications.AsNoTracking().Where(n => n.MessageId == id).ToListAsync();
        Assert.Equal(3, notices.Count);
        Assert.All(notices, n => Assert.Equal(NotificationKinds.MessageReceived, n.Kind));
        Assert.Equal(recipients.OrderBy(g => g), notices.Select(n => n.RecipientUserId).OrderBy(g => g));
        Assert.DoesNotContain(notices, n => n.RecipientUserId == dentist.UserId);
    }
}
