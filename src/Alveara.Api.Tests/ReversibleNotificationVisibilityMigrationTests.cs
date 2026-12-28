using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Data;
using Alveara.Api.Migrations;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 5 Part B, migration <c>ReversibleNotificationVisibility</c> (Addendum 03 revision 2, review R02). Up: a hidden notice can be shown again
/// and hidden again; a hidden time is never re-dated, a read time never changes, nothing else changes, nothing is deleted, an unread notice is never hidden
/// (547, the check constraint). Down: re-creates the ORIGINAL trigger text exactly and unconditionally (read back from sys.sql_modules and compared with the
/// text of 20261023035521), reads no row and no audit history, and leaves every notification and audit row as it was; the original rule then applies
/// again (showing again is refused 51199, deleting still 51200). Up again restores the new rule. The trigger texts are compared character for character; the
/// normalisations are the line break EF Core appends to the end of every SQL batch it sends (the original migration's trigger carries it too), so only
/// trailing line breaks after END are trimmed, and the line-break form: RC-PRE-N013 found the stored text carries CRLF where the source constants carry LF
/// in a byte-exact checkout, so CRLF is read as LF on both sides of every stored-text comparison (<see cref="Lf"/>). Every other character stays exact.
/// </summary>
public class ReversibleNotificationVisibilityMigrationTests : SafetyTestBase
{
    private const string ThisMigration = "_ReversibleNotificationVisibility";
    private static readonly string Hash = new('a', 64);

    /// <summary>RC-PRE-N013: CRLF read as LF, nothing else changed - the line-break form of a trigger text is incidental, every other character is compared exactly.</summary>
    private static string Lf(string text) => text.Replace("\r\n", "\n", StringComparison.Ordinal);

    private static string SourceDirectory([CallerFilePath] string path = "") => Path.GetDirectoryName(path)!;

    private static async Task<Microsoft.Data.SqlClient.SqlException> Refusal(Func<Task> action)
    {
        var e = await Assert.ThrowsAnyAsync<Exception>(action);
        return Assert.IsType<Microsoft.Data.SqlClient.SqlException>(e is DbUpdateException { InnerException: not null } d ? d.InnerException : e);
    }

    private async Task<int> SqlErrorAsync(FormattableString sql)
    {
        await using var db = Fixture.CreateContext();
        return (await Refusal(() => db.Database.ExecuteSqlAsync(sql))).Number;
    }

    private async Task SqlAsync(FormattableString sql)
    {
        await using var db = Fixture.CreateContext();
        await db.Database.ExecuteSqlAsync(sql);
    }

    private async Task<string> GuardDefinitionAsync()
    {
        await using var db = Fixture.CreateContext();
        var stored = await db.Database.SqlQuery<string>($"SELECT m.[definition] AS [Value] FROM sys.sql_modules m JOIN sys.triggers t ON t.[object_id] = m.[object_id] WHERE t.[name] = N'TR_Notifications_Guard'").SingleAsync();
        return stored.TrimEnd('\r', '\n');                                                               // only EF Core's batch-ending line break
    }

    private async Task MigrateToAsync(string target)
    {
        await using var db = Fixture.CreateContext();
        await db.GetInfrastructure().GetRequiredService<IMigrator>().MigrateAsync(target);
    }

    private async Task<string> MigrationBeforeThisAsync()
    {
        await using var db = Fixture.CreateContext();
        var all = db.Database.GetMigrations().ToList();
        return all[all.FindIndex(m => m.EndsWith(ThisMigration, StringComparison.Ordinal)) - 1];
    }

    /// <summary>A message to <see cref="SafetyTestBase.Other"/> and its notice, inserted straight into the tables.</summary>
    private async Task<Guid> NoticeAsync()
    {
        var id = Guid.NewGuid();
        await using var db = Fixture.CreateContext();
        db.Messages.Add(new Message { Id = id, SenderUserId = S.Actor, Subject = "Room 3", Body = "Please set up room 3.", Priority = NotificationPriorities.Normal, ThreadId = id, CreatedAtUtc = DateTimeOffset.UtcNow, IdempotencyKey = $"k-{Guid.NewGuid():N}", RequestHash = Hash });
        db.MessageRecipients.Add(new MessageRecipient { MessageId = id, RecipientUserId = Other });
        var n = new Notification { Id = Guid.NewGuid(), RecipientUserId = Other, Kind = NotificationKinds.MessageReceived, Priority = NotificationPriorities.Normal, MessageId = id, CreatedAtUtc = DateTimeOffset.UtcNow };
        db.Notifications.Add(n);
        await db.SaveChangesAsync();
        return n.Id;
    }

