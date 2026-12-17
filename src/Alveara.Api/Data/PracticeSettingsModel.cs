using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.LateNoShow;

namespace Alveara.Api.Data;

/// <summary>
/// The practice settings row and (ALV-N031, OD-34, D-6) the practice calendar. Moved out of AlveraDbContext by ALV-N031, unchanged, so that file shrinks instead of growing.
/// The database refuses by itself what the rules refuse: reminder day counts (N >= 1, M >= 1, N + M &lt;= 10), a confirmation that is all-or-nothing and names a version that
/// exists, an open weekday with an opening time and a closed one without, weekdays 0..6 only (so at most seven rows), and (trigger 51322) a weekday row is never deleted.
/// </summary>
internal static class PracticeSettingsModel
{
    public const string OpeningDaysNoDeleteTrigger = "TR_PracticeOpeningDays_NoDelete";
    public const string OpeningDaysNoDeleteSql = @"CREATE TRIGGER [TR_PracticeOpeningDays_NoDelete] ON [PracticeOpeningDays] INSTEAD OF DELETE AS
BEGIN
    THROW 51322, 'A practice weekday is never deleted; mark it closed instead.', 1;
END";

    public static void Configure(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<PracticeSettings>(e =>
        {
            e.Property(s => s.Name).HasMaxLength(120);
            e.Property(s => s.Phone).HasMaxLength(40);
            e.Property(s => s.AddressLine).HasMaxLength(200);
            e.Property(s => s.DefaultCountry).HasMaxLength(2).IsFixedLength().IsUnicode(false);   // ALV-N025
            e.Property(s => s.RowVersion).IsRowVersion();
            // ALV-N021 A2 (M1): both visit settings default to required, for the existing row too
            e.Property(s => s.ConfirmationRequired).HasDefaultValue(true);
            e.Property(s => s.MarkReadyRequired).HasDefaultValue(true);
            // ALV-N027 slice 8 (PD-37): the screen date format, MDY for the existing row too, held to the three codes by a CHECK on any collation
            e.Property(s => s.DateFormat).HasMaxLength(8).HasDefaultValue(PracticeDateFormats.Mdy);
            // ALV-N031: the reminder settings and the calendar version take their defaults for the existing row too; the calendar starts unconfirmed (all three null)
            e.Property(s => s.ConfirmRemindersEnabled).HasDefaultValue(true);
            e.Property(s => s.ConfirmReminderIndividualEnabled).HasDefaultValue(true);
            e.Property(s => s.ConfirmReminderIndividualDays).HasDefaultValue(1);
            e.Property(s => s.ConfirmReminderSummaryEnabled).HasDefaultValue(true);
            e.Property(s => s.ConfirmReminderSummaryDays).HasDefaultValue(1);
            e.Property(s => s.PracticeCalendarVersion).HasDefaultValue(1);
            e.HasOne<UserAccount>().WithMany().HasForeignKey(s => s.PracticeCalendarConfirmedByUserId).OnDelete(DeleteBehavior.Restrict);
            // ALV-N032: late 10, no-show 30 for the existing row too; automatic no-show and the fee OFF on upgrade (owner decision D-1)
            e.Property(s => s.LateThresholdMinutes).HasDefaultValue(10);
            e.Property(s => s.NoShowThresholdMinutes).HasDefaultValue(30);
            e.Property(s => s.AutoNoShowEnabled).HasDefaultValue(false);
            e.Property(s => s.NoShowFeeEnabled).HasDefaultValue(false);
            e.Property(s => s.NoShowFeeAmount).HasPrecision(18, 2);
            e.HasOne<UserAccount>().WithMany().HasForeignKey(s => s.AutoNoShowEnabledByUserId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t =>
            {
                t.HasCheckConstraint(PracticeDateFormats.CheckName, PracticeDateFormats.CheckSql);
                t.HasCheckConstraint(ConfirmationReminderRules.CheckName, ConfirmationReminderRules.CheckSql);
                t.HasCheckConstraint(ConfirmationReminderRules.ConfirmedCheckName, ConfirmationReminderRules.ConfirmedCheckSql);
                t.HasCheckConstraint(LateNoShowRules.ThresholdsCheckName, LateNoShowRules.ThresholdsCheckSql);
                t.HasCheckConstraint(LateNoShowRules.AutoNoShowCheckName, LateNoShowRules.AutoNoShowCheckSql);
                t.HasCheckConstraint(LateNoShowRules.FeeCheckName, LateNoShowRules.FeeCheckSql);
            });
        });

        modelBuilder.Entity<PracticeOpeningDay>(e =>
        {
            e.ToTable("PracticeOpeningDays", t =>
            {
                t.HasTrigger(OpeningDaysNoDeleteTrigger);
                t.HasCheckConstraint("CK_PracticeOpeningDays_DayOfWeek", "[DayOfWeek] BETWEEN 0 AND 6");
                t.HasCheckConstraint("CK_PracticeOpeningDays_OpensAt",
                    "([IsOpen] = 1 AND [OpensAt] IS NOT NULL AND DATEPART(SECOND, [OpensAt]) = 0) OR ([IsOpen] = 0 AND [OpensAt] IS NULL)");
            });
            e.HasKey(d => d.DayOfWeek);
            e.Property(d => d.DayOfWeek).ValueGeneratedNever();
            e.Property(d => d.OpensAt).HasColumnType("time(0)");
            e.HasData(PracticeCalendarRules.Defaults());
        });

        modelBuilder.Entity<PracticeClosureDate>(e =>
        {
            e.ToTable("PracticeClosureDates", t =>
                t.HasCheckConstraint("CK_PracticeClosureDates_Label", $"[Label] IS NULL OR ({NotificationModel.NotBlank("Label")} AND LEN([Label]) <= {PracticeCalendarRules.LabelMaxLength})"));
            e.HasKey(c => c.Date);
            e.Property(c => c.Label).HasMaxLength(PracticeCalendarRules.LabelMaxLength);
            e.HasOne<UserAccount>().WithMany().HasForeignKey(c => c.CreatedByUserId).OnDelete(DeleteBehavior.Restrict);
        });
    }
}
