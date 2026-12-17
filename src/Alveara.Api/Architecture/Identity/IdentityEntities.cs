namespace Alveara.Api.Architecture.Identity;

/// <summary>
/// Three distinct entities per ALV-N002's identity-separation requirement. A person's login
/// account, their staff employment profile, and their clinical provider profile are related but
/// distinct concepts, linked explicitly rather than conflated.
/// </summary>
public class UserAccount
{
    public Guid Id { get; set; }
    public required string Username { get; set; }

    // STORY-001: PBKDF2 hash, never the plaintext password. Nullable only because ALV-N002
    // seeded this column before this story existed; every account this story creates has one.
    public string? PasswordHash { get; set; }

    public Role Role { get; set; }

    // STORY-001 account-lockout state. A failed login increments the counter; reaching the
    // configured threshold sets LockedOutUntilUtc, after which further attempts — even with the
    // correct password — are rejected until that time passes. A successful login resets both.
    public int FailedLoginAttempts { get; set; }
    public DateTimeOffset? LockedOutUntilUtc { get; set; }

    public int SessionTimeoutMinutes { get; set; } = 30;
    public DateTimeOffset CreatedAtUtc { get; set; }

    // ALV-001-C01 additions below.

    /// <summary>A disabled account can never authenticate, regardless of password/MFA/lockout state.</summary>
    public bool IsDisabled { get; set; }

    /// <summary>
    /// Regenerated on password change, MFA change, disable, or role change. Embedded as a claim
    /// in the session cookie and checked on every request (see CookieAuthenticationOptions'
    /// OnValidatePrincipal) — a stamp mismatch means the session was issued before a
    /// security-relevant change and is rejected, giving real server-side "sign out everywhere"
    /// without needing a server-side session store.
    /// </summary>
    public Guid SecurityStamp { get; set; } = Guid.NewGuid();

    public bool MfaEnabled { get; set; }

    /// <summary>
    /// The TOTP secret, protected at rest via ASP.NET Core's Data Protection API (never stored or
    /// logged in plaintext). Null until MFA enrollment completes.
    /// </summary>
    public string? MfaSecretProtected { get; set; }

    /// <summary>
    /// R02 (review finding ALV-001-C01-R01-01): a newly generated secret sits here, inert, from
    /// the moment enrollment/replacement begins until a correct code confirms it. The active
    /// <see cref="MfaSecretProtected"/>/<see cref="MfaEnabled"/> state is never touched until that
    /// confirmation succeeds, so starting (and abandoning) re-enrollment can never disable an
    /// already-established factor.
    /// </summary>
    public string? PendingMfaSecretProtected { get; set; }

    /// <summary>ALV-N030: what kind of account this is. Every human staff member's interactive account is <see cref="AccountKind.Staff"/>; the one account-only
    /// <see cref="AccountKind.DeploymentAdministrator"/> (at most one, enforced by a filtered unique index) is created by first-run setup and holds the Admin role.</summary>
    public AccountKind AccountKind { get; set; } = AccountKind.Staff;

    /// <summary>ALV-N030: set only when ALV-N030 issues a temporary password (Add staff member, legacy login). While it is set the server refuses every request but
    /// the password-change, sign-out and session-bootstrap routes. Cleared by a successful password change or a completed password reset; never set by a reset.</summary>
    public bool MustChangePassword { get; set; }

    /// <summary>ALV-N027 (U-047, Amendment A2): when the current temporary password stops signing in. Set to issue time + 240 h by Add staff member, a legacy
    /// login and Reissue temporary password; never set or extended by Issue password reset. Cleared, together with <see cref="MustChangePassword"/>, by the
    /// required first-use change and by a completed reset. Expiry does not end onboarding: the account stays pending until one of those succeeds.</summary>
    public DateTimeOffset? TemporaryPasswordExpiresAtUtc { get; set; }

    /// <summary>ALV-N030-C02 (brief 19.5): set only when first-run setup creates, or console recovery creates or resets, the Deployment Administrator. While it is
    /// set the server refuses every signed-in request except the five marked <see cref="AllowedWhileMfaEnrollmentRequiredAttribute"/>. Cleared in the same update
    /// that activates a confirmed MFA factor. Existing accounts keep the default (false): nothing is forced on an account that existed before.</summary>
    public bool MustEnrollMfa { get; set; }

    /// <summary>ALV-N033 (brief 4.1): the durable recovery restriction. Set only by an administrator MFA reset; cleared only by an enrolment confirmed in the session
    /// bound by a verified recovery code. While it is set, only that live bound session may enrol; every other session is held by the recovery gate, whatever state
    /// the handoff rows are in (expired, voided, lapsed or missing).</summary>
    public bool MfaRecoveryRequired { get; set; }
}

/// <summary>ALV-N030: the kind of a login account. Stored as a tinyint; values are append-only.</summary>
public enum AccountKind : byte
{
    Staff = 0,
    DeploymentAdministrator = 1,
}

/// <summary>An employment/staff record — may or may not have a login (e.g. a biller might not).</summary>
public class StaffProfile
{
    public Guid Id { get; set; }
    public Guid? UserAccountId { get; set; }
    public UserAccount? UserAccount { get; set; }
    public required string DisplayName { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }

    /// <summary>ALV-N003: inactivated, never deleted - a former staff member's history must keep resolving.</summary>
    public bool IsActive { get; set; } = true;

    /// <summary>ALV-N003: free-text job title (e.g. "Front desk lead"); distinct from the login Role.</summary>
    public string? JobTitle { get; set; }

