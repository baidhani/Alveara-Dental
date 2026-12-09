using System.Net;
using System.Net.Http.Json;
using Alveara.Api.Architecture.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N033 (brief 3.1, 3.2 and the refusal-layer table in section 6; AC-7, AC-8): every row, for both administrator routes. Each refusal proves the status and
/// body, the exact audit rows (type and count, including none), the actor's lockout delta, and that the target is unchanged.
/// </summary>
public class MfaRecoveryAuthorizationTests : MfaRecoveryTestBase
{
    public static TheoryData<string> Routes => new() { "reset", "recovery/reissue" };

    /// <summary>Puts the staff target into recovery first when the route is reissue, so the refusal under test is the only one in play.</summary>
    private async Task<Guid> TargetForAsync(string route)
    {
        if (route == "recovery/reissue") await ResetStaffAsync();
        return W.Staff;
    }

    private async Task AssertRefusedAsync(Func<Task<HttpResponseMessage>> call, Guid target, HttpStatusCode status, string? error,
        Guid actor, int expectedFailedDelta, params (string Type, int Count)[] audits)
    {
        var before = await StateAsync(target);
        var failed = await FailedAttemptsAsync(actor);
        var counts = new Dictionary<string, int>();
        foreach (var (type, _) in audits) counts[type] = await AuditCountAsync(type);
        var all = await AllAuditCountAsync();

        var response = await call();
        Assert.Equal(status, response.StatusCode);
        if (error is not null) Assert.Equal(error, await ErrorAsync(response));
        Assert.Equal(before, await StateAsync(target));
        Assert.Equal(failed + expectedFailedDelta, await FailedAttemptsAsync(actor));
        foreach (var (type, count) in audits) Assert.Equal(counts[type] + count, await AuditCountAsync(type));
        Assert.Equal(all + audits.Sum(a => a.Count), await AllAuditCountAsync());   // and nothing else was audited
    }

    [Theory, MemberData(nameof(Routes))]
    public async Task Not_signed_in_is_401_and_audits_nothing(string route)
    {
        var target = await TargetForAsync(route);
        await AssertRefusedAsync(() => Factory.CreateClient().PostAsJsonAsync($"/api/auth/{target}/mfa/{route}", Body(W.AdminSecret)), target, HttpStatusCode.Unauthorized, null, W.Admin, 0);
    }

    [Theory, MemberData(nameof(Routes))]
    public async Task Without_the_permission_the_filter_refuses_403_and_audits_nothing(string route)
    {
        var target = await TargetForAsync(route);
        var manager = await SeedAsync("manager.r", Role.OfficeManager);
        var secret = await EnableMfaAsync(manager);
        var session = await SignInAsync("manager.r", secret);
        await AssertRefusedAsync(() => session.PostAsync($"/api/auth/{target}/mfa/{route}", Body(secret)), target, HttpStatusCode.Forbidden, null, manager, 0);
    }

    [Theory, MemberData(nameof(Routes))]
    public async Task A_missing_CSRF_token_is_refused_by_the_filter_and_audits_nothing(string route)
    {
        var target = await TargetForAsync(route);
        var admin = await AdminAsync();
        var before = await StateAsync(target);
        var all = await AllAuditCountAsync();
        var response = await admin.PostWithoutCsrfAsync($"/api/auth/{target}/mfa/{route}", Body(W.AdminSecret));
        Assert.False(response.IsSuccessStatusCode);
        Assert.Equal(before, await StateAsync(target));
        Assert.Equal(all, await AllAuditCountAsync());
    }

    [Theory]
    [InlineData("reset", null, Method)]
    [InlineData("reset", "Typo", Method)]
    [InlineData("reset", "0", Method)]
    [InlineData("reset", Reason, null)]
    [InlineData("reset", Reason, "devicelost")]
    [InlineData("recovery/reissue", "devicelostorstolen", Method)]
    [InlineData("recovery/reissue", Reason, "1")]
    public async Task A_missing_or_unknown_reason_or_method_is_400_before_any_step_up(string route, string? reason, string? method)
    {
        var target = await TargetForAsync(route);
        var admin = await AdminAsync();
        await AssertRefusedAsync(() => admin.PostAsync($"/api/auth/{target}/mfa/{route}", Body(W.AdminSecret, reason: reason, method: method)),
            target, HttpStatusCode.BadRequest, "invalid_request", W.Admin, 0);
    }

