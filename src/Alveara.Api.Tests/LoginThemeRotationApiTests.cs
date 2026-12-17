using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.LoginPresentation;
using Alveara.Api.Controllers;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N029 (AC-1, AC-6, AC-8) against the real host and database with a frozen practice clock: modes and transitions with audit; the start-date rules
/// (changed versus unchanged, the week-start rule, never rounded); every validation code with nothing written; stale and concurrent saves; the protection of
/// the saved fixed background in Manual, before and after the start date, while a list-only image can be inactivated (D-9: the current background may change);
/// authorization; the audit wording, the no-op save and the seed scan over audit rows, log lines and both reads.
/// </summary>
public class LoginThemeRotationApiTests : LoginThemeRotationTestBase
{
    private static readonly object[] Three = [Bundled("teal-doodle", "Tile"), Bundled("blue-doodle"), Bundled("violet-operatory")];

    private async Task<(int Entries, int Epochs, string Mode)> StoredAsync()
    {
        await using var db = Db.CreateContext();
        return (await db.LoginThemeRotationEntries.CountAsync(), await db.LoginThemeRotationEpochs.CountAsync(), (await db.LoginPresentationSettings.AsNoTracking().SingleAsync()).ThemeMode);
    }

    [Fact]
    public async Task Modes_switch_with_audit_a_future_start_shows_the_fixed_background_until_that_midnight_and_Manual_restores_it()
    {
        await SaveOkAsync(new Dictionary<string, object?> { ["bundledKey"] = "neon-doodle", ["displayMode"] = "Fill" });
        var start = Today.AddDays(1);
        var saved = await SaveOkAsync(Schedule("Daily", "Sequential", start, Three));
        Assert.Equal(("Scheduled", "Daily", "Sequential"), (saved.GetProperty("schedule").GetProperty("mode").GetString(), saved.GetProperty("schedule").GetProperty("period").GetString(), saved.GetProperty("schedule").GetProperty("order").GetString()));
        Assert.True(saved.GetProperty("schedule").GetProperty("preview")[0].GetProperty("isFixed").GetBoolean());
        Assert.Equal("bundled:neon-doodle", await PublicAsync());

        await MoveToAsync(StartOf(start).AddTicks(-1));
        Assert.Equal("bundled:neon-doodle", await PublicAsync());
        await MoveToAsync(StartOf(start));
        Assert.Equal("bundled:teal-doodle", await PublicAsync());
        await MoveToAsync(StartOf(start.AddDays(1)));
        Assert.Equal("bundled:blue-doodle", await PublicAsync());

        await SaveOkAsync(Schedule("Weekly", "Random", start.AddDays(7 - (int)start.DayOfWeek + 1), Three, "Monday"));   // the next Monday after the start
        await SaveOkAsync(Schedule("Daily", "Sequential", null, Three));
        await SaveOkAsync(new Dictionary<string, object?> { ["mode"] = "Manual" });
        Assert.Equal("bundled:neon-doodle", await PublicAsync());
        var config = await ConfigAsync();
        Assert.Equal(("neon-doodle", "Fill"), (config.GetProperty("bundledKey").GetString(), config.GetProperty("displayMode").GetString()));   // unchanged by scheduling
        Assert.Equal(3, config.GetProperty("schedule").GetProperty("rotation").GetArrayLength());           // kept for a later return to Scheduled

        Assert.Equal(["Sign-in theme mode changed from Manual to Scheduled.", "Sign-in theme mode changed from Scheduled to Manual."], await AuditAsync(LoginPresentationAuditEvents.ThemeModeChanged));
        Assert.Equal(3, (await AuditAsync(LoginPresentationAuditEvents.ThemeRotationChanged)).Count);
    }

