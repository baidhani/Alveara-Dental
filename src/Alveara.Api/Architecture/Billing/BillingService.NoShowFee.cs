using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Architecture.Scheduling;

using AppMoney = Alveara.Api.Architecture.Money.Money;

namespace Alveara.Api.Architecture.Billing;

/// <summary>Audit event names for the no-show fee (ALV-N032).</summary>
public static class NoShowFeeAuditEvents
{
    public const string Posted = "BillingNoShowFeePosted";
    public const string AccountOpened = "BillingAccountOpenedByNoShowFee";
    public const string ReversalRefused = "BillingReversalRefused";
}

/// <summary>
/// ALV-N032 S3 (brief rev2 section 8.2): stages the automatic no-show fee in the caller's context, so it is saved and committed in the automatic no-show's own transaction (the
/// no-show and the fee together or neither, D-7). The account is loaded tracked and marked modified (<see cref="Open"/>), so its row version must still match at the save, and the
/// entry number comes from <see cref="NextNumberAsync"/>: exactly the account concurrency rule every other entry follows; a payment that commits first makes the save fail with a
/// row-version conflict, an entry-number collision or a deadlock, all of which the job rolls back, re-reads and retries. Two guards against a second fee: the unique
/// (AccountId, IdempotencyKey) and the filtered unique index on AppointmentId. Recorder null = the system (D-3). Not production: no plan item, its own kind.
/// </summary>
public partial class BillingService
{
    public static string NoShowFeeKey(Guid appointmentId) => $"noshowfee:{appointmentId:N}";

    /// <summary>Who recorded an entry, as the ledger and timeline show it: a system-posted no-show fee (recorder null, D-3) reads "System (automatic no-show)".</summary>
    public const string SystemRecorder = "System (automatic no-show)";

    private static string? RecorderName(IReadOnlyDictionary<Guid, string> names, BillingEntry e) =>
        e.RecordedByUserId is null && e.Kind == BillingKinds.NoShowFee ? SystemRecorder : Clinical.ClinicalNames.Name(names, e.RecordedByUserId);

    /// <summary>Stages the fee for <paramref name="appointment"/>'s own patient; nothing is saved here. Refuses an appointment whose patient is not the account's (the trigger checks it again).</summary>
    internal async Task<BillingEntry> StageNoShowFeeAsync(Appointment appointment, Guid noShowEventId, decimal amount, CancellationToken ct)
    {
        if (amount <= 0 || AppMoney.FromDecimal(amount).Amount != amount) throw new ArgumentOutOfRangeException(nameof(amount), "A no-show fee is a positive amount in dollars and cents.");
        var account = await db.BillingAccounts.FirstOrDefaultAsync(a => a.PatientId == appointment.PatientId, ct);
        var now = clock.UtcNow;
        var opened = account is null;
        account = Open(account, appointment.PatientId, null, now);
        if (account.PatientId != appointment.PatientId) throw new InvalidOperationException("A no-show fee can only be posted to the appointment's own patient.");
        var entry = new BillingEntry
        {
            Id = Guid.NewGuid(), AccountId = account.Id, PatientId = appointment.PatientId, EntryNumber = opened ? 1 : await NextNumberAsync(account.Id, ct), Kind = BillingKinds.NoShowFee,
            Amount = amount, AppointmentId = appointment.Id, CorrelationId = noShowEventId, IdempotencyKey = NoShowFeeKey(appointment.Id), RecordedAtUtc = now, RecordedByUserId = null,
        };
        db.BillingEntries.Add(entry);
        if (opened) AuditService.Record(db, NoShowFeeAuditEvents.AccountOpened, nameof(BillingAccount), account.Id, null, "Billing account opened by the automatic no-show fee.", correlationId: noShowEventId);
        AuditService.Record(db, NoShowFeeAuditEvents.Posted, nameof(BillingAccount), account.Id, null,
            $"No-show fee of {amount:F2} {AppMoney.Currency} posted for appointment {appointment.Id} (automatic no-show).", correlationId: noShowEventId);
        return entry;
    }

    /// <summary>Whether a no-show fee was ever posted for the appointment (reversed or not: a fee is never posted twice).</summary>
    internal Task<bool> NoShowFeeExistsAsync(Guid appointmentId, CancellationToken ct) =>
        db.BillingEntries.AsNoTracking().AnyAsync(e => e.Kind == BillingKinds.NoShowFee && e.AppointmentId == appointmentId, ct);
}
