using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Data;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N034 (combined brief rev4, section 3; acceptance 1 and 3 to 6): the wizard progress routes. Only the active Practice Owner may read or change them; every other
/// account (another Administrator, the Deployment Administrator, front desk) is refused with 403 and an audit row, and nothing changes. Start, resume, finish and
/// dismiss are audited once each; a repeated finish is a no-op; progress survives a dismissal and an ownership transfer; concurrent requests leave one consistent row.
/// </summary>
public class PracticeSetupWizardApiTests : IAsyncLifetime
{
    private const string Password = "Seeded-Password-1";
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

    // ---------- helpers ----------

    private async Task<T> WithDbAsync<T>(Func<AlveraDbContext, Task<T>> work)
    {
        using var scope = _factory.Services.CreateScope();
        return await work(scope.ServiceProvider.GetRequiredService<AlveraDbContext>());
    }

    private Task<(Guid Account, Guid Staff)> SeedAsync(string username, Role role, AccountKind kind = AccountKind.Staff, bool withStaff = true) => WithDbAsync(async db =>
    {
        var account = new UserAccount
        {
            Id = Guid.NewGuid(), Username = username, PasswordHash = Pbkdf2PasswordHasher.Hash(Password), Role = role, AccountKind = kind, CreatedAtUtc = DateTimeOffset.UtcNow,
        };
        db.UserAccounts.Add(account);
        var staffId = Guid.Empty;
        if (withStaff)
        {
            staffId = Guid.NewGuid();
            db.StaffProfiles.Add(new StaffProfile { Id = staffId, DisplayName = $"Name of {username}", UserAccountId = account.Id, IsActive = true, CreatedAtUtc = DateTimeOffset.UtcNow });
        }
        await db.SaveChangesAsync();
        return (account.Id, staffId);
    });

    private sealed record Session(HttpClient Client, string Csrf)
    {
        public Task<HttpResponseMessage> GetAsync() => Client.GetAsync("/api/setup-wizard");

