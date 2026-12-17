using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Architecture.Billing;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Data;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N032 S1 (brief rev2 sections 2, 5.1, 8.1; T-17): what the database refuses by itself. The late notice is accepted only in its PHI-free shape with its appointment
/// and start, and the start never changes once written; the settings CHECKs hold (thresholds, automatic no-show instant and enabler together, fee amount); only an
/// automatic no-show event may be Automatic; a no-show fee names its own patient's appointment, is positive, has no reason or links, at most one per appointment (also
/// after a reversal); only a fee may name an appointment or have no recorder; payments can be applied to a fee and a paid fee cannot be reversed (D-5). Migration
/// <c>AddLateArrivalAndNoShow</c> runs Up -> Down -> Up on this test's clone with automatic no-show and the fee OFF on upgrade, the two billing triggers restored on Down;
/// Down refuses while a late notice or a fee exists; a drifted billing trigger is never rewritten (51328).
/// </summary>
public class LateNoShowSchemaTests : SafetyTestBase
{
    private const string ThisMigration = "_AddLateArrivalAndNoShow";
    private static readonly DateTimeOffset Start = new(2030, 2, 4, 15, 0, 0, TimeSpan.Zero);

    private async Task SqlAsync(string sql, params object[] args) { await using var db = Fixture.CreateContext(); await db.Database.ExecuteSqlRawAsync(sql, args); }

    private async Task<List<T>> QueryAsync<T>(string sql, params object[] args)
    {
        await using var db = Fixture.CreateContext();
        return await db.Database.SqlQueryRaw<T>(sql, args).ToListAsync();
    }

    private static async Task<int> SqlErrorAsync(Func<Task> action)
    {
        var e = await Assert.ThrowsAnyAsync<Exception>(action);
        return (e as SqlException ?? e.InnerException as SqlException ?? throw new Xunit.Sdk.XunitException($"Not a SQL error: {e}")).Number;
    }

    private async Task<Guid> AppointmentAsync(Guid patient, int day = 4) =>
        (await S.ScheduleAsync(S.Request(patient, new DateTime(2030, 2, day, 9, 0, 0)))).Appointment.Id;

    private Task LateNoticeAsync(Guid? appointment, DateTimeOffset? start, string key, Guid? patient = null) => SqlAsync(
        "INSERT INTO [Notifications] ([Id], [RecipientUserId], [Kind], [Priority], [SourceKey], [RelatedAppointmentId], [RelatedAppointmentStartUtc], [RelatedPatientId], [CreatedAtUtc]) " +
        $"VALUES (NEWID(), {{0}}, {{1}}, 'Important', {{2}}, {(appointment is null ? "NULL" : "{3}")}, {(start is null ? "NULL" : "{4}")}, {(patient is null ? "NULL" : "{5}")}, SYSDATETIMEOFFSET())",
        S.DeskUser, NotificationKinds.AppointmentLate, key, appointment ?? Guid.Empty, start ?? Start, patient ?? Guid.Empty);

    // ---------- billing rows, written directly so only the database decides ----------

    private async Task<Guid> AccountAsync(Guid patient, Guid? creator)
    {
        await using var db = Fixture.CreateContext();
        var account = new BillingAccount { Id = Guid.NewGuid(), PatientId = patient, CreatedAtUtc = DateTimeOffset.UtcNow, CreatedByUserId = creator, UpdatedAtUtc = DateTimeOffset.UtcNow };
        db.BillingAccounts.Add(account);
        await db.SaveChangesAsync();
        return account.Id;
    }

    private async Task<BillingEntry> EntryAsync(Guid account, Guid patient, int number, string kind, decimal amount, Guid? appointment = null, Guid? recorder = null, string? reason = null,
        Guid? reverses = null, string? method = null)
    {
        await using var db = Fixture.CreateContext();
        var entry = new BillingEntry
        {
            Id = Guid.NewGuid(), AccountId = account, PatientId = patient, EntryNumber = number, Kind = kind, Amount = amount, AppointmentId = appointment, RecordedByUserId = recorder,
            Reason = reason, ReversesEntryId = reverses, PaymentMethod = method, IdempotencyKey = $"k-{number}-{Guid.NewGuid():N}", RecordedAtUtc = DateTimeOffset.UtcNow,
        };
        db.BillingEntries.Add(entry);
        await db.SaveChangesAsync();
        return entry;
    }

