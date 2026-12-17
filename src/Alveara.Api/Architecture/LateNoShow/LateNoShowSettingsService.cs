using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Time;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.LateNoShow;

/// <summary>ALV-N032: the late and no-show settings as the screen shows them. <c>AutoNoShowEnabledAtUtc</c> is the cutoff: only appointments starting at or after it can be no-showed automatically.</summary>
public sealed record LateNoShowSettingsView(bool Configured, int LateMinutes, int NoShowMinutes, bool AutoNoShowEnabled, DateTimeOffset? AutoNoShowEnabledAtUtc,
    bool FeeEnabled, decimal? FeeAmount, string? RowVersion);

/// <summary>
/// ALV-N032 (OD-35; brief rev2 section 2; owner decision D-1): late threshold, automatic no-show threshold and switch, fee switch and amount. Automatic no-show and the fee
/// are off on upgrade. Turning automatic no-show on (off -> on) records the instant and the administrator; that instant is the cutoff, so appointments that had already
/// started stay for staff; turning it off keeps the last instant as history, and turning it on again moves the cutoff forward. The instant comes from the practice clock,
/// never from the caller. Validated here (400 <c>late_no_show_invalid</c> with field errors) and by CHECKs. Changed only on the practice row's version, holding the row until
/// commit; the audit records old and new values in the same save (no PHI). A request equal to what is set writes nothing, whatever version it carries (idempotent retry).
/// Failure modes: no practice row (409), a missing or stale version (400 / 409, the shared concurrency answers); a database failure surfaces with its own error class.
/// </summary>
public sealed class LateNoShowSettingsService(AlveraDbContext db, IPracticeClock clock)
{
    public async Task<LateNoShowSettingsView> GetAsync(CancellationToken ct) => View(await db.PracticeSettings.AsNoTracking().SingleOrDefaultAsync(ct));

    public async Task<LateNoShowSettingsView> SaveAsync(int? lateMinutes, int? noShowMinutes, bool? autoNoShowEnabled, bool? feeEnabled, decimal? feeAmount,
        string? rowVersion, Guid actor, CancellationToken ct)
    {
        if (autoNoShowEnabled is null || feeEnabled is null)
            throw new ConfigurationException("late_no_show_switches_required", "Say whether automatic no-show and the no-show fee are on.");
        var errors = LateNoShowRules.Validate(lateMinutes, noShowMinutes, feeEnabled.Value, feeAmount);
        if (errors.Count > 0) throw new ConfigurationException("late_no_show_invalid", string.Join(" ", errors.Values), 400, errors);

        await using var tx = await PracticeCalendarService.HoldSettingsAsync(db, ct);
        var s = await db.PracticeSettings.SingleOrDefaultAsync(x => x.Id == PracticeSettings.SingletonId, ct) ?? throw PracticeCalendarService.NotConfigured();
        var before = Describe(s.LateThresholdMinutes, s.NoShowThresholdMinutes, s.AutoNoShowEnabled, s.NoShowFeeEnabled, s.NoShowFeeAmount);
        var after = Describe(lateMinutes!.Value, noShowMinutes!.Value, autoNoShowEnabled.Value, feeEnabled.Value, feeAmount ?? s.NoShowFeeAmount);
        if (before == after)
        {
            await tx.CommitAsync(ct);
            return View(s);                                                                         // the no-op, before the version (idempotent retry)
        }
        ConfigurationWrite.ApplyExpectedVersion(db, s, rowVersion);
        var now = clock.UtcNow;
        var turnedOn = autoNoShowEnabled.Value && !s.AutoNoShowEnabled;
        s.LateThresholdMinutes = lateMinutes.Value;
        s.NoShowThresholdMinutes = noShowMinutes.Value;
        s.AutoNoShowEnabled = autoNoShowEnabled.Value;
        if (turnedOn)
        {
            s.AutoNoShowEnabledAtUtc = now;                                                         // the cutoff: appointments that already started stay for staff
            s.AutoNoShowEnabledByUserId = actor;
        }
        s.NoShowFeeEnabled = feeEnabled.Value;
        s.NoShowFeeAmount = feeAmount ?? s.NoShowFeeAmount;                                         // switching the fee off keeps its amount
        s.UpdatedAtUtc = now;
        var detail = $"Late and no-show settings changed: {before} -> {after}.";
        if (turnedOn) detail += $" Automatic no-show applies to appointments starting from {now.UtcDateTime.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture)} UTC.";
        ConfigurationWrite.Audit(db, ConfigurationAuditEvents.LateNoShowSettingsChanged, nameof(PracticeSettings), s.Id, actor, detail);
        await ConfigurationWrite.SaveAsync(db, nameof(PracticeSettings), s.Id, ct);
        await tx.CommitAsync(ct);
        return View(s);
    }

    /// <summary>The audit wording: minutes, switches and the fee amount only.</summary>
    internal static string Describe(int late, int noShow, bool auto, bool fee, decimal? amount) =>
        $"late after {late} min, no-show after {noShow} min, automatic no-show {(auto ? "on" : "off")}, fee {(fee ? "on" : "off")}"
        + (amount is null ? "" : $" ({amount.Value.ToString("F2", CultureInfo.InvariantCulture)})");

    private static LateNoShowSettingsView View(PracticeSettings? s) => new(
        s is not null, s?.LateThresholdMinutes ?? 10, s?.NoShowThresholdMinutes ?? 30, s?.AutoNoShowEnabled ?? false, s?.AutoNoShowEnabledAtUtc,
        s?.NoShowFeeEnabled ?? false, s?.NoShowFeeAmount, s is null ? null : Convert.ToBase64String(s.RowVersion));
}
