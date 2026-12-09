using System.Net;
using Alveara.Api.Architecture.Identity;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N033 (brief 4.4 c, 5.5, 10.1; AC-4, AC-6, AC-10): commit before cookie, the injected faults, the races in both orders, and the wiring guard.
/// </summary>
public class MfaRecoveryConcurrencyTests : MfaRecoveryTestBase
{
    private Task<Session> StaffPasswordOnlyAsync() => SignInAsync("staff.r");

    // ---------- commit before cookie ----------

    [Fact]
    public async Task A_failed_session_row_insert_rolls_everything_back_issues_no_cookie_answers_503_and_the_same_code_then_works()
    {
        var code = await ResetStaffAsync();
        var s = await StaffPasswordOnlyAsync();
        var other = await StaffPasswordOnlyAsync();
        var before = await StateAsync(W.Staff);
        VerifyHook = () => throw new MfaRecoveryTestFaultException();

        var failed = await VerifyAsync(s, code);
        await AssertErrorAsync(failed, HttpStatusCode.ServiceUnavailable, MfaRecoveryException.Unavailable);
        Assert.DoesNotContain(failed.Headers, h => h.Key == "Set-Cookie");
        Assert.Equal(before, await StateAsync(W.Staff));                                                    // code unconsumed, stamp, sessions unchanged
        Assert.Equal(0, Assert.Single(await HandoffsAsync(W.Staff)).FailedAttempts);
        Assert.Equal(HttpStatusCode.OK, (await other.Client.GetAsync("/api/auth/permissions")).StatusCode);   // nobody was revoked
        Assert.Contains(Logs.Entries, e => e.Message.Contains("mfa_recovery_verify_failed") && e.Message.Contains(nameof(MfaRecoveryTestFaultException)));

        VerifyHook = null;
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(s, code)).StatusCode);
    }

    [Fact]
    public async Task The_strict_issuer_refuses_a_session_id_with_no_committed_row()
    {
        var account = await WithDbAsync(db => db.UserAccounts.AsNoTracking().SingleAsync(u => u.Id == W.Staff));
        using var scope = Factory.Services.CreateScope();
        var http = new DefaultHttpContext { RequestServices = scope.ServiceProvider };
        await Assert.ThrowsAsync<SessionNotCommittedException>(() =>
            SessionCookies.IssueForCommittedSessionAsync(http, account, Guid.NewGuid(), SessionCookies.DeadlineFor(account, DateTimeOffset.UtcNow)));
        Assert.False(http.Response.Headers.ContainsKey("Set-Cookie"));
    }

    [Fact]
    public async Task An_injected_fault_before_the_reset_commits_leaves_target_handoffs_and_stamp_unchanged()
    {
        var admin = await AdminAsync();                                     // sign in first: its own audit rows are not part of the baseline
        var before = await StateAsync(W.Staff);
        var all = await AllAuditCountAsync();
        AdministratorActionHook = () => throw new MfaRecoveryTestFaultException();
        var response = await ResetAsync(admin, W.Staff, W.AdminSecret);
        Assert.False(response.IsSuccessStatusCode);
        Assert.Equal(before, await StateAsync(W.Staff));
        Assert.Equal(all, await AllAuditCountAsync());
    }

    // ---------- concurrency ----------

    [Fact]
    public async Task Two_concurrent_first_resets_give_one_handoff_one_code_and_one_audit()
    {
        var a = await AdminAsync();
        var b = await AdminAsync();
        var results = await Task.WhenAll(ResetAsync(a, W.Staff, W.AdminSecret), ResetAsync(b, W.Staff, W.AdminSecret));
        Assert.All(results, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));
        var changed = await Task.WhenAll(results.Select(async r => (await JsonAsync(r)).GetProperty("changed").GetBoolean()));
        Assert.Equal(1, changed.Count(c => c));
        Assert.Single(await HandoffsAsync(W.Staff));
        Assert.Equal(1, await AuditCountAsync(AuditEventTypes.MfaResetByAdministrator, W.Staff));
    }

    [Fact]
    public async Task Concurrent_verifies_bind_exactly_one_session()
    {
        var code = await ResetStaffAsync();
        var sessions = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => StaffPasswordOnlyAsync()));
        var results = await Task.WhenAll(sessions.Select(s => VerifyAsync(s, code)));
        Assert.Equal(1, results.Count(r => r.StatusCode == HttpStatusCode.OK));
        Assert.Equal(1, await AuditCountAsync(AuditEventTypes.MfaRecoveryVerified, W.Staff));
        var bound = Assert.Single(await HandoffsAsync(W.Staff)).BoundSessionId;
        Assert.Equal(1, await WithDbAsync(db => db.AuditSessions.CountAsync(s => s.UserId == W.Staff && s.EndedAtUtc == null && s.SessionId == bound)));
    }

    [Fact]
    public async Task Concurrent_wrong_codes_void_exactly_at_five()
    {
        await ResetStaffAsync();
        var s = await StaffPasswordOnlyAsync();
        var results = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => VerifyAsync(s, "2222-2222-2222")));
        Assert.Equal(5, results.Count(r => r.StatusCode == HttpStatusCode.BadRequest));
        Assert.Equal(3, results.Count(r => r.StatusCode == HttpStatusCode.Conflict));
        var handoff = Assert.Single(await HandoffsAsync(W.Staff));
        Assert.Equal(5, handoff.FailedAttempts);
        Assert.NotNull(handoff.VoidedAtUtc);
        Assert.Equal(5, await AuditCountAsync(AuditEventTypes.MfaRecoveryVerifyFailed, W.Staff));
        Assert.Equal(1, await AuditCountAsync(AuditEventTypes.MfaRecoveryHandoffVoided, W.Staff));
    }

    [Fact]
    public async Task Concurrent_reissues_are_both_audited_and_only_the_later_code_is_valid()
    {
        await ResetStaffAsync();
        var a = await AdminAsync();
        var b = await AdminAsync();
        var results = await Task.WhenAll(ReissueAsync(a, W.Staff, W.AdminSecret), ReissueAsync(b, W.Staff, W.AdminSecret));
        Assert.All(results, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));
        Assert.Equal(2, await AuditCountAsync(AuditEventTypes.MfaRecoveryHandoffReissued, W.Staff));
        var codes = await Task.WhenAll(results.Select(async r => (await JsonAsync(r)).GetProperty("recoveryCode").GetString()!));
        var current = (await HandoffsAsync(W.Staff)).Single(h => h.VoidedAtUtc is null && h.CompletedAtUtc is null);
        var valid = codes.Single(c => MfaRecoveryHandoffCode.Hash(c) == current.CodeHash);
        var stale = codes.Single(c => c != valid);
        var s = await StaffPasswordOnlyAsync();
        await AssertErrorAsync(await VerifyAsync(s, stale), HttpStatusCode.BadRequest, MfaRecoveryException.CodeInvalid);
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(s, valid)).StatusCode);
    }

    // ---------- enrolment start / confirm versus reset (5.5), both orders ----------

    [Fact]
    public async Task A_reset_landing_between_the_starts_read_and_write_makes_the_start_write_nothing()
    {
        using var scope = Factory.Services.CreateScope();
        var accounts = scope.ServiceProvider.GetRequiredService<AccountService>();
        accounts.TestHook_BeforeEnrollmentPendingWrite = async () => Assert.Equal(HttpStatusCode.OK, (await ResetAsync(await AdminAsync(), W.Staff, W.AdminSecret)).StatusCode);
        var e = await Assert.ThrowsAsync<MfaRecoveryException>(() => accounts.BeginMfaEnrollmentAsync(W.Staff, Password));
        Assert.Equal(MfaRecoveryException.EnrollmentStateChanged, e.Code);
        var state = await StateAsync(W.Staff);
        Assert.Null(state.Pending);
        Assert.Equal(0, state.Codes);
        Assert.True(state.InRecovery);
    }

    [Fact]
    public async Task A_start_that_completes_before_the_reset_is_cleared_by_the_reset()
    {
        using (var scope = Factory.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<AccountService>().BeginMfaEnrollmentAsync(W.Staff, Password);
        Assert.NotNull((await StateAsync(W.Staff)).Pending);
        await ResetStaffAsync();
        var state = await StateAsync(W.Staff);
        Assert.Null(state.Pending);
        Assert.Equal(0, state.Codes);
    }

    [Fact]
    public async Task A_confirm_after_a_reset_fails_and_a_confirm_before_it_is_simply_reset()
    {
        string pending;
        using (var scope = Factory.Services.CreateScope())
            pending = (await scope.ServiceProvider.GetRequiredService<AccountService>().BeginMfaEnrollmentAsync(W.Staff, Password)).Base32Secret;
        await ResetStaffAsync();
        using (var scope = Factory.Services.CreateScope())
            await Assert.ThrowsAnyAsync<Exception>(() => scope.ServiceProvider.GetRequiredService<AccountService>().ConfirmMfaEnrollmentAsync(W.Staff, CodeFor(pending)));
        Assert.False((await StateAsync(W.Staff)).MfaEnabled);

        // the other order, on a second staff account: the confirm promotes first, the reset then resets the new factor
        var second = await SeedAsync("staff2.r", Role.Assistant);
        await EnableMfaAsync(second);
        Assert.Equal(HttpStatusCode.OK, (await ResetAsync(await AdminAsync(), second, W.AdminSecret)).StatusCode);
        Assert.True((await StateAsync(second)).InRecovery);
    }

    // ---------- wiring guard ----------

    [Fact]
    public void The_reset_and_reissue_routes_exist_only_with_the_recovery_gate_registered_between_the_password_and_enrolment_gates()
    {
        var program = File.ReadAllText(Path.Combine(Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "..")), "src", "Alveara.Api", "Program.cs"));
        var password = program.IndexOf("app.UseMiddleware<PasswordChangeGateMiddleware>()", StringComparison.Ordinal);
        var recovery = program.IndexOf("app.UseMiddleware<MfaRecoveryGateMiddleware>()", StringComparison.Ordinal);
        var enrolment = program.IndexOf("app.UseMiddleware<MfaEnrollmentGateMiddleware>()", StringComparison.Ordinal);
        Assert.True(password >= 0 && password < recovery && recovery < enrolment, "the recovery gate must be registered after the password gate and before the enrolment gate");

        var routes = Factory.Services.GetRequiredService<EndpointDataSource>().Endpoints.OfType<RouteEndpoint>().Select(e => e.RoutePattern.RawText).ToHashSet();
        Assert.Contains("api/auth/{userId:guid}/mfa/reset", routes);
        Assert.Contains("api/auth/{userId:guid}/mfa/recovery/reissue", routes);
        Assert.Contains("api/auth/mfa/recovery/verify", routes);
    }
}
