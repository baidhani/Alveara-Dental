using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Notifications;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N031 S1 (brief rev2 section 8; T-18): what the database refuses by itself. The two new kinds are accepted only in their PHI-free shapes; an individual reminder
/// must name its appointment and nothing else may; a summary must name an ordered date range and nothing else may; the guard keeps the new columns fixed once written;
/// the reminder day CHECK and the all-or-nothing confirmation CHECK hold; a weekday row cannot be deleted and an open day needs an opening time. Migration
/// <c>AddConfirmationReminders</c> runs Up -> Down -> Up on this test's clone, backfilling the existing practice row (defaults, unconfirmed) and seeding the weekdays,
/// and its Down refuses while a confirmation reminder exists.
/// </summary>
public class ConfirmationReminderSchemaTests : SafetyTestBase
{
    private const string ThisMigration = "_AddConfirmationReminders";
    private Guid _appointment;

    private async Task SqlAsync(string sql, params object[] args) { await using var db = Fixture.CreateContext(); await db.Database.ExecuteSqlRawAsync(sql, args); }

    private async Task<List<T>> QueryAsync<T>(string sql, params object[] args)
    {
        await using var db = Fixture.CreateContext();
        return await db.Database.SqlQueryRaw<T>(sql, args).ToListAsync();
    }

    private async Task<Guid> AppointmentAsync()
    {
        if (_appointment == Guid.Empty)
            _appointment = (await S.ScheduleAsync(S.Request(Ann, new DateTime(2030, 2, 4, 9, 0, 0)))).Appointment.Id;
        return _appointment;
    }

    private Task InsertAsync(string kind, Guid? appointment, string? from, string? to, string key = "k:1", string priority = NotificationPriorities.Normal) => SqlAsync(
        "INSERT INTO [Notifications] ([Id], [RecipientUserId], [Kind], [Priority], [SourceKey], [RelatedAppointmentId], [RelatedRangeFromDate], [RelatedRangeToDate], [CreatedAtUtc]) " +
        $"VALUES (NEWID(), {{0}}, {{1}}, {{2}}, {{3}}, {(appointment is null ? "NULL" : "{4}")}, {(from is null ? "NULL" : "{5}")}, {(to is null ? "NULL" : "{6}")}, SYSDATETIMEOFFSET())",
        S.DeskUser, kind, priority, key, appointment ?? Guid.Empty, from ?? "", to ?? "");

    private static async Task<int> SqlErrorAsync(Func<Task> action) => (await Assert.ThrowsAsync<SqlException>(action)).Number;

