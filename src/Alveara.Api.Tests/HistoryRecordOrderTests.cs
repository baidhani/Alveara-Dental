using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Documents;
using Alveara.Api.Architecture.ExternalCases;
using Alveara.Api.Architecture.FollowUps;
using Alveara.Api.Architecture.History;
using Alveara.Api.Data;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// U-123 (ALV-N028 preflight, owner approval 2026-12-13) against real SQL Server: document status changes, external-case history and follow-up history read in
/// the order they were RECORDED when entries share one instant - including entries written by two writers at once - from the database sequence
/// <c>HistoryRecordSequence</c>. Rows written before the sequence existed keep NULL: their order is not invented, and every entry tied with one of them is marked
/// <c>SameInstantOrderUnknown</c>. The column cannot be changed afterwards (the append-only triggers still refuse every update).
/// </summary>
public class HistoryRecordOrderTests : DocumentTestBase
{
    private static readonly DateTimeOffset Instant = new(2026, 1, 15, 15, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset Later = Instant.AddMinutes(5);

    private async Task<Guid> DocumentAsync() => (await ImportAsync(Request())).Document.Id;

    private async Task<Guid> ReferralAsync()
    {
        var party = await WithDb(db => new ExternalPartyService(db, PatientTestSupport.Clock).CreateAsync(S.Actor, new CreatePartyRequest(ExternalPartyKinds.ReferralProvider, $"Party {Guid.NewGuid():N}", "555-010-0100"), default));
        var created = await WithDb(db => new ExternalCaseService(db, PatientTestSupport.Clock).CreateReferralAsync(S.Actor, Ann, new CreateReferralRequest(party.Id, "Evaluation", null, null, null), Guid.NewGuid().ToString("N"), default));
        return created.Case.Id;
    }

    private async Task<Guid> TaskAsync()
    {
        var created = await WithDb(db => new FollowUpService(db, new TestClock(Instant.AddHours(-1)), PolicyTestSupport.Defaults())
            .CreateAsync(S.Actor, Ann, new CreateFollowUpRequest("Call back", null, Instant.AddDays(2), S.Actor, null), Guid.NewGuid().ToString("N"), default));
        return created.Task.Id;
    }

    // rows added through the model: the database issues RecordedSequence (the column default)
    private async Task AddStatusChangesAsync(Guid doc, DateTimeOffset at, params string[] reasons)
    {
        foreach (var r in reasons)
        {
            await using var db = Fixture.CreateContext();
            db.DocumentStatusChanges.Add(new DocumentStatusChange { Id = Guid.NewGuid(), DocumentId = doc, ToStatus = DocumentStatuses.Inactive, Reason = r, ByUserId = S.Actor, AtUtc = at });
            await db.SaveChangesAsync();
        }
    }

    private static ExternalCaseEvent CaseNote(Guid referral, string note, DateTimeOffset at, Guid actor) =>
        new() { Id = Guid.NewGuid(), ReferralCaseId = referral, Kind = ExternalCaseEventKinds.Edited, ActorUserId = actor, OccurredAtUtc = at, Note = note };

    private static FollowUpTaskEvent TaskNote(Guid task, string detail, DateTimeOffset at, Guid actor) =>
        new() { Id = Guid.NewGuid(), TaskId = task, Kind = FollowUpEventKinds.Edited, ActorUserId = actor, OccurredAtUtc = at, Detail = detail };

    private async Task AddAsync<T>(params T[] rows) where T : class
    {
        foreach (var row in rows) { await using var db = Fixture.CreateContext(); db.Set<T>().Add(row); await db.SaveChangesAsync(); }
    }

    private Task<DocumentDetail> DocumentDetailAsync(Guid id) => WithDb(db => new DocumentLibraryService(db, new Architecture.Forms.PatientFormReader(db), _blobs, PatientTestSupport.Clock).GetAsync(id, DocumentReadScope.Everything, default));
    private Task<IReadOnlyList<CaseEventView>> CaseHistoryAsync(Guid id) => WithDb(db => new ExternalCaseService(db, PatientTestSupport.Clock).EventsAsync(ExternalCaseKinds.Referral, id, default));
    private Task<FollowUpDetail> TaskDetailAsync(Guid id) => WithDb(db => new FollowUpService(db, new TestClock(Instant), PolicyTestSupport.Defaults()).GetAsync(id, default));

    private static readonly string[] Six = ["first", "second", "third", "fourth", "fifth", "sixth"];

    [Fact]
    public async Task Same_instant_document_status_changes_read_in_the_order_they_were_recorded()
    {
        var doc = await DocumentAsync();
        await AddStatusChangesAsync(doc, Instant, Six);   // six random ids: an order by id would match this by chance once in 720
        var changes = (await DocumentDetailAsync(doc)).StatusChanges!.Where(c => c.AtUtc == Instant).ToList();
        Assert.Equal(Six, changes.Select(c => c.Reason));
        Assert.All(changes, c => Assert.False(c.SameInstantOrderUnknown));
    }

    [Fact]
    public async Task Same_instant_case_history_reads_in_the_order_it_was_recorded()
    {
        var referral = await ReferralAsync();
        await AddAsync(Six.Select(n => CaseNote(referral, n, Instant, S.Actor)).ToArray());
        var history = (await CaseHistoryAsync(referral)).Where(e => e.OccurredAtUtc == Instant).ToList();
        Assert.Equal(Six, history.Select(e => e.Note));
        Assert.All(history, e => Assert.False(e.SameInstantOrderUnknown));
    }

    [Fact]
    public async Task The_patients_case_timeline_lists_same_instant_entries_newest_first_in_reverse_recorded_order()
    {
        var referral = await ReferralAsync();
        await AddAsync(Six.Select(n => CaseNote(referral, n, Instant, S.Actor)).ToArray());
        var timeline = await WithDb(db => new ExternalCaseService(db, PatientTestSupport.Clock).PatientTimelineAsync(Ann, default));
        var tied = timeline.Where(e => e.CaseId == referral && e.OccurredAtUtc == Instant).ToList();
        Assert.Equal(Six.Reverse(), tied.Select(e => e.Note));
        Assert.All(tied, e => Assert.False(e.SameInstantOrderUnknown));
    }

    [Fact]
    public async Task Same_instant_follow_up_history_reads_in_the_order_it_was_recorded_not_by_the_kinds_spelling()
    {
        var task = await TaskAsync();
        await AddAsync(Six.Select(n => TaskNote(task, n, Instant, S.Actor)).ToArray());
        await AddAsync(new FollowUpTaskEvent { Id = Guid.NewGuid(), TaskId = task, Kind = FollowUpEventKinds.DueChanged, ActorUserId = S.Actor, OccurredAtUtc = Later, Detail = "moved" },
                       new FollowUpTaskEvent { Id = Guid.NewGuid(), TaskId = task, Kind = FollowUpEventKinds.Cancelled, ActorUserId = S.Actor, OccurredAtUtc = Later, Detail = null });
        var events = (await TaskDetailAsync(task)).Events;
        Assert.Equal(Six, events.Where(e => e.OccurredAtUtc == Instant).Select(e => e.Detail));
        // recorded order, where the old order by kind put Cancelled before DueChanged
        Assert.Equal([FollowUpEventKinds.DueChanged, FollowUpEventKinds.Cancelled], events.Where(e => e.OccurredAtUtc == Later).Select(e => e.Kind));
    }

    [Fact]
    public async Task Two_writers_at_the_same_instant_each_get_distinct_sequence_numbers_and_each_writers_entries_stay_in_its_order()
    {
        var task = await TaskAsync();
        const int PerWriter = 25;
        async Task WriteAsync(string who)
        {
            for (var i = 0; i < PerWriter; i++)
            {
                await using var db = Fixture.CreateContext();
                db.FollowUpTaskEvents.Add(TaskNote(task, $"{who}{i:D2}", Instant, S.Actor));
                await db.SaveChangesAsync();
            }
        }
        await Task.WhenAll(Task.Run(() => WriteAsync("a")), Task.Run(() => WriteAsync("b")));

        await using (var db = Fixture.CreateContext())
        {
            var sequences = await db.FollowUpTaskEvents.AsNoTracking().Where(e => e.TaskId == task && e.OccurredAtUtc == Instant).Select(e => e.RecordedSequence).ToListAsync();
            Assert.Equal(2 * PerWriter, sequences.Count);
            Assert.All(sequences, s => Assert.NotNull(s));
            Assert.Equal(sequences.Count, sequences.Distinct().Count());
        }
        var read = (await TaskDetailAsync(task)).Events.Where(e => e.OccurredAtUtc == Instant).Select(e => e.Detail!).ToList();
        foreach (var who in new[] { "a", "b" })
            Assert.Equal(Enumerable.Range(0, PerWriter).Select(i => $"{who}{i:D2}"), read.Where(d => d.StartsWith(who)));
        Assert.All((await TaskDetailAsync(task)).Events, e => Assert.False(e.SameInstantOrderUnknown));
    }

    [Fact]
    public async Task A_new_row_without_its_recorded_sequence_is_refused_in_each_history_so_only_rows_from_before_the_migration_can_lack_one()
    {
        // the legacy case itself (rows from before the migration keep NULL and their ties are marked unknown) is proved through the real migration:
        // MigrationUpgradeTests.AddHistoryRecordSequence_upgrades_and_rolls_back_a_populated_database_without_inventing_the_order_of_existing_history
        var doc = await DocumentAsync();
        var referral = await ReferralAsync();
        var task = await TaskAsync();
        await Assert.ThrowsAnyAsync<Exception>(() => WithDb(db => db.Database.ExecuteSqlRawAsync(
            "INSERT INTO DocumentStatusChanges (Id, DocumentId, ToStatus, Reason, ByUserId, AtUtc, RecordedSequence) VALUES ({0}, {1}, 'Inactive', 'x', {2}, {3}, NULL)", Guid.NewGuid(), doc, S.Actor, Instant)));
        await Assert.ThrowsAnyAsync<Exception>(() => WithDb(db => db.Database.ExecuteSqlRawAsync(
            "INSERT INTO ExternalCaseEvents (Id, ReferralCaseId, Kind, ActorUserId, OccurredAtUtc, Note, RecordedSequence) VALUES ({0}, {1}, 'Edited', {2}, {3}, 'x', NULL)", Guid.NewGuid(), referral, S.Actor, Instant)));
        await Assert.ThrowsAnyAsync<Exception>(() => WithDb(db => db.Database.ExecuteSqlRawAsync(
            "INSERT INTO FollowUpTaskEvents (Id, TaskId, Kind, ActorUserId, OccurredAtUtc, Detail, RecordedSequence) VALUES ({0}, {1}, 'Edited', {2}, {3}, 'x', NULL)", Guid.NewGuid(), task, S.Actor, Instant)));
        await using var db = Fixture.CreateContext();
        Assert.Equal(0, await db.FollowUpTaskEvents.CountAsync(e => e.TaskId == task && e.RecordedSequence == null));
    }

    [Fact]
    public async Task The_recorded_sequence_cannot_be_changed_or_removed_in_any_of_the_three_histories()
    {
        var doc = await DocumentAsync();
        var referral = await ReferralAsync();
        var task = await TaskAsync();
        await AddStatusChangesAsync(doc, Instant, "one");
        await AddAsync(CaseNote(referral, "one", Instant, S.Actor));
        await AddAsync(TaskNote(task, "one", Instant, S.Actor));
        foreach (var (table, key, id) in new[] { ("DocumentStatusChanges", "DocumentId", doc), ("ExternalCaseEvents", "ReferralCaseId", referral), ("FollowUpTaskEvents", "TaskId", task) })
        {
            await Assert.ThrowsAnyAsync<Exception>(() => WithDb(db => db.Database.ExecuteSqlRawAsync($"UPDATE [{table}] SET RecordedSequence = NULL WHERE [{key}] = {{0}}", id)));
            await Assert.ThrowsAnyAsync<Exception>(() => WithDb(db => db.Database.ExecuteSqlRawAsync($"UPDATE [{table}] SET RecordedSequence = 1 WHERE [{key}] = {{0}}", id)));
            await using var db = Fixture.CreateContext();
            Assert.Equal(0, (await db.Database.SqlQueryRaw<int>($"SELECT COUNT(*) AS [Value] FROM [{table}] WHERE [{key}] = {{0}} AND RecordedSequence IS NULL", id).ToListAsync()).Single());
        }
    }

    [Fact]
    public void SameInstantOrderUnknown_marks_only_ties_that_include_an_unsequenced_entry()
    {
        var t = Instant; var u = Later;
        var rows = new (DateTimeOffset At, long? Seq)[] { (t, 1), (t, 2), (u, null), (u, 3), (u.AddMinutes(1), null) };
        Assert.Equal([false, false, true, true, false], HistoryOrder.SameInstantOrderUnknown(rows, r => r.At, r => r.Seq));
        Assert.Empty(HistoryOrder.SameInstantOrderUnknown(Array.Empty<(DateTimeOffset, long?)>(), r => r.Item1, r => r.Item2));
        Assert.Equal(HistoryOrder.SameInstantOrderUnknown(rows, r => r.At, r => r.Seq), HistoryOrder.SameInstantOrderUnknown(rows, r => r.At, r => r.Seq));   // pure
    }
}
