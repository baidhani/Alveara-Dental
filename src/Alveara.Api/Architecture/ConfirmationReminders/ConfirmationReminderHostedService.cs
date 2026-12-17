namespace Alveara.Api.Architecture.ConfirmationReminders;

/// <summary>
/// ALV-N031 (OD-34; brief rev2 section 5): runs <see cref="ConfirmationReminderService.RunPassAsync"/> in the background, on the <c>FollowUpReminderHostedService</c> pattern.
/// <c>ConfirmationReminders:PollSeconds</c> sets the interval (default 120); 0 turns the loop off (tests drive the pass themselves). A failed pass is logged with its error
/// class only (never an appointment, patient or account), the loop waits longer after each consecutive failure (capped at 5 minutes) and carries on; whatever the failed
/// pass did not send, a later pass on the same business day sends (source keys make that safe). A pass that sent something logs one structured line.
/// </summary>
public sealed class ConfirmationReminderHostedService(IServiceScopeFactory scopeFactory, IConfiguration configuration, ILogger<ConfirmationReminderHostedService> logger) : BackgroundService
{
    private const int MaxBackoffSeconds = 300;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var poll = configuration.GetValue<int?>("ConfirmationReminders:PollSeconds") ?? 120;
        if (poll <= 0) return;
        var failures = 0;
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                var started = DateTimeOffset.UtcNow;
                await using var scope = scopeFactory.CreateAsyncScope();
                var result = await scope.ServiceProvider.GetRequiredService<ConfirmationReminderService>().RunPassAsync(stoppingToken);
                failures = 0;
                if (result.Outcome == ConfirmationPassOutcome.SkippedOverlap)
                    logger.LogInformation("confirmation_reminders_pass outcome=skipped_overlap");
                else if (result.RemindersCreated + result.SummariesCreated > 0)
                    logger.LogInformation("confirmation_reminders_pass outcome=success day={Day} reminders={Reminders} summaries={Summaries} recipients={Recipients} duration_ms={DurationMs}",
                        result.Day, result.RemindersCreated, result.SummariesCreated, result.Recipients, (int)(DateTimeOffset.UtcNow - started).TotalMilliseconds);
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                failures++;
                logger.LogWarning("confirmation_reminders_pass outcome=failure error_class={ErrorClass} consecutive_failures={Failures}", ex.GetType().Name, failures);
            }

            try { await Task.Delay(TimeSpan.FromSeconds(Math.Min(poll * (1 << Math.Min(failures, 4)), MaxBackoffSeconds)), stoppingToken); }
            catch (TaskCanceledException) { /* shutdown */ }
        }
    }
}