    [Theory, MemberData(nameof(Routes))]
    public async Task An_actor_without_an_active_authenticator_is_403_actor_mfa_required_with_a_refusal_row_on_the_actor(string route)
    {
        var target = await TargetForAsync(route);
        var plain = await SeedAsync("plain.admin", Role.Admin);
        var session = await SignInAsync("plain.admin");
        var refusalsOnActor = await AuditCountAsync(AuditEventTypes.AccountActionRefused, plain);
        await AssertRefusedAsync(() => session.PostAsync($"/api/auth/{target}/mfa/{route}", Body(null, code: "123456")), target,
            HttpStatusCode.Forbidden, MfaRecoveryException.ActorMfaRequired, plain, 0, (AuditEventTypes.AccountActionRefused, 1));
        Assert.Equal(refusalsOnActor + 1, await AuditCountAsync(AuditEventTypes.AccountActionRefused, plain));   // target = the actor's own id
    }

    [Theory, MemberData(nameof(Routes))]
    public async Task A_missing_password_is_400_not_audited_not_counted(string route)
    {
        var target = await TargetForAsync(route);
        var admin = await AdminAsync();
        await AssertRefusedAsync(() => admin.PostAsync($"/api/auth/{target}/mfa/{route}", Body(W.AdminSecret, password: null)), target,
            HttpStatusCode.BadRequest, "invalid_current_password", W.Admin, 0);
    }

    [Theory, MemberData(nameof(Routes))]
    public async Task A_wrong_password_is_400_audited_and_counted(string route)
    {
        var target = await TargetForAsync(route);
        var admin = await AdminAsync();
        await AssertRefusedAsync(() => admin.PostAsync($"/api/auth/{target}/mfa/{route}", Body(W.AdminSecret, password: "wrong-password")), target,
            HttpStatusCode.BadRequest, "invalid_current_password", W.Admin, 1, (AuditEventTypes.SensitiveActionStepUpFailed, 1));
    }

    [Theory, MemberData(nameof(Routes))]
    public async Task A_missing_authenticator_code_is_403_mfa_required_not_audited_not_counted(string route)
    {
        var target = await TargetForAsync(route);
        var admin = await AdminAsync();
        await AssertRefusedAsync(() => admin.PostAsync($"/api/auth/{target}/mfa/{route}", Body(null)), target, HttpStatusCode.Forbidden, "mfa_required", W.Admin, 0);
    }

    [Theory, MemberData(nameof(Routes))]
    public async Task A_wrong_authenticator_code_is_403_audited_and_counted(string route)
    {
        var target = await TargetForAsync(route);
        var admin = await AdminAsync();
        var wrong = CodeFor(W.AdminSecret) == "000000" ? "111111" : "000000";
        await AssertRefusedAsync(() => admin.PostAsync($"/api/auth/{target}/mfa/{route}", Body(null, code: wrong)), target,
            HttpStatusCode.Forbidden, "invalid_mfa_code", W.Admin, 1, (AuditEventTypes.MfaStepUpFailed, 1));
    }

    [Theory, MemberData(nameof(Routes))]
    public async Task An_unknown_target_is_404_after_step_up_and_audits_nothing(string route)
    {
        await TargetForAsync(route);
        var admin = await AdminAsync();
        var all = await AllAuditCountAsync();
        var response = await admin.PostAsync($"/api/auth/{Guid.NewGuid()}/mfa/{route}", Body(W.AdminSecret));
        await AssertErrorAsync(response, HttpStatusCode.NotFound, "account_not_found");
        Assert.Equal(all, await AllAuditCountAsync());
    }

    // ---------- target rules (3.2) ----------

    [Theory, MemberData(nameof(Routes))]
    public async Task Self_is_refused_with_rule_self_mfa_reset(string route)
    {
        await TargetForAsync(route);
        var admin = await AdminAsync();
        await AssertRuleAsync(admin, W.Admin, route, MfaResetTargetRules.SelfReset, W.Admin);
    }

    [Theory, MemberData(nameof(Routes))]
    public async Task The_Deployment_Administrator_as_target_is_refused_console_recovery_only(string route)
    {
        await TargetForAsync(route);
        await AssertRuleAsync(await AdminAsync(), W.Deploy, route, MfaResetTargetRules.DeploymentAdministratorConsoleOnly, W.Admin);
    }

