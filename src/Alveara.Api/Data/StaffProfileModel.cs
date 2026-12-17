using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Identity;

namespace Alveara.Api.Data;

/// <summary>
/// The <see cref="StaffProfile"/> model, moved out of <c>AlveraDbContext.cs</c> by ALV-N035 (brief section 7) without change to the existing columns.
/// ALV-N035 adds the nullable profile fields and makes the DisplayName index non-unique: two staff members may share a name (owner decision D-N35-2,
/// 2026-12-10); they are told apart by id, username and a display-only qualifier, never by name.
/// </summary>
internal static class StaffProfileModel
{
    public static void Configure(ModelBuilder modelBuilder) => modelBuilder.Entity<StaffProfile>(e =>
    {
        e.HasOne(s => s.UserAccount)
            .WithMany()
            .HasForeignKey(s => s.UserAccountId)
            .OnDelete(DeleteBehavior.SetNull);
        // ALV-002-C01: SQL Server rowversion - the database maintains it on every UPDATE and EF Core puts it in the WHERE clause, so a stale save affects
        // zero rows and raises DbUpdateConcurrencyException (translated by ConcurrencySaveGuard). See StaffProfile.RowVersion.
        e.Property(s => s.RowVersion).IsRowVersion();

        // ALV-N003: a staff profile is inactivated, never deleted, and a login account links to at most one staff profile.
        e.Property(s => s.IsActive).HasDefaultValue(true);
        e.Property(s => s.DisplayName).HasMaxLength(120);
        e.Property(s => s.JobTitle).HasMaxLength(80);
        // ALV-N026 S6 (PD-11): optional prescriber details; an NPI is exactly 10 digits when present
        e.Property(s => s.CredentialLabel).HasMaxLength(40);
        e.Property(s => s.LicenseNumber).HasMaxLength(40);
        e.Property(s => s.LicenseJurisdiction).HasMaxLength(40);
        e.Property(s => s.Npi).HasMaxLength(10);
        e.ToTable(t =>
        {
            t.HasCheckConstraint("CK_StaffProfiles_Npi", "[Npi] IS NULL OR ([Npi] NOT LIKE '%[^0-9]%' AND LEN([Npi]) = 10)");
            // ALV-N028 preflight G5 (U-108): the creating request's fingerprint, 64 lower-case hex characters when present
            t.HasCheckConstraint("CK_StaffProfiles_CreateRequestHash",
                "[CreateRequestHash] IS NULL OR (LEN([CreateRequestHash]) = 64 AND [CreateRequestHash] COLLATE Latin1_General_BIN2 NOT LIKE '%[^0-9a-f]%')");
        });
        // ALV-N035: non-unique (D-N35-2); kept as an index because the staff lists order by display name
        e.HasIndex(s => s.DisplayName);
        e.HasIndex(s => s.UserAccountId).IsUnique().HasFilter("[UserAccountId] IS NOT NULL");

        // ALV-N035 (U-048): profile fields, all nullable (legacy profiles keep working until completed)
        e.Property(s => s.FirstName).HasMaxLength(StaffProfileInput.MaxNameLength);
        e.Property(s => s.MiddleInitial).HasMaxLength(1).IsFixedLength();
        e.Property(s => s.LastName).HasMaxLength(StaffProfileInput.MaxNameLength);
        e.Property(s => s.Phone).HasMaxLength(40);
        e.Property(s => s.Email).HasMaxLength(200);
        e.Property(s => s.EmergencyContactName).HasMaxLength(120);
        e.Property(s => s.EmergencyContactRelationship).HasMaxLength(60);
        e.Property(s => s.EmergencyContactPhone).HasMaxLength(40);
        e.Property(s => s.PhotoContentType).HasMaxLength(20);
        e.Property(s => s.PhotoSha256).HasMaxLength(64).IsFixedLength().IsUnicode(false);
        e.Property(s => s.CreateRequestHash).HasMaxLength(64).IsFixedLength().IsUnicode(false);
    });
}
