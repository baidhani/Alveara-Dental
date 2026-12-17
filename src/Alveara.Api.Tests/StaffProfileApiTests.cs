using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Controllers;
using Alveara.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N035 (brief sections 3 to 5; acceptance 1 to 4, 6 and 7): staff profiles through the API.
/// <list type="bullet">
/// <item>create with every field; field messages; unknown fields (an old <c>displayName</c>, <c>ssn</c>) refused with nothing written;</item>
/// <item>duplicate names allowed and told apart by id; <c>username_taken</c> and the same-key replay unchanged;</item>
/// <item>private fields: omitted (absent) for a caller without ManageUsers, kept by an ordinary edit, refused and audited when sent by that caller;</item>
/// <item>legacy profiles: usable through the unchanged routes, completed without being renamed; "My profile"; audit rows without values.</item>
/// </list>
/// </summary>
public class StaffProfileApiTests : IAsyncLifetime
{
    private const string Password = "Seeded-Password-1";
    private const string SecretPhone = "555-777-1234";
    private const string SecretEmail = "private.person@example.com";
    private readonly TestDatabaseFixture _fixture = new();
    private WebApplicationFactory<Program> _factory = null!;

    public async Task InitializeAsync()
    {
        // ALV-N028 U-142: setup after the fixture runs inside the owner wrapper, so a failing setup removes the clone.
        await _fixture.InitializeOwnerAsync(() =>
        {
            _factory = new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
            {
                b.UseSetting("ConnectionStrings:Alveara", _fixture.ConnectionString);
                b.UseSetting("AuthAttemptRateLimit:PermitLimit", "500");
            });
            return Task.CompletedTask;
        });
    }

    public async Task DisposeAsync() { await _factory.DisposeAsync(); await _fixture.DisposeAsync(); }

    private async Task<T> WithDbAsync<T>(Func<AlveraDbContext, Task<T>> work)
    {
        using var scope = _factory.Services.CreateScope();
        return await work(scope.ServiceProvider.GetRequiredService<AlveraDbContext>());
    }

    private Task<Guid> SeedAccountAsync(string username, Role role, string? legacyStaffName = null) => WithDbAsync(async db =>
    {
        var account = new UserAccount { Id = Guid.NewGuid(), Username = username, PasswordHash = Pbkdf2PasswordHasher.Hash(Password), Role = role, AccountKind = AccountKind.Staff, CreatedAtUtc = DateTimeOffset.UtcNow };
        db.UserAccounts.Add(account);
        if (legacyStaffName is not null)
            db.StaffProfiles.Add(new StaffProfile { Id = Guid.NewGuid(), DisplayName = legacyStaffName, UserAccountId = account.Id, IsActive = true, CreatedAtUtc = DateTimeOffset.UtcNow });
        await db.SaveChangesAsync();
        return account.Id;
    });

    private Task<Guid> SeedLegacyProfileAsync(string name) => WithDbAsync(async db =>
    {
        var staff = new StaffProfile { Id = Guid.NewGuid(), DisplayName = name, IsActive = true, CreatedAtUtc = DateTimeOffset.UtcNow };
        db.StaffProfiles.Add(staff);
        await db.SaveChangesAsync();
        return staff.Id;
    });

    private sealed record Session(HttpClient Client, string Csrf)
    {
        public Task<HttpResponseMessage> SendAsync(HttpMethod method, string url, object? body = null, string? key = null)
        {
            var request = new HttpRequestMessage(method, url);
            request.Headers.Add("X-CSRF-Token", Csrf);
            if (key is not null) request.Headers.Add("Idempotency-Key", key);
            if (body is not null) request.Content = body is string raw ? new StringContent(raw, System.Text.Encoding.UTF8, "application/json") : JsonContent.Create(body);
            return Client.SendAsync(request);
        }
    }

    private async Task<Session> SignInAsync(string username)
    {
        var client = _factory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/auth/login", new { username, password = Password })).StatusCode);
        var csrf = (await (await client.GetAsync("/api/auth/csrf-token")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;
        return new Session(client, csrf);
    }

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();
    private static async Task<string> ErrorAsync(HttpResponseMessage r) => (await JsonAsync(r)).GetProperty("error").GetString()!;

    private static AddStaffMemberRequest Full(string first, string? middle, string last, string username, string role = "FrontDesk", string phone = SecretPhone,
        string? email = SecretEmail) =>
        new(first, middle, last, "Front desk", username, role, phone, email, "1985-06-15", new EmergencyContactFields("Sam Next", "Sibling", "555-777-9999"));

    private async Task<Guid> CreateAsync(Session admin, AddStaffMemberRequest body, string key)
    {
        var r = await admin.SendAsync(HttpMethod.Post, "/api/config/staff-members", body, key);
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await JsonAsync(r)).GetProperty("staffProfileId").GetGuid();
    }

    private Task<StaffProfile> RowAsync(Guid id) => WithDbAsync(db => db.StaffProfiles.AsNoTracking().SingleAsync(s => s.Id == id));

    // ---------- create, validation, unknown fields ----------

    [Fact]
    public async Task Add_staff_member_stores_every_field_derives_the_name_and_refuses_bad_or_unknown_input_writing_nothing()
    {
        await SeedAccountAsync("admin.sp1", Role.Admin, "Admin Sp One");
        var admin = await SignInAsync("admin.sp1");
        var id = await CreateAsync(admin, Full("Ann", "b", "Carter", "ann.carter"), "sp1-ann");

        var row = await RowAsync(id);
        Assert.Equal(("Ann B. Carter", true, "Ann", "B", "Carter"), (row.DisplayName, row.DisplayNameDerived, row.FirstName, row.MiddleInitial?.Trim(), row.LastName));
        Assert.Equal((SecretPhone, SecretEmail, new DateOnly(1985, 6, 15), "Sam Next", "Sibling", "555-777-9999"),
            (row.Phone, row.Email, row.DateOfBirth, row.EmergencyContactName, row.EmergencyContactRelationship, row.EmergencyContactPhone));
        var view = await JsonAsync(await admin.Client.GetAsync($"/api/config/staff/{id}"));
        Assert.True(view.GetProperty("profileComplete").GetBoolean());
        Assert.False(view.GetProperty("displayNameKept").GetBoolean());
        Assert.Equal(SecretPhone, view.GetProperty("private").GetProperty("phone").GetString());

        var profiles = await WithDbAsync(db => db.StaffProfiles.CountAsync());
        var bad = await admin.SendAsync(HttpMethod.Post, "/api/config/staff-members", new AddStaffMemberRequest(" ", "xy", "Lee", null, "bad.one", "FrontDesk", "12345", "nope", "2999-01-01",
            new EmergencyContactFields("Only Name", null, null)), "sp1-bad");
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        var fields = (await JsonAsync(bad)).GetProperty("fieldErrors").EnumerateObject().Select(p => p.Name).Order().ToArray();
        Assert.Equal(["dateOfBirth", "email", "emergencyContactPhone", "firstName", "middleInitial", "phone"], fields);

        foreach (var (body, key) in new[]
        {
            ("""{"displayName":"Old Client","jobTitle":null,"username":"old.client","role":"FrontDesk"}""", "sp1-old"),
            ("""{"firstName":"Sid","lastName":"Nn","username":"sid.nn","role":"FrontDesk","phone":"5557771234","ssn":"123-45-6789"}""", "sp1-ssn"),
        })
            Assert.Equal("unknown_field", await ErrorAsync(await admin.SendAsync(HttpMethod.Post, "/api/config/staff-members", body, key)));
        var editUnknown = await admin.SendAsync(HttpMethod.Put, $"/api/config/staff/{id}",
            $$"""{"firstName":"Ann","lastName":"Carter","driverLicence":"D123","rowVersion":"{{view.GetProperty("rowVersion").GetString()}}"}""");
        Assert.Equal("unknown_field", await ErrorAsync(editUnknown));
        Assert.Equal(profiles, await WithDbAsync(db => db.StaffProfiles.CountAsync()));
        Assert.Equal(0, await WithDbAsync(db => db.UserAccounts.CountAsync(u => u.Username == "bad.one" || u.Username == "old.client" || u.Username == "sid.nn")));
    }

    // ---------- duplicate names (D-N35-2) ----------

    [Fact]
    public async Task Two_staff_members_may_share_a_name_while_usernames_and_replays_keep_their_meaning()
    {
        await SeedAccountAsync("admin.sp2", Role.Admin, "Admin Sp Two");
        var legacy = await SeedLegacyProfileAsync("Pat Lee");
        var admin = await SignInAsync("admin.sp2");

        var first = await CreateAsync(admin, Full("Pat", null, "Lee", "pat.lee1", "Dentist"), "sp2-a");
        var second = await CreateAsync(admin, Full("Pat", null, "Lee", "pat.lee2", "Dentist"), "sp2-b");
        Assert.NotEqual(first, second);
        Assert.Equal(3, await WithDbAsync(db => db.StaffProfiles.CountAsync(s => s.DisplayName == "Pat Lee")));
        Assert.Equal("Pat Lee", (await RowAsync(legacy)).DisplayName);

        Assert.Equal("username_taken", await ErrorAsync(await admin.SendAsync(HttpMethod.Post, "/api/config/staff-members", Full("Other", null, "Person", "pat.lee1"), "sp2-c")));
        var replay = await admin.SendAsync(HttpMethod.Post, "/api/config/staff-members", Full("Pat", null, "Lee", "pat.lee2", "Dentist"), "sp2-b");
        Assert.Equal(HttpStatusCode.OK, replay.StatusCode);
        Assert.Equal("already_created", (await JsonAsync(replay)).GetProperty("status").GetString());
        Assert.Equal(3, await WithDbAsync(db => db.StaffProfiles.CountAsync(s => s.DisplayName == "Pat Lee")));

        // Selection is by id: making the SECOND one a provider links exactly that profile.
        var provider = await admin.SendAsync(HttpMethod.Post, "/api/config/providers", new SaveProviderRequest(second, null, null, "GEN"));
        Assert.True(provider.IsSuccessStatusCode, await provider.Content.ReadAsStringAsync());
        Assert.Equal(second, await WithDbAsync(db => db.ProviderProfiles.Select(p => p.StaffProfileId).SingleAsync()));

        // The lists are ordered deterministically (name, then id).
        var listed = (await JsonAsync(await admin.Client.GetAsync("/api/config/staff"))).EnumerateArray().Where(s => s.GetProperty("displayName").GetString() == "Pat Lee")
            .Select(s => s.GetProperty("id").GetGuid()).ToList();
        var sqlOrder = await WithDbAsync(db => db.StaffProfiles.Where(s => s.DisplayName == "Pat Lee").OrderBy(s => s.Id).Select(s => s.Id).ToListAsync());   // SQL Server's uniqueidentifier order
        Assert.Equal(sqlOrder, listed);
        Assert.Equal(listed, (await JsonAsync(await admin.Client.GetAsync("/api/config/staff"))).EnumerateArray()
            .Where(s => s.GetProperty("displayName").GetString() == "Pat Lee").Select(s => s.GetProperty("id").GetGuid()).ToList());
    }

    // ---------- private fields (D-N35-5) ----------

    [Fact]
    public async Task Private_fields_are_absent_for_a_caller_without_manage_users_kept_by_their_edit_and_refused_when_they_send_them()
    {
        await SeedAccountAsync("admin.sp3", Role.Admin, "Admin Sp Three");
        await SeedAccountAsync("manager.sp3", Role.OfficeManager, "Manager Sp Three");
        await SeedAccountAsync("desk.sp3", Role.FrontDesk, "Desk Sp Three");
        var admin = await SignInAsync("admin.sp3");
        var id = await CreateAsync(admin, Full("Priya", null, "Shah", "priya.shah"), "sp3-a");
        var before = await RowAsync(id);

        var manager = await SignInAsync("manager.sp3");
        var listRaw = await manager.Client.GetStringAsync("/api/config/staff");
        var oneRaw = await manager.Client.GetStringAsync($"/api/config/staff/{id}");
        foreach (var raw in new[] { listRaw, oneRaw })
        {
            Assert.DoesNotContain("\"private\"", raw);
            Assert.DoesNotContain(SecretPhone, raw);
            Assert.DoesNotContain(SecretEmail, raw);
            Assert.DoesNotContain("1985-06-15", raw);
        }
        var one = JsonDocument.Parse(oneRaw).RootElement;
        Assert.False(one.TryGetProperty("private", out _));
        var version = one.GetProperty("rowVersion").GetString();

        // An ordinary edit without the private group: saved, every private value byte-for-byte as it was.
        var ordinary = await manager.SendAsync(HttpMethod.Put, $"/api/config/staff/{id}", new SaveStaffRequest("Priya", "K", "Shah-Rao", "Lead", null, version));
        Assert.Equal(HttpStatusCode.OK, ordinary.StatusCode);
        Assert.False((await JsonAsync(ordinary)).TryGetProperty("private", out _));
        var after = await RowAsync(id);
        Assert.Equal("Priya K. Shah-Rao", after.DisplayName);
        Assert.Equal((before.Phone, before.Email, before.DateOfBirth, before.EmergencyContactName, before.EmergencyContactRelationship, before.EmergencyContactPhone),
            (after.Phone, after.Email, after.DateOfBirth, after.EmergencyContactName, after.EmergencyContactRelationship, after.EmergencyContactPhone));

        // The same caller sending the private group: 403, nothing written, audited without values.
        var audits = await WithDbAsync(db => db.AuditLogEntries.CountAsync(a => a.EventType == AuditEventTypes.StaffProfileAccessRefused));
        var refused = await manager.SendAsync(HttpMethod.Put, $"/api/config/staff/{id}",
            new SaveStaffRequest("Changed", null, "Name", null, new StaffPrivateFields("555-000-0000", null, null, null), Convert.ToBase64String(after.RowVersion)));
        Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
        Assert.Equal("private_fields_not_permitted", await ErrorAsync(refused));
        var unchanged = await RowAsync(id);
        Assert.Equal((after.DisplayName, after.Phone, Convert.ToBase64String(after.RowVersion)), (unchanged.DisplayName, unchanged.Phone, Convert.ToBase64String(unchanged.RowVersion)));
        Assert.Equal(audits + 1, await WithDbAsync(db => db.AuditLogEntries.CountAsync(a => a.EventType == AuditEventTypes.StaffProfileAccessRefused)));

        // Front Desk (no ManagePracticeConfiguration): refused on the reads, and each refusal audited.
        var desk = await SignInAsync("desk.sp3");
        Assert.Equal(HttpStatusCode.Forbidden, (await desk.Client.GetAsync("/api/config/staff")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await desk.Client.GetAsync($"/api/config/staff/{id}")).StatusCode);
        Assert.Equal(audits + 3, await WithDbAsync(db => db.AuditLogEntries.CountAsync(a => a.EventType == AuditEventTypes.StaffProfileAccessRefused)));

        // The administrator (both permissions) replaces the private group as a whole: an omitted email is cleared.
        var full = await admin.SendAsync(HttpMethod.Put, $"/api/config/staff/{id}",
            new SaveStaffRequest("Priya", "K", "Shah-Rao", "Lead", new StaffPrivateFields("555-777-4321", null, null, null), Convert.ToBase64String(unchanged.RowVersion)));
        Assert.Equal(HttpStatusCode.OK, full.StatusCode);
        var replaced = await RowAsync(id);
        Assert.Equal(("555-777-4321", null, null, null), (replaced.Phone, replaced.Email, replaced.DateOfBirth, replaced.EmergencyContactName));
        Assert.Equal("phone", Assert.Single((await JsonAsync(await admin.SendAsync(HttpMethod.Put, $"/api/config/staff/{id}",
            new SaveStaffRequest("Priya", null, "Shah", null, new StaffPrivateFields(" ", null, null, null), Convert.ToBase64String(replaced.RowVersion)))))
            .GetProperty("fieldErrors").EnumerateObject()).Name);

        // No audit row carries a private value.
        var details = await WithDbAsync(db => db.AuditLogEntries.AsNoTracking().Select(a => a.Details + " " + a.Reason).ToListAsync());
        Assert.DoesNotContain(details, d => d.Contains(SecretPhone) || d.Contains("555-777-4321") || d.Contains(SecretEmail) || d.Contains("1985-06-15") || d.Contains("Sam Next"));
        Assert.Contains(details, d => d.Contains("Staff profile updated:") && d.Contains("Phone"));
    }

    [Fact]
    public async Task Routes_that_show_staff_to_other_staff_return_no_new_field()
    {
        await SeedAccountAsync("admin.sp4", Role.Admin, "Admin Sp Four");
        var admin = await SignInAsync("admin.sp4");
        var id = await CreateAsync(admin, Full("Dee", null, "Ntist", "dee.ntist", "Dentist"), "sp4-a");
        Assert.True((await admin.SendAsync(HttpMethod.Post, "/api/config/providers", new SaveProviderRequest(id, null, null, "GEN"))).IsSuccessStatusCode);

        foreach (var url in new[] { "/api/config/providers", "/api/config/scheduling", "/api/auth/users", "/api/auth/whoami" })
        {
            var raw = await admin.Client.GetStringAsync(url);
            Assert.DoesNotContain(SecretPhone, raw);
            Assert.DoesNotContain(SecretEmail, raw);
            Assert.DoesNotContain("Sam Next", raw);
            Assert.DoesNotContain("emergencyContact", raw, StringComparison.OrdinalIgnoreCase);
        }
    }

    // ---------- legacy profiles and "My profile" ----------

    [Fact]
    public async Task A_legacy_profile_works_through_the_unchanged_routes_and_completing_it_never_renames_it()
    {
        var linked = await SeedAccountAsync("admin.sp5", Role.Admin, "Dr Legacy Admin");
        var admin = await SignInAsync("admin.sp5");
        var legacy = await SeedLegacyProfileAsync("Old Name Kept");
        string Version(StaffProfile s) => Convert.ToBase64String(s.RowVersion);

        var view = await JsonAsync(await admin.Client.GetAsync($"/api/config/staff/{legacy}"));
        Assert.False(view.GetProperty("profileComplete").GetBoolean());
        Assert.True(view.GetProperty("displayNameKept").GetBoolean());
        Assert.Equal(["firstName", "lastName", "phone"], view.GetProperty("missingFields").EnumerateArray().Select(e => e.GetString()).ToArray());

        Assert.Equal(HttpStatusCode.OK, (await admin.SendAsync(HttpMethod.Put, $"/api/config/staff/{legacy}/prescriber",
            new SavePrescriberDetailsRequest("DDS", null, null, "1234567893", Version(await RowAsync(legacy))))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await admin.SendAsync(HttpMethod.Put, $"/api/config/staff/{legacy}/active", new SetActiveRequest(false, Version(await RowAsync(legacy))))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await admin.SendAsync(HttpMethod.Put, $"/api/config/staff/{legacy}/active", new SetActiveRequest(true, Version(await RowAsync(legacy))))).StatusCode);
        var login = await admin.SendAsync(HttpMethod.Post, $"/api/config/staff/{legacy}/legacy-login", new { username = "old.name", role = "FrontDesk" }, "sp5-login");
        Assert.Equal(HttpStatusCode.Created, login.StatusCode);

        var completed = await admin.SendAsync(HttpMethod.Put, $"/api/config/staff/{legacy}",
            new SaveStaffRequest("Olivia", null, "Newname", null, new StaffPrivateFields("555-010-0100", null, null, null), Version(await RowAsync(legacy))));
        Assert.Equal(HttpStatusCode.OK, completed.StatusCode);
        var done = await JsonAsync(completed);
        Assert.Equal(("Old Name Kept", true, true), (done.GetProperty("displayName").GetString(), done.GetProperty("profileComplete").GetBoolean(),
            done.GetProperty("displayNameKept").GetBoolean()));
        var again = await admin.SendAsync(HttpMethod.Put, $"/api/config/staff/{legacy}", new SaveStaffRequest("Olive", null, "Other", null, null, Version(await RowAsync(legacy))));
        Assert.Equal("Old Name Kept", (await JsonAsync(again)).GetProperty("displayName").GetString());
        Assert.Equal("1234567893", (await RowAsync(legacy)).Npi);

        // "My profile": the signed-in person's own linked profile, private fields included; no profile -> 404.
        var mine = await JsonAsync(await admin.Client.GetAsync("/api/me/staff-profile"));
        Assert.Equal("Dr Legacy Admin", mine.GetProperty("displayName").GetString());
        Assert.True(mine.TryGetProperty("private", out _));
        Assert.Equal(await WithDbAsync(db => db.StaffProfiles.Where(s => s.UserAccountId == linked).Select(s => s.Id).SingleAsync()), mine.GetProperty("id").GetGuid());
        await SeedAccountAsync("noprofile.sp5", Role.Admin);
        var none = await SignInAsync("noprofile.sp5");
        var missing = await none.Client.GetAsync("/api/me/staff-profile");
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
        Assert.Equal("no_staff_profile", await ErrorAsync(missing));
        Assert.Equal(HttpStatusCode.NotFound, (await none.Client.GetAsync("/api/me/staff-profile/photo")).StatusCode);
        Assert.Contains((await admin.SendAsync(HttpMethod.Put, "/api/me/staff-profile", new { })).StatusCode, new[] { HttpStatusCode.MethodNotAllowed, HttpStatusCode.NotFound });
    }
}
