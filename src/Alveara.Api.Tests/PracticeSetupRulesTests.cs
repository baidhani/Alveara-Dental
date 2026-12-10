using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;

namespace Alveara.Api.Tests;

/// <summary>ALV-N034 (combined brief rev4, section 3): the wizard's pure state rules, every transition and refusal. No database.</summary>
public class PracticeSetupRulesTests
{
    private const string NotStarted = PracticeSetupStates.NotStarted, InProgress = PracticeSetupStates.InProgress,
        Completed = PracticeSetupStates.Completed, Dismissed = PracticeSetupStates.Dismissed;

    [Theory]
    [InlineData(NotStarted, null, 1, InProgress, AuditEventTypes.PracticeSetupStarted)]
    [InlineData(Dismissed, 3, 3, InProgress, AuditEventTypes.PracticeSetupResumed)]
    [InlineData(InProgress, 2, 5, InProgress, null)]
    [InlineData(Completed, 7, 2, Completed, null)]
    public void Visit_starts_resumes_or_moves_the_step(string state, int? last, int step, string expectedState, string? expectedAudit)
    {
        var t = PracticeSetupRules.Apply(state, last, PracticeSetupActions.Visit, step);
        Assert.Equal(expectedState, t.State);
        Assert.Equal(step, t.LastStep);
        Assert.Equal(expectedAudit, t.AuditEvent);
    }

    [Theory]
    [InlineData(NotStarted, null)]
    [InlineData(InProgress, 4)]
    [InlineData(Dismissed, 2)]
    public void Finish_completes_once(string state, int? last)
    {
        var t = PracticeSetupRules.Apply(state, last, PracticeSetupActions.Finish, null);
        Assert.Equal(Completed, t.State);
        Assert.Equal(PracticeSetupSteps.Count, t.LastStep);
        Assert.Equal(AuditEventTypes.PracticeSetupFinished, t.AuditEvent);
    }

    [Fact]
    public void A_repeated_finish_changes_nothing()
    {
        var t = PracticeSetupRules.Apply(Completed, 7, PracticeSetupActions.Finish, null);
        Assert.Equal((Completed, (int?)7, (string?)null), (t.State, t.LastStep, t.AuditEvent));
    }

    [Theory]
    [InlineData(NotStarted, null, Dismissed, AuditEventTypes.PracticeSetupDismissed)]
    [InlineData(InProgress, 4, Dismissed, AuditEventTypes.PracticeSetupDismissed)]
    [InlineData(Dismissed, 4, Dismissed, null)]
    [InlineData(Completed, 7, Completed, null)]
    public void Dismiss_keeps_the_progress_and_never_undoes_completion(string state, int? last, string expectedState, string? expectedAudit)
    {
        var t = PracticeSetupRules.Apply(state, last, PracticeSetupActions.Dismiss, null);
        Assert.Equal(expectedState, t.State);
        Assert.Equal(last, t.LastStep);
        Assert.Equal(expectedAudit, t.AuditEvent);
    }

    [Theory]
    [InlineData(null)]
    [InlineData(0)]
    [InlineData(8)]
    [InlineData(-1)]
    public void Visit_refuses_a_step_outside_one_to_seven(int? step)
    {
        var ex = Assert.Throws<ConfigurationException>(() => PracticeSetupRules.Apply(InProgress, 1, PracticeSetupActions.Visit, step));
        Assert.Equal("setup_step_invalid", ex.Code);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("VISIT")]
    [InlineData("complete")]
    public void An_unknown_action_is_refused(string? action)
    {
        var ex = Assert.Throws<ConfigurationException>(() => PracticeSetupRules.Apply(InProgress, 1, action, 1));
        Assert.Equal("setup_action_invalid", ex.Code);
    }
}
