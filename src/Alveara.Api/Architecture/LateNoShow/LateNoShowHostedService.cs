namespace Alveara.Api.Architecture.LateNoShow;

/// <summary>
/// ALV-N032 (OD-35; brief rev2 section 5): runs <see cref="LateNoShowService.RunPassAsync"/> in the background, on the <c>ConfirmationReminderHostedService</c> pattern.
/// <c>LateNoShow:PollSeconds</c> sets the interval (default 60); 0 turns the loop off (tests drive the pass themselves). A failed pass is logged with its error class only
/// (never an appointment, patient or account), the loop waits longer after each consecutive failure (capped at 5 minutes) and carries on; what the failed pass did not do,
/// a later pass the same day does (source keys and row versions make that safe). A pass that did something logs one structured line with counts only.
/// </summary>
public sealed class LateNoShowHostedService(IServiceScopeFactory scopeFactory, IConfiguration configuration, ILogger<LateNoShowHostedService> logger) : BackgroundService
{
    private const int MaxBackoffSeconds = 300;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var poll = configuration.GetValue<int?>("LateNoShow:PollSeconds") ?? 60;
        if (poll <= 0) return;
        var failures = 0;
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                var started = DateTimeOffset.UtcNow;
                await using var scope = scopeFactory.CreateAsyncScope();
                var r = await scope.ServiceProvider.GetRequiredService<LateNoShowService>().RunPassAsync(stoppingToken);
                failures = 0;
                if (r.Outcome == LateNoShowPassOutcome.SkippedOverlap)
                    logger.LogInformation("late_no_show_pass outcome=skipped_overlap");
                else if (r.LateNotices + r.AutoNoShows + r.Skipped + r.RetriesExhausted > 0)
                    logger.LogInformation("late_no_show_pass outcome=success late_notices={Notices} auto_no_shows={NoShows} fees_posted={Fees} conflicts_skipped={Conflicts} not_eligible_skipped={NotEligible} switched_off_skipped={SwitchedOff} retries={Retries} retries_exhausted={Exhausted} duration_ms={DurationMs}",
                        r.LateNotices, r.AutoNoShows, r.FeesPosted, r.ConflictsSkipped, r.NotEligibleSkipped, r.SwitchedOffSkipped, r.Retries, r.RetriesExhausted, (int)(DateTimeOffset.UtcNow - started).TotalMilliseconds);
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                failures++;
                logger.LogWarning("late_no_show_pass outcome=failure error_class={ErrorClass} consecutive_failures={Failures}", ex.GetType().Name, failures);
            }

            try { await Task.Delay(TimeSpan.FromSeconds(Math.Min(poll * (1 << Math.Min(failures, 4)), MaxBackoffSeconds)), stoppingToken); }
            catch (TaskCanceledException) { /* shutdown */ }
        }
    }
}
