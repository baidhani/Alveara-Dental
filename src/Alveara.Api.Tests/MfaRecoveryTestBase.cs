using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Alveara.Api.Tests;

/// <summary>ALV-N033 tests: a practice clock that runs with real time plus an adjustable offset (the 30-minute binding and the 24-hour code use it).</summary>
public sealed class OffsetTestClock : IPracticeClock
{
    private readonly IPracticeClock _real = SchedulingTestSupport.Clock;
    public TimeSpan Offset { get; set; }
    public TimeZoneInfo PracticeTimeZone => _real.PracticeTimeZone;
    public DateTimeOffset UtcNow => DateTimeOffset.UtcNow + Offset;
    public DateTimeOffset ToPracticeLocal(DateTimeOffset utcInstant) => _real.ToPracticeLocal(utcInstant);
    public DateTimeOffset FromPracticeLocal(DateTime localTime, LocalTimeAmbiguityPolicy ambiguityPolicy = LocalTimeAmbiguityPolicy.Reject) => _real.FromPracticeLocal(localTime, ambiguityPolicy);
}

/// <summary>
/// ALV-N033 (brief 10.1): the shared host and helpers for the MFA recovery API tests. Each test class instance gets its own database clone and host. The
/// <see cref="MfaRecoveryService"/> is built per request with the hooks held here, so a test can inject a fault inside the real HTTP path.
/// The world: the Deployment Administrator, an ordinary Administrator (the usual actor), the Practice Owner's login (an Administrator), another Administrator, and a
/// staff target (Hygienist) - all with an active authenticator - plus a staff account with no MFA.
/// </summary>
public abstract class MfaRecoveryTestBase : IAsyncLifetime
{
    protected const string Password = "Recovery-Test-Pass-1";
    protected const string Reason = "DeviceLostOrStolen";
    protected const string Method = "InPersonPhotoId";
    protected readonly TestDatabaseFixture Fixture = new();
    private protected readonly CapturingLoggerProvider Logs = new();   // the provider is internal to the test assembly
    protected readonly OffsetTestClock Clock = new();
    protected WebApplicationFactory<Program> Factory = null!;
    protected World W = null!;

    /// <summary>Set by a test to run inside the verify transaction before the session-row insert (brief 10.1, commit before cookie).</summary>
    protected Func<Task>? VerifyHook;
    /// <summary>Set by a test to run inside a reset/reissue transaction before its save (brief 5.5, injected fault).</summary>
    protected Func<Task>? AdministratorActionHook;
    /// <summary>Set by a test to run in verify before its transaction (verify-versus-reissue race).</summary>
    protected Func<Task>? VerifyStartHook;
    /// <summary>Set by a test to run after the administrator's step-up, before the action's transaction (actor factor change).</summary>
    protected Func<Task>? AfterStepUpHook;

    public sealed record World(Guid Deploy, string DeploySecret, Guid Admin, string AdminSecret, Guid Owner, Guid OtherAdmin, Guid Staff, string StaffSecret, Guid NoMfa);

