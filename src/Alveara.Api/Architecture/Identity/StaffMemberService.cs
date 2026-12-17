using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Permissions;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Alveara.Api.Architecture.Identity;

/// <summary>The outcome of "Add staff member" or "Create a login for this legacy staff record". <see cref="TemporaryPassword"/> is set only on the first
/// call; a replay of the same Idempotency-Key reports <see cref="Replayed"/> and never shows the password again.</summary>
public sealed record StaffMemberResult(Guid StaffProfileId, Guid UserAccountId, string Username, string Role, string? TemporaryPassword, bool Replayed, bool PracticeOwner = false,
    DateTimeOffset? TemporaryPasswordExpiresAtUtc = null);   // ALV-N027 (U-047): set with the password, for the one-time panel

/// <summary>
/// ALV-N030 (brief sections 4 to 6, R01 CR-1): new staff get a staff profile and a login together, in one transaction.
/// <list type="bullet">
/// <item><see cref="CreateAsync"/>: profile, account (<see cref="AccountKind.Staff"/>, enabled, <see cref="UserAccount.MustChangePassword"/> set) and the link.
/// A server-generated Adjective-Noun-NNN temporary password (ALV-N027, U-047; expires after 240 h) is returned once, stored only as its PBKDF2 hash, and never logged or audited.</item>
/// <item><see cref="CreateLegacyLoginAsync"/>: the same for an existing active profile created before ACCT that has no login. It never links an existing account.</item>
/// <item>Role rule (ALV-N018 full-subset rule): an Administrator may create any working role; anyone else only a non-Admin role whose effective permissions are
/// a subset of their own.</item>
/// <item>Idempotency: the new ids are derived from the actor and the Idempotency-Key, so a replay finds the rows already made and answers "already created"
/// without the password; a concurrent duplicate meets the primary key and is answered the same way.</item>
/// </list>
/// Failure behaviour: any failure rolls the whole transaction back (no profile without its login); validation failures are <see cref="ConfigurationException"/>
/// with a stable code.
/// </summary>
public class StaffMemberService(AlveraDbContext db, IPracticeClock clock, IEffectivePermissions permissions)
{
    /// <summary>ALV-N027 (U-047): a temporary password stops signing in 240 hours (10 days) after it is issued.</summary>
    public static readonly TimeSpan TemporaryPasswordLifetime = TimeSpan.FromHours(240);

    /// <summary>Test hook: runs after the profile is written and before the account is, inside the transaction (S9 fault injection).</summary>
    internal Func<Task>? TestHook_AfterProfileInsert { get; set; }

    /// <summary>Test hook: runs after the account and the link are written and before the owner designation is, inside the transaction (S24 fault injection).</summary>
    internal Func<Task>? TestHook_BeforeDesignation { get; set; }

    /// <summary>Test hook (ALV-N028 preflight G5, U-108): runs after the replay and username checks and before the transaction, so a test can let a concurrent
    /// create with the same key commit first and drive the duplicate-key recovery path deterministically.</summary>
    internal Func<Task>? TestHook_AfterChecks { get; set; }

    /// <summary>ALV-N027 (U-047): Adjective-Noun-NNN from the frozen lists; see <see cref="TemporaryPasswordGenerator"/>.</summary>
    public static string GenerateTemporaryPassword() => TemporaryPasswordGenerator.Generate();