    [Fact]
    public async Task The_two_kinds_are_accepted_only_in_their_shapes_and_the_new_columns_never_change_once_written()
    {
        var appointment = await AppointmentAsync();
        await InsertAsync(NotificationKinds.AppointmentConfirmReminder, appointment, null, null, "confirm.reminder:a:20300201:r", NotificationPriorities.Important);
        await InsertAsync(NotificationKinds.AppointmentConfirmSummary, null, "2030-02-02", "2030-02-04", "confirm.summary:20300201:r");

        Assert.Equal(547, await SqlErrorAsync(() => InsertAsync(NotificationKinds.AppointmentConfirmReminder, null, null, null, "k:2")));                     // a reminder without its appointment
        Assert.Equal(547, await SqlErrorAsync(() => InsertAsync(NotificationKinds.AppointmentConfirmReminder, appointment, "2030-02-02", "2030-02-02", "k:3")));   // a reminder with a range
        Assert.Equal(547, await SqlErrorAsync(() => InsertAsync(NotificationKinds.AppointmentConfirmSummary, null, null, null, "k:4")));                       // a summary without its range
        Assert.Equal(547, await SqlErrorAsync(() => InsertAsync(NotificationKinds.AppointmentConfirmSummary, null, "2030-02-04", "2030-02-02", "k:5")));       // From after To
        Assert.Equal(547, await SqlErrorAsync(() => InsertAsync(NotificationKinds.AppointmentConfirmSummary, appointment, "2030-02-02", "2030-02-02", "k:6"))); // a summary with an appointment
        Assert.Equal(547, await SqlErrorAsync(() => InsertAsync(NotificationKinds.BackupAlert, appointment, null, null, "k:7")));                             // another kind with an appointment
        Assert.Equal(547, await SqlErrorAsync(() => InsertAsync(NotificationKinds.BackupAlert, null, "2030-02-02", "2030-02-02", "k:8")));                   // another kind with a range
        Assert.Equal(547, await SqlErrorAsync(() => SqlAsync(                                                                                                   // a reminder naming a patient
            "INSERT INTO [Notifications] ([Id], [RecipientUserId], [Kind], [Priority], [SourceKey], [RelatedAppointmentId], [RelatedPatientId], [CreatedAtUtc]) VALUES (NEWID(), {0}, {1}, 'Important', 'k:9', {2}, {3}, SYSDATETIMEOFFSET())",
            S.DeskUser, NotificationKinds.AppointmentConfirmReminder, appointment, Ann)));
        Assert.Contains(await SqlErrorAsync(() => InsertAsync(NotificationKinds.AppointmentConfirmSummary, null, "2030-02-02", "2030-02-04", "confirm.summary:20300201:r")), new[] { 2601, 2627 });   // once per key and person

        var another = (await S.ScheduleAsync(S.Request(Ann, new DateTime(2030, 2, 5, 9, 0, 0)))).Appointment.Id;                          // a valid value, so only the guard can refuse it
        Assert.Equal(51199, await SqlErrorAsync(() => SqlAsync("UPDATE [Notifications] SET [RelatedAppointmentId] = {0} WHERE [RelatedAppointmentId] IS NOT NULL", another)));
        Assert.Equal(51199, await SqlErrorAsync(() => SqlAsync("UPDATE [Notifications] SET [RelatedRangeToDate] = '2030-02-05' WHERE [RelatedRangeToDate] IS NOT NULL")));
        Assert.Equal(51199, await SqlErrorAsync(() => SqlAsync("UPDATE [Notifications] SET [Priority] = 'Normal' WHERE [RelatedAppointmentId] IS NOT NULL")));
        await SqlAsync("UPDATE [Notifications] SET [ReadAtUtc] = SYSDATETIMEOFFSET() WHERE [RelatedAppointmentId] IS NOT NULL");                                 // reading is still allowed
    }

    [Fact]
    public async Task The_settings_and_calendar_checks_hold_and_a_weekday_cannot_be_deleted()
    {
        await SqlAsync("IF NOT EXISTS (SELECT 1 FROM [PracticeSettings]) INSERT INTO [PracticeSettings] ([Id], [Name], [UpdatedAtUtc]) VALUES ({0}, N'Alveara Dental', SYSDATETIMEOFFSET())",
            PracticeSettings.SingletonId);
        Assert.Equal(547, await SqlErrorAsync(() => SqlAsync("UPDATE [PracticeSettings] SET [ConfirmReminderIndividualDays] = 0")));
        Assert.Equal(547, await SqlErrorAsync(() => SqlAsync("UPDATE [PracticeSettings] SET [ConfirmReminderSummaryDays] = 0")));
        Assert.Equal(547, await SqlErrorAsync(() => SqlAsync("UPDATE [PracticeSettings] SET [ConfirmReminderIndividualDays] = 5, [ConfirmReminderSummaryDays] = 6")));
        await SqlAsync("UPDATE [PracticeSettings] SET [ConfirmReminderIndividualDays] = 5, [ConfirmReminderSummaryDays] = 5");
        Assert.Equal(547, await SqlErrorAsync(() => SqlAsync("UPDATE [PracticeSettings] SET [PracticeCalendarConfirmedAtUtc] = SYSDATETIMEOFFSET()")));    // not all three
        Assert.Equal(547, await SqlErrorAsync(() => SqlAsync(
            "UPDATE [PracticeSettings] SET [PracticeCalendarConfirmedAtUtc] = SYSDATETIMEOFFSET(), [PracticeCalendarConfirmedByUserId] = {0}, [PracticeCalendarConfirmedVersion] = 2", S.DeskUser)));   // a version that does not exist yet
        Assert.Equal(547, await SqlErrorAsync(() => SqlAsync("UPDATE [PracticeSettings] SET [PracticeCalendarVersion] = 0")));

        Assert.Equal(51322, await SqlErrorAsync(() => SqlAsync("DELETE FROM [PracticeOpeningDays] WHERE [DayOfWeek] = 0")));
        Assert.Equal(547, await SqlErrorAsync(() => SqlAsync("UPDATE [PracticeOpeningDays] SET [OpensAt] = NULL WHERE [DayOfWeek] = 1")));
        Assert.Equal(547, await SqlErrorAsync(() => SqlAsync("UPDATE [PracticeOpeningDays] SET [OpensAt] = '08:00' WHERE [DayOfWeek] = 0")));
        Assert.Equal(547, await SqlErrorAsync(() => SqlAsync("INSERT INTO [PracticeOpeningDays] ([DayOfWeek], [IsOpen], [OpensAt]) VALUES (7, 0, NULL)")));
        Assert.Equal(547, await SqlErrorAsync(() => SqlAsync("INSERT INTO [PracticeClosureDates] ([Date], [Label], [CreatedAtUtc], [CreatedByUserId]) VALUES ('2031-01-01', N'  ', SYSDATETIMEOFFSET(), {0})", S.DeskUser)));
        Assert.Equal(7, (await QueryAsync<int>("SELECT COUNT(*) AS [Value] FROM [PracticeOpeningDays]")).Single());
    }

