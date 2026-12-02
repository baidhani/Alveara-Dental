using Microsoft.EntityFrameworkCore;
using Xunit;
using Alveara.Api.Architecture.ExternalCases;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.Procedures;
using Alveara.Api.Architecture.Treatment;
using L = Alveara.Api.Architecture.ExternalCases.ExternalCaseChangedFields.LabValues;
using R = Alveara.Api.Architecture.ExternalCases.ExternalCaseChangedFields.ReferralValues;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 5 Part E (N27-S5-14, Q-5br): an edit of a referral or a lab case names, in the case history, exactly the fields whose stored value changed,
/// from a fixed allowlist in a fixed order, and never a value (the audit text is unchanged). The helper alone (pure), and the service against a real SQL
/// Server: one field at a time, several at once, distinctive values that never reach any event or audit row, and an old Edited event left as it was.
/// </summary>
public class ExternalCaseChangedFieldsTests : TreatmentPlanTestBase
{
    private static readonly Guid P1 = Guid.NewGuid(), P2 = Guid.NewGuid(), E1 = Guid.NewGuid(), I1 = Guid.NewGuid();
    private static readonly L Lab0 = new(P1, "Crown", new DateOnly(2030, 1, 10), "36", null, "Zirconia", "A1", null);
    private static readonly R Ref0 = new(P1, "Retreatment", new DateOnly(2030, 1, 10), null, null);

    public static TheoryData<string, L> OneLabField => new()
    {
        { "laboratory", Lab0 with { PartyId = P2 } }, { "what is made", Lab0 with { Title = "Bridge" } }, { "due date", Lab0 with { DueOn = null } },
        { "tooth", Lab0 with { ToothKey = "37" } }, { "treatment plan item", Lab0 with { TreatmentPlanItemId = I1 } }, { "material", Lab0 with { Material = "Gold" } },
        { "shade", Lab0 with { Shade = "A2" } }, { "notes", Lab0 with { Notes = "x" } },
    };

    [Theory]
    [MemberData(nameof(OneLabField))]
    public void Each_lab_field_is_named_alone_when_only_it_changed(string expected, L after) => Assert.Equal(new[] { expected }, ExternalCaseChangedFields.Lab(Lab0, after));

    public static TheoryData<string, R> OneReferralField => new()
    {
        { "referred to", Ref0 with { PartyId = P2 } }, { "reason", Ref0 with { Reason = "Implant" } }, { "due date", Ref0 with { DueOn = new DateOnly(2030, 2, 1) } },
        { "visit", Ref0 with { EncounterId = E1 } }, { "notes", Ref0 with { Notes = "x" } },
    };

    [Theory]
    [MemberData(nameof(OneReferralField))]
    public void Each_referral_field_is_named_alone_when_only_it_changed(string expected, R after) => Assert.Equal(new[] { expected }, ExternalCaseChangedFields.Referral(Ref0, after));

    [Fact]
    public void Several_fields_come_in_the_fixed_order_and_the_note_names_them_without_values()
    {
        var after = Lab0 with { Notes = "SECRET-NOTE", Shade = "SECRET-SHADE", PartyId = P2 };
        var fields = ExternalCaseChangedFields.Lab(Lab0, after);
        Assert.Equal(new[] { "laboratory", "shade", "notes" }, fields);
        var note = ExternalCaseChangedFields.Note(fields);
        Assert.Equal("Changed: laboratory, shade, notes.", note);
        Assert.Empty(ExternalCaseChangedFields.Lab(Lab0, Lab0));
        Assert.Null(ExternalCaseChangedFields.Note([]));
        Assert.Equal("Changed: referred to, reason, due date, visit, notes.", ExternalCaseChangedFields.Note(ExternalCaseChangedFields.Referral(Ref0, new R(P2, "Implant", null, E1, "n"))));
        Assert.True(ExternalCaseChangedFields.Note(ExternalCaseChangedFields.LabFields)!.Length <= ExternalCaseRules.ReasonMaxLength);   // fits the event note column
    }

    // ---------- the service, real SQL Server ----------

    private static DateOnly Today => DateOnly.FromDateTime(PatientTestSupport.Clock.ToPracticeLocal(DateTimeOffset.UtcNow).Date);
    private Task<T> Cases<T>(Func<ExternalCaseService, Task<T>> action) => WithDb(db => action(new ExternalCaseService(db, PatientTestSupport.Clock)));

