using Alveara.Api.Architecture.Billing;

namespace Alveara.Api.Architecture.LateNoShow;

/// <summary>
/// ALV-N032 (OD-35; brief rev2 section 2): the late and no-show settings rules, shared by the service (400 with field errors) and the CHECK constraints on PracticeSettings.
/// Late after 1-120 minutes; automatic no-show after more than the late threshold and at most 240 minutes; automatic no-show on means its enabled instant and enabler are
/// recorded (they stay as history when it is switched off); the fee, when on, has an amount of 0.01 up to the ledger maximum, and a kept amount is always valid.
/// </summary>
public static class LateNoShowRules
{
    public const int LateMin = 1;
    public const int LateMax = 120;
    public const int NoShowMax = 240;

    public const string ThresholdsCheckName = "CK_PracticeSettings_LateNoShowThresholds";
    public const string ThresholdsCheckSql = "[LateThresholdMinutes] BETWEEN 1 AND 120 AND [NoShowThresholdMinutes] > [LateThresholdMinutes] AND [NoShowThresholdMinutes] <= 240";
    public const string AutoNoShowCheckName = "CK_PracticeSettings_AutoNoShowEnabled";
    public const string AutoNoShowCheckSql = "(([AutoNoShowEnabledAtUtc] IS NULL AND [AutoNoShowEnabledByUserId] IS NULL) OR ([AutoNoShowEnabledAtUtc] IS NOT NULL AND [AutoNoShowEnabledByUserId] IS NOT NULL)) "
        + "AND ([AutoNoShowEnabled] = 0 OR [AutoNoShowEnabledAtUtc] IS NOT NULL)";
    public const string FeeCheckName = "CK_PracticeSettings_NoShowFee";
    public static readonly string FeeCheckSql = $"([NoShowFeeAmount] IS NULL OR ([NoShowFeeAmount] > 0 AND [NoShowFeeAmount] <= {BillingLimits.AmountMax:F2})) AND ([NoShowFeeEnabled] = 0 OR [NoShowFeeAmount] IS NOT NULL)";

    /// <summary>Field errors keyed by request field; empty when valid.</summary>
    public static IReadOnlyDictionary<string, string> Validate(int? late, int? noShow, bool feeEnabled, decimal? feeAmount)
    {
        var errors = new Dictionary<string, string>();
        if (late is null or < LateMin or > LateMax) errors["lateMinutes"] = $"Late must be between {LateMin} and {LateMax} minutes after the start.";
        if (noShow is null || noShow > NoShowMax) errors["noShowMinutes"] = $"The automatic no-show must be at most {NoShowMax} minutes after the start.";
        else if (late is not null && noShow <= late) errors["noShowMinutes"] = "The automatic no-show must come later than the late flag.";
        if (feeAmount is not null && (feeAmount <= 0 || feeAmount > BillingLimits.AmountMax || decimal.Round(feeAmount.Value, 2) != feeAmount))
            errors["feeAmount"] = $"The fee must be between 0.01 and {BillingLimits.AmountMax:F2}, in whole cents.";
        else if (feeEnabled && feeAmount is null) errors["feeAmount"] = "Enter the fee amount to charge a no-show fee.";
        return errors;
    }
}