    [Fact]
    public async Task Start_date_rules_a_changed_date_is_checked_an_unchanged_passed_date_is_kept_and_a_weekly_change_rechecks_it()
    {
        var today = Today;
        var mondayAhead = today.AddDays(((int)DayOfWeek.Monday - (int)today.DayOfWeek + 7) % 7 + 7);
        var cases = new (Dictionary<string, object?> Fields, string Code)[]
        {
            (Schedule("Daily", "Sequential", today.AddDays(-1), Three), "start_date_in_past"),
            (Schedule("Daily", "Sequential", today.AddYears(1).AddDays(1), Three), "start_date_too_far"),
            (Schedule("Weekly", "Sequential", mondayAhead.AddDays(1), Three, "Monday"), "start_date_not_week_start"),
            (new(Schedule("Daily", "Sequential", null, Three)) { ["startDate"] = "2030-13-01" }, "start_date_invalid"),
            (Schedule("Daily", "Sequential", null, Three), "start_date_required"),
        };
        foreach (var (fields, code) in cases)
        {
            var response = await SaveAsync(fields);
            Assert.True(response.StatusCode == HttpStatusCode.BadRequest, $"{code}: {(int)response.StatusCode}");
            Assert.Equal(code, await ErrorCode(response));
        }
        Assert.Equal((0, 0, "Manual"), await StoredAsync());

        await SaveOkAsync(Schedule("Daily", "Sequential", today.AddYears(1), Three));                      // exactly one year ahead is allowed
        await SaveOkAsync(Schedule("Daily", "Sequential", today, Three));                                  // today is allowed
        await MoveToAsync(StartOf(today.AddDays(3)).AddHours(10));                                         // the start date has passed
        await SaveOkAsync(new Dictionary<string, object?>(Schedule("Daily", "Sequential", null, Three)) { ["showFooterNotice"] = false });
        await SaveOkAsync(Schedule("Daily", "Sequential", today, Three));                                  // the same passed date, sent again: unchanged, kept
        Assert.Equal(today.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), (await ConfigAsync()).GetProperty("schedule").GetProperty("startDate").GetString());