    private async Task AllocateAsync(Guid account, Guid patient, BillingEntry payment, BillingEntry charge, decimal amount)
    {
        await using var db = Fixture.CreateContext();
        db.BillingAllocations.Add(new BillingAllocation
        {
            Id = Guid.NewGuid(), AccountId = account, PatientId = patient, AllocationNumber = 1, PaymentEntryId = payment.Id, ChargeEntryId = charge.Id, Amount = amount,
            IdempotencyKey = $"a-{Guid.NewGuid():N}", AllocatedAtUtc = DateTimeOffset.UtcNow, AllocatedByUserId = S.Actor,
        });
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task The_late_notice_is_accepted_only_in_its_shape_and_its_start_never_changes_once_written()
    {
        var appointment = await AppointmentAsync(Ann);
        await LateNoticeAsync(appointment, Start, "appt.late:a:1:r");

        Assert.Equal(547, await SqlErrorAsync(() => LateNoticeAsync(null, Start, "k:1")));                        // no appointment
        Assert.Equal(547, await SqlErrorAsync(() => LateNoticeAsync(appointment, null, "k:2")));                  // no start
        Assert.Equal(547, await SqlErrorAsync(() => LateNoticeAsync(appointment, Start, "k:3", Ann)));            // names a patient (PHI)
        Assert.Equal(547, await SqlErrorAsync(() => SqlAsync(                                                    // another kind with a start
            "INSERT INTO [Notifications] ([Id], [RecipientUserId], [Kind], [Priority], [SourceKey], [RelatedAppointmentStartUtc], [CreatedAtUtc]) VALUES (NEWID(), {0}, {1}, 'Normal', 'k:4', {2}, SYSDATETIMEOFFSET())",
            S.DeskUser, NotificationKinds.BackupAlert, Start)));
        Assert.Contains(await SqlErrorAsync(() => LateNoticeAsync(appointment, Start, "appt.late:a:1:r")), new[] { 2601, 2627 });   // once per key and person

        Assert.Equal(51199, await SqlErrorAsync(() => SqlAsync("UPDATE [Notifications] SET [RelatedAppointmentStartUtc] = {0} WHERE [RelatedAppointmentStartUtc] IS NOT NULL", Start.AddHours(2))));
        await SqlAsync("UPDATE [Notifications] SET [ReadAtUtc] = SYSDATETIMEOFFSET() WHERE [RelatedAppointmentStartUtc] IS NOT NULL");   // reading is still allowed
    }

    [Fact]
    public async Task The_settings_checks_hold_and_only_an_automatic_no_show_event_is_automatic()
    {
        await SqlAsync("IF NOT EXISTS (SELECT 1 FROM [PracticeSettings]) INSERT INTO [PracticeSettings] ([Id], [Name], [UpdatedAtUtc]) VALUES ({0}, N'Alveara Dental', SYSDATETIMEOFFSET())",
            PracticeSettings.SingletonId);
        Assert.Equal(["10|30|0|0|0|-"], await QueryAsync<string>(
            "SELECT CONCAT([LateThresholdMinutes], '|', [NoShowThresholdMinutes], '|', [AutoNoShowEnabled], '|', [NoShowFeeEnabled], '|', IIF([AutoNoShowEnabledAtUtc] IS NULL, 0, 1), '|', ISNULL(CONVERT(varchar(20), [NoShowFeeAmount]), '-')) AS [Value] FROM [PracticeSettings]"));
        foreach (var bad in new[]
        {
            "[LateThresholdMinutes] = 0", "[LateThresholdMinutes] = 121", "[NoShowThresholdMinutes] = 10", "[NoShowThresholdMinutes] = 241",
            "[AutoNoShowEnabled] = 1",                                                              // on without its instant and enabler
            "[AutoNoShowEnabledAtUtc] = SYSDATETIMEOFFSET()",                                       // instant without enabler
            "[NoShowFeeEnabled] = 1",                                                               // fee on without an amount
            "[NoShowFeeAmount] = 0", "[NoShowFeeAmount] = 1000000.01",
        })
            Assert.Equal(547, await SqlErrorAsync(() => SqlAsync($"UPDATE [PracticeSettings] SET {bad}")));
        await SqlAsync("UPDATE [PracticeSettings] SET [LateThresholdMinutes] = 120, [NoShowThresholdMinutes] = 240, [NoShowFeeEnabled] = 1, [NoShowFeeAmount] = 25.00");
        await SqlAsync("UPDATE [PracticeSettings] SET [AutoNoShowEnabled] = 1, [AutoNoShowEnabledAtUtc] = SYSDATETIMEOFFSET(), [AutoNoShowEnabledByUserId] = {0}", S.DeskUser);
        await SqlAsync("UPDATE [PracticeSettings] SET [AutoNoShowEnabled] = 0");                // off keeps the last instant as history

        var appointment = await AppointmentAsync(Ann);
        Task Event(string type, Guid? actor) => SqlAsync(
            "INSERT INTO [AppointmentEvents] ([Id], [AppointmentId], [EventType], [ActorUserId], [OccurredAtUtc], [Automatic]) VALUES (NEWID(), {0}, {1}, " + (actor is null ? "NULL" : "{2}") + ", SYSDATETIMEOFFSET(), 1)",
            appointment, type, actor ?? Guid.Empty);
        Assert.Equal(547, await SqlErrorAsync(() => Event("Cancelled", null)));
        Assert.Equal(547, await SqlErrorAsync(() => Event("NoShow", S.Actor)));
        await Event("NoShow", null);
    }

    [Fact]
    public async Task A_no_show_fee_names_its_own_patients_appointment_once_ever_is_payable_and_a_paid_fee_cannot_be_reversed()
    {
        var annVisit = await AppointmentAsync(Ann);
        var boVisit = await AppointmentAsync(Bo, 5);
        var account = await AccountAsync(Ann, null);                                                 // D-3: an account the job opens has no creator

        Assert.Equal(51327, await SqlErrorAsync(() => EntryAsync(account, Ann, 1, BillingKinds.NoShowFee, 25m, boVisit)));          // another patient's appointment
        Assert.Equal(547, await SqlErrorAsync(() => EntryAsync(account, Ann, 1, BillingKinds.NoShowFee, 25m)));                     // no appointment
        Assert.Equal(547, await SqlErrorAsync(() => EntryAsync(account, Ann, 1, BillingKinds.NoShowFee, -25m, annVisit)));          // negative
        Assert.Equal(547, await SqlErrorAsync(() => EntryAsync(account, Ann, 1, BillingKinds.NoShowFee, 25m, annVisit, reason: "x"))); // a reason
        Assert.Equal(547, await SqlErrorAsync(() => EntryAsync(account, Ann, 1, BillingKinds.Adjustment, 5m, annVisit, S.Actor, "x")));   // another kind naming an appointment
        Assert.Equal(547, await SqlErrorAsync(() => EntryAsync(account, Ann, 1, BillingKinds.Adjustment, 5m, null, null, "x")));          // another kind without a recorder

        var fee = await EntryAsync(account, Ann, 1, BillingKinds.NoShowFee, 25m, annVisit);                                          // system-posted: no recorder
        Assert.Contains(await SqlErrorAsync(() => EntryAsync(account, Ann, 2, BillingKinds.NoShowFee, 25m, annVisit)), new[] { 2601, 2627 });   // one per appointment

        await EntryAsync(account, Ann, 2, BillingKinds.Adjustment, 50m, recorder: S.Actor, reason: "keeps the balance positive");    // so only the paid-fee rule can refuse below
        var payment = await EntryAsync(account, Ann, 3, BillingKinds.Payment, -10m, recorder: S.Actor, method: BillingPaymentMethods.Cash);
        await AllocateAsync(account, Ann, payment, fee, 10m);                                                                        // D-5: a payment applies to a fee
        Assert.Equal(51141, await SqlErrorAsync(() => EntryAsync(account, Ann, 4, BillingKinds.Reversal, -25m, recorder: S.Actor, reason: "wrong fee", reverses: fee.Id)));

        var other = await AccountAsync(Bo, S.Actor);
        var boFee = await EntryAsync(other, Bo, 1, BillingKinds.NoShowFee, 30m, boVisit);
        await EntryAsync(other, Bo, 2, BillingKinds.Reversal, -30m, recorder: S.Actor, reason: "wrong fee", reverses: boFee.Id);   // an unpaid fee is reversed
        Assert.Contains(await SqlErrorAsync(() => EntryAsync(other, Bo, 3, BillingKinds.NoShowFee, 30m, boVisit)), new[] { 2601, 2627 });   // never posted again
    }

    // ---------- the migration ----------

    private async Task MigrateDownAsync()
    {
        await using var db = Fixture.CreateContext();
        var all = db.Database.GetMigrations().ToList();
        var target = all[all.FindIndex(m => m.EndsWith(ThisMigration, StringComparison.Ordinal)) - 1];
        await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target);
    }

