using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Xunit;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Notifications;
using Session = Alveara.Api.Tests.SchedulingApiHarness.Session;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 5 Part B, Addendum 03 revision 2 (review R02): the hidden list (<c>status=hidden</c>, own entries, newest hidden first, metadata only,
/// <c>HiddenAtUtc</c> only there), Show again (<c>POST api/notifications/{id}/unhide</c>: own only, CSRF, idempotent, audited once with ids only), Hide now
/// audited, each change and its audit in one transaction (an audit that cannot be written leaves nothing behind), the concurrency cases judged by final state
/// and exact audit counts, and Clear history unchanged. Real API, real SQL Server, a signed-in session per role.
/// </summary>
public class NotificationVisibilityTests : IAsyncLifetime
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

    private const string Secret = "Zebra-subject-91";
    private const string SecretBody = "Zebra-body-text-92";

    /// <summary>A message from <paramref name="by"/> to <paramref name="to"/>, and the id of the recipient's notice. Read when <paramref name="read"/>.</summary>
    private static async Task<Guid> NoticeAsync(Session by, Session to, bool read = true, Guid? patient = null)
    {
        var r = await by.SendAsync(HttpMethod.Post, "/api/messages", new { recipientUserIds = new[] { to.UserId }, subject = Secret, body = SecretBody, priority = "Normal", relatedPatientId = patient }, $"k-{Guid.NewGuid():N}");
        Assert.Equal(HttpStatusCode.Created, r.Status);
        var messageId = r.Body.GetProperty("message").GetProperty("id").GetGuid();
        if (read) Assert.Equal(HttpStatusCode.OK, (await to.SendAsync(HttpMethod.Get, $"/api/messages/{messageId}")).Status);
        var list = (await to.SendAsync(HttpMethod.Get, $"/api/notifications?status={(read ? "history" : "unread")}&pageSize=100")).Body;
        return list.GetProperty("items").EnumerateArray().Single(i => i.GetProperty("messageId").GetGuid() == messageId).GetProperty("id").GetGuid();
    }

    private static Task<(HttpStatusCode Status, JsonElement Body)> HideAsync(Session s, Guid id) => s.SendAsync(HttpMethod.Delete, $"/api/notifications/{id}");
    private static Task<(HttpStatusCode Status, JsonElement Body)> UnhideAsync(Session s, Guid id, bool csrf = true) => s.SendAsync(HttpMethod.Post, $"/api/notifications/{id}/unhide", csrf: csrf);
    private static int Changed((HttpStatusCode Status, JsonElement Body) r) { Assert.Equal(HttpStatusCode.OK, r.Status); return r.Body.GetProperty("changed").GetInt32(); }
    private static Guid[] Ids(JsonElement page) => page.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("id").GetGuid()).ToArray();

    private async Task<DateTimeOffset?> HiddenAtAsync(Guid id)
    {
        await using var db = _fixture.CreateContext();
        return (await db.Notifications.AsNoTracking().SingleAsync(n => n.Id == id)).DeletedAtUtc;
    }

    private async Task<int> AuditsAsync(string eventType, Guid? entity = null)
    {
        await using var db = _fixture.CreateContext();
        return await db.AuditLogEntries.AsNoTracking().CountAsync(a => a.EventType == eventType && (entity == null || a.TargetUserAccountId == entity));
    }

    [Fact]
    public async Task The_hidden_list_holds_only_the_callers_own_hidden_entries_newest_hidden_first_with_the_hidden_time_and_no_content()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");
        var manager = await _api.SessionAsync("OfficeManager");
        var patient = await _s.PatientAsync();
        var first = await NoticeAsync(dentist, desk, patient: patient);
        var second = await NoticeAsync(dentist, desk);
        var shown = await NoticeAsync(dentist, desk);
        var others = await NoticeAsync(dentist, manager);
        Assert.Equal(1, Changed(await HideAsync(desk, second)));          // hidden first
        Assert.Equal(1, Changed(await HideAsync(desk, first)));           // hidden last: newest hidden
        Assert.Equal(1, Changed(await HideAsync(manager, others)));

        var hidden = (await desk.SendAsync(HttpMethod.Get, "/api/notifications?status=hidden")).Body;
        Assert.Equal(new[] { first, second }, Ids(hidden));                                               // own only, newest hidden first
        Assert.Equal(2, hidden.GetProperty("total").GetInt32());
        foreach (var item in hidden.GetProperty("items").EnumerateArray())
        {
            Assert.Equal(await HiddenAtAsync(item.GetProperty("id").GetGuid()), item.GetProperty("hiddenAtUtc").GetDateTimeOffset());
            Assert.NotEqual(JsonValueKind.Null, item.GetProperty("readAtUtc").ValueKind);                   // still read
        }
        var raw = hidden.GetRawText();
        foreach (var secret in new[] { Secret, SecretBody, patient.ToString() }) Assert.DoesNotContain(secret, raw, StringComparison.OrdinalIgnoreCase);
        Assert.True(hidden.GetProperty("items")[0].GetProperty("hasPatientLink").GetBoolean());

        var history = (await desk.SendAsync(HttpMethod.Get, "/api/notifications?status=history")).Body;
        Assert.Equal(new[] { shown }, Ids(history));                                                      // the other lists still leave hidden entries out
        Assert.All(history.GetProperty("items").EnumerateArray(), i => Assert.Equal(JsonValueKind.Null, i.GetProperty("hiddenAtUtc").ValueKind));
        await NoticeAsync(dentist, desk, read: false);
        var unread = (await desk.SendAsync(HttpMethod.Get, "/api/notifications?status=unread")).Body;
        Assert.All(unread.GetProperty("items").EnumerateArray(), i => Assert.Equal(JsonValueKind.Null, i.GetProperty("hiddenAtUtc").ValueKind));
        Assert.Equal(1, (await desk.SendAsync(HttpMethod.Get, "/api/notifications/summary")).Body.GetProperty("unread").GetInt32());

        var bad = await desk.SendAsync(HttpMethod.Get, "/api/notifications?status=deleted");
        Assert.Equal(HttpStatusCode.BadRequest, bad.Status);
        Assert.Equal("invalid_status", bad.Body.GetProperty("error").GetString());
        Assert.Equal("Ask for unread, history or hidden.", bad.Body.GetProperty("message").GetString());
    }

    [Fact]
    public async Task Show_again_is_own_only_needs_CSRF_is_quiet_on_a_repeat_keeps_the_notice_read_and_is_audited_once_with_ids_only()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");
        var manager = await _api.SessionAsync("OfficeManager");
        var id = await NoticeAsync(dentist, desk);

        Assert.Equal(0, Changed(await UnhideAsync(desk, id)));                                            // a shown notice: quiet, no audit
        Assert.Equal(0, await AuditsAsync(AuditEventTypes.NotificationUnhidden, id));
        Assert.Equal(1, Changed(await HideAsync(desk, id)));
        Assert.Equal(1, await AuditsAsync(AuditEventTypes.NotificationHidden, id));

        Assert.Equal(HttpStatusCode.BadRequest, (await UnhideAsync(desk, id, csrf: false)).Status);         // CSRF
        var foreign = await UnhideAsync(manager, id);                                                    // another person's id is the same not-found
        Assert.Equal(HttpStatusCode.NotFound, foreign.Status);
        Assert.Equal("notification_not_found", foreign.Body.GetProperty("error").GetString());
        Assert.Equal(HttpStatusCode.NotFound, (await UnhideAsync(desk, Guid.NewGuid())).Status);
        Assert.NotNull(await HiddenAtAsync(id));                                                         // nothing changed
        Assert.Equal(0, await AuditsAsync(AuditEventTypes.NotificationUnhidden, id));

        Assert.Equal(1, Changed(await UnhideAsync(desk, id)));
        Assert.Equal(0, Changed(await UnhideAsync(desk, id)));                                            // a repeat is quiet
        Assert.Null(await HiddenAtAsync(id));
        Assert.Equal(1, await AuditsAsync(AuditEventTypes.NotificationUnhidden, id));                       // audited once
        var history = (await desk.SendAsync(HttpMethod.Get, "/api/notifications?status=history")).Body;
        Assert.Contains(id, Ids(history));                                                                // back in history, still read
        Assert.Equal(0, (await desk.SendAsync(HttpMethod.Get, "/api/notifications/summary")).Body.GetProperty("unread").GetInt32());

        await using var db = _fixture.CreateContext();
        var entry = await db.AuditLogEntries.AsNoTracking().SingleAsync(a => a.EventType == AuditEventTypes.NotificationUnhidden && a.TargetUserAccountId == id);
        Assert.Equal((nameof(Notification), desk.UserId, "A notification was shown again in the person's own list."), (entry.EntityType, entry.PerformedByUserAccountId!.Value, entry.Details));
    }

    [Fact]
    public async Task Hide_is_audited_once_a_repeat_writes_nothing_and_an_unread_notice_is_still_refused_409()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");
        var unread = await NoticeAsync(dentist, desk, read: false);
        var refused = await HideAsync(desk, unread);
        Assert.Equal(HttpStatusCode.Conflict, refused.Status);
        Assert.Equal("notification_unread", refused.Body.GetProperty("error").GetString());
        Assert.Null(await HiddenAtAsync(unread));
        Assert.Equal(0, await AuditsAsync(AuditEventTypes.NotificationHidden, unread));

        var id = await NoticeAsync(dentist, desk);
        Assert.Equal(1, Changed(await HideAsync(desk, id)));
        Assert.Equal(0, Changed(await HideAsync(desk, id)));
        Assert.Equal(1, await AuditsAsync(AuditEventTypes.NotificationHidden, id));
        await using var db = _fixture.CreateContext();
        var entry = await db.AuditLogEntries.AsNoTracking().SingleAsync(a => a.EventType == AuditEventTypes.NotificationHidden && a.TargetUserAccountId == id);
        Assert.Equal((nameof(Notification), desk.UserId, "A notification was hidden from the person's own list."), (entry.EntityType, entry.PerformedByUserAccountId!.Value, entry.Details));
    }

    [Fact]
    public async Task When_the_audit_cannot_be_written_neither_hide_nor_show_again_leaves_anything_behind()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");
        var toHide = await NoticeAsync(dentist, desk);
        var toShow = await NoticeAsync(dentist, desk);
        Assert.Equal(1, Changed(await HideAsync(desk, toShow)));
        var hiddenAt = await HiddenAtAsync(toShow);
        async Task Sql(string sql) { await using var db = _fixture.CreateContext(); await db.Database.ExecuteSqlRawAsync(sql); }
        await Sql(@"CREATE TRIGGER [TR_Test_RefuseNotificationAudit] ON [AuditLogEntries] INSTEAD OF INSERT AS
BEGIN
    IF EXISTS (SELECT 1 FROM inserted WHERE EventType IN ('NotificationHidden', 'NotificationUnhidden')) THROW 59031, 'audit unavailable', 1;
    INSERT INTO [AuditLogEntries] SELECT * FROM inserted;
END");
        try
        {
            Assert.NotEqual(HttpStatusCode.OK, (await HideAsync(desk, toHide)).Status);
            Assert.NotEqual(HttpStatusCode.OK, (await UnhideAsync(desk, toShow)).Status);
            Assert.Null(await HiddenAtAsync(toHide));                                                     // the update rolled back with the audit
            Assert.Equal(hiddenAt, await HiddenAtAsync(toShow));
            Assert.Equal(0, await AuditsAsync(AuditEventTypes.NotificationHidden, toHide));
            Assert.Equal(0, await AuditsAsync(AuditEventTypes.NotificationUnhidden, toShow));
        }
        finally { await Sql("DROP TRIGGER [TR_Test_RefuseNotificationAudit]"); }

        Assert.Equal(1, Changed(await HideAsync(desk, toHide)));                                          // the same requests now work
        Assert.Equal(1, Changed(await UnhideAsync(desk, toShow)));
        Assert.Equal(1, await AuditsAsync(AuditEventTypes.NotificationHidden, toHide));
        Assert.Equal(1, await AuditsAsync(AuditEventTypes.NotificationUnhidden, toShow));
    }

    [Fact]
    public async Task Two_show_agains_at_once_change_the_row_once_and_write_exactly_one_audit()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");
        for (var round = 0; round < 3; round++)
        {
            var id = await NoticeAsync(dentist, desk);
            Assert.Equal(1, Changed(await HideAsync(desk, id)));
            var results = await Task.WhenAll(UnhideAsync(desk, id), UnhideAsync(desk, id));
            Assert.Equal(1, results.Sum(Changed));
            Assert.Null(await HiddenAtAsync(id));
            Assert.Equal(1, await AuditsAsync(AuditEventTypes.NotificationUnhidden, id));
        }
    }

    [Fact]
    public async Task Hide_and_show_again_at_once_end_in_one_state_and_each_request_that_changed_the_row_wrote_exactly_one_audit()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");
        for (var round = 0; round < 4; round++)
        {
            var id = await NoticeAsync(dentist, desk);
            Assert.Equal(1, Changed(await HideAsync(desk, id)));                                          // starts hidden (one Hidden audit)
            var results = await Task.WhenAll(HideAsync(desk, id), UnhideAsync(desk, id));
            var (hid, showed) = (Changed(results[0]), Changed(results[1]));
            // started hidden: the hide can only change the row after the show-again did; neither fails
            Assert.Equal(hid == 1 || showed == 0, await HiddenAtAsync(id) != null);
            Assert.Equal(1 + hid, await AuditsAsync(AuditEventTypes.NotificationHidden, id));
            Assert.Equal(showed, await AuditsAsync(AuditEventTypes.NotificationUnhidden, id));
            Assert.True(hid <= showed);
        }
    }

    [Fact]
    public async Task Clear_history_while_a_show_again_runs_leaves_the_entry_wholly_hidden_or_wholly_shown_and_the_counts_agree()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");
        var shownBefore = await NoticeAsync(dentist, desk);
        var x = await NoticeAsync(dentist, desk);
        var unread = await NoticeAsync(dentist, desk, read: false);
        Assert.Equal(1, Changed(await HideAsync(desk, x)));
        await using (var db = _fixture.CreateContext())
            Assert.Equal(0, await db.AuditLogEntries.CountAsync(a => a.EventType == AuditEventTypes.NotificationsCleared && a.PerformedByUserAccountId == desk.UserId));

        var results = await Task.WhenAll(desk.SendAsync(HttpMethod.Delete, "/api/notifications/history"), UnhideAsync(desk, x));
        var (cleared, showed) = (Changed(results[0]), Changed(results[1]));
        var xHidden = await HiddenAtAsync(x) != null;

        Assert.NotNull(await HiddenAtAsync(shownBefore));                                                // the read, shown entry was cleared
        Assert.Null(await HiddenAtAsync(unread));                                                        // never an unread one
        Assert.Equal(showed, await AuditsAsync(AuditEventTypes.NotificationUnhidden, x));
        // x was shown again before the clear (and counted by it), or after it, or not at all
        var clearedX = showed == 1 && xHidden;
        Assert.Equal(1 + (clearedX ? 1 : 0), cleared);
        Assert.Equal(showed == 0 || clearedX, xHidden);
        await using var check = _fixture.CreateContext();
        var audit = await check.AuditLogEntries.AsNoTracking().SingleAsync(a => a.EventType == AuditEventTypes.NotificationsCleared && a.PerformedByUserAccountId == desk.UserId);
        Assert.Equal($"{cleared} read notification(s) removed from the person's own list.", audit.Details);
        Assert.NotNull((await check.Notifications.AsNoTracking().SingleAsync(n => n.Id == x)).ReadAtUtc);    // still read whatever happened
    }

    [Fact]
    public async Task No_hide_or_show_again_audit_entry_holds_a_subject_a_body_or_a_patient_id()
    {
        var dentist = await _api.SessionAsync("Dentist");
        var desk = await _api.SessionAsync("FrontDesk");
        var patient = await _s.PatientAsync();
        var id = await NoticeAsync(dentist, desk, patient: patient);
        Assert.Equal(1, Changed(await HideAsync(desk, id)));
        Assert.Equal(1, Changed(await UnhideAsync(desk, id)));
        Assert.Equal(1, Changed(await desk.SendAsync(HttpMethod.Delete, "/api/notifications/history")));

        await using var db = _fixture.CreateContext();
        var text = string.Join("\n", await db.AuditLogEntries.AsNoTracking().Where(a => a.EntityType == nameof(Notification))
            .Select(a => a.EventType + " | " + a.Details + " | " + a.Reason).ToListAsync());
        Assert.Contains(AuditEventTypes.NotificationHidden, text);
        Assert.Contains(AuditEventTypes.NotificationUnhidden, text);
        foreach (var secret in new[] { Secret, SecretBody, patient.ToString() }) Assert.DoesNotContain(secret, text, StringComparison.OrdinalIgnoreCase);
    }
}