    public async Task InitializeAsync()
    {
        // ALV-N028 U-142: setup after the fixture runs inside the owner wrapper, so a failing setup removes the clone.
        await Fixture.InitializeOwnerAsync(async () =>
        {
            Factory = new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
            {
                b.UseSetting("ConnectionStrings:Alveara", Fixture.ConnectionString);
                b.UseSetting("AuthAttemptRateLimit:PermitLimit", "500");
                b.ConfigureLogging(l => l.AddProvider(Logs));
                b.ConfigureTestServices(s =>
                {
                    s.AddSingleton<IPracticeClock>(Clock);
                    s.AddScoped(sp => new MfaRecoveryService(sp.GetRequiredService<AlveraDbContext>(), sp.GetRequiredService<AccountService>(),
                        sp.GetRequiredService<ILogger<MfaRecoveryService>>(), Clock)
                    {
                        BeforeVerifySessionInsert = VerifyHook is null ? null : () => VerifyHook(),
                        BeforeAdministratorActionSave = AdministratorActionHook is null ? null : () => AdministratorActionHook(),
                        BeforeVerifyTransaction = VerifyStartHook is null ? null : () => VerifyStartHook(),
                        AfterActorStepUp = AfterStepUpHook is null ? null : () => AfterStepUpHook(),
                    });
                });
            });
            W = await WorldAsync();
        });
    }

    public async Task DisposeAsync() { await Factory.DisposeAsync(); await Fixture.DisposeAsync(); }

    // ---------- data ----------

    protected async Task<T> WithDbAsync<T>(Func<AlveraDbContext, Task<T>> work)
    {
        using var scope = Factory.Services.CreateScope();
        return await work(scope.ServiceProvider.GetRequiredService<AlveraDbContext>());
    }

    protected Task<Guid> SeedAsync(string username, Role role, AccountKind kind = AccountKind.Staff, bool withStaff = true, bool mustChangePassword = false, bool disabled = false) =>
        WithDbAsync(async db =>
        {
            var account = new UserAccount
            {
                Id = Guid.NewGuid(), Username = username, PasswordHash = Pbkdf2PasswordHasher.Hash(Password), Role = role, AccountKind = kind,
                MustChangePassword = mustChangePassword, IsDisabled = disabled, CreatedAtUtc = DateTimeOffset.UtcNow,
            };
            db.UserAccounts.Add(account);
            if (withStaff)
                db.StaffProfiles.Add(new StaffProfile { Id = Guid.NewGuid(), DisplayName = $"Name of {username}", UserAccountId = account.Id, IsActive = true, CreatedAtUtc = DateTimeOffset.UtcNow });
            await db.SaveChangesAsync();
            return account.Id;
        });

    /// <summary>Enrols MFA through the real service; returns the base32 secret.</summary>
    protected async Task<string> EnableMfaAsync(Guid account)
    {
        using var scope = Factory.Services.CreateScope();
        var accounts = scope.ServiceProvider.GetRequiredService<AccountService>();
        var (secret, _) = await accounts.BeginMfaEnrollmentAsync(account);
        await accounts.ConfirmMfaEnrollmentAsync(account, CodeFor(secret));
        return secret;
    }

    private async Task<World> WorldAsync()
    {
        var deploy = await SeedAsync("deploy.r", Role.Admin, AccountKind.DeploymentAdministrator, withStaff: false);
        var admin = await SeedAsync("admin.r", Role.Admin);
        var owner = await SeedAsync("owner.r", Role.Admin);
        var other = await SeedAsync("other.r", Role.Admin);
        var staff = await SeedAsync("staff.r", Role.Hygienist);
        var noMfa = await SeedAsync("nomfa.r", Role.FrontDesk);
        using (var scope = Factory.Services.CreateScope())
        {
            var ownerStaff = await WithDbAsync(db => db.StaffProfiles.Where(s => s.UserAccountId == owner).Select(s => s.Id).SingleAsync());
            await scope.ServiceProvider.GetRequiredService<PracticeOwnerService>().DesignateInitialAsync(ownerStaff, true, deploy, CancellationToken.None);
        }
        var deploySecret = await EnableMfaAsync(deploy);
        var adminSecret = await EnableMfaAsync(admin);
        await EnableMfaAsync(owner);
        await EnableMfaAsync(other);
        var staffSecret = await EnableMfaAsync(staff);
        return new World(deploy, deploySecret, admin, adminSecret, owner, other, staff, staffSecret, noMfa);
    }

    protected static string CodeFor(string base32) => Totp.GenerateCodeForTests(Totp.FromBase32(base32));

    // ---------- HTTP ----------

    protected sealed record Session(HttpClient Client, string Csrf)
    {
        public Task<HttpResponseMessage> PostAsync(string url, object? body = null)
        {
            var request = new HttpRequestMessage(HttpMethod.Post, url) { Content = JsonContent.Create(body ?? new { }) };
            request.Headers.Add("X-CSRF-Token", Csrf);
            return Client.SendAsync(request);
        }

        public Task<HttpResponseMessage> PostWithoutCsrfAsync(string url, object? body = null) => Client.PostAsJsonAsync(url, body ?? new { });
    }

    /// <summary>Signs in; when the account has MFA, completes the challenge with <paramref name="base32"/>.</summary>
    protected async Task<Session> SignInAsync(string username, string? base32 = null, string password = Password)
    {
        var client = Factory.CreateClient();
        var login = await client.PostAsJsonAsync("/api/auth/login", new { username, password });
        if (login.StatusCode == HttpStatusCode.Accepted)
        {
            Assert.NotNull(base32);
            var token = (await JsonAsync(login)).GetProperty("challengeToken").GetString()!;
            login = await client.PostAsJsonAsync("/api/auth/mfa/challenge", new { challengeToken = token, code = CodeFor(base32!) });
        }
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        return new Session(client, await CsrfAsync(client));
    }

    protected static async Task<string> CsrfAsync(HttpClient client)
    {
        var response = await client.GetAsync("/api/auth/csrf-token");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await JsonAsync(response)).GetProperty("token").GetString()!;
    }

    protected Task<Session> AdminAsync() => SignInAsync("admin.r", W.AdminSecret);
    protected Task<Session> DeployAsync() => SignInAsync("deploy.r", W.DeploySecret);

    protected static object Body(string? secret, string? password = Password, string? reason = Reason, string? method = Method, string? code = null) =>
        new { currentPassword = password, mfaCode = code ?? (secret is null ? null : CodeFor(secret)), reasonCode = reason, verificationMethod = method };

    protected Task<HttpResponseMessage> ResetAsync(Session actor, Guid target, string? actorSecret) => actor.PostAsync($"/api/auth/{target}/mfa/reset", Body(actorSecret));
    protected Task<HttpResponseMessage> ReissueAsync(Session actor, Guid target, string? actorSecret) => actor.PostAsync($"/api/auth/{target}/mfa/recovery/reissue", Body(actorSecret));
    protected static Task<HttpResponseMessage> VerifyAsync(Session employee, string code) => employee.PostAsync("/api/auth/mfa/recovery/verify", new { code });

    /// <summary>Resets the staff target as the ordinary Administrator; returns the one-time code.</summary>
    protected async Task<string> ResetStaffAsync()
    {
        var response = await ResetAsync(await AdminAsync(), W.Staff, W.AdminSecret);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await JsonAsync(response);
        Assert.True(body.GetProperty("changed").GetBoolean());
        return body.GetProperty("recoveryCode").GetString()!;
    }

    protected static async Task<JsonElement> JsonAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();
    protected static async Task<string?> ErrorAsync(HttpResponseMessage r) => (await JsonAsync(r)).GetProperty("error").GetString();

    protected static async Task AssertErrorAsync(HttpResponseMessage r, HttpStatusCode status, string error)
    {
        Assert.Equal(status, r.StatusCode);
        Assert.Equal(error, await ErrorAsync(r));
    }

    // ---------- state ----------

    /// <summary>Everything a refused action must leave unchanged on the target (brief 6: fields, codes, handoffs, stamp, sessions).</summary>
    protected sealed record TargetState(Guid Stamp, bool MfaEnabled, string? Secret, string? Pending, bool MustEnroll, bool InRecovery, int Codes, string Handoffs, int OpenSessions);

    protected Task<TargetState> StateAsync(Guid id) => WithDbAsync(async db =>
    {
        var u = await db.UserAccounts.AsNoTracking().SingleAsync(x => x.Id == id);
        var handoffs = await db.MfaRecoveryHandoffs.AsNoTracking().Where(h => h.UserAccountId == id).OrderBy(h => h.IssuedAtUtc)
            .Select(h => $"{h.Id}:{h.FailedAttempts}:{h.VerifiedAtUtc}:{h.CompletedAtUtc}:{h.VoidedAtUtc}").ToListAsync();
        return new TargetState(u.SecurityStamp, u.MfaEnabled, u.MfaSecretProtected, u.PendingMfaSecretProtected, u.MustEnrollMfa, u.MfaRecoveryRequired,
            await db.Set<MfaRecoveryCode>().CountAsync(c => c.UserAccountId == id), string.Join(",", handoffs),
            await db.AuditSessions.CountAsync(s => s.UserId == id && s.EndedAtUtc == null));
    });

    protected Task<int> AuditCountAsync(string eventType, Guid? target = null) =>
        WithDbAsync(db => db.AuditLogEntries.CountAsync(a => a.EventType == eventType && (target == null || a.TargetUserAccountId == target)));

    protected Task<int> FailedAttemptsAsync(Guid id) => WithDbAsync(db => db.UserAccounts.Where(u => u.Id == id).Select(u => u.FailedLoginAttempts).SingleAsync());

    protected Task<List<MfaRecoveryHandoff>> HandoffsAsync(Guid id) =>
        WithDbAsync(db => db.MfaRecoveryHandoffs.AsNoTracking().Where(h => h.UserAccountId == id).OrderBy(h => h.IssuedAtUtc).ToListAsync());

    protected Task<int> AllAuditCountAsync() => WithDbAsync(db => db.AuditLogEntries.CountAsync());
}