    /// <summary>ALV-N031: read by plain SQL, so it works on the rolled-back schema too (the entity now carries columns that schema does not have).</summary>
    private async Task<(DateTimeOffset? Read, DateTimeOffset? Hidden)> TimesAsync(Guid id)
    {
        await using var db = Fixture.CreateContext();
        var read = await db.Database.SqlQueryRaw<DateTimeOffset?>("SELECT [ReadAtUtc] AS [Value] FROM [Notifications] WHERE [Id] = {0}", id).SingleAsync();
        var hidden = await db.Database.SqlQueryRaw<DateTimeOffset?>("SELECT [DeletedAtUtc] AS [Value] FROM [Notifications] WHERE [Id] = {0}", id).SingleAsync();
        return (read, hidden);
    }

    /// <summary>ALV-N031: the second rule (hide, show again, never re-date) of a guard text - everything from its second IF EXISTS.</summary>
    private static string SecondRule(string guard) => guard[guard.IndexOf("    IF EXISTS", guard.IndexOf("THROW 51199", StringComparison.Ordinal), StringComparison.Ordinal)..];

    private async Task<string> ThisMigrationIdAsync()
    {
        await using var db = Fixture.CreateContext();
        return db.Database.GetMigrations().Single(m => m.EndsWith(ThisMigration, StringComparison.Ordinal));
    }

    /// <summary>Every notification and audit row, as text (each column), so "unchanged" is exact rather than a checksum.</summary>
    private async Task<(string Notifications, string Audit)> AllRowsAsync()
    {
        await using var db = Fixture.CreateContext();
        var notifications = await db.Notifications.AsNoTracking().OrderBy(n => n.Id)
            .Select(n => n.Id + "|" + n.RecipientUserId + "|" + n.Kind + "|" + n.Priority + "|" + n.CreatedAtUtc + "|" + n.ReadAtUtc + "|" + n.DeletedAtUtc + "|" + n.MessageId + "|" + n.SourceKey).ToListAsync();
        var audit = await db.AuditLogEntries.AsNoTracking().OrderBy(a => a.Id)
            .Select(a => a.Id + "|" + a.EventType + "|" + a.EntityType + "|" + a.TargetUserAccountId + "|" + a.PerformedByUserAccountId + "|" + a.TimestampUtc + "|" + a.Details).ToListAsync();
        return (string.Join("\n", notifications), string.Join("\n", audit));
    }

    [Fact]
    public void The_restored_text_is_character_for_character_the_trigger_of_the_original_migration()
    {
        var original = File.ReadAllText(Path.Combine(SourceDirectory(), "..", "Alveara.Api", "Migrations", "20261023035521_AddNotificationCenter.cs"));
        var literal = Regex.Match(original, "@\"(CREATE TRIGGER \\[TR_Notifications_Guard\\].*?END)\"", RegexOptions.Singleline);
        Assert.True(literal.Success, "the original migration's guard text was not found");
        Assert.Equal(literal.Groups[1].Value, ReversibleNotificationVisibility.OriginalGuard);
    }

    [Fact]
    public async Task After_Up_a_hidden_notice_is_shown_again_and_hidden_again_and_nothing_else_is_allowed()
    {
        // ALV-N031 (AddConfirmationReminders) re-creates the guard with its three columns in the first rule, and ALV-N032 (AddLateArrivalAndNoShow) adds a fourth;
        // this migration's second rule is kept character for character
        // ALV-N028 preflight G8: U-125's RepairMergeGuardDrift then puts the merge stand-aside line back straight after the trigger's AS (owner decision
        // 2026-12-13); the guard is exactly ALV-N032's text plus that one line, once, at that place, and nothing else.
        var standAside = "\n" + RepairMergeGuardDrift.StandAside.Replace("''", "'");
        var guard = Lf(await GuardDefinitionAsync());                                                    // normalised before any position is taken
        var at = guard.IndexOf(" AS", guard.IndexOf(" ON ", StringComparison.Ordinal), StringComparison.Ordinal) + 3;
        Assert.Equal(standAside, guard.Substring(at, standAside.Length));
        Assert.Equal(Lf(AddLateArrivalAndNoShow.GuardWithLateStart), guard.Remove(at, standAside.Length));
        Assert.Equal(SecondRule(Lf(ReversibleNotificationVisibility.ReversibleGuard)), SecondRule(Lf(await GuardDefinitionAsync())));
        var id = await NoticeAsync();
        var read = DateTimeOffset.UtcNow.AddSeconds(1);
        var hidden = read.AddSeconds(1);

        Assert.Equal(547, await SqlErrorAsync($"UPDATE [Notifications] SET [DeletedAtUtc] = {hidden} WHERE [Id] = {id}"));          // an unread notice is never hidden (the check constraint)
        await SqlAsync($"UPDATE [Notifications] SET [ReadAtUtc] = {read} WHERE [Id] = {id}");
        await SqlAsync($"UPDATE [Notifications] SET [DeletedAtUtc] = {hidden} WHERE [Id] = {id}");                                  // hide
        Assert.Equal(51199, await SqlErrorAsync($"UPDATE [Notifications] SET [DeletedAtUtc] = {hidden.AddMinutes(1)} WHERE [Id] = {id}"));   // never re-dated
        await SqlAsync($"UPDATE [Notifications] SET [DeletedAtUtc] = NULL WHERE [Id] = {id}");                                      // shown again
        Assert.Equal((read, (DateTimeOffset?)null), await TimesAsync(id));                                                          // still read
        await SqlAsync($"UPDATE [Notifications] SET [DeletedAtUtc] = {hidden.AddMinutes(2)} WHERE [Id] = {id}");                    // hidden again
        Assert.Equal((read, hidden.AddMinutes(2)), await TimesAsync(id));

        Assert.True(await SqlErrorAsync($"UPDATE [Notifications] SET [ReadAtUtc] = NULL WHERE [Id] = {id}") is 51199 or 547);       // a read time is never cleared
        Assert.True(await SqlErrorAsync($"UPDATE [Notifications] SET [ReadAtUtc] = {read.AddSeconds(30)} WHERE [Id] = {id}") is 51199 or 547);   // nor changed
        Assert.True(await SqlErrorAsync($"UPDATE [Notifications] SET [Priority] = 'Urgent' WHERE [Id] = {id}") is 51199 or 547);      // nothing else changes
        Assert.Equal(51199, await SqlErrorAsync($"UPDATE [Notifications] SET [CreatedAtUtc] = DATEADD(second, -1, [CreatedAtUtc]) WHERE [Id] = {id}"));
        Assert.Equal(51200, await SqlErrorAsync($"DELETE FROM [Notifications] WHERE [Id] = {id}"));                                // never deleted
        Assert.Equal((read, hidden.AddMinutes(2)), await TimesAsync(id));
    }

