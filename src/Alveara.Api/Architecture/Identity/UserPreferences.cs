using Alveara.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Alveara.Api.Architecture.Identity;

/// <summary>
/// ALV-N027 (N27-S3-10, brief 5.4; ask the owner before rejecting): one account's cosmetic preferences, kept on the server so they follow the person across shared
/// workstations. Today only the patient workspace tab layout. Not audited (self-only, no patient, clinical, financial or security-policy data; accepted at BRIEFING-R02).
/// </summary>
public class UserPreference
{
    public Guid UserAccountId { get; set; }
    public string WorkspaceTabLayout { get; set; } = WorkspaceTabLayouts.Grouped;
    public DateTimeOffset UpdatedAtUtc { get; set; }
}

/// <summary>The allowed workspace tab layouts. A layout only arranges tabs the permission filter already allows; a new layout is a new value here, in the CHECK and in the client's layout table.</summary>
public static class WorkspaceTabLayouts
{
    public const string Grouped = "Grouped";
    public const string AllTabs = "AllTabs";
    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal) { Grouped, AllTabs };
}

/// <summary>Thrown for a layout that is not in <see cref="WorkspaceTabLayouts.All"/> (answered 400 <c>invalid_layout</c>).</summary>
public class InvalidWorkspaceTabLayoutException() : Exception("The workspace tab layout must be one of the allowed values.");

/// <summary>
/// ALV-N027 (N27-S3-10): reads and writes the caller's own preferences. A missing row reads as Grouped. A write is last-write-wins and idempotent (the same value twice
/// leaves the same row); a concurrent first write that meets the primary key is retried once as an update.
/// </summary>
public sealed class UserPreferenceService(AlveraDbContext db)
{
    public async Task<string> WorkspaceTabLayoutAsync(Guid accountId, CancellationToken ct) =>
        await db.UserPreferences.AsNoTracking().Where(p => p.UserAccountId == accountId).Select(p => p.WorkspaceTabLayout).SingleOrDefaultAsync(ct) ?? WorkspaceTabLayouts.Grouped;

    public async Task<string> SetWorkspaceTabLayoutAsync(Guid accountId, string? layout, DateTimeOffset nowUtc, CancellationToken ct)
    {
        if (layout is null || !WorkspaceTabLayouts.All.Contains(layout)) throw new InvalidWorkspaceTabLayoutException();
        var updated = await db.UserPreferences.Where(p => p.UserAccountId == accountId)
            .ExecuteUpdateAsync(s => s.SetProperty(p => p.WorkspaceTabLayout, layout).SetProperty(p => p.UpdatedAtUtc, nowUtc), ct);
        if (updated == 1) return layout;
        db.UserPreferences.Add(new UserPreference { UserAccountId = accountId, WorkspaceTabLayout = layout, UpdatedAtUtc = nowUtc });
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is Microsoft.Data.SqlClient.SqlException { Number: 2627 or 2601 })
        {
            db.ChangeTracker.Clear();                                                                     // another request made the row first: last write wins
            await db.UserPreferences.Where(p => p.UserAccountId == accountId)
                .ExecuteUpdateAsync(s => s.SetProperty(p => p.WorkspaceTabLayout, layout).SetProperty(p => p.UpdatedAtUtc, nowUtc), ct);
        }
        return layout;
    }
}
