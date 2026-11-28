using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>A practice clock whose "now" the test sets and moves.</summary>
public sealed class MovableClock(DateTimeOffset start) : IPracticeClock
{
    private readonly IPracticeClock _real = SchedulingTestSupport.Clock;
    public DateTimeOffset Now { get; set; } = start;
    public TimeZoneInfo PracticeTimeZone => _real.PracticeTimeZone;
    public DateTimeOffset UtcNow => Now;
    public DateTimeOffset ToPracticeLocal(DateTimeOffset utcInstant) => _real.ToPracticeLocal(utcInstant);
    public DateTimeOffset FromPracticeLocal(DateTime localTime, LocalTimeAmbiguityPolicy ambiguityPolicy = LocalTimeAmbiguityPolicy.Reject) => _real.FromPracticeLocal(localTime, ambiguityPolicy);
}

/// <summary>
/// ALV-N027 (U-047, N27-S1-04, Amendment A2): the temporary-password lifecycle at service level, on the injected clock.
/// <list type="bullet">
/// <item>Both creation paths set expiry to now + 240 h; works at 240 h - 1 s, refused at 240 h and 240 h + 1 s; a wrong password stays the generic failure;
/// the expired refusal counts toward lockout.</item>
/// <item>The first-use change and a completed reset each clear the expiry and the forced change; issuing, or failing to use, a reset token changes nothing.</item>
/// <item>Reissue: old password dead, new one works, forced change kept, expiry reset, lockout cleared, stamp rotated, outstanding reset tokens dead; the
/// established, disabled, Deployment Administrator and target-rule refusals change nothing and are audited; concurrent reissues leave one valid password.</item>
/// <item>No audit row ever contains a temporary password.</item>
/// </list>
/// </summary>
public class TemporaryPasswordLifecycleTests : IAsyncLifetime
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromHours(240);
    private static readonly TimeSpan Second = TimeSpan.FromSeconds(1);
    private readonly TestDatabaseFixture _fixture = new();
    private readonly IDataProtectionProvider _protection = new EphemeralDataProtectionProvider();
    private readonly MovableClock _clock = new(new DateTimeOffset(2026, 11, 27, 9, 0, 0, TimeSpan.Zero));

    public Task InitializeAsync() => _fixture.InitializeAsync();
    public Task DisposeAsync() => _fixture.DisposeAsync();

    private AccountService Accounts(AlveraDbContext db) => TestAccounts.Track(new AccountService(db, _protection, PolicyTestSupport.Defaults(), _clock), db);
    private StaffMemberService Staff(AlveraDbContext db) => new(db, _clock, PolicyTestSupport.Defaults());

    private async Task<(UserAccount Admin, Guid Target, string Username, string Password)> NewPendingAsync(AlveraDbContext db, string role = "FrontDesk")
    {
        var admin = await IdentityTestHelpers.GetOrBootstrapAdminAsync(Accounts(db), db);
        var username = $"pending-{Guid.NewGuid():N}";
        var r = await Staff(db).CreateAsync($"Pending {username}", null, username, role, $"key-{username}", admin.Id, CancellationToken.None);
        return (admin, r.UserAccountId, username, r.TemporaryPassword!);
    }

    private async Task<UserAccount> ReloadAsync(Guid id)
    {
        await using var db = _fixture.CreateContext();
        return await db.UserAccounts.AsNoTracking().SingleAsync(u => u.Id == id);
    }

    private async Task AssertNoSecretInAuditAsync(params string[] secrets)
    {
        await using var db = _fixture.CreateContext();
        var details = await db.AuditLogEntries.AsNoTracking().Select(a => a.Details).ToListAsync();
        foreach (var secret in secrets) Assert.DoesNotContain(details, d => d.Contains(secret, StringComparison.Ordinal));
    }

    // ---------- creation and expiry ----------

    [Fact]
    public async Task Both_creation_paths_set_expiry_to_now_plus_240_hours_and_require_a_change()
    {
        await using var db = _fixture.CreateContext();
        var (admin, added, _, addedPassword) = await NewPendingAsync(db);

        var legacyProfile = new StaffProfile { Id = Guid.NewGuid(), DisplayName = $"Legacy {Guid.NewGuid():N}", IsActive = true, CreatedAtUtc = _clock.Now };
        db.StaffProfiles.Add(legacyProfile);
        await db.SaveChangesAsync();
        _clock.Now += TimeSpan.FromMinutes(7);
        var legacy = await Staff(db).CreateLegacyLoginAsync(legacyProfile.Id, $"legacy-{Guid.NewGuid():N}", "Hygienist", "legacy-key", admin.Id, CancellationToken.None);

        var a = await ReloadAsync(added);
        Assert.True(a.MustChangePassword);
        Assert.Equal(_clock.Now - TimeSpan.FromMinutes(7) + Lifetime, a.TemporaryPasswordExpiresAtUtc);
        var l = await ReloadAsync(legacy.UserAccountId);
        Assert.True(l.MustChangePassword);
        Assert.Equal(_clock.Now + Lifetime, l.TemporaryPasswordExpiresAtUtc);
        Assert.Equal(l.TemporaryPasswordExpiresAtUtc, legacy.TemporaryPasswordExpiresAtUtc);
        Assert.Matches(TemporaryPasswordGeneratorTests.Format, legacy.TemporaryPassword!);
        await AssertNoSecretInAuditAsync(addedPassword, legacy.TemporaryPassword!);
    }

    [Fact]
    public async Task The_temporary_password_works_until_one_second_before_240_hours_and_is_refused_from_240_hours()
    {
        await using var db = _fixture.CreateContext();
        var (_, target, username, password) = await NewPendingAsync(db);
        var issued = _clock.Now;

        _clock.Now = issued + Lifetime - Second;
        Assert.Equal(target, (await Accounts(db).LoginAsync(username, password)).Id);

        _clock.Now = issued + Lifetime;
        await Assert.ThrowsAsync<TemporaryPasswordExpiredException>(() => Accounts(db).LoginAsync(username, password));
        _clock.Now = issued + Lifetime + Second;
        var ex = await Assert.ThrowsAsync<TemporaryPasswordExpiredException>(() => Accounts(db).LoginAsync(username, password));
        Assert.Equal("This temporary password has expired. Ask an administrator to reissue it or issue a password reset.", ex.Message);

        // a wrong password never learns the state: it is the generic failure
        await Assert.ThrowsAsync<InvalidLoginException>(() => Accounts(db).LoginAsync(username, "Wrong-Guess-000"));

        var after = await ReloadAsync(target);
        Assert.True(after.MustChangePassword);                    // expiry does not end onboarding
        Assert.Equal(3, after.FailedLoginAttempts);               // both expired refusals and the wrong guess counted
        await using var check = _fixture.CreateContext();
        Assert.Equal(2, await check.AuditLogEntries.CountAsync(e => e.TargetUserAccountId == target && e.EventType == AuditEventTypes.TemporaryPasswordExpired));
    }

    [Fact]
    public async Task Repeated_expired_attempts_lock_the_account_like_any_failed_sign_in()
    {
        await using var db = _fixture.CreateContext();
        var (_, target, username, password) = await NewPendingAsync(db);
        _clock.Now += Lifetime;
        for (var i = 0; i < 4; i++) await Assert.ThrowsAsync<TemporaryPasswordExpiredException>(() => Accounts(db).LoginAsync(username, password));
        await Assert.ThrowsAsync<AccountLockedOutException>(() => Accounts(db).LoginAsync(username, password));
        Assert.NotNull((await ReloadAsync(target)).LockedOutUntilUtc);
    }

    // ---------- the two permanent-password paths, and the token that is not one ----------

    [Fact]
    public async Task The_first_use_change_clears_the_expiry_and_the_forced_change()
    {
        await using var db = _fixture.CreateContext();
        var (_, target, username, password) = await NewPendingAsync(db);
        await Accounts(db).ChangeOwnPasswordAsync(target, password, "My-Own-Password-1");
        var after = await ReloadAsync(target);
        Assert.False(after.MustChangePassword);
        Assert.Null(after.TemporaryPasswordExpiresAtUtc);
        _clock.Now += Lifetime + Lifetime;
        Assert.Equal(target, (await Accounts(db).LoginAsync(username, "My-Own-Password-1")).Id);   // permanent: no expiry ever applies
    }

    [Fact]
    public async Task Issuing_or_failing_to_use_a_reset_token_changes_nothing_and_completing_it_clears_the_onboarding_state()
    {
        await using var db = _fixture.CreateContext();
        var (admin, target, username, password) = await NewPendingAsync(db);
        _clock.Now += Lifetime;                                   // the temporary password has expired
        var before = await ReloadAsync(target);

        var token = await Accounts(db).IssuePasswordResetTokenAsync(target, admin.Id);
        var issued = await ReloadAsync(target);
        Assert.Equal(before.PasswordHash, issued.PasswordHash);
        Assert.True(issued.MustChangePassword);
        Assert.Equal(before.TemporaryPasswordExpiresAtUtc, issued.TemporaryPasswordExpiresAtUtc);
        await Assert.ThrowsAsync<TemporaryPasswordExpiredException>(() => Accounts(db).LoginAsync(username, password));   // still expired

        await Assert.ThrowsAsync<InvalidOrExpiredResetTokenException>(() => Accounts(db).ResetPasswordAsync(target, "not-the-token", "Chosen-Password-1"));
        Assert.Equal(before.TemporaryPasswordExpiresAtUtc, (await ReloadAsync(target)).TemporaryPasswordExpiresAtUtc);

        await Accounts(db).ResetPasswordAsync(target, token, "Chosen-Password-1");
        var done = await ReloadAsync(target);
        Assert.False(done.MustChangePassword);
        Assert.Null(done.TemporaryPasswordExpiresAtUtc);
        Assert.Equal(target, (await Accounts(db).LoginAsync(username, "Chosen-Password-1")).Id);
    }

    // ---------- reissue ----------

    [Fact]
    public async Task An_eligible_reissue_replaces_the_password_resets_expiry_and_invalidates_sessions_tokens_and_lockout()
    {
        await using var db = _fixture.CreateContext();
        var (admin, target, username, oldPassword) = await NewPendingAsync(db);
        var token = await Accounts(db).IssuePasswordResetTokenAsync(target, admin.Id);
        _clock.Now += Lifetime + TimeSpan.FromHours(5);           // reissue works after expiry too
        for (var i = 0; i < 5; i++) await Assert.ThrowsAnyAsync<Exception>(() => Accounts(db).LoginAsync(username, "Wrong-Guess-000"));
        var before = await ReloadAsync(target);
        Assert.NotNull(before.LockedOutUntilUtc);

        var r = await Accounts(db).ReissueTemporaryPasswordAsync(target, admin.Id);

        Assert.Matches(TemporaryPasswordGeneratorTests.Format, r.TemporaryPassword);
        Assert.NotEqual(oldPassword, r.TemporaryPassword);
        Assert.Equal(_clock.Now + Lifetime, r.ExpiresAtUtc);
        var after = await ReloadAsync(target);
        Assert.True(after.MustChangePassword);
        Assert.Equal(_clock.Now + Lifetime, after.TemporaryPasswordExpiresAtUtc);
        Assert.Equal(0, after.FailedLoginAttempts);
        Assert.Null(after.LockedOutUntilUtc);
        Assert.NotEqual(before.SecurityStamp, after.SecurityStamp);
        Assert.False(Pbkdf2PasswordHasher.Verify(oldPassword, after.PasswordHash!));
        Assert.True(Pbkdf2PasswordHasher.Verify(r.TemporaryPassword, after.PasswordHash!));
        await Assert.ThrowsAsync<InvalidOrExpiredResetTokenException>(() => Accounts(db).ResetPasswordAsync(target, token, "Chosen-Password-1"));
        await Assert.ThrowsAsync<InvalidLoginException>(() => Accounts(db).LoginAsync(username, oldPassword));
        Assert.Equal(target, (await Accounts(db).LoginAsync(username, r.TemporaryPassword)).Id);

        await using var check = _fixture.CreateContext();
        var audit = await check.AuditLogEntries.AsNoTracking().SingleAsync(e => e.TargetUserAccountId == target && e.EventType == AuditEventTypes.TemporaryPasswordReissued);
        Assert.Equal(admin.Id, audit.PerformedByUserAccountId);
        await AssertNoSecretInAuditAsync(oldPassword, r.TemporaryPassword);
    }

    [Fact]
    public async Task An_established_disabled_or_Deployment_Administrator_account_is_refused_with_its_code_and_nothing_changes()
    {
        await using var db = _fixture.CreateContext();
        var (admin, target, _, password) = await NewPendingAsync(db);

        // established: the holder already chose their own password
        await Accounts(db).ChangeOwnPasswordAsync(target, password, "My-Own-Password-1");
        await AssertRefusedAsync(db, admin.Id, target, AccountService.TemporaryPasswordNotPending);

        // disabled, while still pending
        var (_, pendingDisabled, _, _) = await NewPendingAsync(db);
        await Accounts(db).SetAccountEnabledAsync(pendingDisabled, enabled: false, admin.Id);
        await AssertRefusedAsync(db, admin.Id, pendingDisabled, AccountService.ReissueAccountDisabled);

        // the Deployment Administrator, even if marked pending
        var deployment = await db.UserAccounts.SingleOrDefaultAsync(u => u.AccountKind == AccountKind.DeploymentAdministrator);
        if (deployment is null)
        {
            deployment = new UserAccount { Id = Guid.NewGuid(), Username = $"deploy-{Guid.NewGuid():N}", PasswordHash = Pbkdf2PasswordHasher.Hash("Deploy-Password-1"), Role = Role.Admin,
                AccountKind = AccountKind.DeploymentAdministrator, CreatedAtUtc = _clock.Now };
            db.UserAccounts.Add(deployment);
        }
        deployment.MustChangePassword = true;
        await db.SaveChangesAsync();
        await AssertRefusedAsync(db, admin.Id, deployment.Id, AccountService.DeploymentAccountRecoveryRequired);
    }

    [Fact]
    public async Task A_non_administrator_cannot_reissue_for_an_account_outside_the_target_rules()
    {
        await using var db = _fixture.CreateContext();
        var (admin, pendingAdmin, _, _) = await NewPendingAsync(db, role: "Admin");
        var manager = await IdentityTestHelpers.RegisterEnabledAsync(Accounts(db), db, $"manager-{Guid.NewGuid():N}", "Manager-Password-1", Role.OfficeManager, admin);
        var before = await ReloadAsync(pendingAdmin);

        var ex = await Assert.ThrowsAsync<AccountTargetNotAllowedException>(() => Accounts(db).ReissueTemporaryPasswordAsync(pendingAdmin, manager.Id));
        Assert.Equal(AccountTargetRules.TargetIsAdmin, ex.Rule);
        var after = await ReloadAsync(pendingAdmin);
        Assert.Equal(before.PasswordHash, after.PasswordHash);
        Assert.Equal(before.SecurityStamp, after.SecurityStamp);
        await using var check = _fixture.CreateContext();
        Assert.Equal(1, await check.AuditLogEntries.CountAsync(e => e.TargetUserAccountId == pendingAdmin && e.EventType == AuditEventTypes.AccountActionRefused
            && e.PerformedByUserAccountId == manager.Id && e.Details.Contains(AccountTargetRules.TargetIsAdmin)));
    }

    [Fact]
    public async Task Concurrent_reissues_serialize_and_only_one_password_remains_valid()
    {
        Guid admin, target;
        await using (var db = _fixture.CreateContext())
        {
            var p = await NewPendingAsync(db);
            (admin, target) = (p.Admin.Id, p.Target);
        }
        await using var db1 = _fixture.CreateContext();
        await using var db2 = _fixture.CreateContext();
        var results = await Task.WhenAll(Accounts(db1).ReissueTemporaryPasswordAsync(target, admin), Accounts(db2).ReissueTemporaryPasswordAsync(target, admin));

        var hash = (await ReloadAsync(target)).PasswordHash!;
        Assert.Equal(1, results.Count(r => Pbkdf2PasswordHasher.Verify(r.TemporaryPassword, hash)));
        await using var check = _fixture.CreateContext();
        Assert.Equal(2, await check.AuditLogEntries.CountAsync(e => e.TargetUserAccountId == target && e.EventType == AuditEventTypes.TemporaryPasswordReissued));
    }

    private async Task AssertRefusedAsync(AlveraDbContext db, Guid actor, Guid target, string rule)
    {
        var before = await ReloadAsync(target);
        var ex = await Assert.ThrowsAsync<TemporaryPasswordReissueRefusedException>(() => Accounts(db).ReissueTemporaryPasswordAsync(target, actor));
        Assert.Equal(rule, ex.Rule);
        var after = await ReloadAsync(target);
        Assert.Equal(before.PasswordHash, after.PasswordHash);
        Assert.Equal(before.SecurityStamp, after.SecurityStamp);
        Assert.Equal(before.TemporaryPasswordExpiresAtUtc, after.TemporaryPasswordExpiresAtUtc);
        Assert.Equal(before.MustChangePassword, after.MustChangePassword);
        await using var check = _fixture.CreateContext();
        Assert.Equal(1, await check.AuditLogEntries.CountAsync(e => e.TargetUserAccountId == target && e.EventType == AuditEventTypes.AccountActionRefused && e.Details.Contains(rule)));
    }
}
