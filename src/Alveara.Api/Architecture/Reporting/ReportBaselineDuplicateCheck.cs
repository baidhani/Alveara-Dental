using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.Reporting;

/// <summary>One duplicate group: the uniqueness key and the ids of its baselines, in the cleanup order (SetAtUtc, then Id): the first id is the one cleanup keeps.</summary>
public sealed record BaselineDuplicateGroup(string NameKey, DateOnly PeriodFrom, DateOnly PeriodTo, IReadOnlyList<Guid> BaselineIds);

/// <summary>
/// <see cref="Code"/> is <see cref="BaselineNameKey.DuplicatesCode"/> exactly when <see cref="TotalGroups"/> is above zero; <see cref="Groups"/> holds at most
/// <see cref="ReportBaselineDuplicateCheck.MaxGroups"/> of them. Names and ids are for the authorised operator who runs the check, never for an ordinary log.
/// </summary>
public sealed record BaselineDuplicateReport(string? Code, int TotalGroups, IReadOnlyList<BaselineDuplicateGroup> Groups);

/// <summary>
/// ALV-N027 slice 7 (F-216; Amendment 01 A2): the read-only duplicate diagnostic. It computes the key from <c>[Name]</c> itself (not the NameKey column), so it works
/// before the migration as well as after it. It changes nothing. No current upgrade runner calls it: the ALV-N013 upgrader must call it before applying migrations;
/// until then the migration backstop (51315) refuses on every path. Its SQL is the same text the dev script <c>scripts/dev/ReportBaselineDuplicates.ps1</c> runs
/// in report-only mode (a test pins that). Failure modes: a connection or query failure is not caught here; it surfaces to the caller with its own error class.
/// </summary>
public class ReportBaselineDuplicateCheck(AlveraDbContext db, ILogger<ReportBaselineDuplicateCheck> log)
{
    public const int MaxGroups = 20;

    /// <summary>The total, then up to 20 groups (key, then comma-joined ids in the cleanup order). Read-only. Kept byte-identical with the dev script.</summary>
    public const string Sql = @"WITH [d] AS (
    SELECT UPPER(LTRIM(RTRIM([Name]))) AS [NameKey], [PeriodFrom], [PeriodTo]
    FROM [ReportBaselines]
    GROUP BY UPPER(LTRIM(RTRIM([Name]))), [PeriodFrom], [PeriodTo]
    HAVING COUNT(*) > 1)
SELECT (SELECT COUNT(*) FROM [d]) AS [TotalGroups], [g].[NameKey], [g].[PeriodFrom], [g].[PeriodTo],
    (SELECT STRING_AGG(CONVERT(nvarchar(max), [b].[Id]), N',') WITHIN GROUP (ORDER BY [b].[SetAtUtc], [b].[Id])
     FROM [ReportBaselines] AS [b]
     WHERE UPPER(LTRIM(RTRIM([b].[Name]))) = [g].[NameKey] AND [b].[PeriodFrom] = [g].[PeriodFrom] AND [b].[PeriodTo] = [g].[PeriodTo]) AS [Ids]
FROM (SELECT TOP (20) [NameKey], [PeriodFrom], [PeriodTo] FROM [d] ORDER BY [NameKey], [PeriodFrom], [PeriodTo]) AS [g]
ORDER BY [g].[NameKey], [g].[PeriodFrom], [g].[PeriodTo];";

    public async Task<BaselineDuplicateReport> RunAsync(CancellationToken ct)
    {
        var connection = (SqlConnection)db.Database.GetDbConnection();
        var opened = connection.State != ConnectionState.Open;
        if (opened) await connection.OpenAsync(ct);
        try
        {
            await using var command = new SqlCommand(Sql, connection) { CommandTimeout = 30 };
            var groups = new List<BaselineDuplicateGroup>();
            var total = 0;
            await using (var reader = await command.ExecuteReaderAsync(ct))
            {
                while (await reader.ReadAsync(ct))
                {
                    total = reader.GetInt32(0);
                    var ids = reader.GetString(4).Split(',').Select(Guid.Parse).ToList();
                    groups.Add(new BaselineDuplicateGroup(reader.GetString(1), DateOnly.FromDateTime(reader.GetDateTime(2)), DateOnly.FromDateTime(reader.GetDateTime(3)), ids));
                }
            }
            var code = total > 0 ? BaselineNameKey.DuplicatesCode : null;
            log.LogInformation("event=report_baseline_duplicate_check outcome=success code={Code} duplicate_groups={Total}", code ?? "none", total);   // the code and the count only
            return new BaselineDuplicateReport(code, total, groups);
        }
        finally
        {
            if (opened) await connection.CloseAsync();
        }
    }
}