    private async Task<ExternalPartyView> PartyAsync(string kind) =>
        await WithDb(db => new ExternalPartyService(db, PatientTestSupport.Clock).CreateAsync(S.Actor, new CreatePartyRequest(kind, $"Party {Guid.NewGuid():N}"[..30], null), default));

    private async Task<List<(string Kind, string? Note)>> EventsAsync(Guid caseId)
    {
        await using var db = Fixture.CreateContext();
        return (await db.ExternalCaseEvents.AsNoTracking().Where(e => e.LabCaseId == caseId || e.ReferralCaseId == caseId).OrderBy(e => e.OccurredAtUtc).ToListAsync()).Select(e => (e.Kind, e.Note)).ToList();
    }

    [Fact]
    public async Task A_lab_edit_records_only_the_changed_field_names_and_no_value_reaches_any_event_or_audit_row()
    {
        var lab = await PartyAsync(ExternalPartyKinds.LabVendor);
        var c = (await Cases(s => s.CreateLabAsync(S.Actor, Ann, new CreateLabRequest(lab.Id, "Crown, zirconia", null, "36", null, "Zirconia", "A1", null), Guid.NewGuid().ToString("N"), default))).Case;
        c = (await Cases(s => s.UpdateLabAsync(S.Actor, c.Id, new UpdateLabRequest(lab.Id, "Crown, zirconia", Today.AddDays(7), "36", null, "Zirconia", "SECRET-SHADE-Q9", "SECRET-NOTE-Q9", c.RowVersion), default))).Case;
        c = (await Cases(s => s.UpdateLabAsync(S.Actor, c.Id, new UpdateLabRequest(lab.Id, "Crown, zirconia", Today.AddDays(7), "37", null, "Zirconia", "SECRET-SHADE-Q9", "SECRET-NOTE-Q9", c.RowVersion), default))).Case;

        var edits = (await EventsAsync(c.Id)).Where(e => e.Kind == ExternalCaseEventKinds.Edited).Select(e => e.Note).ToList();
        Assert.Equal(new[] { "Changed: due date, shade, notes.", "Changed: tooth." }, edits);
        await using var db = Fixture.CreateContext();
        var stored = string.Join("\n", await db.ExternalCaseEvents.AsNoTracking().Where(e => e.LabCaseId == c.Id).Select(e => e.Note ?? "").ToListAsync())
                     + string.Join("\n", await db.AuditLogEntries.AsNoTracking().Where(a => a.TargetUserAccountId == c.Id).Select(a => a.Details + "|" + a.Reason).ToListAsync());
        Assert.DoesNotContain("SECRET-SHADE-Q9", stored);
        Assert.DoesNotContain("SECRET-NOTE-Q9", stored);
        Assert.Equal(2, await db.AuditLogEntries.CountAsync(a => a.TargetUserAccountId == c.Id && a.Details == "Lab case changed."));       // the audit text is unchanged
    }

    [Fact]
    public async Task A_referral_edit_names_its_fields_and_an_old_Edited_event_without_a_note_stays_as_it_was()
    {
        var provider = await PartyAsync(ExternalPartyKinds.ReferralProvider);
        var other = await PartyAsync(ExternalPartyKinds.ReferralProvider);
        var c = (await Cases(s => s.CreateReferralAsync(S.Actor, Ann, new CreateReferralRequest(provider.Id, "Retreatment of tooth 19", null, null, null), Guid.NewGuid().ToString("N"), default))).Case;
        await using (var db = Fixture.CreateContext())                                                                                // an Edited event from before Part E
        {
            db.ExternalCaseEvents.Add(new ExternalCaseEvent { Id = Guid.NewGuid(), ReferralCaseId = c.Id, Kind = ExternalCaseEventKinds.Edited, ActorUserId = S.Actor, OccurredAtUtc = DateTimeOffset.UtcNow.AddMinutes(-1), Note = null });
            await db.SaveChangesAsync();
        }
        c = (await Cases(s => s.UpdateReferralAsync(S.Actor, c.Id, new UpdateReferralRequest(other.Id, "Retreatment of tooth 19 and 20", null, null, "Call first", c.RowVersion), default))).Case;

        var edits = (await EventsAsync(c.Id)).Where(e => e.Kind == ExternalCaseEventKinds.Edited).Select(e => e.Note).ToList();
        Assert.Equal(new string?[] { null, "Changed: referred to, reason, notes." }, edits);
    }

