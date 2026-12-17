using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Xunit;
using Alveara.Api.Architecture.Reporting;
using Alveara.Api.Architecture.Scheduling;
using Alveara.Api.Data;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N036 (brief rev3 section 6) against real SQL Server: a replaced original is not a lost visit, so no report counts it as an appointment, a cancellation or a no-show; its replacement is
/// counted as the normal appointment it is. Range 2030-01-14: Ann's 09:00 exam replaced by a 30-minute quick check (one replaced original, one replacement), and Bo's 13:00 exam cancelled by the
/// patient. Expected everywhere: 2 appointments, 1 cancellation, 0 no-shows; the cancellation report shows "Replaced: 1" on its own line and its drill lists the original only under Replaced.
/// </summary>
public class ReplacementReportTests : SafetyTestBase
{
    private Guid _original, _replacement, _cancelled;

    private async Task ArrangeAsync()
    {
        var a = (await S.ScheduleAsync(S.Request(Ann, At(9)))).Appointment;
        await using (var db = Fixture.CreateContext())
        {
            var r = await AppointmentReplacementTests.Service(db).ReplaceAsync(a.Id,
                new ReplaceAppointmentRequest(a.RowVersion, S.Short30, null, a.ProviderId, null, null, "Shorter visit", null), "report-replace-1", S.OfficeManager, default);
            (_original, _replacement) = (r.Original.Id, r.Replacement.Id);
        }
        var b = (await S.ScheduleAsync(S.Request(Bo, At(13)))).Appointment;
        _cancelled = (await S.ManageAsync(m => m.CancelAsync(b.Id, AppointmentCancelCategories.Patient, null, b.RowVersion, S.Actor, default))).Id;
    }

    private static IOptions<ReportOptions> Opts => Options.Create(new ReportOptions());
    private static Task<ReportFilter> RangeAsync(AlveraDbContext db) => new ReportFilterResolver(db, Clock, Opts).ResolveAsync(new ReportFilterInput("2030-01-14", "2030-01-14", null, null), default);

    [Fact]
    public async Task The_cancellation_report_and_its_drill_show_the_replaced_original_on_its_own_line_only()
    {
        await ArrangeAsync();
        await using var db = Fixture.CreateContext();
        var filter = await RangeAsync(db);
        var d = (await new CancellationReportService(db, Clock, Opts, NullLogger<CancellationReportService>.Instance).RunAsync(filter, S.Actor, default)).Data;
        Assert.Equal((2, 1, 0, 1, true), (d.Totals.Booked, d.Totals.Cancelled, d.Totals.NoShow, d.Replaced, d.Reconciled));
        Assert.DoesNotContain(d.Categories!, c => c.Category == AppointmentCancelCategories.Replaced);
        Assert.Equal(1, d.Categories!.Single(c => c.Category == AppointmentCancelCategories.Patient).Cancelled);

        var drill = new CancellationDrillService(db, Opts, NullLogger<CancellationDrillService>.Instance);
        CancellationDrillCriteria Of(string measure) => new(measure, null, null, null, null, null, null);
        var cancelled = await drill.AppointmentsAsync(filter, Of(CancellationMeasures.Cancelled), S.Actor, default);
        Assert.Equal((1, _cancelled), (cancelled.Total, cancelled.Rows.Single().Id));
        var replaced = await drill.AppointmentsAsync(filter, Of(CancellationMeasures.Replaced), S.Actor, default);
        Assert.Equal((1, _original), (replaced.Total, replaced.Rows.Single().Id));
        var booked = await drill.AppointmentsAsync(filter, Of(CancellationMeasures.Booked), S.Actor, default);
        Assert.Equal(new[] { _replacement, _cancelled }.Order(), booked.Rows.Select(r => r.Id).Order());
        await Assert.ThrowsAsync<ReportException>(() => drill.AppointmentsAsync(filter, Of(CancellationMeasures.Cancelled) with { Category = AppointmentCancelCategories.Replaced }, S.Actor, default));
    }

    [Fact]
    public async Task The_schedule_and_patient_flow_reports_do_not_count_the_replaced_original()
    {
        await ArrangeAsync();
        await using var db = Fixture.CreateContext();
        var filter = await RangeAsync(db);
        var schedule = (await new ScheduleReportService(db, Clock, Opts, NullLogger<ScheduleReportService>.Instance).RunAsync(filter, S.Actor, default)).Data.Totals;
        Assert.Equal((2, 1, 1, 0), (schedule.Appointments, schedule.Scheduled, schedule.Cancelled, schedule.NoShow));
        var flow = (await new PatientFlowReportService(db, Clock, Opts, NullLogger<PatientFlowReportService>.Instance).RunAsync(filter, S.Actor, default)).Data;
        Assert.Equal((2, 1, 0, true), (flow.Appointments, flow.Cancelled, flow.NoShow, flow.Reconciled));
    }

    [Fact]
    public async Task The_cancellation_metric_and_provider_activity_do_not_count_the_replaced_original()
    {
        await ArrangeAsync();
        await using var db = Fixture.CreateContext();
        var filter = await RangeAsync(db);
        var metrics = await new MetricsService(db, Clock, Opts, NullLogger<MetricsService>.Instance).ComputeAsync(filter.StartUtc, filter.EndUtc, filter.EndUtc.AddDays(30), default);
        var rate = metrics.Single(m => m.Key == MetricKeys.CancellationRate);
        Assert.Equal((1, 2), (rate.NumeratorCount, rate.DenominatorCount));

        var activity = (await new ProviderActivityReportService(db, Clock, Opts, NullLogger<ProviderActivityReportService>.Instance).RunAsync(filter, S.Actor, default)).Data;
        Assert.Equal((2, 1, 1, 0, true), (activity.Totals.Booked, activity.Totals.Scheduled, activity.Totals.Cancelled, activity.Totals.NoShow, activity.Reconciled));
        var drill = await new ProviderActivityDrillService(db, Opts, NullLogger<ProviderActivityDrillService>.Instance)
            .AppointmentsAsync(filter, new ActivityDrillCriteria(ActivityMeasures.Cancelled, null, null, null, null), S.Actor, default);
        Assert.Equal((1, _cancelled), (drill.Total, drill.Rows.Single().Id));
    }
}
