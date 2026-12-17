using System.Net;
using System.Net.Http.Json;
using System.Reflection;
using System.Text.Json;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Controllers;
using Alveara.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N030-C02 Stage 2 (brief 19.5, 19.6): the MFA enrolment gate for a newly created or recovered Deployment Administrator.
/// <list type="bullet">
/// <item>S39: first-run setup, recovery-create and recovery-reset set <c>MustEnrollMfa</c>; a Staff account and an existing Deployment Administrator never get it.</item>
/// <item>S49: for each of the three, on the real endpoints: <c>permissions</c> reports the flag, a CSRF token is issued, a protected route answers 403
/// <c>mfa_enrollment_required</c>, sign-out works, an anonymous route is unchanged, one refusal row per session, enrol and confirm clear the gate. The attribute set
/// is exactly the five frozen actions.</item>
/// <item>S50: a wrong code keeps the flag and the gate; two concurrent confirmations clear it once.</item>
/// </list>
/// </summary>
public class MfaEnrollmentGateTests : IAsyncLifetime
{
    private const string Password = "Deployment-Admin-Pass-1";
    private readonly TestDatabaseFixture _fixture = new();
    private readonly CapturingLoggerProvider _logs = new();
    private WebApplicationFactory<Program> _factory = null!;

    public async Task InitializeAsync()
    {
        // ALV-N028 U-142: setup after the fixture runs inside the owner wrapper, so a failing setup removes the clone.
        await _fixture.InitializeOwnerAsync(() =>
        {
            // Created now, started lazily by the first request or service lookup: a test that runs first-run setup does so on the database before the host starts.
            _factory = new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
            {
                b.UseSetting("ConnectionStrings:Alveara", _fixture.ConnectionString);
                b.UseSetting("AuthAttemptRateLimit:PermitLimit", "500");
                b.UseSetting("SetupAttemptRateLimit:PermitLimit", "500");
                b.ConfigureLogging(l => l.AddProvider(_logs));
            });
            return Task.CompletedTask;
        });
    }

    public async Task DisposeAsync() { await _factory.DisposeAsync(); await _fixture.DisposeAsync(); }

    // ---------- helpers ----------

    private async Task<T> WithDbAsync<T>(Func<AlveraDbContext, Task<T>> work)
    {
        using var scope = _factory.Services.CreateScope();
        return await work(scope.ServiceProvider.GetRequiredService<AlveraDbContext>());
    }

    private Task<bool> FlagAsync(Guid id) => WithDbAsync(db => db.UserAccounts.Where(u => u.Id == id).Select(u => u.MustEnrollMfa).SingleAsync());

    /// <summary>First-run setup through the real service, on a never-set-up database, before the host starts (as the product does it, then restarts).</summary>
    private async Task<Guid> CreateBySetupAsync(string username)
    {
        await _fixture.ClearSetupCompletedAsync();
        await using var db = _fixture.CreateContext();
        var service = new DeploymentSetupService(db, new TestClock(DateTimeOffset.UtcNow));
        var token = (await service.IssueTokenAsync(default)).Token;
        return (await service.CompleteAsync(token, username, Password, default)).Id;
    }

    private async Task<string> RecoveryTokenAsync()
    {
        var output = new StringWriter();
        Assert.Equal(0, await RecoveryCommand.RunAsync(_factory.Services, output, new StringWriter(), "http://localhost:5173/recovery"));
        return output.ToString().Split('\n').Select(l => l.Trim()).Single(l => l.Length == 64 && l.All(Uri.IsHexDigit));
    }

    private async Task<Guid> RecoverAsync(string username)
    {
        var response = await _factory.CreateClient().PostAsJsonAsync("/api/recovery/deployment-administrator", new { token = await RecoveryTokenAsync(), username, newPassword = Password });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await WithDbAsync(db => db.UserAccounts.Where(u => u.AccountKind == AccountKind.DeploymentAdministrator).Select(u => u.Id).SingleAsync());
    }

    /// <summary>An existing Deployment Administrator (as from before this change: the flag at its default) plus a second Administrator.</summary>
    private Task<Guid> SeedDeploymentAdministratorAsync(string username) => WithDbAsync(async db =>
    {
        var account = new UserAccount
        {
            Id = Guid.NewGuid(), Username = username, PasswordHash = Pbkdf2PasswordHasher.Hash(Password), Role = Role.Admin,
            AccountKind = AccountKind.DeploymentAdministrator, CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.UserAccounts.Add(account);
        db.UserAccounts.Add(new UserAccount { Id = Guid.NewGuid(), Username = "backup.admin", PasswordHash = Pbkdf2PasswordHasher.Hash(Password), Role = Role.Admin, CreatedAtUtc = DateTimeOffset.UtcNow });
        await db.SaveChangesAsync();
        return account.Id;
    });

    private async Task<HttpClient> SignInAsync(string username)
    {
        var client = _factory.CreateClient();
        var login = await client.PostAsJsonAsync("/api/auth/login", new { username, password = Password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        return client;
    }

    private static async Task<string> CsrfAsync(HttpClient client)
    {
        var response = await client.GetAsync("/api/auth/csrf-token");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;
    }

    private static Task<HttpResponseMessage> PostAsync(HttpClient client, string url, string csrf, object? body = null, string? idempotencyKey = null)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, url) { Content = JsonContent.Create(body ?? new { }) };
        request.Headers.Add("X-CSRF-Token", csrf);
        if (idempotencyKey is not null) request.Headers.Add("Idempotency-Key", idempotencyKey);
        return client.SendAsync(request);
    }

    private static async Task<bool> MustEnrollAsync(HttpClient client)
    {
        var response = await client.GetAsync("/api/auth/permissions");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("mustEnrollMfa").GetBoolean();
    }

    private static async Task AssertGatedAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal("mfa_enrollment_required", (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("error").GetString());
    }

    private static async Task<string> EnrollAsync(HttpClient client, string csrf)
    {
        var enrolled = await PostAsync(client, "/api/auth/mfa/enroll", csrf);
        Assert.Equal(HttpStatusCode.OK, enrolled.StatusCode);
        return (await enrolled.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("base32Secret").GetString()!;
    }

    private static string CodeFor(string base32) => Totp.GenerateCodeForTests(Totp.FromBase32(base32));

    private Task<int> RefusalRowsAsync() => WithDbAsync(db => db.AuditLogEntries.CountAsync(a => a.EventType == AuditEventTypes.MfaEnrollmentRequiredRefusal));

    /// <summary>S49 on the real endpoints, for one gated Deployment Administrator.</summary>
    private async Task<string> GatedFlowAsync(string username, Guid id)
    {
        Assert.True(await FlagAsync(id));
        var client = await SignInAsync(username);
        Assert.True(await MustEnrollAsync(client));                                                        // allowed 1: permissions
        var csrf = await CsrfAsync(client);                                                                // allowed 2: csrf-token

        var anonymousBaseline = await _factory.CreateClient().GetAsync("/api/setup/status");
        var anonymousGated = await client.GetAsync("/api/setup/status");                                   // an anonymous route, called by the gated session
        Assert.Equal(anonymousBaseline.StatusCode, anonymousGated.StatusCode);
        Assert.Equal(await anonymousBaseline.Content.ReadAsStringAsync(), await anonymousGated.Content.ReadAsStringAsync());

        var rowsBefore = await RefusalRowsAsync();
        await AssertGatedAsync(await client.GetAsync("/api/auth/users"));
        await AssertGatedAsync(await client.GetAsync("/api/patients"));
        await AssertGatedAsync(await PostAsync(client, "/api/config/staff-members", csrf, TestStaffFields.Request("Gated Try", null, "gated.try", "FrontDesk"), "gated-try"));
        Assert.Equal(rowsBefore + 1, await RefusalRowsAsync());                                            // one row for this session, not one per request
        Assert.False(await WithDbAsync(db => db.UserAccounts.AnyAsync(u => u.Username == "gated.try")));

        // allowed 5: a second gated session signs out
        var other = await SignInAsync(username);
        Assert.Equal(HttpStatusCode.OK, (await PostAsync(other, "/api/auth/logout", await CsrfAsync(other))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await other.GetAsync("/api/auth/permissions")).StatusCode);

        var secret = await EnrollAsync(client, csrf);                                                      // allowed 3: enroll (no current password: no factor yet)
        Assert.Equal(HttpStatusCode.OK, (await PostAsync(client, "/api/auth/mfa/confirm", csrf, new { code = CodeFor(secret) })).StatusCode);   // allowed 4

        Assert.False(await FlagAsync(id));
        Assert.False(await MustEnrollAsync(client));
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/auth/users")).StatusCode);          // the same (re-issued) session is no longer gated
        Assert.DoesNotContain(_logs.Entries, e => e.Message.Contains(Password) || e.Message.Contains(secret));
        return secret;
    }

    // ---------- the frozen allowlist ----------

    [Fact]
    public void S49_the_allowed_set_is_exactly_the_five_frozen_actions()
    {
        var allowed = typeof(Program).Assembly.GetTypes()
            .Where(t => typeof(ControllerBase).IsAssignableFrom(t) && !t.IsAbstract)
            .SelectMany(t => t.GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly)
                .Where(m => m.GetCustomAttribute<AllowedWhileMfaEnrollmentRequiredAttribute>() is not null)
                .Select(m => $"{t.Name}.{m.Name}"))
            .OrderBy(n => n, StringComparer.Ordinal).ToArray();
        Assert.Equal(new[]
        {
            // ALV-N033: the same five actions; enrol and confirm moved unchanged to MfaEnrollmentController (AuthController was over the 500-line ceiling)
            "AuthController.GetCsrfToken", "AuthController.Logout", "AuthController.MyPermissions", "MfaEnrollmentController.ConfirmMfa", "MfaEnrollmentController.EnrollMfa",
        }, allowed);
    }

    // ---------- S39 + S49 per population ----------

    [Fact]
    public async Task S39_S49_a_Deployment_Administrator_created_by_first_run_setup_is_gated_until_it_enrols()
    {
        var id = await CreateBySetupAsync("deploy.setup");
        await GatedFlowAsync("deploy.setup", id);
    }

    [Fact]
    public async Task S39_S49_a_Deployment_Administrator_created_by_recovery_is_gated_until_it_enrols()
    {
        Assert.False(await WithDbAsync(db => db.UserAccounts.AnyAsync(u => u.AccountKind == AccountKind.DeploymentAdministrator)));
        var id = await RecoverAsync("deploy.created");
        await GatedFlowAsync("deploy.created", id);
    }

    [Fact]
    public async Task S39_S49_a_Deployment_Administrator_reset_by_recovery_is_gated_until_it_enrols_and_a_new_staff_account_never_is()
    {
        var id = await SeedDeploymentAdministratorAsync("deploy.reset");
        Assert.False(await FlagAsync(id));                                                                  // an existing Deployment Administrator: not forced
        var existing = await SignInAsync("deploy.reset");
        Assert.False(await MustEnrollAsync(existing));
        Assert.Equal(HttpStatusCode.OK, (await existing.GetAsync("/api/auth/users")).StatusCode);

        Assert.Equal(id, await RecoverAsync("deploy.reset"));
        var secret = await GatedFlowAsync("deploy.reset", id);

        // Now ungated and an Administrator: a staff account it adds never gets the flag (it gets the forced password change instead).
        var admin = await SignInWithCodeAsync("deploy.reset", secret);
        var added = await PostAsync(admin, "/api/config/staff-members", await CsrfAsync(admin), TestStaffFields.Request("Pat Lee", "Front desk", "pat.lee", "FrontDesk"), "add-pat");
        Assert.Equal(HttpStatusCode.Created, added.StatusCode);
        var staff = await WithDbAsync(db => db.UserAccounts.AsNoTracking().SingleAsync(u => u.Username == "pat.lee"));
        Assert.Equal((AccountKind.Staff, false, true), (staff.AccountKind, staff.MustEnrollMfa, staff.MustChangePassword));
    }

    /// <summary>Signs in an account that now has MFA: the password, then a code from the key it enrolled.</summary>
    private async Task<HttpClient> SignInWithCodeAsync(string username, string base32Secret)
    {
        var client = _factory.CreateClient();
        var login = await client.PostAsJsonAsync("/api/auth/login", new { username, password = Password });
        var challenge = (await login.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("challengeToken").GetString()!;
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/auth/mfa/challenge", new MfaChallengeRequest(challenge, CodeFor(base32Secret)))).StatusCode);
        return client;
    }

    // ---------- S50 ----------

    [Fact]
    public async Task S50_a_wrong_code_keeps_the_flag_and_the_gate_and_two_concurrent_confirmations_clear_it_once()
    {
        var id = await RecoverAsync("deploy.s50");
        var client = await SignInAsync("deploy.s50");
        var csrf = await CsrfAsync(client);
        var secret = await EnrollAsync(client, csrf);

        var right = CodeFor(secret);
        var wrong = right == "000000" ? "111111" : "000000";
        var refused = await PostAsync(client, "/api/auth/mfa/confirm", csrf, new { code = wrong });
        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
        Assert.True(await FlagAsync(id));
        Assert.True(await MustEnrollAsync(client));
        await AssertGatedAsync(await client.GetAsync("/api/auth/users"));

        // Two sessions confirm the same pending factor at once: exactly one wins; the flag is cleared once; MFA is enabled once.
        var second = await SignInAsync("deploy.s50");
        var secondCsrf = await CsrfAsync(second);
        var results = await Task.WhenAll(
            PostAsync(client, "/api/auth/mfa/confirm", csrf, new { code = right }),
            PostAsync(second, "/api/auth/mfa/confirm", secondCsrf, new { code = right }));
        Assert.Equal(1, results.Count(r => r.StatusCode == HttpStatusCode.OK));
        Assert.False(await FlagAsync(id));
        Assert.Equal(1, await WithDbAsync(db => db.AuditLogEntries.CountAsync(a => a.EventType == AuditEventTypes.MfaEnabled && a.TargetUserAccountId == id)));
    }

    // ---------- R02-01: one refusal row per session under concurrency ----------

    private const int ConcurrentRequests = 8;
    private const int Rounds = 10;

    /// <summary>Releases <see cref="ConcurrentRequests"/> protected requests of one session at the same moment and returns every response.</summary>
    internal static async Task<HttpResponseMessage[]> ReleaseTogetherAsync(HttpClient client, string url)
    {
        var start = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var requests = Enumerable.Range(0, ConcurrentRequests).Select(async _ => { await start.Task; return await client.GetAsync(url); }).ToArray();
        start.SetResult();
        return await Task.WhenAll(requests);
    }

    [Fact]
    public async Task R02_01_concurrent_requests_of_one_gated_session_are_all_refused_and_audited_exactly_once()
    {
        await RecoverAsync("deploy.concurrent");
        for (var round = 0; round < Rounds; round++)
        {
            var client = await SignInAsync("deploy.concurrent");                       // a new session each round
            var before = await RefusalRowsAsync();
            var responses = await ReleaseTogetherAsync(client, "/api/auth/users");
            foreach (var response in responses) await AssertGatedAsync(response);
            Assert.Equal(before + 1, await RefusalRowsAsync());                       // exactly one row for this session
        }
        Assert.Equal(Rounds, await RefusalRowsAsync());
        Assert.DoesNotContain(_logs.Entries, e => e.Message.Contains("mfa_enrollment_gate_audit_failed"));
    }

    [Fact]
    public async Task R02_01_when_the_audit_lock_cannot_be_had_the_request_is_still_refused_and_the_failure_is_logged()
    {
        await RecoverAsync("deploy.locked");
        var client = await SignInAsync("deploy.locked");
        await AssertGatedAsync(await client.GetAsync("/api/auth/users"));
        var sessionKey = await WithDbAsync(db => db.AuditLogEntries.Where(a => a.EventType == AuditEventTypes.MfaEnrollmentRequiredRefusal).Select(a => a.TargetUserAccountId).SingleAsync());

        // Another connection holds this session's lock, so the gate's audit step times out.
        await using var holder = _fixture.CreateContext();
        await using var held = await holder.Database.BeginTransactionAsync();
        var resource = $"alveara.gate-refusal:{AuditEventTypes.MfaEnrollmentRequiredRefusal}:{sessionKey:N}";
        // ToListAsync, not SingleAsync: EF cannot compose a query over a DECLARE/EXEC batch.
        Assert.Equal(0, (await holder.Database.SqlQuery<int>(
            $"DECLARE @r int; EXEC @r = sp_getapplock @Resource = {resource}, @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 0; SELECT @r AS [Value]").ToListAsync()).Single());

        await AssertGatedAsync(await client.GetAsync("/api/auth/users"));                // still 403 mfa_enrollment_required
        Assert.Contains(_logs.Entries, e => e.Message.Contains("mfa_enrollment_gate_audit_failed") && e.Message.Contains("LockTimeoutException"));
        await held.RollbackAsync();
        Assert.Equal(1, await RefusalRowsAsync());
    }
}