    /// <summary>ALV-N026 S6 (PD-11): optional prescriber details, edited by an administrator and copied into a prescription issue at issue. Absent ones are left off the printout.</summary>
    public string? CredentialLabel { get; set; }
    public string? LicenseNumber { get; set; }
    public string? LicenseJurisdiction { get; set; }
    /// <summary>Exactly 10 digits when present (validated on save; no check-digit claim).</summary>
    public string? Npi { get; set; }

    /// <summary>
    /// ALV-N035 (U-048): the staff profile fields. All nullable: a profile created before ALV-N035 ("legacy") keeps working until it is completed, and its
    /// <see cref="DisplayName"/> is never rewritten. Ordinary: names and the photo. Private (ManagePracticeConfiguration AND ManageUsers, or the person
    /// themselves): <see cref="Phone"/>, <see cref="Email"/>, <see cref="DateOfBirth"/> and the emergency contact. No identification numbers.
    /// </summary>
    public string? FirstName { get; set; }
    public string? MiddleInitial { get; set; }
    public string? LastName { get; set; }
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public DateOnly? DateOfBirth { get; set; }
    public string? EmergencyContactName { get; set; }
    public string? EmergencyContactRelationship { get; set; }
    public string? EmergencyContactPhone { get; set; }

    /// <summary>ALV-N035: true when <see cref="DisplayName"/> is derived from the names (profiles created by ALV-N035 or later); null on legacy rows, whose name is never rewritten.</summary>
    public bool? DisplayNameDerived { get; set; }

    /// <summary>
    /// ALV-N028 preflight G5 (U-108, OD-3): SHA-256 (lower-case hex) of the normalized "Add staff member" request that created this profile, so a replay of
    /// the same Idempotency-Key is bound to the original request, not to the profile as it is now (later edits do not change it). Set once, never updated;
    /// null on profiles created before this column (legacy) and on legacy-login profiles.
    /// </summary>
    public string? CreateRequestHash { get; set; }

    /// <summary>ALV-N035: the stored photo derivative (re-encoded, no metadata), set only by the photo routes; counted as a reference by the integrity sweep.</summary>
    public Guid? PhotoBlobId { get; set; }
    public string? PhotoContentType { get; set; }
    public string? PhotoSha256 { get; set; }
    public int? PhotoWidth { get; set; }
    public int? PhotoHeight { get; set; }

    /// <summary>
    /// ALV-002-C01: SQL Server rowversion, configured via EF Core's <c>IsRowVersion()</c>
    /// (AlveraDbContext). StaffProfile is this story's representative currently-existing mutable
    /// record for demonstrating optimistic-concurrency/stale-edit rejection (see
    /// ConcurrencyGuardTests.cs) - chosen over UserAccount specifically because UserAccount already
    /// has its own deliberate concurrency-safety design (atomic ExecuteUpdateAsync bulk updates for
    /// the lockout counter, login-success reset, etc. - see AccountService) that a generic
    /// change-tracker-based version token would conflict with: those bulk updates bypass the
    /// change tracker entirely, so a RowVersion column on UserAccount would go stale in any
    /// already-tracked entity and spuriously reject legitimate, non-concurrent, sequential updates
    /// (confirmed by three ALV-001-C01 regression failures when this was tried against UserAccount
    /// directly). StaffProfile has no competing bulk-update path, so it demonstrates the primitive
    /// cleanly without disturbing ALV-001-C01's already-approved concurrency design.
    /// Auto-managed by the database; application code never sets it.
    /// </summary>
    public byte[] RowVersion { get; set; } = [];
}

/// <summary>
/// A clinical provider profile — the entity scheduling/clinical records actually attribute care
/// to. Linked to a staff profile (a provider is also staff) but modeled separately because not
/// every staff member is a clinical provider, and future stories (multi-location, credentialing)
/// attach data here that has no meaning for non-clinical staff.
/// </summary>
public class ProviderProfile
{
    public Guid Id { get; set; }
    public Guid StaffProfileId { get; set; }
    public StaffProfile? StaffProfile { get; set; }
    /// <summary>ALV-N027 slice 6 Part B (Addendum 05 rev 4): the catalogue-v1 code (see SpecialtyCatalogueV1); CUSTOM carries <see cref="SpecialtyCustomText"/>.</summary>
    public required string SpecialtyCode { get; set; }
    /// <summary>The trimmed custom specialty text, only when <see cref="SpecialtyCode"/> is CUSTOM; null otherwise.</summary>
    public string? SpecialtyCustomText { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }

    /// <summary>ALV-N003: inactivated, never deleted - past appointments/records still resolve this provider.</summary>
    public bool IsActive { get; set; } = true;

    /// <summary>ALV-N003: optimistic-concurrency token (see StaffProfile.RowVersion).</summary>
    public byte[] RowVersion { get; set; } = [];

    /// <summary>
    /// ALV-N003 R02 (review finding ALV-N003-R01-02): the revision of this provider's WEEKLY
    /// SCHEDULE, a versioned aggregate whose rows live in another table. Every replacement must
    /// present the revision the caller read and increments it in the SAME transaction as the row
    /// replacement, so two replacements that both read the same schedule cannot both commit - the
    /// second one's UPDATE matches zero rows and is rejected as a conflict, instead of the two
    /// merging into a union neither caller asked for. Deliberately separate from
    /// <see cref="RowVersion"/> so editing a specialty never conflicts with editing hours.
    /// </summary>
    public int AvailabilityRevision { get; set; }
}
