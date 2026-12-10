using Alveara.Api.Architecture.LoginPresentation;
using Microsoft.EntityFrameworkCore;

namespace Alveara.Api.Data;

/// <summary>ALV-N029: the sign-in theme rotation sets (model in <see cref="LoginPresentationModel"/>). Kept out of AlveraDbContext.cs, which is over the size ceiling.</summary>
public partial class AlveraDbContext
{
    public DbSet<LoginThemeRotationEntry> LoginThemeRotationEntries => Set<LoginThemeRotationEntry>();
    public DbSet<LoginThemeRotationEpoch> LoginThemeRotationEpochs => Set<LoginThemeRotationEpoch>();
}