    [Theory, MemberData(nameof(Routes))]
    public async Task An_ordinary_Administrator_cannot_reset_the_owner_or_another_Administrator(string route)
    {
        await TargetForAsync(route);
        var admin = await AdminAsync();
        await AssertRuleAsync(admin, W.Owner, route, MfaResetTargetRules.RequiresDeploymentAdministrator, W.Admin);
        await AssertRuleAsync(admin, W.OtherAdmin, route, MfaResetTargetRules.RequiresDeploymentAdministrator, W.Admin);
    }

    private async Task AssertRuleAsync(Session actor, Guid target, string route, string rule, Guid actorId)
    {
        var secret = actorId == W.Deploy ? W.DeploySecret : W.AdminSecret;
        var before = await StateAsync(target);
        var refusals = await AuditCountAsync(AuditEventTypes.AccountActionRefused, target);
        var response = await actor.PostAsync($"/api/auth/{target}/mfa/{route}", Body(secret));
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var body = await JsonAsync(response);
        Assert.Equal("account_target_not_allowed", body.GetProperty("error").GetString());
        Assert.Equal(rule, body.GetProperty("rule").GetString());
        Assert.Equal(before, await StateAsync(target));
        Assert.Equal(refusals + 1, await AuditCountAsync(AuditEventTypes.AccountActionRefused, target));
        var details = await WithDbAsync(db => db.AuditLogEntries.Where(a => a.EventType == AuditEventTypes.AccountActionRefused && a.TargetUserAccountId == target)
            .OrderByDescending(a => a.TimestampUtc).Select(a => a.Details).FirstAsync());
        Assert.Contains(rule, details);
    }

    [Fact]
    public async Task The_Deployment_Administrator_may_reset_the_owner_and_another_Administrator()
    {
        var deploy = await DeployAsync();
        foreach (var target in new[] { W.Owner, W.OtherAdmin })
        {
            var response = await ResetAsync(deploy, target, W.DeploySecret);
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.True((await JsonAsync(response)).GetProperty("changed").GetBoolean());
            deploy = await DeployAsync();   // a fresh step-up code window per call is not needed, but a fresh session keeps the CSRF pair simple
        }
    }

    [Fact]
    public async Task A_disabled_staff_account_can_be_reset_and_stays_disabled()
    {
        var target = await SeedAsync("disabled.r", Role.Assistant);
        await EnableMfaAsync(target);
        await WithDbAsync(db => db.UserAccounts.Where(u => u.Id == target).ExecuteUpdateAsync(s => s.SetProperty(u => u.IsDisabled, true)));
        var response = await ResetAsync(await AdminAsync(), target, W.AdminSecret);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(await WithDbAsync(db => db.UserAccounts.Where(u => u.Id == target).Select(u => u.IsDisabled).SingleAsync()));
    }

    // ---------- state refusals (5.2 row 3, 5.3) ----------

    [Fact]
    public async Task Reset_of_an_account_without_MFA_is_409_mfa_not_enabled_with_a_refusal_row_and_nothing_imposed()
    {
        var admin = await AdminAsync();
        await AssertRefusedAsync(() => ResetAsync(admin, W.NoMfa, W.AdminSecret), W.NoMfa, HttpStatusCode.Conflict, MfaRecoveryException.MfaNotEnabled, W.Admin, 0,
            (AuditEventTypes.AccountActionRefused, 1));
    }

    [Fact]
    public async Task Reset_of_a_pending_only_enrolment_is_409_and_the_pending_material_is_untouched()
    {
        using (var scope = Factory.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<AccountService>().BeginMfaEnrollmentAsync(W.NoMfa);
        var admin = await AdminAsync();
        await AssertRefusedAsync(() => ResetAsync(admin, W.NoMfa, W.AdminSecret), W.NoMfa, HttpStatusCode.Conflict, MfaRecoveryException.MfaNotEnabled, W.Admin, 0,
            (AuditEventTypes.AccountActionRefused, 1));
        var state = await StateAsync(W.NoMfa);
        Assert.NotNull(state.Pending);
        Assert.False(state.MustEnroll);
        Assert.False(state.InRecovery);
    }

    [Fact]
    public async Task Reissue_outside_recovery_is_409_mfa_recovery_not_required_with_a_refusal_row()
    {
        var admin = await AdminAsync();
        await AssertRefusedAsync(() => ReissueAsync(admin, W.Staff, W.AdminSecret), W.Staff, HttpStatusCode.Conflict, MfaRecoveryException.NotRequired, W.Admin, 0,
            (AuditEventTypes.AccountActionRefused, 1));
    }
}
