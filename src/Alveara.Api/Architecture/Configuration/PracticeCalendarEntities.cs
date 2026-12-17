namespace Alveara.Api.Architecture.Configuration;

/// <summary>
/// ALV-N031 (OD-34, D-6): one weekday of the practice calendar. Exactly seven rows (DayOfWeek 0 = Sunday .. 6 = Saturday), seeded by the migration with the upgrade
/// defaults (Monday to Friday open at 08:00, Saturday and Sunday closed) and only ever updated, never inserted or deleted. Open days have an opening time; closed
/// days have none (CHECK). Used only by the confirmation reminders; provider availability is separate and unchanged.
/// </summary>
public class PracticeOpeningDay
{
    public int DayOfWeek { get; set; }
    public bool IsOpen { get; set; }
    /// <summary>Practice-local wall-clock time, whole minutes.</summary>
    public TimeOnly? OpensAt { get; set; }
}

/// <summary>ALV-N031 (D-6): a single practice-local date on which the practice is closed (for example a public holiday), with an optional staff label. Added and removed only.</summary>
public class PracticeClosureDate
{
    public DateOnly Date { get; set; }
    public string? Label { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; }
    public Guid CreatedByUserId { get; set; }
}

/// <summary>ALV-N031: the practice calendar's rules, shared by the service, the model and the tests.</summary>
public static class PracticeCalendarRules
{
    public const int LabelMaxLength = 80;
    public static readonly TimeOnly DefaultOpensAt = new(8, 0);

    /// <summary>The upgrade defaults: Monday to Friday open at 08:00, Saturday and Sunday closed.</summary>
    public static IReadOnlyList<PracticeOpeningDay> Defaults() =>
        Enumerable.Range(0, 7).Select(d => new PracticeOpeningDay
        {
            DayOfWeek = d, IsOpen = d is >= 1 and <= 5, OpensAt = d is >= 1 and <= 5 ? DefaultOpensAt : null,
        }).ToList();
}

/// <summary>ALV-N031 (OD-34, brief rev2 section 2): the confirmation-reminder day rules. N (individual) >= 1, M (summary, before the individual) >= 1, N + M <= 10.</summary>
public static class ConfirmationReminderRules
{
    public const int MinDays = 1;
    public const int MaxTotalDays = 10;
    public const string CheckName = "CK_PracticeSettings_ConfirmReminderDays";
    public const string CheckSql = "[ConfirmReminderIndividualDays] >= 1 AND [ConfirmReminderSummaryDays] >= 1 AND [ConfirmReminderIndividualDays] + [ConfirmReminderSummaryDays] <= 10";
    public const string ConfirmedCheckName = "CK_PracticeSettings_CalendarConfirmed";
    public const string ConfirmedCheckSql = "[PracticeCalendarVersion] >= 1 AND (([PracticeCalendarConfirmedAtUtc] IS NULL AND [PracticeCalendarConfirmedByUserId] IS NULL AND [PracticeCalendarConfirmedVersion] IS NULL) "
        + "OR ([PracticeCalendarConfirmedAtUtc] IS NOT NULL AND [PracticeCalendarConfirmedByUserId] IS NOT NULL AND [PracticeCalendarConfirmedVersion] BETWEEN 1 AND [PracticeCalendarVersion]))";

    /// <summary>Field errors for the two day counts, keyed by request field; empty when valid.</summary>
    public static IReadOnlyDictionary<string, string> Validate(int? individualDays, int? summaryDays)
    {
        var errors = new Dictionary<string, string>();
        if (individualDays is null || individualDays < MinDays) errors["individualDays"] = "The reminder must be at least 1 business day before the appointment.";
        if (summaryDays is null || summaryDays < MinDays) errors["summaryDays"] = "The summary must be at least 1 business day before the reminder.";
        if (errors.Count == 0 && individualDays + summaryDays > MaxTotalDays) errors["summaryDays"] = "The summary can be at most 10 business days before the appointment (reminder days plus summary days).";
        return errors;
    }
}