        var weekday = today.DayOfWeek == DayOfWeek.Monday ? "Tuesday" : "Monday";
        var refused = await SaveAsync(Schedule("Weekly", "Sequential", null, Three, weekday));             // to Weekly: the stored date is not that weekday
        Assert.Equal("start_date_not_week_start", await ErrorCode(refused));
        Assert.Equal("Daily", (await ConfigAsync()).GetProperty("schedule").GetProperty("period").GetString());
        await SaveOkAsync(Schedule("Weekly", "Sequential", null, Three, today.DayOfWeek.ToString()));      // the stored date is that weekday: kept, never rounded
        Assert.Equal(today.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), (await ConfigAsync()).GetProperty("schedule").GetProperty("startDate").GetString());
    }

    [Fact]
    public async Task Every_validation_rule_is_refused_with_its_code_and_nothing_is_written()
    {
        var inactive = await AddImageAsync(77);
        Assert.True((await SetActiveAsync(inactive.Id, false)).IsSuccessStatusCode);
        var start = Today.AddDays(1);
        var cases = new (Dictionary<string, object?> Fields, string Code)[]
        {
            (Schedule("Daily", "Sequential", start, [Bundled("teal-doodle")]), "rotation_size_invalid"),
            (Schedule("Daily", "Sequential", start, Enumerable.Repeat(Bundled("teal-doodle"), 13).ToArray()), "rotation_size_invalid"),
            (Schedule("Daily", "Sequential", start, [Bundled("teal-doodle"), Bundled("teal-doodle", "Tile")]), "rotation_duplicate"),
            (Schedule("Daily", "Sequential", start, [Bundled("teal-doodle"), Bundled("pink-doodle")]), "rotation_entry_unknown"),
            (Schedule("Daily", "Sequential", start, [Bundled("teal-doodle"), Added(Guid.NewGuid())]), "rotation_entry_unknown"),
            (Schedule("Daily", "Sequential", start, [Bundled("teal-doodle"), Added(inactive.Id)]), "rotation_entry_unavailable"),
            (Schedule("Daily", "Sequential", start, [Bundled("teal-doodle"), Bundled("blue-doodle", "Zoom")]), "rotation_display_mode_invalid"),
            (Schedule("Daily", "Sequential", start, [Bundled("teal-doodle"), new { kind = "Video", bundledKey = "blue-doodle", displayMode = "Fill" }]), "rotation_entry_kind_invalid"),
            (Schedule("Monthly", "Sequential", start, Three), "rotation_period_invalid"),
            (Schedule("Daily", "Shuffled", start, Three), "rotation_order_invalid"),
            (Schedule("Daily", "Sequential", start, Three, "Monday"), "week_start_day_not_weekly"),
            (Schedule("Weekly", "Sequential", start, Three, "Funday"), "week_start_day_invalid"),
            (Schedule("Daily", "Sequential", start, Three, shuffle: true), "new_random_order_not_random"),
            (new(Schedule("Daily", "Random", start, Three)) { ["seed"] = "AAECAwQFBgcICQoLDA0ODw==" }, "seed_not_accepted"),
            (new(Schedule("Daily", "Sequential", start, Three)) { ["mode"] = "Auto" }, "theme_mode_invalid"),
            (new() { ["period"] = "Daily" }, "theme_mode_required"),
            (new() { ["mode"] = "Manual", ["newRandomOrder"] = true }, "new_random_order_not_random"),
        };
        var rowVersion = (await ConfigAsync()).GetProperty("rowVersion").GetString();
        foreach (var (fields, code) in cases)
        {
            var response = await SaveAsync(fields);
            Assert.True(response.StatusCode == HttpStatusCode.BadRequest, $"{code}: {(int)response.StatusCode} {await response.Content.ReadAsStringAsync()}");
            Assert.Equal(code, await ErrorCode(response));
        }
        Assert.Equal(rowVersion, (await ConfigAsync()).GetProperty("rowVersion").GetString());
        Assert.Equal((0, 0, "Manual"), await StoredAsync());
        Assert.Empty(await AuditAsync(LoginPresentationAuditEvents.ThemeModeChanged));
        Assert.Empty(await AuditAsync(LoginPresentationAuditEvents.ThemeRotationChanged));
    }

    [Fact]
    public async Task A_stale_row_version_is_409_and_of_two_concurrent_saves_one_wins()
    {
        var body = await BodyAsync(Schedule("Daily", "Sequential", Today.AddDays(1), Three));
        await SaveOkAsync(new Dictionary<string, object?> { ["showFooterNotice"] = false });
        Assert.Equal(HttpStatusCode.Conflict, (await Admin.SendAsync(Req(HttpMethod.Put, "/api/config/login-presentation", body))).StatusCode);
        Assert.Equal((0, 0, "Manual"), await StoredAsync());

        var first = await BodyAsync(Schedule("Daily", "Sequential", Today.AddDays(1), Three));
        var second = await BodyAsync(Schedule("Weekly", "Random", Today.AddDays(7), Three, Today.DayOfWeek.ToString()));
        var results = await Task.WhenAll(Admin.SendAsync(Req(HttpMethod.Put, "/api/config/login-presentation", first)), Admin.SendAsync(Req(HttpMethod.Put, "/api/config/login-presentation", second)));
        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.Conflict], results.Select(r => r.StatusCode).OrderBy(s => s));
        var (entries, epochs, mode) = await StoredAsync();
        var winnerRandom = results.Single(r => r.IsSuccessStatusCode) == results[1];
        Assert.Equal((3, winnerRandom ? 1 : 0, "Scheduled"), (entries, epochs, mode));
    }

    [Fact]
    public async Task The_saved_fixed_background_cannot_be_inactivated_in_any_mode_while_a_list_only_image_can_and_drops_out_at_once()
    {
        var f = await AddImageAsync(30);
        var a = await AddImageAsync(130);
        var b = await AddImageAsync(230);
        await SaveOkAsync(new Dictionary<string, object?> { ["backgroundKind"] = "Added", ["bundledKey"] = null, ["addedImageId"] = f.Id, ["displayMode"] = "Fill" });
        Assert.Equal("background_in_use", await ErrorCode(await SetActiveAsync(f.Id, false)));            // Manual

        var start = Today.AddDays(1);
        await SaveOkAsync(Schedule("Daily", "Sequential", start, [Added(a.Id), Added(b.Id), Bundled("blue-doodle")]));
        var refused = await SetActiveAsync(f.Id, false);                                                    // Scheduled, before the start date
        Assert.Equal((HttpStatusCode.Conflict, "background_in_use"), (refused.StatusCode, await ErrorCode(refused)));
        await MoveToAsync(StartOf(start).AddHours(8));
        Assert.Equal(a.Url, await PublicAsync());
        Assert.Equal("background_in_use", await ErrorCode(await SetActiveAsync(f.Id, false)));            // Scheduled, after the start date

        Assert.True((await SetActiveAsync(a.Id, false)).IsSuccessStatusCode);                               // list-only: allowed
        Assert.Equal(b.Url, await PublicAsync());                                                          // D-9: the current background changed at once
        Assert.Equal(HttpStatusCode.NotFound, await LinkAsync(a.Url));
        var entries = (await ConfigAsync()).GetProperty("schedule").GetProperty("rotation").EnumerateArray().ToList();
        Assert.False(entries.Single(e => e.TryGetProperty("addedImageId", out var id) && id.ValueKind == JsonValueKind.String && id.GetGuid() == a.Id).GetProperty("usable").GetBoolean());
        Assert.Contains(Logs.Lines, l => l.Contains("rotation_entry_unusable"));
    }

    [Fact]
    public async Task Without_the_permission_403_without_sign_in_401_and_nothing_is_written()
    {
        var anonymous = Host.CreateClient();
        var csrf = (await (await anonymous.GetAsync("/api/auth/csrf-token")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;
        var body = await BodyAsync(Schedule("Daily", "Sequential", Today.AddDays(1), Three));
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.SendAsync(Req(HttpMethod.Put, "/api/config/login-presentation", body, csrf))).StatusCode);

        var username = $"admin-{Guid.NewGuid():N}";
        var id = (await (await TestAccounts.SeedRegisteredResponseAsync(Host, username, "password")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        await Admin.SendAsync(Req(HttpMethod.Put, $"/api/auth/{id}/role", new ChangeRoleRequest("Admin")));
        await Admin.SendAsync(Req(HttpMethod.Put, $"/api/auth/{id}/enabled", new SetEnabledRequest(true)));
        var other = Host.CreateClient();
        await other.PostAsJsonAsync("/api/auth/login", new LoginRequest(username, "password"));
        var otherCsrf = (await (await other.GetAsync("/api/auth/csrf-token")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;
        Assert.Equal(HttpStatusCode.Forbidden, (await other.SendAsync(Req(HttpMethod.Put, "/api/config/login-presentation", body, otherCsrf))).StatusCode);
        Assert.Equal((0, 0, "Manual"), await StoredAsync());
    }

    /// <summary>
    /// ALV-N029 R01 follow-up (AC-4, "other saves keep the seed"): saves that are not "Shuffle again" (the footer notice, the fixed background, an entry's display mode)
    /// leave every stored random-order epoch unchanged: same count, start dates and seeds. Seeds are compared as booleans only, so no seed is ever printed.
    /// </summary>
    [Fact]
    public async Task A_save_that_is_not_shuffle_again_keeps_every_stored_seed()
    {
        await SaveOkAsync(Schedule("Daily", "Random", Today, Three));
        var before = await EpochsAsync();
        Assert.Single(before);

        await SaveOkAsync(new Dictionary<string, object?> { ["useDefaultNotice"] = false, ["footerNoticeText"] = "Staff sign-in only." });
        await SaveOkAsync(new Dictionary<string, object?> { ["backgroundKind"] = "Bundled", ["bundledKey"] = "blue-doodle", ["addedImageId"] = null, ["displayMode"] = "Fill" });
        await SaveOkAsync(Schedule("Daily", "Random", null, [Bundled("teal-doodle", "Fill"), Bundled("blue-doodle"), Bundled("violet-operatory")]));

        var after = await EpochsAsync();
        Assert.Equal(before.Count, after.Count);
        Assert.Equal(before.Select(e => e.StartDate), after.Select(e => e.StartDate));
        Assert.True(before.Zip(after).All(p => p.First.Seed.AsSpan().SequenceEqual(p.Second.Seed)), "a save that is not Shuffle again changed a stored seed");
    }

    [Fact]
    public async Task The_seed_is_never_in_an_audit_row_a_log_line_or_either_read_and_a_no_op_save_writes_no_audit()
    {
        await SaveOkAsync(Schedule("Daily", "Random", Today, Three));
        await SaveOkAsync(Schedule("Daily", "Random", null, Three, shuffle: true));
        var renewal = (await AuditAsync(LoginPresentationAuditEvents.ThemeRotationChanged)).Last();
        Assert.Contains("random order renewed: yes, effective " + Today.AddDays(1).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), renewal);   // ALV-N028 U-145: the Gregorian date whatever the culture

        var auditCount = (await AuditAsync(LoginPresentationAuditEvents.ThemeRotationChanged)).Count + (await AuditAsync(LoginPresentationAuditEvents.ThemeModeChanged)).Count;
        await SaveOkAsync(Schedule("Daily", "Random", null, Three));                                       // nothing changes
        Assert.Equal(auditCount, (await AuditAsync(LoginPresentationAuditEvents.ThemeRotationChanged)).Count + (await AuditAsync(LoginPresentationAuditEvents.ThemeModeChanged)).Count);

        var seeds = (await EpochsAsync()).Select(e => e.Seed).ToList();
        Assert.Equal(2, seeds.Count);
        await using var db = Db.CreateContext();
        var audits = await db.AuditLogEntries.AsNoTracking().Select(a => a.Details).ToListAsync();
        var haystacks = audits.Concat(Logs.Lines)
            .Append(await (await Admin.GetAsync("/api/config/login-presentation")).Content.ReadAsStringAsync())
            .Append(await (await Host.CreateClient().GetAsync("/api/public/login-presentation")).Content.ReadAsStringAsync()).ToList();
        foreach (var seed in seeds)
            foreach (var form in new[] { Convert.ToHexString(seed), Convert.ToHexStringLower(seed), Convert.ToBase64String(seed) })
                Assert.DoesNotContain(haystacks, h => h.Contains(form, StringComparison.Ordinal));
    }
}