    internal static Guid DerivedId(string purpose, Guid actor, string key, Guid? scope = null)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes($"alveara.staff-member.{purpose}:{actor:N}:{scope?.ToString("N")}:{key}"));
        return new Guid(bytes.AsSpan(0, 16));
    }

    /// <summary>
    /// "Add staff member". With <paramref name="practiceOwner"/> (ALV-N030-C01, brief 18.4, the U-046 single call) the same transaction also designates the new
    /// person the Practice Owner - both or neither: the role must be Administrator (E2, 400 before anything is written), the actor an enabled Administrator
    /// (E1a, checked under its lock), and no designation may ever have existed (409 <c>owner_already_designated</c>, nothing created). Locks follow 18.3a.
    /// ALV-N035: the request carries the staff profile fields (brief section 3.1); the display name is derived from the names and is NOT unique (D-N35-2).
    /// The caller holds ManageUsers as well as ManagePracticeConfiguration, so the private group is accepted and phone is required.
    /// </summary>
    public async Task<StaffMemberResult> CreateAsync(StaffNameFields? names, StaffPrivateFields? privateFields, string? jobTitle, string? username, string? role,
        string? idempotencyKey, Guid actor, CancellationToken ct, bool practiceOwner = false)
    {
        var key = RequireKey(idempotencyKey);
        var staffId = DerivedId("profile", actor, key);
        var replay = await ReplayWithHashAsync(staffId, ct);

        var (clean, priv) = StaffProfileInput.Validate(names, privateFields, privateRequired: true, PracticeToday());
        var title = ConfigurationWrite.OptionalText(jobTitle, "Job title", 80);
        var login = RequireUsername(username);
        var targetRole = await RequireAllowedRoleAsync(role, actor, ct);
        // ALV-N028 preflight G5 (U-108, OD-3): the key is bound to the original normalized request (its stored fingerprint), not to the profile as later edited;
        // a key reused for different details is refused and nothing changes.
        var requestHash = CreateRequestHash(clean, priv!, title, login, targetRole, practiceOwner);
        if (replay is { } found) return BoundReplay(found, requestHash);
        if (practiceOwner && targetRole != Role.Admin)
            throw new ConfigurationException(PracticeOwnerGuard.TargetMustBeAdministrator,
                "The Practice Owner must sign in with the Administrator role. Choose Administrator as the role.");
        if (practiceOwner && await db.PracticeOwnerDesignations.AnyAsync(ct)) throw PracticeOwnerService.AlreadyDesignated();   // early; re-checked under the locks
        if (await db.UserAccounts.AnyAsync(u => u.Username == login, ct))
            throw new ConfigurationException("username_taken", "That username is already in use.", 409);

        if (TestHook_AfterChecks is { } afterChecks) await afterChecks();
        var password = GenerateTemporaryPassword();
        var account = NewAccount(DerivedId("account", actor, key), login, targetRole, password);
        var staff = new StaffProfile
        {
            Id = staffId, DisplayName = clean.DisplayName, DisplayNameDerived = true, FirstName = clean.FirstName, MiddleInitial = clean.MiddleInitial, LastName = clean.LastName,
            JobTitle = title, IsActive = true, CreatedAtUtc = clock.UtcNow, CreateRequestHash = requestHash,
        };
        StaffProfileInput.ApplyPrivate(staff, priv!);

        await using var tx = practiceOwner
            ? await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct)
            : await db.Database.BeginTransactionAsync(ct);
        try
        {
            LockedAccount? designator = null;
            if (practiceOwner)
            {
                // 18.3a: the guard, then the designation range ("never designated"), then the actor's account row
                await AdminAvailabilityGuard.AcquireAsync(db, ct);
                if (await db.PracticeOwnerDesignations.AnyAsync(ct)) throw PracticeOwnerService.AlreadyDesignated();
                (await PracticeOwnerGuard.LockAccountsAsync(db, [actor], ct)).TryGetValue(actor, out designator);
                if (!PracticeOwnerGuard.IsEligibleDesignator(designator))
                {
                    await tx.RollbackAsync(ct);
                    db.ChangeTracker.Clear();
                    await PracticeOwnerService.RefuseActorAsync(db, actor, designator, ct);
                }
            }
            db.StaffProfiles.Add(staff);
            ConfigurationWrite.Audit(db, ConfigurationAuditEvents.Created, nameof(StaffProfile), staff.Id, actor, "Staff profile created with a login account.");
            await db.SaveChangesAsync(ct);
            if (TestHook_AfterProfileInsert is { } hook) await hook();
            db.UserAccounts.Add(account);
            await db.SaveChangesAsync(ct);
            staff.UserAccountId = account.Id;
            AuditCreated(account, staff.Id, actor, "A staff member was added with a login account.");
            await db.SaveChangesAsync(ct);
            if (practiceOwner)
            {
                if (TestHook_BeforeDesignation is { } beforeDesignation) await beforeDesignation();
                PracticeOwnerService.StageDesignation(db, staff.Id, designator!, clock.UtcNow);
                await db.SaveChangesAsync(ct);
            }
            await tx.CommitAsync(ct);
        }
        catch (AdminGuardBusyException)
        {
            await tx.RollbackAsync(CancellationToken.None);
            db.ChangeTracker.Clear();
            throw new ConfigurationException("admin_guard_busy", "Another administrator change is in progress. Try again in a moment.", 409);
        }
        catch (DbUpdateException ex) when (IsDuplicate(ex))
        {
            await tx.RollbackAsync(ct);
            db.ChangeTracker.Clear();
            // the same key won a race: answered as a replay only when that winner was created by this same request (U-108)
            if (await ReplayWithHashAsync(staffId, ct) is { } concurrent) return BoundReplay(concurrent, requestHash);
            throw new ConfigurationException("staff_member_conflict", "That username was just taken. Check the staff list and try again.", 409);
        }
        return new StaffMemberResult(staff.Id, account.Id, account.Username, account.Role.ToString(), password, Replayed: false, PracticeOwner: practiceOwner,
            TemporaryPasswordExpiresAtUtc: account.TemporaryPasswordExpiresAtUtc);
    }

    public async Task<StaffMemberResult> CreateLegacyLoginAsync(Guid staffId, string? username, string? role, string? idempotencyKey, Guid actor, CancellationToken ct)
    {
        var key = RequireKey(idempotencyKey);
        var accountId = DerivedId("legacy-account", actor, key, staffId);
        var staff = await db.StaffProfiles.SingleOrDefaultAsync(s => s.Id == staffId, ct) ?? throw PracticeConfigurationService.NotFound("Staff profile");
        if (staff.UserAccountId == accountId && await ReplayAsync(staffId, ct) is { } replay) return replay;
        if (staff.UserAccountId is not null)
            throw new ConfigurationException("staff_has_login", "This staff member already has a login.", 409);
        if (!staff.IsActive)
            throw new ConfigurationException("staff_inactive", "Reactivate this staff member before creating a login.", 409);

        var login = RequireUsername(username);
        var targetRole = await RequireAllowedRoleAsync(role, actor, ct);
        if (await db.UserAccounts.AnyAsync(u => u.Username == login, ct))
            throw new ConfigurationException("username_taken", "That username is already in use.", 409);

        var password = GenerateTemporaryPassword();
        var account = NewAccount(accountId, login, targetRole, password);
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        try
        {
            db.UserAccounts.Add(account);
            await db.SaveChangesAsync(ct);
            // Only a profile that still has no login is linked (a concurrent legacy-login on the same profile loses here).
            var linked = await db.StaffProfiles.Where(s => s.Id == staffId && s.UserAccountId == null && s.IsActive)
                .ExecuteUpdateAsync(s => s.SetProperty(p => p.UserAccountId, account.Id), ct);
            if (linked != 1) throw new ConfigurationException("staff_has_login", "This staff member already has a login.", 409);
            ConfigurationWrite.Audit(db, ConfigurationAuditEvents.StaffAccountLinkChanged, nameof(StaffProfile), staffId, actor, "A login was created for a legacy staff record.");
            AuditCreated(account, staffId, actor, "A login was created for a legacy staff record.");
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }
        catch (DbUpdateException ex) when (IsDuplicate(ex))
        {
            await tx.RollbackAsync(ct);
            db.ChangeTracker.Clear();
            if (await ReplayAsync(staffId, ct) is { UserAccountId: var id } concurrent && id == accountId) return concurrent;
            throw new ConfigurationException("username_taken", "That username is already in use.", 409);
        }
        return new StaffMemberResult(staffId, account.Id, account.Username, account.Role.ToString(), password, Replayed: false,
            TemporaryPasswordExpiresAtUtc: account.TemporaryPasswordExpiresAtUtc);
    }

    private DateOnly PracticeToday() => DateOnly.FromDateTime(clock.ToPracticeLocal(clock.UtcNow).DateTime);

    internal static ConfigurationException KeyReusedForDifferentMember() =>
        new("idempotency_key_reused", "That save key was already used to add a different staff member. Nothing was changed; check the details and add them again.", 409);

    /// <summary>
    /// ALV-N028 preflight G5 (U-108, OD-3): the fingerprint of the normalized create request - names, job title, every private field, username, role and the
    /// Practice Owner flag - as lower-case SHA-256 hex. Each field is length-prefixed, so no two different requests share an input. Only the hash is stored;
    /// it is compared, never logged.
    /// </summary>
    internal static string CreateRequestHash(CleanStaffNames clean, CleanStaffPrivate priv, string? title, string login, Role role, bool practiceOwner)
    {
        var sb = new StringBuilder("alveara.staff-member.create.v1");
        foreach (var f in new[] { clean.FirstName, clean.MiddleInitial, clean.LastName, title, priv.Phone, priv.Email, priv.DateOfBirth?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                     priv.EmergencyName, priv.EmergencyRelationship, priv.EmergencyPhone, login, role.ToString(), practiceOwner ? "owner" : "not-owner" })
            sb.Append('|').Append(f is null ? "-1" : f.Length.ToString(System.Globalization.CultureInfo.InvariantCulture)).Append(':').Append(f);
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(sb.ToString())));
    }

    /// <summary>
    /// ALV-N028 preflight G5 (U-108): a found replay is answered only when it was created by this same request. A profile from before the fingerprint (legacy,
    /// null hash) cannot be verified, so it is an explicit conflict, never an "already created" that might describe a different request (owner, 2026-12-11).
    /// </summary>
    private static StaffMemberResult BoundReplay((StaffMemberResult Result, string? Hash) replay, string requestHash) =>
        replay.Hash is null ? throw KeyUnverifiable() : replay.Hash == requestHash ? replay.Result : throw KeyReusedForDifferentMember();

    internal static ConfigurationException KeyUnverifiable() =>
        new("idempotency_key_unverifiable", "That save key was already used, and the earlier request cannot be checked against this one. Nothing was changed; check the staff list before adding them again.", 409);

    private async Task<StaffMemberResult?> ReplayAsync(Guid staffId, CancellationToken ct) => (await ReplayWithHashAsync(staffId, ct))?.Result;

    private async Task<(StaffMemberResult Result, string? Hash)?> ReplayWithHashAsync(Guid staffId, CancellationToken ct)
    {
        var row = await db.StaffProfiles.AsNoTracking().Where(s => s.Id == staffId && s.UserAccountId != null)
            .Select(s => new { s.Id, AccountId = s.UserAccountId!.Value, s.UserAccount!.Username, s.UserAccount.Role, s.CreateRequestHash }).SingleOrDefaultAsync(ct);
        if (row is null) return null;
        var owner = await db.PracticeOwnerDesignations.AsNoTracking().AnyAsync(d => d.StaffProfileId == row.Id && d.EndedAtUtc == null, ct);
        return (new StaffMemberResult(row.Id, row.AccountId, row.Username, row.Role.ToString(), null, Replayed: true, PracticeOwner: owner), row.CreateRequestHash);
    }

    private UserAccount NewAccount(Guid id, string username, Role role, string temporaryPassword) => new()
    {
        Id = id, Username = username, PasswordHash = Pbkdf2PasswordHasher.Hash(temporaryPassword), Role = role, IsDisabled = false,
        AccountKind = AccountKind.Staff, MustChangePassword = true, CreatedAtUtc = clock.UtcNow,
        TemporaryPasswordExpiresAtUtc = clock.UtcNow + TemporaryPasswordLifetime,   // ALV-N027 (U-047)
    };

    private void AuditCreated(UserAccount account, Guid staffId, Guid actor, string what)
    {
        AuditService.Record(db, AuditEventTypes.StaffMemberCreated, "UserAccount", account.Id, actor, $"{what} Staff profile {staffId}; role {account.Role}.");
        AuditService.Record(db, AuditEventTypes.TemporaryPasswordIssued, "UserAccount", account.Id, actor, "A temporary password was issued; it must be changed at first sign-in.");
    }

    private static string RequireKey(string? key)
    {
        var k = key?.Trim() ?? "";
        if (k.Length is 0 or > 200) throw new ConfigurationException("idempotency_key_required", "An Idempotency-Key header (1 to 200 characters) is required.");
        return k;
    }

    private static string RequireUsername(string? username)
    {
        var name = AccountService.NormalizeUsername(username);
        if (name.Length == 0) throw new ConfigurationException("username_required", "A username is required.");
        if (name.Length > 256) throw new ConfigurationException("validation_failed", "A username is at most 256 characters.");
        return name;
    }

    /// <summary>The role must be a working role; a non-Administrator may only give a non-Admin role whose permissions are all their own (403 otherwise).</summary>
    private async Task<Role> RequireAllowedRoleAsync(string? role, Guid actor, CancellationToken ct)
    {
        if (!Enum.TryParse<Role>(role?.Trim(), ignoreCase: true, out var target) || target == Role.Unassigned || !Enum.IsDefined(target))
            throw new ConfigurationException("role_invalid", "Choose a role for the new login.");
        var actorRole = await db.UserAccounts.AsNoTracking().Where(u => u.Id == actor).Select(u => (Role?)u.Role).SingleOrDefaultAsync(ct);
        if (actorRole == Role.Admin) return target;
        if (actorRole is null || target == Role.Admin)
            throw new ConfigurationException(AccountTargetRules.TargetIsAdmin, "Only an Administrator can create an Administrator login.", 403);
        var actorSet = await permissions.PermissionsForAsync(actorRole.Value, ct);
        var targetSet = await permissions.PermissionsForAsync(target, ct);
        if (!targetSet.IsSubsetOf(actorSet))
            throw new ConfigurationException(AccountTargetRules.TargetExceedsActor, "You can only create a login whose permissions you hold yourself.", 403);
        return target;
    }

    private static bool IsDuplicate(DbUpdateException ex) => ex.InnerException is SqlException { Number: 2627 or 2601 };
}