    [Fact]
    public async Task A_party_only_edit_is_accepted_for_both_kinds_and_names_only_the_party_field_without_any_party_value()
    {
        // Part E repair: the no-change check used to run after ChangePartyAsync had replaced PartyId, so a party-only edit was refused as no_change
        var lab = await PartyAsync(ExternalPartyKinds.LabVendor);
        var lab2 = await PartyAsync(ExternalPartyKinds.LabVendor);
        var provider = await PartyAsync(ExternalPartyKinds.ReferralProvider);
        var provider2 = await PartyAsync(ExternalPartyKinds.ReferralProvider);
        var lc = (await Cases(s => s.CreateLabAsync(S.Actor, Ann, new CreateLabRequest(lab.Id, "Crown, zirconia", null, "36", null, "Zirconia", "A1", null), Guid.NewGuid().ToString("N"), default))).Case;
        var rc = (await Cases(s => s.CreateReferralAsync(S.Actor, Ann, new CreateReferralRequest(provider.Id, "Retreatment of tooth 19", null, null, null), Guid.NewGuid().ToString("N"), default))).Case;

        lc = (await Cases(s => s.UpdateLabAsync(S.Actor, lc.Id, new UpdateLabRequest(lab2.Id, "Crown, zirconia", null, "36", null, "Zirconia", "A1", null, lc.RowVersion), default))).Case;
        rc = (await Cases(s => s.UpdateReferralAsync(S.Actor, rc.Id, new UpdateReferralRequest(provider2.Id, "Retreatment of tooth 19", null, null, null, rc.RowVersion), default))).Case;

        Assert.Equal(new string?[] { "Changed: laboratory." }, (await EventsAsync(lc.Id)).Where(e => e.Kind == ExternalCaseEventKinds.Edited).Select(e => e.Note).ToList());
        Assert.Equal(new string?[] { "Changed: referred to." }, (await EventsAsync(rc.Id)).Where(e => e.Kind == ExternalCaseEventKinds.Edited).Select(e => e.Note).ToList());
        await using var db = Fixture.CreateContext();
        Assert.Equal(lab2.Id, (await db.LabCases.AsNoTracking().SingleAsync(x => x.Id == lc.Id)).PartyId);
        Assert.Equal(provider2.Id, (await db.ReferralCases.AsNoTracking().SingleAsync(x => x.Id == rc.Id)).PartyId);
        var stored = string.Join("|", await db.ExternalCaseEvents.AsNoTracking().Where(e => e.LabCaseId == lc.Id || e.ReferralCaseId == rc.Id).Select(e => e.Note ?? "").ToListAsync())
                     + "|" + string.Join("|", await db.AuditLogEntries.AsNoTracking().Where(a => a.TargetUserAccountId == lc.Id || a.TargetUserAccountId == rc.Id).Select(a => a.Details + "|" + a.Reason).ToListAsync());
        foreach (var party in new[] { lab, lab2, provider, provider2 })
        {
            Assert.DoesNotContain(party.Name, stored, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain(party.Id.ToString(), stored, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain(party.Id.ToString("N"), stored, StringComparison.OrdinalIgnoreCase);
        }
        Assert.Equal(1, await db.AuditLogEntries.CountAsync(a => a.TargetUserAccountId == lc.Id && a.Details == "Lab case changed."));
        Assert.Equal(1, await db.AuditLogEntries.CountAsync(a => a.TargetUserAccountId == rc.Id && a.Details == "Referral changed."));
    }

    // ---------- one edit per field through the service and database (owner requirement after the Part E review) ----------

    private static string?[] LabRow(LabCase c) => [c.PartyId.ToString(), c.Title, c.DueOn?.ToString("O"), c.ToothKey, c.TreatmentPlanItemId?.ToString(), c.Material, c.Shade, c.Notes];
    private static readonly string[] LabColumns = ["laboratory", "what is made", "due date", "tooth", "treatment plan item", "material", "shade", "notes"];
    private static string?[] ReferralRow(ReferralCase c) => [c.PartyId.ToString(), c.Reason, c.DueOn?.ToString("O"), c.EncounterId?.ToString(), c.Notes];
    private static readonly string[] ReferralColumns = ["referred to", "reason", "due date", "visit", "notes"];

    private static List<string> Differences(string?[] before, string?[] after, string[] columns) =>
        Enumerable.Range(0, columns.Length).Where(i => before[i] != after[i]).Select(i => columns[i]).ToList();

    /// <summary>The plan item carries the case's own tooth ("36") and the request repeats it, so choosing the item cannot change the tooth as well.</summary>
    private async Task<Guid> PlanItemOnTooth36Async()
    {
        var plan = new TreatmentPlan { Id = Guid.NewGuid(), PatientId = Ann, IdempotencyKey = $"plan-{Guid.NewGuid():N}", Title = "Plan", Status = TreatmentPlanStatuses.Proposed, CreatedAtUtc = DateTimeOffset.UtcNow, CreatedByUserId = S.Actor };
        var procedure = await ProcedureAsync($"LOCAL-{Guid.NewGuid():N}"[..14], ProcedureScopes.Tooth, ProcedureDentitions.Both);
        var item = new TreatmentPlanItem
        {
            Id = Guid.NewGuid(), PlanId = plan.Id, PatientId = Ann, ItemNumber = 1, IdempotencyKey = "item-1", DiagnosisId = await DiagnosisAsync(Ann), ProcedureId = procedure.Summary.Id,
            ProcedureVersionId = procedure.Versions[0].VersionId, Fee = procedure.Versions[0].Fee, ToothKey = "36", CreatedAtUtc = DateTimeOffset.UtcNow, CreatedByUserId = S.Actor,
        };
        await using var db = Fixture.CreateContext();
        db.AddRange(plan, item);
        await db.SaveChangesAsync();
        return item.Id;
    }

    private async Task<string> StoredTextAsync(Guid caseId)
    {
        await using var db = Fixture.CreateContext();
        return string.Join("|", await db.ExternalCaseEvents.AsNoTracking().Where(e => e.LabCaseId == caseId || e.ReferralCaseId == caseId).Select(e => e.Note ?? "").ToListAsync())
               + "|" + string.Join("|", await db.AuditLogEntries.AsNoTracking().Where(a => a.TargetUserAccountId == caseId).Select(a => a.Details + "|" + a.Reason).ToListAsync());
    }

    private static void AssertNoValue(string stored, IEnumerable<string> values)
    {
        foreach (var v in values) Assert.DoesNotContain(v, stored, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Each_lab_field_edited_alone_changes_only_that_stored_field_and_is_named_alone_with_no_value_and_the_audit_text_unchanged()
    {
        var lab = await PartyAsync(ExternalPartyKinds.LabVendor);
        var item = await PlanItemOnTooth36Async();
        var due = Today.AddDays(21);
        var c = (await Cases(s => s.CreateLabAsync(S.Actor, Ann, new CreateLabRequest(lab.Id, "Crown, zirconia", null, "36", null, "Zirconia", "A1", null), Guid.NewGuid().ToString("N"), default))).Case;
        var r = new UpdateLabRequest(lab.Id, "Crown, zirconia", null, "36", null, "Zirconia", "A1", null, c.RowVersion);
        var steps = new (string Field, Func<UpdateLabRequest, UpdateLabRequest> Edit)[]
        {
            ("what is made", x => x with { Title = "Q9TITLE Bridge" }),
            ("due date", x => x with { DueOn = due }),
            ("treatment plan item", x => x with { TreatmentPlanItemId = item }),
            ("material", x => x with { Material = "Q9MATERIAL Emax" }),
            ("shade", x => x with { Shade = "Q9SHADE B2" }),
            ("notes", x => x with { Notes = "Q9NOTES call the lab" }),
        };
        foreach (var (field, edit) in steps)
        {
            string?[] before; await using (var db = Fixture.CreateContext()) before = LabRow(await db.LabCases.AsNoTracking().SingleAsync(x => x.Id == c.Id));
            r = edit(r) with { RowVersion = c.RowVersion };
            var request = r;
            c = (await Cases(s => s.UpdateLabAsync(S.Actor, c.Id, request, default))).Case;
            string?[] after; await using (var db = Fixture.CreateContext()) after = LabRow(await db.LabCases.AsNoTracking().SingleAsync(x => x.Id == c.Id));
            Assert.Equal(new[] { field }, Differences(before, after, LabColumns));                                                      // only the intended stored field changed
            Assert.Equal($"Changed: {field}.", (await EventsAsync(c.Id)).Last(e => e.Kind == ExternalCaseEventKinds.Edited).Note);      // and only it is named
        }

        Assert.Equal(steps.Select(s => $"Changed: {s.Field}."), (await EventsAsync(c.Id)).Where(e => e.Kind == ExternalCaseEventKinds.Edited).Select(e => e.Note));
        await using (var db = Fixture.CreateContext())
        {
            var changes = await db.AuditLogEntries.AsNoTracking().Where(a => a.TargetUserAccountId == c.Id && a.EventType == AuditEventTypes.LabCaseChanged).Select(a => a.Details).ToListAsync();
            Assert.Equal(Enumerable.Repeat("Lab case changed.", steps.Length), changes);                                                  // the audit wording is unchanged
        }
        AssertNoValue(await StoredTextAsync(c.Id), ["Q9TITLE", "Q9MATERIAL", "Q9SHADE", "Q9NOTES", item.ToString(), item.ToString("N"), due.ToString("O"), due.ToString("d"), lab.Name, lab.Id.ToString()]);
    }

    [Fact]
    public async Task Each_referral_field_edited_alone_changes_only_that_stored_field_and_is_named_alone_with_no_value_and_the_audit_text_unchanged()
    {
        var provider = await PartyAsync(ExternalPartyKinds.ReferralProvider);
        var due = Today.AddDays(21);
        var c = (await Cases(s => s.CreateReferralAsync(S.Actor, Ann, new CreateReferralRequest(provider.Id, "Retreatment of tooth 19", null, null, null), Guid.NewGuid().ToString("N"), default))).Case;
        var r = new UpdateReferralRequest(provider.Id, "Retreatment of tooth 19", null, null, null, c.RowVersion);
        var steps = new (string Field, Func<UpdateReferralRequest, UpdateReferralRequest> Edit)[]
        {
            ("reason", x => x with { Reason = "Q9REASON implant review" }),
            ("due date", x => x with { DueOn = due }),
            ("visit", x => x with { EncounterId = AnnEncounter }),
            ("notes", x => x with { Notes = "Q9NOTES send the film" }),
        };
        foreach (var (field, edit) in steps)
        {
            string?[] before; await using (var db = Fixture.CreateContext()) before = ReferralRow(await db.ReferralCases.AsNoTracking().SingleAsync(x => x.Id == c.Id));
            r = edit(r) with { RowVersion = c.RowVersion };
            var request = r;
            c = (await Cases(s => s.UpdateReferralAsync(S.Actor, c.Id, request, default))).Case;
            string?[] after; await using (var db = Fixture.CreateContext()) after = ReferralRow(await db.ReferralCases.AsNoTracking().SingleAsync(x => x.Id == c.Id));
            Assert.Equal(new[] { field }, Differences(before, after, ReferralColumns));
            Assert.Equal($"Changed: {field}.", (await EventsAsync(c.Id)).Last(e => e.Kind == ExternalCaseEventKinds.Edited).Note);
        }

        Assert.Equal(steps.Select(s => $"Changed: {s.Field}."), (await EventsAsync(c.Id)).Where(e => e.Kind == ExternalCaseEventKinds.Edited).Select(e => e.Note));
        await using (var db = Fixture.CreateContext())
        {
            var changes = await db.AuditLogEntries.AsNoTracking().Where(a => a.TargetUserAccountId == c.Id && a.EventType == AuditEventTypes.ReferralCaseChanged).Select(a => a.Details).ToListAsync();
            Assert.Equal(Enumerable.Repeat("Referral changed.", steps.Length), changes);
        }
        AssertNoValue(await StoredTextAsync(c.Id), ["Q9REASON", "Q9NOTES", AnnEncounter.ToString(), AnnEncounter.ToString("N"), due.ToString("O"), due.ToString("d"), provider.Name, provider.Id.ToString()]);
    }
}
