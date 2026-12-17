using System.Net;
using Xunit;
using Alveara.Api.Architecture.Documents;
using Alveara.Api.Architecture.Patients.Portability.Package;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N028 preflight G5 (U-116, owner decision 2026-12-12, option 2): the stand-alone readable record follows the reader's effective permissions section by section, on a real chart that crosses every
/// domain. Full access gives exactly the complete record; each permission taken away on its own removes exactly its sections, and nothing of them (no cell text, no count, no link) reaches the page,
/// which says it is permission-filtered and names the parts left out. Every section the loader makes has a gate (a new section can never appear in a filtered record unmapped).
/// </summary>
public class ReadableRecordAccessTests : MergeChartTestBase
{
    private Task<ReadableRecord> LoadAsync(ReadableRecordAccess? access) => WithDb(db => new ReadableRecordLoader(db, Clock).LoadAsync(Ann, default, access: access));

    /// <summary>A signed consent form for Ann, so the forms section has something to hide (the merge chart has none).</summary>
    private Task GiveFormAsync() => WithDb(async db =>
    {
        var template = Guid.NewGuid();
        var version = Guid.NewGuid();
        db.Add(new Alveara.Api.Architecture.Forms.FormTemplate { Id = template, Key = $"u116-{template:N}", Category = "Consent", CreatedAtUtc = DateTimeOffset.UtcNow });
        await db.SaveChangesAsync();
        db.Add(new Alveara.Api.Architecture.Forms.FormTemplateVersion
        {
            Id = version, TemplateId = template, VersionNumber = 1, Title = "U116 sedation consent for Ann", Body = "Consent text.", FieldsJson = "[]", ContentHash = new string('d', 64), CreatedAtUtc = DateTimeOffset.UtcNow,
        });
        await db.SaveChangesAsync();
        db.Add(new Alveara.Api.Architecture.Forms.PatientForm { Id = Guid.NewGuid(), PatientId = Ann, TemplateId = template, TemplateVersionId = version, Status = "Signed", ResponsesJson = "{}", StartedAtUtc = DateTimeOffset.UtcNow });
        return await db.SaveChangesAsync();
    });

    private static string Page(ReadableRecord record) => ReadableRecordHtml.Render(record, new ReadableRecordContext(Guid.Empty, "2030-01-14 09:00", "UTC", InsidePackage: false));

    private static readonly ReadableRecordAccess Full = ReadableRecordAccess.Full;

    /// <summary>Each permission on its own: the access without it, and the section keys it must remove.</summary>
    public static TheoryData<string> Revocations => new() { "Clinical", "Prescriptions", "Schedule", "Billing", "FollowUps", "SignedForms", "ExternalCases", "Documents" };

    private static (ReadableRecordAccess Access, string[] Keys) Without(string permission) => permission switch
    {
        "Clinical" => (Full with { Clinical = false, Documents = new DocumentReadScope(true, false) },
            ["medical_history", "safety_alerts", "clearances", "dental_chart", "diagnoses", "treatment_plans", "completed_procedures", "visits", "periodontal"]),
        "Prescriptions" => (Full with { Prescriptions = false }, ["prescriptions"]),
        "Schedule" => (Full with { Schedule = false }, ["appointments"]),
        "Billing" => (Full with { Billing = false }, ["billing"]),
        "FollowUps" => (Full with { FollowUps = false }, ["follow_ups", "recall"]),
        "SignedForms" => (Full with { SignedForms = false }, ["forms"]),
        "ExternalCases" => (Full with { ExternalCases = false }, ["referrals_and_labs"]),
        "Documents" => (Full with { Documents = DocumentReadScope.None }, ["documents"]),
        _ => throw new ArgumentOutOfRangeException(nameof(permission)),
    };

    [Fact]
    public void A_section_with_no_gate_is_never_shown_in_a_filtered_record_but_is_in_the_complete_one()
    {
        var filtered = Full with { Billing = false };
        Assert.False(filtered.Shows("a_section_added_later"));   // fail closed
        Assert.True(Full.Shows("a_section_added_later"));        // the complete record is unchanged
        Assert.False(filtered.Shows("billing"));
        Assert.True(filtered.Shows("appointments"));
    }

