using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 (U-047, Amendment A2): the HTTP boundary. POST /api/auth/{userId}/temporary-password/reissue needs a session, the CSRF token and
/// IssuePasswordResets; answers once with no-store; refuses an established account with 409 <c>temporary_password_not_pending</c>. Sign-in with a correct
/// expired temporary password is 403 <c>temporary_password_expired</c>, a wrong one the generic 401. Security Administration's list carries the expiry. No
/// later response and no log line contains a temporary password.
/// </summary>
public class TemporaryPasswordReissueApiTests : IAsyncLifetime
{
    private const string Password = "Seeded-Password-1";
    private readonly TestDatabaseFixture _fixture = new();
    private readonly CapturingLoggerProvider _logs = new();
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
                b.ConfigureLogging(l => l.AddProvider(_logs));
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

    private Task<Guid> SeedAccountAsync(string username, Role role, bool mustChange = false, DateTimeOffset? expires = null, string password = Password) => WithDbAsync(async db =>
    {
        var account = new UserAccount
        {
            Id = Guid.NewGuid(), Username = username, PasswordHash = Pbkdf2PasswordHasher.Hash(password), Role = role, CreatedAtUtc = DateTimeOffset.UtcNow,
            MustChangePassword = mustChange, TemporaryPasswordExpiresAtUtc = expires,
        };
        db.UserAccounts.Add(account);
        await db.SaveChangesAsync();
        return account.Id;
    });

    private sealed record Session(HttpClient Client, string Csrf)
    {
        public Task<HttpResponseMessage> PostAsync(string url, bool withCsrf = true)
        {
            var request = new HttpRequestMessage(HttpMethod.Post, url);
            if (withCsrf) request.Headers.Add("X-CSRF-Token", Csrf);
            return Client.SendAsync(request);
        }
    }

    private async Task<Session> SignInAsync(string username)
    {
        var client = _factory.CreateClient();
        var login = await client.PostAsJsonAsync("/api/auth/login", new { username, password = Password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var csrf = (await (await client.GetAsync("/api/auth/csrf-token")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;
        return new Session(client, csrf);
    }

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    [Fact]
    public async Task An_administrator_reissues_once_with_no_store_and_the_value_appears_nowhere_afterwards()
    {
        await SeedAccountAsync("admin.reissue", Role.Admin);
        var target = await SeedAccountAsync("pending.pat", Role.FrontDesk, mustChange: true, expires: DateTimeOffset.UtcNow.AddHours(-1));
        var admin = await SignInAsync("admin.reissue");

        var response = await admin.PostAsync($"/api/auth/{target}/temporary-password/reissue");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("no-store", response.Headers.CacheControl!.ToString());
        var body = await JsonAsync(response);
        var value = body.GetProperty("temporaryPassword").GetString()!;
        Assert.Matches(TemporaryPasswordGeneratorTests.Format, value);
        var expires = body.GetProperty("temporaryPasswordExpiresAtUtc").GetDateTimeOffset();
        Assert.InRange(expires, DateTimeOffset.UtcNow.AddHours(240).AddMinutes(-2), DateTimeOffset.UtcNow.AddHours(240).AddMinutes(2));

        var list = await (await admin.Client.GetAsync("/api/auth/users")).Content.ReadAsStringAsync();
        Assert.DoesNotContain(value, list);
        var row = JsonDocument.Parse(list).RootElement.EnumerateArray().Single(u => u.GetProperty("id").GetGuid() == target);
        Assert.Equal(expires, row.GetProperty("temporaryPasswordExpiresAtUtc").GetDateTimeOffset());
        Assert.True(row.GetProperty("mustChangePassword").GetBoolean());

        // the new value signs in (and is then held at the forced change); nothing logged or audited it
        var client = _factory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/auth/login", new { username = "pending.pat", password = value })).StatusCode);
        Assert.DoesNotContain(_logs.Entries, e => e.Message.Contains(value, StringComparison.Ordinal));
        Assert.False(await WithDbAsync(db => db.AuditLogEntries.AnyAsync(a => a.Details.Contains(value))));
    }

    [Fact]
    public async Task Reissue_requires_the_CSRF_token_and_IssuePasswordResets_and_refuses_an_established_account()
    {
        await SeedAccountAsync("admin.csrf", Role.Admin);
        await SeedAccountAsync("desk.dana", Role.FrontDesk);
        var pending = await SeedAccountAsync("pending.csrf", Role.Hygienist, mustChange: true, expires: DateTimeOffset.UtcNow.AddHours(10));
        var established = await SeedAccountAsync("settled.sam", Role.Hygienist);
        var hashBefore = await WithDbAsync(db => db.UserAccounts.Where(u => u.Id == pending).Select(u => u.PasswordHash).SingleAsync());

        var admin = await SignInAsync("admin.csrf");
        Assert.NotEqual(HttpStatusCode.OK, (await admin.PostAsync($"/api/auth/{pending}/temporary-password/reissue", withCsrf: false)).StatusCode);
        var desk = await SignInAsync("desk.dana");
        Assert.Equal(HttpStatusCode.Forbidden, (await desk.PostAsync($"/api/auth/{pending}/temporary-password/reissue")).StatusCode);
        Assert.Equal(hashBefore, await WithDbAsync(db => db.UserAccounts.Where(u => u.Id == pending).Select(u => u.PasswordHash).SingleAsync()));

        var refused = await admin.PostAsync($"/api/auth/{established}/temporary-password/reissue");
        Assert.Equal(HttpStatusCode.Conflict, refused.StatusCode);
        Assert.Equal(AccountService.TemporaryPasswordNotPending, (await JsonAsync(refused)).GetProperty("error").GetString());
        Assert.Equal(HttpStatusCode.NotFound, (await admin.PostAsync($"/api/auth/{Guid.NewGuid()}/temporary-password/reissue")).StatusCode);
    }

    [Fact]
    public async Task A_correct_expired_temporary_password_gets_its_own_code_and_a_wrong_one_the_generic_failure()
    {
        await SeedAccountAsync("expired.eve", Role.Assistant, mustChange: true, expires: DateTimeOffset.UtcNow.AddSeconds(-1));
        var client = _factory.CreateClient();

        var expired = await client.PostAsJsonAsync("/api/auth/login", new { username = "expired.eve", password = Password });
        Assert.Equal(HttpStatusCode.Forbidden, expired.StatusCode);
        var body = await JsonAsync(expired);
        Assert.Equal("temporary_password_expired", body.GetProperty("error").GetString());
        Assert.Equal("This temporary password has expired. Ask an administrator to reissue it or issue a password reset.", body.GetProperty("message").GetString());

        var wrong = await client.PostAsJsonAsync("/api/auth/login", new { username = "expired.eve", password = "Wrong-Guess-000" });
        Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);
        Assert.Equal("invalid_credentials", (await JsonAsync(wrong)).GetProperty("error").GetString());
    }
}
