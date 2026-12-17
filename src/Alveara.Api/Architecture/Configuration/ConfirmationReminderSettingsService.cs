using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.Configuration;

/// <summary>ALV-N031: the reminder settings with the safeguard's state. <c>Paused</c> is true while the practice calendar is unconfirmed, whatever the switches say.</summary>
public sealed record ConfirmationReminderSettingsView(bool Configured, bool Enabled, bool IndividualEnabled, int IndividualDays, bool SummaryEnabled, int SummaryDays,
    bool CalendarConfirmed, bool Paused, string? RowVersion);

/// <summary>
/// ALV-N031 (OD-34; brief rev2 section 2): the confirmation reminder settings - master switch, individual reminder (N business days before), summary (M business days
/// before the individual reminder). N >= 1, M >= 1, N + M &lt;= 10, checked here (400 <c>confirm_reminder_days_invalid</c> with field errors) and by a CHECK. Switching a
/// kind off keeps its days. Changed only on the practice row's version, holding the row until commit; the audit records old and new values in the same save. Asking
/// for what is already set writes nothing, whatever version it carries (an idempotent retry). Failure modes: no practice row (409), a missing or stale version
/// (400 / 409, the shared concurrency answers); a database failure surfaces with its own error class.
/// </summary>
public sealed class ConfirmationReminderSettingsService(AlveraDbContext db, IPracticeClock clock)
{
    public async Task<ConfirmationReminderSettingsView> GetAsync(CancellationToken ct) =>
        View(await db.PracticeSettings.AsNoTracking().SingleOrDefaultAsync(ct));

    public async Task<ConfirmationReminderSettingsView> SaveAsync(bool? enabled, bool? individualEnabled, int? individualDays, bool? summaryEnabled, int? summaryDays,
        string? rowVersion, Guid actor, CancellationToken ct)
    {
        if (enabled is null || individualEnabled is null || summaryEnabled is null)
            throw new ConfigurationException("confirm_reminder_switches_required", "Say whether reminders, the individual reminder and the summary are on.");
        var errors = ConfirmationReminderRules.Validate(individualDays, summaryDays);
        if (errors.Count > 0) throw new ConfigurationException("confirm_reminder_days_invalid", string.Join(" ", errors.Values), 400, errors);

        await using var tx = await PracticeCalendarService.HoldSettingsAsync(db, ct);
        var s = await db.PracticeSettings.SingleOrDefaultAsync(x => x.Id == PracticeSettings.SingletonId, ct) ?? throw PracticeCalendarService.NotConfigured();
        var before = Describe(s.ConfirmRemindersEnabled, s.ConfirmReminderIndividualEnabled, s.ConfirmReminderIndividualDays, s.ConfirmReminderSummaryEnabled, s.ConfirmReminderSummaryDays);
        var after = Describe(enabled.Value, individualEnabled.Value, individualDays!.Value, summaryEnabled.Value, summaryDays!.Value);
        if (before == after)
        {
            await tx.CommitAsync(ct);
            return View(s);                                                                         // the no-op, before the version (idempotent retry)
        }
        ConfigurationWrite.ApplyExpectedVersion(db, s, rowVersion);
        s.ConfirmRemindersEnabled = enabled.Value;
        s.ConfirmReminderIndividualEnabled = individualEnabled.Value;
        s.ConfirmReminderIndividualDays = individualDays.Value;
        s.ConfirmReminderSummaryEnabled = summaryEnabled.Value;
        s.ConfirmReminderSummaryDays = summaryDays.Value;
        s.UpdatedAtUtc = clock.UtcNow;
        ConfigurationWrite.Audit(db, ConfigurationAuditEvents.ConfirmationReminderSettingsChanged, nameof(PracticeSettings), s.Id, actor,
            $"Confirmation reminder settings changed: {before} -> {after}.");
        await ConfigurationWrite.SaveAsync(db, nameof(PracticeSettings), s.Id, ct);
        await tx.CommitAsync(ct);
        return View(s);
    }

    /// <summary>The audit wording: switches and day counts only.</summary>
    internal static string Describe(bool enabled, bool individual, int n, bool summary, int m) =>
        $"reminders {(enabled ? "on" : "off")}, individual {(individual ? "on" : "off")} {n} business day(s) before, summary {(summary ? "on" : "off")} {m} business day(s) before the reminder";

    private static ConfirmationReminderSettingsView View(PracticeSettings? s) => new(
        s is not null, s?.ConfirmRemindersEnabled ?? true, s?.ConfirmReminderIndividualEnabled ?? true, s?.ConfirmReminderIndividualDays ?? 1,
        s?.ConfirmReminderSummaryEnabled ?? true, s?.ConfirmReminderSummaryDays ?? 1,
        s?.PracticeCalendarConfirmedAtUtc is not null, s?.PracticeCalendarConfirmedAtUtc is null, s is null ? null : Convert.ToBase64String(s.RowVersion));
}
