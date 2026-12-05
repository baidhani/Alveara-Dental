using System.Globalization;
using System.Text.Json;
using Xunit;
using Alveara.Api.Architecture.Billing;
using Alveara.Api.Architecture.Patients.Portability.Package;
using Alveara.Api.Architecture.Pdf;
using Alveara.Api.Architecture.Prescribing;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Architecture.Treatment;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 8 step 4b (no database): the one print date writer, each builder's choice of style from the RECORDED version (exact, ordinal: a legacy variant such as "P3" keeps ISO), the
/// readable record's time text in both styles, and the treatment-plan copy's every date field (issue, production, "Prepared ... on", "planned for", phase "target") in both versions.
/// </summary>
public class PrintDatesTests
{
    private static readonly IPracticeClock Chicago = new PracticeClock(TimeZoneInfo.FindSystemTimeZoneById("America/Chicago"));

    [Theory]
    [InlineData(1985, 3, 4, "1985-03-04", "4 Mar 1985")]          // a one-digit day has no leading zero
    [InlineData(2030, 1, 14, "2030-01-14", "14 Jan 2030")]
    [InlineData(2030, 12, 31, "2030-12-31", "31 Dec 2030")]
    public void A_day_prints_as_iso_or_as_the_print_form(int y, int m, int d, string iso, string print)
    {
        Assert.Equal(iso, PrintDates.Day(new DateOnly(y, m, d), PrintDateStyle.Iso));
        Assert.Equal(print, PrintDates.Day(new DateOnly(y, m, d), PrintDateStyle.Print));
    }

