using System.Security.Claims;
using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace Alveara.Api.Architecture.Identity;

/// <summary>
/// ALV-N030-C02 R02-01: the "one refusal audit row per session" rule shared by <see cref="PasswordChangeGateMiddleware"/> and
/// <see cref="MfaEnrollmentGateMiddleware"/>, made safe under concurrency. Inside one short transaction:
/// <list type="number">
/// <item>take a transaction-scoped exclusive application lock named after the event type and the session key (<c>sp_getapplock</c>, bounded wait 5 s; held in
/// SQL Server, so it serialises every server process using the database, the same mechanism as <see cref="AdminAvailabilityGuard"/>);</item>
/// <item>check for an existing row reading the latest committed state (<c>READCOMMITTEDLOCK</c>, so a row-versioned snapshot cannot hide a concurrent commit);</item>
/// <item>insert the row only if none exists, then commit.</item>
/// </list>
/// The lock is per (event type, key), so unrelated audit events are never serialised or suppressed, and the audit log stays insert-only (no unique index, no update).
/// Failure behaviour: a lock timeout, a database error or a cancelled request is logged with its error class and the caller still refuses the request; the refusal
/// is the control, the audit row is the record. No retry: the next refused request of the same session tries again.
/// </summary>
public static class GateRefusalAudit
{
    public const int LockTimeoutMilliseconds = 5000;

    /// <summary>The lock could not be had within <see cref="LockTimeoutMilliseconds"/>.</summary>
    public sealed class LockTimeoutException() : Exception("The gate refusal audit lock could not be taken in time.");

    public static async Task RecordOncePerSessionAsync(HttpContext context, string eventType, string details, ILogger logger, string failureEvent)
    {
        if (!Guid.TryParse(context.User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return;
        var sid = SessionCookies.SessionIdOf(context.User);
        // Keyed on the session id (or the account, for a cookie without one).
        var key = sid ?? userId;
        var ct = context.RequestAborted;
        try
        {
            var db = context.RequestServices.GetRequiredService<AlveraDbContext>();
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            await AcquireAsync(db, $"alveara.gate-refusal:{eventType}:{key:N}", ct);
            var exists = await db.Database.SqlQuery<int>(
                $"SELECT COUNT(*) AS [Value] FROM [AuditLogEntries] WITH (READCOMMITTEDLOCK) WHERE [EventType] = {eventType} AND [TargetUserAccountId] = {key}").SingleAsync(ct) > 0;
            if (!exists)
            {
                AuditService.Record(db, eventType, entityType: sid is null ? "UserAccount" : "AuditSession", key, userId, details);
                await db.SaveChangesAsync(ct);
            }
            await transaction.CommitAsync(ct);
        }
        catch (Exception ex) when (ex is DbUpdateException or InvalidOperationException or Microsoft.Data.SqlClient.SqlException or LockTimeoutException or OperationCanceledException)
        {
            logger.LogWarning("{FailureEvent} {ErrorClass}", failureEvent, ex.GetType().Name);
        }
    }

    private static async Task AcquireAsync(AlveraDbContext db, string resource, CancellationToken ct)
    {
        await using var command = db.Database.GetDbConnection().CreateCommand();
        command.Transaction = db.Database.CurrentTransaction!.GetDbTransaction();
        command.CommandTimeout = 10;
        command.CommandText = "DECLARE @r int; EXEC @r = sp_getapplock @Resource = @resource, @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = @timeout; SELECT @r;";
        var r = command.CreateParameter(); r.ParameterName = "@resource"; r.Value = resource; command.Parameters.Add(r);
        var t = command.CreateParameter(); t.ParameterName = "@timeout"; t.Value = LockTimeoutMilliseconds; command.Parameters.Add(t);
        if (Convert.ToInt32(await command.ExecuteScalarAsync(ct)) < 0) throw new LockTimeoutException();
    }
}
