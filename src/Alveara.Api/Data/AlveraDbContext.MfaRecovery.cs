using Alveara.Api.Architecture.Identity;
using Microsoft.EntityFrameworkCore;

namespace Alveara.Api.Data;

/// <summary>
/// ALV-N033 (brief 4.1, 4.2): the administrator-assisted MFA recovery model. Kept out of AlveraDbContext.cs, which is over the 500-line ceiling; that file only calls
/// <see cref="ConfigureMfaRecovery"/>.
/// </summary>
public partial class AlveraDbContext
{
    public DbSet<MfaRecoveryHandoff> MfaRecoveryHandoffs => Set<MfaRecoveryHandoff>();

    private static void ConfigureMfaRecovery(ModelBuilder modelBuilder)
    {
        // The durable recovery restriction: existing rows get 0; only an administrator reset sets it.
        modelBuilder.Entity<UserAccount>().Property(u => u.MfaRecoveryRequired).HasDefaultValue(false);

        modelBuilder.Entity<MfaRecoveryHandoff>(e =>
        {
            e.Property(h => h.CodeHash).HasMaxLength(64).IsUnicode(false);
            e.Property(h => h.ReasonCode).HasConversion<string>().HasMaxLength(40);
            e.Property(h => h.VerificationMethod).HasConversion<string>().HasMaxLength(40);
            e.Property(h => h.Kind).HasConversion<string>().HasMaxLength(20);
            e.Property(h => h.VoidReason).HasConversion<string>().HasMaxLength(20);
            e.HasOne<UserAccount>().WithMany().HasForeignKey(h => h.UserAccountId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<UserAccount>().WithMany().HasForeignKey(h => h.IssuedByUserAccountId).OnDelete(DeleteBehavior.Restrict);
            // At most one current handoff (not completed, not voided) per account: the backstop for brief 4.2.
            e.HasIndex(h => h.UserAccountId).IsUnique().HasFilter("[CompletedAtUtc] IS NULL AND [VoidedAtUtc] IS NULL").HasDatabaseName("UX_MfaRecoveryHandoffs_OneCurrent");
            e.HasIndex(h => h.BoundSessionId);
        });
    }
}