    private async Task MigrateUpAsync() { await using var db = Fixture.CreateContext(); await db.Database.MigrateAsync(); }

    private const string Columns = "SELECT COUNT(*) AS [Value] FROM sys.columns WHERE [object_id] = OBJECT_ID(N'PracticeSettings') AND [name] IN (N'AutoNoShowEnabled', N'NoShowFeeEnabled', N'LateThresholdMinutes')";
    private const string Triggers = "SELECT CONCAT(IIF(OBJECT_DEFINITION(OBJECT_ID(N'TR_BillingAllocations_Links')) LIKE N'%NoShowFee%', 'alloc:fee', 'alloc:charge'), '|', " +
        "IIF(OBJECT_DEFINITION(OBJECT_ID(N'TR_BillingEntries_Reversals')) LIKE N'%NoShowFee%', 'rev:fee', 'rev:charge'), '|', IIF(OBJECT_ID(N'TR_BillingEntries_NoShowFee') IS NULL, 'nofee', 'feetrigger')) AS [Value]";

    [Fact]
    public async Task Up_Down_Up_leaves_automatic_no_show_and_the_fee_off_on_upgrade_restores_the_triggers_and_Down_refuses_while_late_notices_or_fees_exist()
    {
        await MigrateDownAsync();
        Assert.Equal(0, (await QueryAsync<int>(Columns)).Single());
        Assert.Equal(["alloc:charge|rev:charge|nofee"], await QueryAsync<string>(Triggers));
        await SqlAsync("IF NOT EXISTS (SELECT 1 FROM [PracticeSettings]) INSERT INTO [PracticeSettings] ([Id], [Name], [UpdatedAtUtc]) VALUES ({0}, N'Alveara Dental', SYSDATETIMEOFFSET())",
            PracticeSettings.SingletonId);

        await MigrateUpAsync();
        Assert.Equal(3, (await QueryAsync<int>(Columns)).Single());
        Assert.Equal(["alloc:fee|rev:fee|feetrigger"], await QueryAsync<string>(Triggers));
        Assert.Equal(["10|30|0|0|null|null|-"], await QueryAsync<string>(                       // owner decision D-1: both off on upgrade, no cutoff yet
            "SELECT CONCAT([LateThresholdMinutes], '|', [NoShowThresholdMinutes], '|', [AutoNoShowEnabled], '|', [NoShowFeeEnabled], '|', " +
            "ISNULL(CONVERT(varchar(40), [AutoNoShowEnabledAtUtc]), 'null'), '|', ISNULL(CONVERT(varchar(40), [AutoNoShowEnabledByUserId]), 'null'), '|', ISNULL(CONVERT(varchar(20), [NoShowFeeAmount]), '-')) AS [Value] FROM [PracticeSettings]"));

        var appointment = await AppointmentAsync(Ann);
        await LateNoticeAsync(appointment, Start, "appt.late:x");
        Assert.Equal(51324, (await Assert.ThrowsAsync<SqlException>(MigrateDownAsync)).Number);
        Assert.Equal(3, (await QueryAsync<int>(Columns)).Single());
    }

