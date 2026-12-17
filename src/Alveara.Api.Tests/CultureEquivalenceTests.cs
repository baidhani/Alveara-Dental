using System.Globalization;
using Alveara.Api.Architecture.ConfirmationReminders;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Architecture.LateNoShow;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N028 U-145: the values the server keeps or compares - the late-notice key, the staff create-request hash and the business-calendar message - are
/// the same under a non-Gregorian server culture (th-TH, Thai Buddhist calendar: 2030 is 2573) as under a Gregorian one, and carry the Gregorian date.
/// The confirmation-reminder keys and the login-rotation dates are proved by their own feature tests run with ALV_TEST_CULTURE=th-TH.
/// </summary>
[Collection(CultureSensitiveTests.Name)]
public class CultureEquivalenceTests
{
    private static T Under<T>(string culture, Func<T> action)
    {
        var saved = (CultureInfo.CurrentCulture, CultureInfo.CurrentUICulture);
        CultureInfo.CurrentCulture = CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo(culture);
        try { return action(); }
        finally { (CultureInfo.CurrentCulture, CultureInfo.CurrentUICulture) = saved; }
    }

    [Fact]
    public void The_late_notice_key_is_the_same_under_a_buddhist_calendar_and_names_the_gregorian_start()
    {
        var appointment = Guid.Parse("11111111-1111-1111-1111-111111111111");
        var recipient = Guid.Parse("22222222-2222-2222-2222-222222222222");
        var start = new DateTimeOffset(2030, 1, 14, 15, 0, 0, TimeSpan.Zero);
        string Key() => LateArrival.NoticeKey(appointment, start, recipient);

        Assert.Equal("appt.late:11111111111111111111111111111111:203001141500:22222222222222222222222222222222", Under("en-US", Key));
        Assert.Equal(Under("en-US", Key), Under("th-TH", Key));
    }

    [Fact]
    public void The_staff_create_request_hash_is_the_same_under_a_buddhist_calendar()
    {
        var names = new CleanStaffNames("Sam", null, "Ray");
        var priv = new CleanStaffPrivate("555-0100", "sam@example.test", new DateOnly(1985, 3, 14), null, null, null);
        string Hash() => StaffMemberService.CreateRequestHash(names, priv, "Desk", "sam.ray", Role.FrontDesk, false);

        Assert.Equal(Under("en-US", Hash), Under("th-TH", Hash));
        Assert.Equal(Under("en-US", Hash), Under("th-TH", () => StaffMemberService.CreateRequestHash(names, priv, "Desk", "sam.ray", Role.FrontDesk, false)));
        Assert.NotEqual(Under("en-US", Hash), StaffMemberService.CreateRequestHash(names, priv with { DateOfBirth = new DateOnly(1985, 3, 15) }, "Desk", "sam.ray", Role.FrontDesk, false));
    }

    [Fact]
    public void The_business_calendar_message_names_the_gregorian_day_under_a_buddhist_calendar()
    {
        var calendar = new BusinessCalendar([], [], TimeZoneInfo.Utc);
        var thrown = Under("th-TH", () => Assert.Throws<InvalidOperationException>(() => calendar.OpeningUtc(new DateOnly(2030, 1, 14))));
        Assert.Equal("2030-01-14 is not an open weekday.", thrown.Message);
    }
}