    private async Task MigrateDownAsync()
    {
        await using var db = Fixture.CreateContext();
        var all = db.Database.GetMigrations().ToList();
        var target = all[all.FindIndex(m => m.EndsWith(ThisMigration, StringComparison.Ordinal)) - 1];
        await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target);
    }

    private async Task MigrateUpAsync() { await using var db = Fixture.CreateContext(); await db.Database.MigrateAsync(); }

    private const string HasTable = "SELECT COUNT(*) AS [Value] FROM sys.tables WHERE [name] IN (N'PracticeOpeningDays', N'PracticeClosureDates')";

    [Fact]
    public async Task Up_Down_Up_backfills_the_existing_practice_row_unconfirmed_seeds_the_weekdays_and_Down_refuses_while_a_reminder_exists()
    {
        await MigrateDownAsync();
        Assert.Equal(0, (await QueryAsync<int>(HasTable)).Single());
        await SqlAsync("IF NOT EXISTS (SELECT 1 FROM [PracticeSettings]) INSERT INTO [PracticeSettings] ([Id], [Name], [UpdatedAtUtc]) VALUES ({0}, N'Alveara Dental', SYSDATETIMEOFFSET())",
            PracticeSettings.SingletonId);

        await MigrateUpAsync();
        Assert.Equal(2, (await QueryAsync<int>(HasTable)).Single());
        Assert.Equal(["1|1|1|1|1|1|unconfirmed"], await QueryAsync<string>(
            "SELECT CONCAT([ConfirmRemindersEnabled], '|', [ConfirmReminderIndividualEnabled], '|', [ConfirmReminderIndividualDays], '|', [ConfirmReminderSummaryEnabled], '|', " +
            "[ConfirmReminderSummaryDays], '|', [PracticeCalendarVersion], '|', IIF([PracticeCalendarConfirmedAtUtc] IS NULL AND [PracticeCalendarConfirmedVersion] IS NULL, 'unconfirmed', 'confirmed')) AS [Value] FROM [PracticeSettings]"));
        Assert.Equal(["0:closed", "1:08:00", "2:08:00", "3:08:00", "4:08:00", "5:08:00", "6:closed"], await QueryAsync<string>(
            "SELECT CONCAT([DayOfWeek], ':', IIF([IsOpen] = 1, CONVERT(char(5), [OpensAt], 108), 'closed')) AS [Value] FROM [PracticeOpeningDays] ORDER BY [DayOfWeek]"));

        await InsertAsync(NotificationKinds.AppointmentConfirmReminder, await AppointmentAsync(), null, null, "confirm.reminder:x", NotificationPriorities.Important);
        Assert.Equal(51323, (await Assert.ThrowsAsync<SqlException>(MigrateDownAsync)).Number);
        Assert.Equal(2, (await QueryAsync<int>(HasTable)).Single());
    }
}
