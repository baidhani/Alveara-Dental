using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Concurrency;
using Alveara.Api.Architecture.Treatment;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N036 (brief rev3 section 5.4: "one test per edit path"): every plan edit that can change whether a booked item may be carried by a replacement checks the caller's plan version AT the plan
/// row, under that row's lock - not against an earlier read. The test holds the plan row the way a replacement does (<c>UPDLOCK, HOLDLOCK</c>), starts the edit with the version the person read,
/// changes the plan row (as the replacement's touch does) and commits. The edit must have WAITED on the row and must then be refused 409 with nothing recorded.
/// Paths: item add, item withdrawal, item decision, whole-plan decision, plan withdrawal. Completion: <c>CompletedProcedureServiceTests.A_plan_changed_after_it_was_checked_but_before_the_set_is_saved_is_still_a_conflict_and_records_nothing</c>.
/// </summary>
public class TreatmentPlanEditVersionTests : TreatmentPlanTestBase
{
    private async Task<PlanView> PlanAsync(bool accepted)
    {
        var proc = await ProcedureAsync(code: $"LOCAL-{Guid.NewGuid():N}"[..14]);
        var plan = await CreateAsync([Item(await DiagnosisAsync(), proc.Summary.Id)]);
        return accepted ? await Svc(s => s.DecideItemAsync(plan.Id, plan.Items[0].Id, "Accepted", null, null, plan.RowVersion, S.Actor, default)) : plan;
    }

    /// <summary>Holds the plan row, runs <paramref name="edit"/>, then changes the row and commits; asserts the edit waited and was refused, and that the plan's events did not grow.</summary>
    private async Task AssertCheckedAtTheRowAsync(PlanView plan, Func<Task> edit)
    {
        int events;
        await using (var db = Fixture.CreateContext()) events = await db.TreatmentPlanEvents.CountAsync(e => e.PlanId == plan.Id);
        Task running;
        bool waited;
        await using (var holder = Fixture.CreateContext())
        {
            await using var transaction = await holder.Database.BeginTransactionAsync();
            await holder.Database.ExecuteSqlRawAsync("SELECT [Id] FROM [TreatmentPlans] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {0}", plan.Id);
            running = Task.Run(edit);
            waited = await ReplacementRaceSupport.WaitUntilBlockedAsync(Fixture, running);
            await holder.Database.ExecuteSqlRawAsync("UPDATE [TreatmentPlans] SET [UpdatedAtUtc] = [UpdatedAtUtc] WHERE [Id] = {0}", plan.Id);   // a new row version, as a replacement's touch
            await transaction.CommitAsync();
        }
        var outcome = await Record.ExceptionAsync(() => running);
        Assert.True(waited, $"the edit did not wait on the plan row (outcome: {outcome?.ToString() ?? "saved"})");
        Assert.True(outcome is ConcurrencyConflictException, outcome?.ToString() ?? "the edit saved");
        await using var check = Fixture.CreateContext();
        Assert.Equal(events, await check.TreatmentPlanEvents.CountAsync(e => e.PlanId == plan.Id));
    }

    [Fact]
    public async Task Adding_an_item_is_checked_at_the_plan_row()
    {
        var plan = await PlanAsync(accepted: true);
        var proc = await ProcedureAsync(code: $"LOCAL-{Guid.NewGuid():N}"[..14]);
        var diagnosis = await DiagnosisAsync();
        await AssertCheckedAtTheRowAsync(plan, () => Svc(s => s.AddItemAsync(plan.Id, Item(diagnosis, proc.Summary.Id, key: "add-under-lock-1"), plan.RowVersion, S.Actor, default)));
    }

    [Fact]
    public async Task Withdrawing_an_item_is_checked_at_the_plan_row()
    {
        var plan = await PlanAsync(accepted: true);
        await AssertCheckedAtTheRowAsync(plan, () => Svc(s => s.WithdrawItemAsync(plan.Id, plan.Items[0].Id, "No longer needed", plan.RowVersion, S.Actor, default)));
    }

    [Fact]
    public async Task Deciding_an_item_is_checked_at_the_plan_row()
    {
        var plan = await PlanAsync(accepted: true);
        await AssertCheckedAtTheRowAsync(plan, () => Svc(s => s.DecideItemAsync(plan.Id, plan.Items[0].Id, "Declined", "Changed mind", null, plan.RowVersion, S.Actor, default)));
    }

    [Fact]
    public async Task Deciding_the_whole_plan_is_checked_at_the_plan_row()
    {
        var plan = await PlanAsync(accepted: false);
        await AssertCheckedAtTheRowAsync(plan, () => Svc(s => s.DecidePlanAsync(plan.Id, "Accepted", null, null, plan.RowVersion, S.Actor, default)));
    }

    [Fact]
    public async Task Withdrawing_the_plan_is_checked_at_the_plan_row()
    {
        var plan = await PlanAsync(accepted: true);
        await AssertCheckedAtTheRowAsync(plan, () => Svc(s => s.WithdrawAsync(plan.Id, "Patient moved away", plan.RowVersion, S.Actor, default)));
    }
}