    [Fact]
    public void A_minute_is_24_hour_in_both_styles_and_the_machine_culture_does_not_matter()
    {
        var before = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("de-DE");                        // a machine in another language still prints English month abbreviations
            var local = new DateTime(2030, 1, 4, 21, 5, 0);
            Assert.Equal("2030-01-04 21:05", PrintDates.Minute(local, PrintDateStyle.Iso));
            Assert.Equal("4 Jan 2030 21:05", PrintDates.Minute(local, PrintDateStyle.Print));
            Assert.Equal("4 Jan 2030", PrintDates.Day(new DateTimeOffset(local, TimeSpan.FromHours(-6)), PrintDateStyle.Print));
        }
        finally { CultureInfo.CurrentCulture = before; }
    }

    [Theory]
    [InlineData("p3", PrintDateStyle.Print)] [InlineData("p2", PrintDateStyle.Iso)] [InlineData("P3", PrintDateStyle.Iso)] [InlineData("p3 ", PrintDateStyle.Iso)]
    public void A_prescription_prints_the_print_form_only_for_exactly_p3(string version, PrintDateStyle expected) => Assert.Equal(expected, PrescriptionPdf.StyleFor(version));

    [Theory]
    [InlineData("v3", PrintDateStyle.Print)] [InlineData("v2", PrintDateStyle.Iso)] [InlineData("V3", PrintDateStyle.Iso)]
    public void A_treatment_plan_copy_prints_the_print_form_only_for_exactly_v3(string version, PrintDateStyle expected) => Assert.Equal(expected, TreatmentPlanCopyPdf.StyleFor(version));

    [Theory]
    [InlineData("v2", PrintDateStyle.Print)] [InlineData("v1", PrintDateStyle.Iso)] [InlineData("V2", PrintDateStyle.Iso)]
    public void A_clinical_record_copy_prints_the_print_form_only_for_exactly_v2(string version, PrintDateStyle expected) => Assert.Equal(expected, ClinicalRecordCopyPdf.StyleFor(version));

    [Theory]
    [InlineData(5, PrintDateStyle.Print)] [InlineData(4, PrintDateStyle.Iso)] [InlineData(3, PrintDateStyle.Iso)] [InlineData(1, PrintDateStyle.Iso)]
    public void A_financial_document_prints_the_print_form_from_version_5(int version, PrintDateStyle expected) => Assert.Equal(expected, FinancialDocumentPdf.StyleFor(version));

    [Fact]
    public void New_issues_record_the_new_versions()
    {
        Assert.Equal("p3", PrescriptionIssueService.TemplateVersion);
        Assert.Equal("v3", TreatmentPlanCopyIssueService.TemplateVersion);
        Assert.Equal("v2", ClinicalRecordCopyService.TemplateVersion);
        Assert.Equal(5, FinancialDocumentBuilder.CurrentTemplateVersion);
    }

    [Fact]
    public void The_readable_record_time_text_is_iso_by_default_and_the_print_form_on_request_with_the_offset_kept()
    {
        var lateEvening = new DateTimeOffset(2026, 1, 16, 4, 30, 0, TimeSpan.Zero);                 // 22:30 on 15 Jan in Chicago
        Assert.Equal("2026-01-15 22:30 (UTC-06:00)", PracticeTimeText.Moment(Chicago, lateEvening));
        Assert.Equal("15 Jan 2026 22:30 (UTC-06:00)", PracticeTimeText.Moment(Chicago, lateEvening, PrintDateStyle.Print));
        Assert.Equal("2026-01-15", PracticeTimeText.Day(Chicago, lateEvening));
        Assert.Equal("15 Jan 2026", PracticeTimeText.Day(Chicago, lateEvening, PrintDateStyle.Print));
    }

    // ---------- the treatment-plan copy's every date field (Appendix B), by recorded version ----------

    private static JsonElement PlanCopyInput(string version)
    {
        var issue = new TreatmentPlanCopyIssue
        {
            Id = Guid.NewGuid(), PlanId = Guid.NewGuid(), RevisionNumber = 1, ItemStateCutoffJson = "{}", IssuedAtUtc = new DateTimeOffset(2030, 1, 4, 15, 5, 0, TimeSpan.Zero),   // 09:05 in Chicago
            IssuedByUserId = Guid.NewGuid(), TemplateVersion = version, EnvelopeJson = "{}", IdempotencyKey = "k", CorrelationId = Guid.NewGuid(),
        };
        var phase = new TreatmentPlanRevisionPhase { PhaseNumber = 1, Name = "First", PlannedVisit = "next visit", TargetDate = new DateOnly(2030, 3, 9) };
        var line = new PlanCopyLine(1, 1, "D1110", "Cleaning", null, null, 100m, "Gingivitis", ItemAcceptance.Accepted, ItemScheduling.Scheduled, ItemCompletion.NotStarted, new DateOnly(2030, 2, 7));
        var content = new PlanCopyContent("Plan", null, 1, null, [phase], [line], new PlanCopyEnvelope(new PlanCopyPractice(null, null, null), "Ann Lee", 1001));
        var request = TreatmentPlanCopyPdf.For(issue, content, Chicago, new DateTimeOffset(2030, 1, 5, 16, 30, 0, TimeSpan.Zero));   // produced 10:30 in Chicago
        Assert.Equal(version, request.TemplateVersion);                                                // the recorded version picks the template too
        return JsonDocument.Parse(request.InputJson).RootElement;
    }

    [Fact]
    public void A_v3_plan_copy_prints_every_date_field_in_the_print_form()
    {
        var input = PlanCopyInput("v3");
        Assert.Equal("4 Jan 2030 09:05", input.GetProperty("issued").GetString());
        Assert.Equal("5 Jan 2030 10:30", input.GetProperty("produced").GetString());
        Assert.Equal("Prepared for Ann Lee on 4 Jan 2030.", input.GetProperty("prepared").GetString());
        var group = input.GetProperty("groups")[0];
        Assert.Equal("next visit · target 9 Mar 2030", group.GetProperty("when").GetString());
        Assert.Equal("Your answer: accepted · planned for 7 Feb 2030", group.GetProperty("items")[0].GetProperty("answer").GetString());
    }

    [Fact]
    public void A_v2_plan_copy_keeps_its_iso_dates_exactly()
    {
        var input = PlanCopyInput("v2");
        Assert.Equal("2030-01-04 09:05", input.GetProperty("issued").GetString());
        Assert.Equal("2030-01-05 10:30", input.GetProperty("produced").GetString());
        Assert.Equal("Prepared for Ann Lee on 2030-01-04.", input.GetProperty("prepared").GetString());
        var group = input.GetProperty("groups")[0];
        Assert.Equal("next visit · target 2030-03-09", group.GetProperty("when").GetString());
        Assert.Equal("Your answer: accepted · planned for 2030-02-07", group.GetProperty("items")[0].GetProperty("answer").GetString());
    }
}
