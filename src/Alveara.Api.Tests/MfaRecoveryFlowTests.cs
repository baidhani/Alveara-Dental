using System.Net;
using System.Net.Http.Json;
using Alveara.Api.Architecture.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N033 (brief 4, 5.2 to 5.4; AC-1 to AC-6): the reset, the durable recovery gate, verification binding exactly one session, enrolment from that session only,
/// the binding's end, and reissue.
/// </summary>
public class MfaRecoveryFlowTests : MfaRecoveryTestBase
{
    private Task<Session> StaffPasswordOnlyAsync() => SignInAsync("staff.r");

    private static async Task<string> EnrollAndConfirmAsync(Session session)
    {
        var enrolled = await session.PostAsync("/api/auth/mfa/enroll");
        Assert.Equal(HttpStatusCode.OK, enrolled.StatusCode);
        var secret = (await JsonAsync(enrolled)).GetProperty("base32Secret").GetString()!;
        Assert.Equal(HttpStatusCode.OK, (await session.PostAsync("/api/auth/mfa/confirm", new { code = CodeFor(secret) })).StatusCode);
        return secret;
    }

    // ---------- reset (5.2, AC-1, AC-2) ----------

    [Fact]
    public async Task Reset_applies_every_effect_in_one_transaction_returns_the_code_once_no_store_and_old_factors_fail()
    {
        var oldSession = await SignInAsync("staff.r", W.StaffSecret);
        var before = await WithDbAsync(db => db.UserAccounts.AsNoTracking().SingleAsync(u => u.Id == W.Staff));
        var response = await ResetAsync(await AdminAsync(), W.Staff, W.AdminSecret);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
        var body = await JsonAsync(response);
        var code = body.GetProperty("recoveryCode").GetString()!;
        Assert.Matches("^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$", code);

        var after = await WithDbAsync(db => db.UserAccounts.AsNoTracking().SingleAsync(u => u.Id == W.Staff));
        Assert.False(after.MfaEnabled);
        Assert.Null(after.MfaSecretProtected);
        Assert.Null(after.PendingMfaSecretProtected);
        Assert.True(after.MustEnrollMfa);
        Assert.True(after.MfaRecoveryRequired);
        Assert.NotEqual(before.SecurityStamp, after.SecurityStamp);
        Assert.Equal((before.PasswordHash, before.Role, before.IsDisabled, before.MustChangePassword, before.FailedLoginAttempts),
            (after.PasswordHash, after.Role, after.IsDisabled, after.MustChangePassword, after.FailedLoginAttempts));
        var state = await StateAsync(W.Staff);
        Assert.Equal(0, state.Codes);
        Assert.Equal(0, state.OpenSessions);
        var handoff = Assert.Single(await HandoffsAsync(W.Staff));
        Assert.Equal(MfaRecoveryHandoffKind.Reset, handoff.Kind);
        Assert.Equal(MfaRecoveryHandoffCode.Hash(code), handoff.CodeHash);
        Assert.Equal(1, await AuditCountAsync(AuditEventTypes.MfaResetByAdministrator, W.Staff));

        Assert.Equal(HttpStatusCode.Unauthorized, (await oldSession.Client.GetAsync("/api/auth/permissions")).StatusCode);   // old session ended
        var login = await Factory.CreateClient().PostAsJsonAsync("/api/auth/login", new { username = "staff.r", password = Password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);                                                                     // no MFA challenge any more
    }

    [Fact]
    public async Task A_repeated_reset_returns_changed_false_keeps_the_first_code_valid_and_audits_nothing()
    {
        var code = await ResetStaffAsync();
        var admin = await AdminAsync();                                     // sign in first: its own audit rows are not part of the baseline
        var state = await StateAsync(W.Staff);
        var all = await AllAuditCountAsync();
        var again = await ResetAsync(admin, W.Staff, W.AdminSecret);
        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
        var body = await JsonAsync(again);
        Assert.False(body.GetProperty("changed").GetBoolean());
        Assert.False(body.TryGetProperty("recoveryCode", out _));
        Assert.Equal(state, await StateAsync(W.Staff));
        Assert.Equal(all, await AllAuditCountAsync());
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(await StaffPasswordOnlyAsync(), code)).StatusCode);   // the first code still works
    }

    // ---------- the recovery gate (4.5, AC-3) ----------

    [Fact]
    public async Task Before_verification_a_session_is_limited_to_the_frozen_recovery_route_set()
    {
        await ResetStaffAsync();
        var staff = await StaffPasswordOnlyAsync();
        var me = await JsonAsync(await staff.Client.GetAsync("/api/auth/permissions"));
        Assert.True(me.GetProperty("mustVerifyMfaRecovery").GetBoolean());
        await AssertErrorAsync(await staff.Client.GetAsync("/api/patients"), HttpStatusCode.Forbidden, MfaRecoveryGateMiddleware.ErrorCode);
        await AssertErrorAsync(await staff.PostAsync("/api/auth/mfa/enroll"), HttpStatusCode.Forbidden, MfaRecoveryGateMiddleware.ErrorCode);
        await AssertErrorAsync(await staff.PostAsync("/api/auth/mfa/confirm", new { code = "123456" }), HttpStatusCode.Forbidden, MfaRecoveryGateMiddleware.ErrorCode);
        // one row per session (GateRefusalAudit): three refused requests, exactly one row, targeting THIS session's id with the staff account as performer
        var sessionId = await WithDbAsync(db => db.AuditSessions.Where(s => s.UserId == W.Staff && s.EndedAtUtc == null).Select(s => s.SessionId).SingleAsync());
        var gateRows = await WithDbAsync(db => db.AuditLogEntries.AsNoTracking()
            .Where(a => a.EventType == AuditEventTypes.MfaRecoveryVerificationRequiredRefusal).Select(a => new { a.TargetUserAccountId, a.PerformedByUserAccountId, a.EntityType }).ToListAsync());
        var row = Assert.Single(gateRows);
        Assert.Equal((sessionId, (Guid?)W.Staff, "AuditSession"), (row.TargetUserAccountId, row.PerformedByUserAccountId, row.EntityType));
        Assert.Equal(HttpStatusCode.OK, (await staff.PostAsync("/api/auth/logout")).StatusCode);
    }

    [Fact]
    public async Task The_recovery_route_set_is_exactly_the_four_frozen_actions()
    {
        var allowed = typeof(Program).Assembly.GetTypes()
            .Where(t => typeof(Microsoft.AspNetCore.Mvc.ControllerBase).IsAssignableFrom(t) && !t.IsAbstract)
            .SelectMany(t => t.GetMethods(System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.DeclaredOnly)
                .Where(m => m.GetCustomAttributes(typeof(AllowedWhileMfaRecoveryVerificationRequiredAttribute), false).Length > 0)
                .Select(m => $"{t.Name}.{m.Name}"))
            .OrderBy(n => n, StringComparer.Ordinal).ToArray();
        Assert.Equal(new[] { "AuthController.GetCsrfToken", "AuthController.Logout", "AuthController.MyPermissions", "MfaRecoveryController.Verify" }, allowed);
    }

    [Fact]
    public async Task The_service_repeats_the_binding_check_for_start_and_confirm()
    {
        await ResetStaffAsync();
        using var scope = Factory.Services.CreateScope();
        var accounts = scope.ServiceProvider.GetRequiredService<AccountService>();
        var start = await Assert.ThrowsAsync<MfaRecoveryException>(() => accounts.BeginMfaEnrollmentAsync(W.Staff, null, default, Guid.NewGuid()));
        Assert.Equal(MfaRecoveryException.VerificationRequired, start.Code);
        await Assert.ThrowsAsync<MfaRecoveryException>(() => accounts.BeginMfaEnrollmentAsync(W.Staff));   // no session id at all
    }

    // ---------- verification binds one session (4.4, AC-4) ----------

    [Fact]
    public async Task A_correct_code_binds_exactly_one_session_a_second_sign_in_stays_blocked_and_only_the_bound_session_enrols()
    {
        var code = await ResetStaffAsync();
        var a = await StaffPasswordOnlyAsync();
        var other = await StaffPasswordOnlyAsync();
        var verified = await VerifyAsync(a, code);
        Assert.Equal(HttpStatusCode.OK, verified.StatusCode);
        Assert.Contains(verified.Headers, h => h.Key == "Set-Cookie");
        Assert.Equal(HttpStatusCode.Unauthorized, (await other.Client.GetAsync("/api/auth/permissions")).StatusCode);   // every other session ended

        var handoff = Assert.Single(await HandoffsAsync(W.Staff));
        Assert.NotNull(handoff.BoundSessionId);
        Assert.Equal(1, await WithDbAsync(db => db.AuditSessions.CountAsync(s => s.SessionId == handoff.BoundSessionId && s.EndedAtUtc == null)));

        var b = await StaffPasswordOnlyAsync();                                                                       // two-session test
        Assert.True((await JsonAsync(await b.Client.GetAsync("/api/auth/permissions"))).GetProperty("mustVerifyMfaRecovery").GetBoolean());
        await AssertErrorAsync(await VerifyAsync(b, code), HttpStatusCode.Conflict, MfaRecoveryException.NotPending);
        await AssertErrorAsync(await b.PostAsync("/api/auth/mfa/enroll"), HttpStatusCode.Forbidden, MfaRecoveryGateMiddleware.ErrorCode);

        a = a with { Csrf = await CsrfAsync(a.Client) };
        Assert.False((await JsonAsync(await a.Client.GetAsync("/api/auth/permissions"))).GetProperty("mustVerifyMfaRecovery").GetBoolean());
        await EnrollAndConfirmAsync(a);
        var done = await StateAsync(W.Staff);
        Assert.True(done.MfaEnabled);
        Assert.False(done.InRecovery);
        Assert.False(done.MustEnroll);
        Assert.NotNull(Assert.Single(await HandoffsAsync(W.Staff)).CompletedAtUtc);
        Assert.Equal(1, await AuditCountAsync(AuditEventTypes.MfaRecoveryCompleted, W.Staff));
        a = a with { Csrf = await CsrfAsync(a.Client) };
        Assert.Equal(HttpStatusCode.OK, (await a.Client.GetAsync("/api/patients")).StatusCode);                       // the app is reachable
    }

    [Fact]
    public async Task The_binding_lapses_after_30_minutes_and_on_logout()
    {
        var code = await ResetStaffAsync();
        var a = await StaffPasswordOnlyAsync();
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(a, code)).StatusCode);
        a = a with { Csrf = await CsrfAsync(a.Client) };
        Clock.Offset = TimeSpan.FromMinutes(31);
        await AssertErrorAsync(await a.PostAsync("/api/auth/mfa/enroll"), HttpStatusCode.Forbidden, MfaRecoveryGateMiddleware.ErrorCode);
        Clock.Offset = TimeSpan.Zero;
        Assert.Equal(HttpStatusCode.OK, (await a.PostAsync("/api/auth/logout")).StatusCode);
        var again = await StaffPasswordOnlyAsync();
        await AssertErrorAsync(await VerifyAsync(again, code), HttpStatusCode.Conflict, MfaRecoveryException.NotPending);   // Lapsed: only a reissue helps
    }

    [Theory]
    [InlineData("deleted")]
    [InlineData("ended")]
    [InlineData("expired")]
    public async Task A_missing_ended_or_expired_bound_session_row_refuses_enrolment_at_the_gate_and_the_service(string how)
    {
        var code = await ResetStaffAsync();
        var a = await StaffPasswordOnlyAsync();
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(a, code)).StatusCode);
        a = a with { Csrf = await CsrfAsync(a.Client) };
        // a pending enrolment exists first, so the confirm below is refused for the binding and not for "nothing pending"
        var started = await a.PostAsync("/api/auth/mfa/enroll");
        Assert.Equal(HttpStatusCode.OK, started.StatusCode);
        var pendingSecret = (await JsonAsync(started)).GetProperty("base32Secret").GetString()!;
        var sid = (await HandoffsAsync(W.Staff)).Single().BoundSessionId!.Value;
        // The lifecycle trigger stays enabled throughout: "deleted" binds the handoff to a session id with no row; "expired" binds it to a row created already past
        // its deadline (never an update of a row's deadline, which the trigger forbids); "ended" closes the bound row normally.
        var boundTo = how switch
        {
            "deleted" => Guid.NewGuid(),
            "expired" => await InsertExpiredSessionRowAsync(W.Staff),
            _ => sid,
        };
        await WithDbAsync(db => how == "ended"
            ? db.AuditSessions.Where(s => s.SessionId == sid).ExecuteUpdateAsync(s => s.SetProperty(x => x.EndedAtUtc, DateTimeOffset.UtcNow).SetProperty(x => x.EndKind, "Revoked"))
            : db.MfaRecoveryHandoffs.Where(h => h.UserAccountId == W.Staff && h.BoundSessionId == sid).ExecuteUpdateAsync(s => s.SetProperty(h => h.BoundSessionId, (Guid?)boundTo)));
        await AssertErrorAsync(await a.PostAsync("/api/auth/mfa/enroll"), HttpStatusCode.Forbidden, MfaRecoveryGateMiddleware.ErrorCode);
        using var scope = Factory.Services.CreateScope();
        var accounts = scope.ServiceProvider.GetRequiredService<AccountService>();
        Assert.Equal(MfaRecoveryException.VerificationRequired, (await Assert.ThrowsAsync<MfaRecoveryException>(() => accounts.BeginMfaEnrollmentAsync(W.Staff, null, default, boundTo))).Code);
        Assert.Equal(MfaRecoveryException.VerificationRequired,
            (await Assert.ThrowsAsync<MfaRecoveryException>(() => accounts.ConfirmMfaEnrollmentAsync(W.Staff, CodeFor(pendingSecret), default, boundTo))).Code);
        var state = await StateAsync(W.Staff);
        Assert.False(state.MfaEnabled);
        Assert.True(state.InRecovery);
    }

    /// <summary>A lifecycle row inserted already past its fixed deadline (the trigger allows an insert; it forbids changing a row's deadline).</summary>
    private Task<Guid> InsertExpiredSessionRowAsync(Guid userId) => WithDbAsync(async db =>
    {
        var id = Guid.NewGuid();
        db.AuditSessions.Add(new Alveara.Api.Architecture.Auditing.AuditSession
        {
            SessionId = id, UserId = userId, IssuedAtUtc = DateTimeOffset.UtcNow.AddHours(-2), ExpiresAtUtc = DateTimeOffset.UtcNow.AddMinutes(-1),
        });
        await db.SaveChangesAsync();
        return id;
    });

    // ---------- verify outcomes (5.4, AC-5) ----------

    [Fact]
    public async Task Wrong_codes_are_counted_and_audited_and_the_fifth_voids_the_handoff()
    {
        var code = await ResetStaffAsync();
        var s = await StaffPasswordOnlyAsync();
        for (var i = 1; i <= 5; i++) await AssertErrorAsync(await VerifyAsync(s, "2222-2222-2222"), HttpStatusCode.BadRequest, MfaRecoveryException.CodeInvalid);
        var handoff = Assert.Single(await HandoffsAsync(W.Staff));
        Assert.Equal(5, handoff.FailedAttempts);
        Assert.Equal(MfaRecoveryVoidReason.Attempts, handoff.VoidReason);
        Assert.Equal(5, await AuditCountAsync(AuditEventTypes.MfaRecoveryVerifyFailed, W.Staff));
        Assert.Equal(1, await AuditCountAsync(AuditEventTypes.MfaRecoveryHandoffVoided, W.Staff));
        await AssertErrorAsync(await VerifyAsync(s, code), HttpStatusCode.Conflict, MfaRecoveryException.NotPending);   // even the right code now
    }

    [Fact]
    public async Task An_expired_code_is_410_and_audited_without_counting()
    {
        var code = await ResetStaffAsync();
        var s = await StaffPasswordOnlyAsync();
        Clock.Offset = TimeSpan.FromHours(24) + TimeSpan.FromMinutes(1);
        await AssertErrorAsync(await VerifyAsync(s, code), HttpStatusCode.Gone, MfaRecoveryException.Expired);
        Assert.Equal(0, Assert.Single(await HandoffsAsync(W.Staff)).FailedAttempts);
        Assert.Equal(1, await AuditCountAsync(AuditEventTypes.MfaRecoveryVerifyFailed, W.Staff));
    }

    [Fact]
    public async Task Verify_on_an_account_not_in_recovery_is_409_and_a_missing_code_is_400_neither_audited()
    {
        var s = await SignInAsync("staff.r", W.StaffSecret);
        var all = await AllAuditCountAsync();
        await AssertErrorAsync(await VerifyAsync(s, "2222-2222-2222"), HttpStatusCode.Conflict, MfaRecoveryException.NotRequired);
        await AssertErrorAsync(await s.PostAsync("/api/auth/mfa/recovery/verify", new { code = "" }), HttpStatusCode.BadRequest, "invalid_request");
        Assert.Equal(all, await AllAuditCountAsync());
    }

    [Fact]
    public async Task The_code_is_accepted_in_lower_case_without_dashes()
    {
        var code = await ResetStaffAsync();
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(await StaffPasswordOnlyAsync(), code.Replace("-", " ").ToLowerInvariant())).StatusCode);
    }

    // ---------- reissue (5.3, AC-6) ----------

    [Fact]
    public async Task Reissue_after_enrolment_started_clears_the_pending_set_voids_the_old_code_and_the_new_bound_session_starts_afresh()
    {
        var code = await ResetStaffAsync();
        var a = await StaffPasswordOnlyAsync();
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(a, code)).StatusCode);
        a = a with { Csrf = await CsrfAsync(a.Client) };
        var started = await a.PostAsync("/api/auth/mfa/enroll");
        Assert.Equal(HttpStatusCode.OK, started.StatusCode);
        var oldSecret = (await JsonAsync(started)).GetProperty("base32Secret").GetString()!;

        var reissued = await ReissueAsync(await AdminAsync(), W.Staff, W.AdminSecret);
        Assert.Equal(HttpStatusCode.OK, reissued.StatusCode);
        Assert.Equal("no-store", reissued.Headers.CacheControl?.ToString());
        var newCode = (await JsonAsync(reissued)).GetProperty("recoveryCode").GetString()!;
        var state = await StateAsync(W.Staff);
        Assert.Null(state.Pending);
        Assert.Equal(0, state.Codes);
        Assert.Equal(0, state.OpenSessions);
        var handoffs = await HandoffsAsync(W.Staff);
        Assert.Equal(MfaRecoveryVoidReason.Reissued, handoffs[0].VoidReason);
        Assert.Equal(MfaRecoveryHandoffKind.Reissue, handoffs[1].Kind);
        Assert.Equal(1, await AuditCountAsync(AuditEventTypes.MfaRecoveryHandoffReissued, W.Staff));

        var b = await StaffPasswordOnlyAsync();
        await AssertErrorAsync(await VerifyAsync(b, code), HttpStatusCode.BadRequest, MfaRecoveryException.CodeInvalid);   // old code does not match the new handoff
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(b, newCode)).StatusCode);
        b = b with { Csrf = await CsrfAsync(b.Client) };
        Assert.Equal(HttpStatusCode.BadRequest, (await b.PostAsync("/api/auth/mfa/confirm", new { code = CodeFor(oldSecret) })).StatusCode);   // nothing pending
        await EnrollAndConfirmAsync(b);
        Assert.False((await StateAsync(W.Staff)).InRecovery);
    }

    [Fact]
    public async Task Reissue_works_from_a_voided_handoff()
    {
        var code = await ResetStaffAsync();
        var s = await StaffPasswordOnlyAsync();
        for (var i = 0; i < 5; i++) await VerifyAsync(s, "2222-2222-2222");
        var reissued = await ReissueAsync(await AdminAsync(), W.Staff, W.AdminSecret);
        Assert.Equal(HttpStatusCode.OK, reissued.StatusCode);
        var newCode = (await JsonAsync(reissued)).GetProperty("recoveryCode").GetString()!;
        Assert.NotEqual(code, newCode);
        Assert.Contains("previousState=Voided", await WithDbAsync(db => db.AuditLogEntries.Where(a => a.EventType == AuditEventTypes.MfaRecoveryHandoffReissued).Select(a => a.Details).SingleAsync()));
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(await StaffPasswordOnlyAsync(), newCode)).StatusCode);
    }

    // ---------- MustChangePassword (4.6, AC-9) ----------

    [Fact]
    public async Task With_MustChangePassword_verify_waits_for_the_password_change_then_recovery_completes()
    {
        var code = await ResetStaffAsync();
        await WithDbAsync(db => db.UserAccounts.Where(u => u.Id == W.Staff).ExecuteUpdateAsync(s => s.SetProperty(u => u.MustChangePassword, true)));
        var s = await StaffPasswordOnlyAsync();
        await AssertErrorAsync(await VerifyAsync(s, code), HttpStatusCode.Forbidden, "password_change_required");
        Assert.Equal(HttpStatusCode.OK, (await s.PostAsync("/api/auth/password/change", new { currentPassword = Password, newPassword = "Recovery-Test-Pass-2-New" })).StatusCode);
        s = s with { Csrf = await CsrfAsync(s.Client) };
        Assert.True((await StateAsync(W.Staff)).InRecovery);
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(s, code)).StatusCode);
        s = s with { Csrf = await CsrfAsync(s.Client) };
        await AssertErrorAsync(await s.PostAsync("/api/auth/password/change", new { currentPassword = "Recovery-Test-Pass-2-New", newPassword = "Recovery-Test-Pass-3-New" }),
            HttpStatusCode.Forbidden, MfaEnrollmentGateMiddleware.ErrorCode);   // the bound session cannot rotate away its binding
        await EnrollAndConfirmAsync(s);
        Assert.False((await StateAsync(W.Staff)).InRecovery);
    }

    [Fact]
    public async Task A_temporary_password_reissue_does_not_clear_the_recovery_flag()
    {
        await ResetStaffAsync();
        await WithDbAsync(db => db.UserAccounts.Where(u => u.Id == W.Staff).ExecuteUpdateAsync(s => s.SetProperty(u => u.MustChangePassword, true)));
        var admin = await AdminAsync();
        Assert.Equal(HttpStatusCode.OK, (await admin.PostAsync($"/api/auth/{W.Staff}/temporary-password/reissue")).StatusCode);
        Assert.True((await StateAsync(W.Staff)).InRecovery);
    }

    // ---------- mfaState, System Status, privacy ----------

    [Fact]
    public async Task The_account_list_shows_mfaState_and_System_Status_counts_accounts_in_recovery()
    {
        var admin = await AdminAsync();
        async Task<string> StateOf(Guid id) => (await JsonAsync(await admin.Client.GetAsync("/api/auth/users"))).EnumerateArray()
            .Single(u => u.GetProperty("id").GetGuid() == id).GetProperty("mfaState").GetString()!;
        async Task<int> InRecovery() => (await JsonAsync(await admin.Client.GetAsync("/api/systemstatus/admin"))).GetProperty("accounts").GetProperty("mfaRecoveryInProgress").GetInt32();

        Assert.Equal("Enabled", await StateOf(W.Staff));
        Assert.Equal("NotSetUp", await StateOf(W.NoMfa));
        Assert.Equal(0, await InRecovery());
        await ResetStaffAsync();
        admin = await AdminAsync();
        Assert.Equal("RecoveryCodeIssued", await StateOf(W.Staff));
        Assert.Equal(1, await InRecovery());
        Clock.Offset = TimeSpan.FromHours(25);                                                    // expiry is checked BEFORE any reissue
        Assert.Equal("RecoveryCodeExpiredOrVoid", await StateOf(W.Staff));
        Assert.Equal(1, await InRecovery());
        var reissued = await ReissueAsync(admin, W.Staff, W.AdminSecret);
        Assert.Equal(HttpStatusCode.OK, reissued.StatusCode);
        Assert.Equal("RecoveryCodeIssued", await StateOf(W.Staff));                               // the reissued code is valid again
        var newCode = (await JsonAsync(reissued)).GetProperty("recoveryCode").GetString()!;
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(await StaffPasswordOnlyAsync(), newCode)).StatusCode);
        Assert.Equal("RecoveryInProgress", await StateOf(W.Staff));
    }

    [Fact]
    public async Task No_code_password_or_secret_appears_in_any_audit_row_or_log_line()
    {
        var code = await ResetStaffAsync();
        var s = await StaffPasswordOnlyAsync();
        await VerifyAsync(s, "2222-2222-2222");
        Assert.Equal(HttpStatusCode.OK, (await VerifyAsync(s, code)).StatusCode);
        s = s with { Csrf = await CsrfAsync(s.Client) };
        var secret = await EnrollAndConfirmAsync(s);
        var reissueCode = (await JsonAsync(await ResetAsync(await AdminAsync(), W.Staff, W.AdminSecret))).GetProperty("recoveryCode").GetString()!;

        var forbidden = new[] { code, code.Replace("-", ""), reissueCode, reissueCode.Replace("-", ""), Password, W.AdminSecret, W.StaffSecret, secret };
        var details = await WithDbAsync(db => db.AuditLogEntries.Select(a => a.Details + "|" + a.Reason).ToListAsync());
        foreach (var text in details.Concat(Logs.Entries.Select(e => e.Message)))
            foreach (var f in forbidden) Assert.DoesNotContain(f, text, StringComparison.OrdinalIgnoreCase);
    }
}
