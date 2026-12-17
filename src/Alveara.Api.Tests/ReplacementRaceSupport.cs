using System.Data.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Data;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N036 (brief rev3 section 11, race tests): forces the order of a replacement and a competing write on two real connections, without timing guesses.
/// <list type="bullet">
/// <item><see cref="CompetitorFirstAsync"/>: the test holds the FIRST scheduling lock the replacement takes (sorted names, so an operatory lock) and that the competitor does not take; the
/// replacement does its reads and early checks, then waits on that lock; the competitor commits; the lock is released and the replacement continues under its locks.</item>
/// <item><see cref="GateAfterEligibility"/>: pauses the replacement inside its transaction right after its eligibility re-read under the locks (all scheduling locks and plan rows held, nothing
/// saved yet), so a competitor runs while the replacement is between its checks and its save.</item>
/// </list>
/// </summary>
internal static class ReplacementRaceSupport
{
    public static string OperatoryLock(Guid operatoryId) => $"appointment:operatory:{operatoryId:N}";

    /// <summary>Runs <paramref name="competitor"/> while the replacement waits on <paramref name="heldLock"/>; returns the replacement's exception (null when it succeeded).</summary>
    public static async Task<Exception?> CompetitorFirstAsync(TestDatabaseFixture fixture, string heldLock, Func<Task> replace, Func<Task> competitor)
    {
        Task replacement;
        await using (var holder = fixture.CreateContext())
        {
            await using var transaction = await holder.Database.BeginTransactionAsync();
            await SchedulingGuards.AcquireLockAsync(holder, heldLock, default);
            replacement = Task.Run(replace);
            Assert.True(await WaitUntilBlockedAsync(fixture, replacement), "the replacement never waited on the held lock, so the order was not forced");
            await competitor();
            await transaction.RollbackAsync();
        }
        try
        {
            await replacement;
            return null;
        }
        catch (Exception ex)
        {
            return ex;
        }
    }

    /// <summary>True once some request in this test database waits on another session; false if <paramref name="task"/> finished first or nothing blocked within about 8 seconds.</summary>
    public static async Task<bool> WaitUntilBlockedAsync(TestDatabaseFixture fixture, Task task)
    {
        await using var watcher = fixture.CreateContext();
        for (var i = 0; i < 320; i++)
        {
            if (task.IsCompleted) return false;
            var blocked = await watcher.Database.SqlQueryRaw<int>(
                "SELECT COUNT(*) AS [Value] FROM sys.dm_exec_requests WHERE blocking_session_id <> 0 AND database_id = DB_ID()").SingleAsync();
            if (blocked > 0) return true;
            await Task.Delay(25);
        }
        return false;
    }

    /// <summary>A context whose replacement pauses after its eligibility re-read under the locks until <see cref="GateAfterEligibility.Release"/> is completed.</summary>
    public static AlveraDbContext GatedContext(TestDatabaseFixture fixture, GateAfterEligibility gate) =>
        new(new DbContextOptionsBuilder<AlveraDbContext>().UseSqlServer(fixture.ConnectionString).AddInterceptors(gate).Options);
}

/// <summary>
/// Pauses at the first read of procedure codes after a scheduling application lock was taken: that read ends <c>ReplacementPlanLinks.CheckAsync</c> under the locks (step 9), so the replacement holds
/// every scheduling lock and plan row and has written nothing. Fires once. The early (pre-transaction) eligibility check reads the same table before any lock and is not paused.
/// </summary>
internal sealed class GateAfterEligibility : DbCommandInterceptor
{
    private volatile bool _locked;
    private int _fired;
    public TaskCompletionSource Reached { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
    public TaskCompletionSource Release { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

    public override ValueTask<int> NonQueryExecutedAsync(DbCommand command, CommandExecutedEventData eventData, int result, CancellationToken cancellationToken = default)
    {
        if (command.CommandText.Contains("sp_getapplock", StringComparison.Ordinal)) _locked = true;
        return ValueTask.FromResult(result);
    }

    public override async ValueTask<DbDataReader> ReaderExecutedAsync(DbCommand command, CommandExecutedEventData eventData, DbDataReader result, CancellationToken cancellationToken = default)
    {
        if (_locked && command.CommandText.Contains("[ProcedureDefinitions]", StringComparison.Ordinal) && Interlocked.Exchange(ref _fired, 1) == 0)
        {
            Reached.SetResult();
            await Release.Task;
        }
        return result;
    }
}
