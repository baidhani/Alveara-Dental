using System.Net;
using Alveara.Api.Architecture.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N033 review corrections: the binding enforced at the write (enrolment start and confirm), one lock order (account, handoff, sessions) with verification
/// racing reissue in both orders and in parallel, and the administrator's step-up factor re-checked under lock.
/// </summary>
public class MfaRecoveryLockingTests : MfaRecoveryTestBase
{
    private Task<Session> StaffPasswordOnlyAsync() => SignInAsync("staff.r");

    private async Task<(Session Bound, Guid Sid)> BoundSessionAsync()
    {
        var code = await ResetStaffAsync();
        var a = await StaffPasswordOnlyAsync();
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(a, code)).StatusCode);
        a = a with { Csrf = await CsrfAsync(a.Client) };
        return (a, (await HandoffsAsync(W.Staff)).Single().BoundSessionId!.Value);
    }

    // ---------- verification versus reissue ----------

    [Fact]
    public async Task A_reissue_landing_before_the_verify_transaction_makes_the_verify_write_nothing()
    {
        var code = await ResetStaffAsync();
        var s = await StaffPasswordOnlyAsync();
        VerifyStartHook = async () => { VerifyStartHook = null; Assert.Equal(HttpStatusCode.OK, (await ReissueAsync(await AdminAsync(), W.Staff, W.AdminSecret)).StatusCode); };
        var response = await VerifyAsync(s, code);
        Assert.NotEqual(HttpStatusCode.OK, response.StatusCode);   // 409 not_pending, or 401 if the reissue's revocation reached this session first
        var handoffs = await HandoffsAsync(W.Staff);
        Assert.All(handoffs, h => Assert.Null(h.VerifiedAtUtc));
        Assert.Equal(MfaRecoveryHandoffKind.Reissue, handoffs.Single(h => h.VoidedAtUtc is null).Kind);
        Assert.Equal(0, await AuditCountAsync(AuditEventTypes.MfaRecoveryVerified, W.Staff));
    }

    [Fact]
    public async Task A_reissue_after_a_committed_verify_voids_the_binding_and_ends_the_bound_session()
    {
        var (bound, sid) = await BoundSessionAsync();
        var reissued = await ReissueAsync(await AdminAsync(), W.Staff, W.AdminSecret);
        Assert.Equal(HttpStatusCode.OK, reissued.StatusCode);
        Assert.Contains("previousState=Bound", await WithDbAsync(db => db.AuditLogEntries.Where(a => a.EventType == AuditEventTypes.MfaRecoveryHandoffReissued).Select(a => a.Details).SingleAsync()));
        Assert.Equal(HttpStatusCode.Unauthorized, (await bound.Client.GetAsync("/api/auth/permissions")).StatusCode);
        Assert.NotNull(await WithDbAsync(db => db.AuditSessions.Where(s => s.SessionId == sid).Select(s => s.EndedAtUtc).SingleAsync()));
        var newCode = (await JsonAsync(reissued)).GetProperty("recoveryCode").GetString()!;
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(await StaffPasswordOnlyAsync(), newCode)).StatusCode);
    }

    [Fact]
    public async Task Verify_and_reissue_in_parallel_end_consistent_with_the_reissue_current_and_unverified()
    {
        var code = await ResetStaffAsync();
        var s = await StaffPasswordOnlyAsync();
        var admin = await AdminAsync();
        var results = await Task.WhenAll(VerifyAsync(s, code), ReissueAsync(admin, W.Staff, W.AdminSecret));
        Assert.Equal(HttpStatusCode.OK, results[1].StatusCode);
        Assert.NotEqual(HttpStatusCode.InternalServerError, results[0].StatusCode);
        Assert.NotEqual(HttpStatusCode.ServiceUnavailable, results[0].StatusCode);   // no deadlock victim
        var current = (await HandoffsAsync(W.Staff)).Single(h => h.VoidedAtUtc is null && h.CompletedAtUtc is null);
        Assert.Equal(MfaRecoveryHandoffKind.Reissue, current.Kind);
        Assert.Null(current.VerifiedAtUtc);
        Assert.Equal(0, (await StateAsync(W.Staff)).OpenSessions);
    }

    // ---------- the binding at the write ----------

    [Fact]
    public async Task Enrolment_start_refuses_when_the_bound_session_ends_between_the_check_and_the_write()
    {
        var (bound, sid) = await BoundSessionAsync();
        using var scope = Factory.Services.CreateScope();
        var accounts = scope.ServiceProvider.GetRequiredService<AccountService>();
        accounts.TestHook_BeforeEnrollmentPendingWrite = async () => Assert.Equal(HttpStatusCode.OK, (await bound.PostAsync("/api/auth/logout")).StatusCode);
        var e = await Assert.ThrowsAsync<MfaRecoveryException>(() => accounts.BeginMfaEnrollmentAsync(W.Staff, null, default, sid));
        Assert.Equal(MfaRecoveryException.VerificationRequired, e.Code);
        var state = await StateAsync(W.Staff);
        Assert.Null(state.Pending);
        Assert.Equal(0, state.Codes);
    }

    [Fact]
    public async Task Enrolment_confirm_refuses_when_the_bound_session_ends_between_the_check_and_the_write()
    {
        var (bound, sid) = await BoundSessionAsync();
        var started = await bound.PostAsync("/api/auth/mfa/enroll");
        Assert.Equal(HttpStatusCode.OK, started.StatusCode);
        var secret = (await JsonAsync(started)).GetProperty("base32Secret").GetString()!;
        using var scope = Factory.Services.CreateScope();
        var accounts = scope.ServiceProvider.GetRequiredService<AccountService>();
        accounts.TestHook_BeforeEnrollmentConfirmWrite = async () => Assert.Equal(HttpStatusCode.OK, (await bound.PostAsync("/api/auth/logout")).StatusCode);
        var e = await Assert.ThrowsAsync<MfaRecoveryException>(() => accounts.ConfirmMfaEnrollmentAsync(W.Staff, CodeFor(secret), default, sid));
        Assert.Equal(MfaRecoveryException.VerificationRequired, e.Code);
        var state = await StateAsync(W.Staff);
        Assert.False(state.MfaEnabled);
        Assert.True(state.InRecovery);
        Assert.Null(Assert.Single(await HandoffsAsync(W.Staff)).CompletedAtUtc);
        Assert.Equal(0, await AuditCountAsync(AuditEventTypes.MfaRecoveryCompleted, W.Staff));
    }

    // ---------- the administrator's factor ----------

    [Theory]
    [InlineData("removed")]
    [InlineData("replaced")]
    public async Task A_factor_change_after_the_step_up_refuses_actor_mfa_required_and_changes_nothing(string how)
    {
        var admin = await AdminAsync();
        var before = await StateAsync(W.Staff);
        var refusals = await AuditCountAsync(AuditEventTypes.AccountActionRefused, W.Admin);
        AfterStepUpHook = () => WithDbAsync(async db => how == "removed"
            ? await db.UserAccounts.Where(u => u.Id == W.Admin).ExecuteUpdateAsync(s => s.SetProperty(u => u.MfaEnabled, false).SetProperty(u => u.MfaSecretProtected, (string?)null))
            : await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE [UserAccounts] SET [MfaSecretProtected] = (SELECT [MfaSecretProtected] FROM [UserAccounts] WHERE [Id] = {W.OtherAdmin}) WHERE [Id] = {W.Admin}"));
        await AssertErrorAsync(await ResetAsync(admin, W.Staff, W.AdminSecret), HttpStatusCode.Forbidden, MfaRecoveryException.ActorMfaRequired);
        Assert.Equal(before, await StateAsync(W.Staff));
        Assert.Equal(refusals + 1, await AuditCountAsync(AuditEventTypes.AccountActionRefused, W.Admin));
        Assert.Empty(await HandoffsAsync(W.Staff));
    }
}