    [Fact]
    public async Task Every_section_the_loader_makes_has_a_permission_gate()
    {
        await GiveRetiringChartAsync(); await GiveSurvivingChartAsync();
        var complete = await LoadAsync(null);
        Assert.All(complete.Sections, s => Assert.True(ReadableRecordAccess.Gates.ContainsKey(s.Key), $"section '{s.Key}' has no permission gate"));
        Assert.Equal(complete.Sections.Select(s => s.Key).OrderBy(k => k), ReadableRecordAccess.Gates.Keys.OrderBy(k => k));
    }

    [Fact]
    public async Task Full_access_is_exactly_the_complete_record_and_says_nothing_about_filtering()
    {
        await GiveRetiringChartAsync(); await GiveSurvivingChartAsync();
        var complete = await LoadAsync(null);
        var full = await LoadAsync(Full);
        Assert.False(full.IsFiltered);
        Assert.Equal(Page(complete), Page(full));
        Assert.DoesNotContain("Permission-filtered", Page(full));
    }

    [Theory]
    [MemberData(nameof(Revocations))]
    public async Task Taking_one_permission_away_removes_exactly_its_sections_and_nothing_of_them_reaches_the_page(string permission)
    {
        await GiveRetiringChartAsync(); await GiveSurvivingChartAsync(); await GiveFormAsync();
        var (access, keys) = Without(permission);
        var complete = await LoadAsync(null);
        var filtered = await LoadAsync(access);
        var page = Page(filtered);

        Assert.Equal(complete.Sections.Select(s => s.Key).Where(k => !keys.Contains(k)), filtered.Sections.Select(s => s.Key));   // exactly those sections go
        Assert.True(filtered.IsFiltered);
        Assert.Contains("Permission-filtered record: this is NOT the complete patient record.", page);
        Assert.Contains("(permission-filtered, not complete)", page);
        foreach (var key in keys)
        {
            var title = complete.Sections.Single(s => s.Key == key).Title;
            Assert.Contains(title, filtered.LeftOut!);
            Assert.DoesNotContain($"href=\"#s-{key}\"", page);                                         // no link, so no count
            Assert.DoesNotContain($"id=\"s-{key}\"", page);
        }

        // no cell of a removed section appears, unless the same text is also a value the reader may see (a shared date, a status)
        static string E(string s) => WebUtility.HtmlEncode(s).Replace("\r\n", "\n").Replace("\n", "<br>");
        var visible = filtered.Summary.Select(f => f.Value).Concat(filtered.Sections.SelectMany(s => s.Rows.SelectMany(r => r))).Where(v => v is not null).ToHashSet();
        // the page's own fixed words (headings, column names, labels, the banner) are not patient data: the same filtered page with one empty row per section (so column names are drawn)
        var chrome = Page(filtered with { Sections = filtered.Sections.Select(s => s with { Rows = [s.Headers.Select(_ => "").ToList()] }).ToList() });
        var hidden = complete.Sections.Where(s => keys.Contains(s.Key)).SelectMany(s => s.Rows.SelectMany(r => r))
            .Where(c => !string.IsNullOrWhiteSpace(c) && c.Length >= 4 && !visible.Any(v => v.Contains(c, StringComparison.Ordinal)) && !chrome.Contains(E(c), StringComparison.Ordinal))
            .Distinct().ToList();
        Assert.NotEmpty(hidden);                                                                           // the chart really had something to hide
        Assert.All(hidden, c => Assert.DoesNotContain(E(c), page));
    }

    [Fact]
    public async Task Without_clinical_access_the_clinical_documents_are_named_as_left_out_and_the_others_stay_listed()
    {
        await GiveRetiringChartAsync(); await GiveSurvivingChartAsync();
        var filtered = await LoadAsync(Full with { Documents = new DocumentReadScope(true, false) });
        Assert.Contains("Clinical documents", filtered.LeftOut!);
        Assert.Contains(filtered.Sections, s => s.Key == "documents");
    }
}
