using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Xunit;
using Session = Alveara.Api.Tests.SchedulingApiHarness.Session;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 Amendment A3 R02 (S3-01, CR-2): the optional <c>unread=true</c> filter on <c>GET /api/messages</c>. It is applied before the count and the paging, so <c>total</c> is the caller's exact
/// unread-inbox count; it reads the caller's own per-recipient read state; it is inbox only (<c>box=sent</c> is a 400 <c>invalid_box</c> / <c>unread_inbox_only</c>); reading the list marks nothing read;
/// and without the parameter the endpoint behaves exactly as before. Tests T-S1 to T-S7 of the amendment, against a real API and real SQL Server.
/// </summary>
public class MessageUnreadFilterTests : IAsyncLifetime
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

    private static async Task<Guid> SendAsync(Session by, string subject, params Session[] to)
    {
        var body = new { recipientUserIds = to.Select(t => t.UserId).ToArray(), subject, body = $"Body of {subject}.", priority = "Normal" };
        var r = await by.SendAsync(HttpMethod.Post, "/api/messages", body, $"k-{Guid.NewGuid():N}");
        Assert.Equal(HttpStatusCode.Created, r.Status);
        return r.Body.GetProperty("message").GetProperty("id").GetGuid();
    }

    private static async Task<JsonElement> ListAsync(Session s, string query)
    {
        var r = await s.SendAsync(HttpMethod.Get, $"/api/messages?{query}");
        Assert.Equal(HttpStatusCode.OK, r.Status);
        return r.Body;
    }

    private static Guid[] Ids(JsonElement page) => page.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("id").GetGuid()).ToArray();
    private static int Total(JsonElement page) => page.GetProperty("total").GetInt32();

    /// <summary>Ten messages to the desk, oldest first; the desk opens (reads) three of them: the 2nd, 5th and 8th.</summary>
    private async Task<(Session Desk, Guid[] Sent, Guid[] Read)> ArrangeInboxAsync()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");
        var sent = new List<Guid>();
        for (var i = 0; i < 10; i++) sent.Add(await SendAsync(dentist, $"m{i}", desk));
        var read = new[] { sent[1], sent[4], sent[7] };
        foreach (var id in read) Assert.Equal(HttpStatusCode.OK, (await desk.SendAsync(HttpMethod.Get, $"/api/messages/{id}")).Status);
        return (desk, sent.ToArray(), read);
    }

    [Fact] // T-S1
    public async Task Without_unread_the_inbox_is_unchanged_all_messages_newest_first_with_the_full_total()
    {
        var (desk, sent, _) = await ArrangeInboxAsync();
        foreach (var query in new[] { "box=inbox", "box=inbox&unread=false" })
        {
            var page = await ListAsync(desk, query);
            Assert.Equal(10, Total(page));
            Assert.Equal(sent.Reverse().ToArray(), Ids(page));
            Assert.Equal(25, page.GetProperty("pageSize").GetInt32());
        }
    }

    [Fact] // T-S2 and T-S3
    public async Task Unread_true_counts_before_paging_and_returns_the_newest_unread_page_by_page()
    {
        var (desk, sent, read) = await ArrangeInboxAsync();
        var unread = sent.Except(read).Reverse().ToArray(); // newest first

        var first = await ListAsync(desk, "box=inbox&unread=true&page=1&pageSize=5");
        Assert.Equal(7, Total(first));
        Assert.Equal(unread.Take(5).ToArray(), Ids(first));
        Assert.All(first.GetProperty("items").EnumerateArray(), i => Assert.True(i.GetProperty("isUnread").GetBoolean()));

        var second = await ListAsync(desk, "box=inbox&unread=true&page=2&pageSize=5");
        Assert.Equal(7, Total(second));
        Assert.Equal(unread.Skip(5).ToArray(), Ids(second));
    }

    [Fact] // T-S4
    public async Task Unread_is_each_recipients_own_state()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var a = await _api.SessionAsync("FrontDesk");
        var b = await _api.SessionAsync("Hygienist");
        var id = await SendAsync(dentist, "to both", a, b);
        Assert.Equal(HttpStatusCode.OK, (await a.SendAsync(HttpMethod.Get, $"/api/messages/{id}")).Status); // A reads it; B does not

        var forA = await ListAsync(a, "box=inbox&unread=true");
        var forB = await ListAsync(b, "box=inbox&unread=true");
        Assert.DoesNotContain(id, Ids(forA));
        Assert.Equal(0, Total(forA));
        Assert.Contains(id, Ids(forB));
        Assert.Equal(1, Total(forB));
        // the sender's own inbox never holds it (they are not a recipient)
        Assert.DoesNotContain(id, Ids(await ListAsync(dentist, "box=inbox&unread=true")));
    }

    [Fact] // T-S5
    public async Task Unread_with_the_sent_box_is_refused_with_a_stable_code_and_a_bad_value_is_a_400()
    {
        var desk = await _api.SessionAsync("FrontDesk");
        var sent = await desk.SendAsync(HttpMethod.Get, "/api/messages?box=sent&unread=true");
        Assert.Equal(HttpStatusCode.BadRequest, sent.Status);
        Assert.Equal("invalid_box", sent.Body.GetProperty("error").GetString());
        Assert.Contains(sent.Body.GetProperty("problems").EnumerateArray(), p => p.GetProperty("code").GetString() == "unread_inbox_only");

        Assert.Equal(HttpStatusCode.OK, (await desk.SendAsync(HttpMethod.Get, "/api/messages?box=sent&unread=false")).Status); // false keeps the old behaviour
        Assert.Equal(HttpStatusCode.BadRequest, (await desk.SendAsync(HttpMethod.Get, "/api/messages?box=inbox&unread=maybe")).Status);
    }

    [Fact] // T-S6
    public async Task Reading_the_unread_list_marks_nothing_read_and_twice_gives_the_same_result()
    {
        var (desk, _, _) = await ArrangeInboxAsync();
        await using var db = _fixture.CreateContext();
        var before = await db.Notifications.AsNoTracking().CountAsync(n => n.RecipientUserId == desk.UserId && n.ReadAtUtc == null);

        var once = await ListAsync(desk, "box=inbox&unread=true&pageSize=5");
        var twice = await ListAsync(desk, "box=inbox&unread=true&pageSize=5");

        Assert.Equal(Ids(once), Ids(twice));
        Assert.Equal(Total(once), Total(twice));
        Assert.Equal(before, await db.Notifications.AsNoTracking().CountAsync(n => n.RecipientUserId == desk.UserId && n.ReadAtUtc == null));
    }

    [Fact] // T-S7
    public async Task A_message_read_after_one_call_drops_out_of_the_next()
    {
        var (desk, _, _) = await ArrangeInboxAsync();
        var first = await ListAsync(desk, "box=inbox&unread=true&pageSize=5");
        var newest = Ids(first)[0];
        Assert.Equal(HttpStatusCode.OK, (await desk.SendAsync(HttpMethod.Get, $"/api/messages/{newest}")).Status);

        var next = await ListAsync(desk, "box=inbox&unread=true&pageSize=5");
        Assert.Equal(Total(first) - 1, Total(next));
        Assert.DoesNotContain(newest, Ids(next));
    }
}