    [Fact]
    public async Task Down_restores_the_original_trigger_unconditionally_and_leaves_every_row_and_then_Up_restores_the_new_rule()
    {
        // a notice hidden, shown again and now shown; one still hidden; one unread; with their audit-free history (written straight to the table)
        var shown = await NoticeAsync();
        var stillHidden = await NoticeAsync();
        var unread = await NoticeAsync();
        var read = DateTimeOffset.UtcNow.AddSeconds(1);
        foreach (var id in new[] { shown, stillHidden })
        {
            await SqlAsync($"UPDATE [Notifications] SET [ReadAtUtc] = {read} WHERE [Id] = {id}");
            await SqlAsync($"UPDATE [Notifications] SET [DeletedAtUtc] = {read.AddSeconds(1)} WHERE [Id] = {id}");
        }
        await SqlAsync($"UPDATE [Notifications] SET [DeletedAtUtc] = NULL WHERE [Id] = {shown}");
        // an audit row that says a notice was shown again: Down must not look at it
        await using (var db = Fixture.CreateContext())
        {
            Alveara.Api.Architecture.Auditing.AuditService.Record(db, Alveara.Api.Architecture.Identity.AuditEventTypes.NotificationUnhidden, nameof(Notification), shown, S.Actor, "A notification was shown again in the person's own list.");
            await db.SaveChangesAsync();
        }
        var before = await AllRowsAsync();

        await MigrateToAsync(await MigrationBeforeThisAsync());

        Assert.Equal(Lf(ReversibleNotificationVisibility.OriginalGuard), Lf(await GuardDefinitionAsync()));  // the original text, exactly (line-break form aside)
        Assert.Equal(before, await AllRowsAsync());                                                          // no notification or audit row changed
        Assert.Equal((read, (DateTimeOffset?)null), await TimesAsync(shown));
        Assert.Equal((read, read.AddSeconds(1)), await TimesAsync(stillHidden));
        Assert.Equal(((DateTimeOffset?)null, (DateTimeOffset?)null), await TimesAsync(unread));

        Assert.Equal(51199, await SqlErrorAsync($"UPDATE [Notifications] SET [DeletedAtUtc] = NULL WHERE [Id] = {stillHidden}"));   // the original rule: never shown again
        Assert.Equal(51199, await SqlErrorAsync($"UPDATE [Notifications] SET [DeletedAtUtc] = {read.AddMinutes(5)} WHERE [Id] = {stillHidden}"));
        Assert.Equal(51200, await SqlErrorAsync($"DELETE FROM [Notifications] WHERE [Id] = {shown}"));                            // still never deleted
        await SqlAsync($"UPDATE [Notifications] SET [DeletedAtUtc] = {read.AddSeconds(2)} WHERE [Id] = {shown}");                  // a shown row may still be hidden once

        await MigrateToAsync(await ThisMigrationIdAsync());                                                 // ALV-N031: up to this migration, whose guard is under test
        Assert.Equal(Lf(ReversibleNotificationVisibility.ReversibleGuard), Lf(await GuardDefinitionAsync()));
        await SqlAsync($"UPDATE [Notifications] SET [DeletedAtUtc] = NULL WHERE [Id] = {stillHidden}");                            // shown again under the new rule
        Assert.Equal((read, (DateTimeOffset?)null), await TimesAsync(stillHidden));
    }
}