        public Task<HttpResponseMessage> ChangeAsync(object body, bool withCsrf = true)
        {
            var request = new HttpRequestMessage(HttpMethod.Put, "/api/setup-wizard") { Content = JsonContent.Create(body) };
            if (withCsrf) request.Headers.Add("X-CSRF-Token", Csrf);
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

    private sealed record World(Guid Deploy, Guid Admin, Guid Desk, (Guid Account, Guid Staff) Owner, (Guid Account, Guid Staff) Next);

    /// <summary>The Deployment Administrator, a plain Administrator, front desk, the designated owner and a second Administrator who can take over.</summary>
    private async Task<World> WorldAsync()
    {
        var deploy = await SeedAsync("deploy.w", Role.Admin, AccountKind.DeploymentAdministrator, withStaff: false);
        var admin = await SeedAsync("admin.w", Role.Admin);
        var desk = await SeedAsync("desk.w", Role.FrontDesk);
        var owner = await SeedAsync("owner.w", Role.Admin);
        var next = await SeedAsync("next.w", Role.Admin);
        using (var scope = _factory.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<PracticeOwnerService>().DesignateInitialAsync(owner.Staff, true, deploy.Account, CancellationToken.None);
        return new World(deploy.Account, admin.Account, desk.Account, owner, next);
    }

    private Task<List<string>> AuditEventsAsync() => WithDbAsync(db => db.AuditLogEntries.AsNoTracking()
        .Where(a => a.EntityType == nameof(PracticeSetupProgress)).OrderBy(a => a.TimestampUtc).Select(a => a.EventType).ToListAsync());

    private Task<PracticeSetupProgress?> RowAsync() => WithDbAsync(db => db.PracticeSetupProgress.AsNoTracking().SingleOrDefaultAsync());

    private static async Task<(string? State, int? Step)> StateAsync(HttpResponseMessage r)
    {
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var body = await JsonAsync(r);
        var step = body.GetProperty("lastStep");
        return (body.GetProperty("state").GetString(), step.ValueKind == JsonValueKind.Null ? null : step.GetInt32());
    }

    // ---------- tests ----------

    [Fact]
    public async Task The_owner_starts_moves_and_reads_back_the_wizard_and_the_start_is_audited_once()
    {
        await WorldAsync();
        var owner = await SignInAsync("owner.w");

        Assert.Equal((PracticeSetupStates.NotStarted, (int?)null), await StateAsync(await owner.GetAsync()));
        Assert.Null(await RowAsync());

        Assert.Equal((PracticeSetupStates.InProgress, (int?)1), await StateAsync(await owner.ChangeAsync(new { action = "visit", step = 1 })));
        Assert.Equal((PracticeSetupStates.InProgress, (int?)4), await StateAsync(await owner.ChangeAsync(new { action = "visit", step = 4 })));
        Assert.Equal((PracticeSetupStates.InProgress, (int?)4), await StateAsync(await owner.ChangeAsync(new { action = "visit", step = 4 })));

        // resume after signing out and in again: the same step comes back
        var again = await SignInAsync("owner.w");
        Assert.Equal((PracticeSetupStates.InProgress, (int?)4), await StateAsync(await again.GetAsync()));
        Assert.Equal([AuditEventTypes.PracticeSetupStarted], await AuditEventsAsync());
        var row = await RowAsync();
        Assert.NotNull(row!.StartedAtUtc);
    }

    [Theory]
    [InlineData("admin.w")]
    [InlineData("deploy.w")]
    [InlineData("desk.w")]
    public async Task Anyone_but_the_owner_is_refused_and_audited_and_nothing_changes(string username)
    {
        await WorldAsync();
        var owner = await SignInAsync("owner.w");
        await StateAsync(await owner.ChangeAsync(new { action = "visit", step = 2 }));
        var before = await RowAsync();
        var other = await SignInAsync(username);

        foreach (var response in new[]
        {
            await other.GetAsync(), await other.ChangeAsync(new { action = "finish" }), await other.ChangeAsync(new { action = "dismiss" }),
            await other.ChangeAsync(new { action = "visit", step = 6 }),
        })
        {
            Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
            Assert.Equal("not_practice_owner", (await JsonAsync(response)).GetProperty("error").GetString());
        }

        var after = await RowAsync();
        Assert.Equal((before!.State, before.LastStep, before.UpdatedAtUtc), (after!.State, after.LastStep, after.UpdatedAtUtc));
        var events = await AuditEventsAsync();
        Assert.Equal(4, events.Count(e => e == AuditEventTypes.PracticeSetupRefused));
        var refusals = await WithDbAsync(db => db.AuditLogEntries.AsNoTracking().Where(a => a.EventType == AuditEventTypes.PracticeSetupRefused).Select(a => a.Details).ToListAsync());
        Assert.All(refusals, d => Assert.StartsWith("rule=not_practice_owner; attempted=", d));
    }

    [Fact]
    public async Task Dismiss_keeps_progress_and_reopening_resumes_at_the_same_step()
    {
        await WorldAsync();
        var owner = await SignInAsync("owner.w");
        await StateAsync(await owner.ChangeAsync(new { action = "visit", step = 3 }));

        Assert.Equal((PracticeSetupStates.Dismissed, (int?)3), await StateAsync(await owner.ChangeAsync(new { action = "dismiss" })));
        Assert.Equal((PracticeSetupStates.Dismissed, (int?)3), await StateAsync(await owner.ChangeAsync(new { action = "dismiss" })));
        Assert.Equal((PracticeSetupStates.Dismissed, (int?)3), await StateAsync(await owner.GetAsync()));

        Assert.Equal((PracticeSetupStates.InProgress, (int?)3), await StateAsync(await owner.ChangeAsync(new { action = "visit", step = 3 })));
        Assert.Equal([AuditEventTypes.PracticeSetupStarted, AuditEventTypes.PracticeSetupDismissed, AuditEventTypes.PracticeSetupResumed], await AuditEventsAsync());
    }

    [Fact]
    public async Task Finish_completes_once_and_nothing_afterwards_undoes_it()
    {
        await WorldAsync();
        var owner = await SignInAsync("owner.w");
        await StateAsync(await owner.ChangeAsync(new { action = "visit", step = 7 }));

        Assert.Equal((PracticeSetupStates.Completed, (int?)7), await StateAsync(await owner.ChangeAsync(new { action = "finish" })));
        var completedAt = (await RowAsync())!.CompletedAtUtc;
        Assert.Equal((PracticeSetupStates.Completed, (int?)7), await StateAsync(await owner.ChangeAsync(new { action = "finish" })));
        Assert.Equal((PracticeSetupStates.Completed, (int?)7), await StateAsync(await owner.ChangeAsync(new { action = "dismiss" })));
        Assert.Equal(PracticeSetupStates.Completed, (await StateAsync(await owner.ChangeAsync(new { action = "visit", step = 2 }))).State);

        Assert.Equal(completedAt, (await RowAsync())!.CompletedAtUtc);
        Assert.Equal(1, (await AuditEventsAsync()).Count(e => e == AuditEventTypes.PracticeSetupFinished));
    }

    [Fact]
    public async Task Malformed_changes_are_refused_without_a_write_and_the_change_route_needs_the_csrf_token()
    {
        await WorldAsync();
        var owner = await SignInAsync("owner.w");

        foreach (var (body, code) in new (object, string)[]
        {
            (new { action = "visit", step = 0 }, "setup_step_invalid"), (new { action = "visit", step = 8 }, "setup_step_invalid"),
            (new { action = "visit" }, "setup_step_invalid"), (new { action = "restart" }, "setup_action_invalid"), (new { }, "setup_action_invalid"),
        })
        {
            var response = await owner.ChangeAsync(body);
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            Assert.Equal(code, (await JsonAsync(response)).GetProperty("error").GetString());
        }

        var noToken = await owner.ChangeAsync(new { action = "visit", step = 1 }, withCsrf: false);
        Assert.False(noToken.IsSuccessStatusCode);
        Assert.Null(await RowAsync());
        Assert.Empty(await AuditEventsAsync());
    }

    [Fact]
    public async Task After_an_ownership_transfer_the_new_owner_continues_and_the_former_owner_is_refused()
    {
        var w = await WorldAsync();
        var former = await SignInAsync("owner.w");
        await StateAsync(await former.ChangeAsync(new { action = "visit", step = 5 }));

        var deploy = await SignInAsync("deploy.w");
        var designation = await WithDbAsync(db => db.PracticeOwnerDesignations.Where(d => d.EndedAtUtc == null).Select(d => d.Id).SingleAsync());
        var transfer = new HttpRequestMessage(HttpMethod.Post, "/api/practice-owner/transfer")
        {
            Content = JsonContent.Create(new TransferPracticeOwnerRequestBody(designation, w.Next.Staff, "The practice was sold.", true, Password, null, false)),
        };
        transfer.Headers.Add("X-CSRF-Token", deploy.Csrf);
        transfer.Headers.Add("Idempotency-Key", "transfer-wizard-1");
        Assert.Equal(HttpStatusCode.OK, (await deploy.Client.SendAsync(transfer)).StatusCode);

        var next = await SignInAsync("next.w");
        Assert.Equal((PracticeSetupStates.InProgress, (int?)5), await StateAsync(await next.GetAsync()));
        Assert.Equal((PracticeSetupStates.InProgress, (int?)6), await StateAsync(await next.ChangeAsync(new { action = "visit", step = 6 })));

        var formerAgain = await SignInAsync("owner.w");
        Assert.Equal(HttpStatusCode.Forbidden, (await formerAgain.GetAsync()).StatusCode);
    }

    private sealed record TransferPracticeOwnerRequestBody(Guid ExpectedDesignationId, Guid NewOwnerStaffProfileId, string Reason, bool Confirm, string CurrentPassword,
        string? MfaCode, bool DisableFormerOwner);

    [Fact]
    public async Task Concurrent_requests_leave_one_consistent_row_and_one_audit_row_per_event()
    {
        var w = await WorldAsync();

        async Task Run(string action, int? step)
        {
            using var scope = _factory.Services.CreateScope();
            await scope.ServiceProvider.GetRequiredService<PracticeSetupWizardService>().ChangeAsync(w.Owner.Account, action, step, CancellationToken.None);
        }

        // ten first visits race to create the row: one start, one row
        await Task.WhenAll(Enumerable.Range(1, 10).Select(i => Run(PracticeSetupActions.Visit, 1 + i % 6)));
        Assert.Equal(PracticeSetupStates.InProgress, (await RowAsync())!.State);
        Assert.Equal(1, await WithDbAsync(db => db.PracticeSetupProgress.CountAsync()));

        // finishes racing visits and dismisses: completed exactly once, and never undone
        await Task.WhenAll(Enumerable.Range(0, 12).Select(i => (i % 3) switch
        {
            0 => Run(PracticeSetupActions.Finish, null),
            1 => Run(PracticeSetupActions.Visit, 2),
            _ => Run(PracticeSetupActions.Dismiss, null),
        }));
        await Run(PracticeSetupActions.Finish, null);

        var events = await AuditEventsAsync();
        Assert.Equal(1, events.Count(e => e == AuditEventTypes.PracticeSetupStarted));
        Assert.Equal(1, events.Count(e => e == AuditEventTypes.PracticeSetupFinished));
        Assert.Equal(PracticeSetupStates.Completed, (await RowAsync())!.State);
    }
}