    [Fact]
    public async Task Down_refuses_while_a_no_show_fee_exists()
    {
        var account = await AccountAsync(Ann, S.Actor);
        await EntryAsync(account, Ann, 1, BillingKinds.NoShowFee, 25m, await AppointmentAsync(Ann));
        Assert.Equal(51324, (await Assert.ThrowsAsync<SqlException>(MigrateDownAsync)).Number);
        Assert.Equal(["alloc:fee|rev:fee|feetrigger"], await QueryAsync<string>(Triggers));
    }

    [Fact]
    public async Task A_billing_trigger_that_no_longer_has_the_expected_clause_is_never_rewritten()
    {
        await MigrateDownAsync();
        var drifted = (await QueryAsync<string>("SELECT OBJECT_DEFINITION(OBJECT_ID(N'TR_BillingAllocations_Links')) AS [Value]")).Single()
            .Replace("c.Kind <> 'Charge'", "c.Kind <> N'Charge'", StringComparison.Ordinal);
        await SqlAsync("DROP TRIGGER [TR_BillingAllocations_Links]");
        await SqlAsync(drifted);

        Assert.Equal(51328, (await Assert.ThrowsAsync<SqlException>(MigrateUpAsync)).Number);
        Assert.Equal(0, (await QueryAsync<int>(Columns)).Single());                                 // nothing of the migration was applied
        Assert.Contains("c.Kind <> N'Charge'", (await QueryAsync<string>("SELECT OBJECT_DEFINITION(OBJECT_ID(N'TR_BillingAllocations_Links')) AS [Value]")).Single());
    }
}
