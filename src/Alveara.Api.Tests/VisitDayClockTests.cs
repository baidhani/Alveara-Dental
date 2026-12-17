using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N028 U-140: the visit-day clock must read 07:30 on the test day when a test starts, however long the test process has been running. A single
/// clock shared by the whole process had run hours past 09:00 by the time the visit classes ran in the full suite, so their 09:00 bookings were refused
/// as start_in_past. The time source here is a fake, so the two-hour gap is simulated without waiting.
/// </summary>
public class VisitDayClockTests
{
    private static readonly DateTimeOffset NineOClock = new(At(9), TimeSpan.FromHours(-6));

    [Fact]
    public void A_clock_made_two_hours_earlier_has_passed_nine_but_a_clock_made_now_reads_half_past_seven()
    {
        var elapsed = TimeSpan.FromMinutes(3);
        Func<TimeSpan> source = () => elapsed;

        var earlier = NewVisitDayClock(source);
        elapsed += TimeSpan.FromHours(2);
        Assert.Equal(VisitDayStart.AddHours(2), earlier.UtcNow);       // the old shared clock: 09:30, after the 09:00 booking
        Assert.True(earlier.UtcNow > NineOClock);

        var now = NewVisitDayClock(source);
        Assert.Equal(VisitDayStart, now.UtcNow);                         // a clock made for this test: 07:30, before every booking
        Assert.True(now.UtcNow < NineOClock);

        elapsed += TimeSpan.FromMinutes(1);
        Assert.Equal(VisitDayStart.AddMinutes(1), now.UtcNow);           // it still runs, so a visit's history keeps its order
    }

    [Fact]
    public void Each_support_object_has_its_own_visit_day_clock()
    {
        var first = new SchedulingTestSupport(null!);
        var second = new SchedulingTestSupport(null!);
        Assert.NotSame(first.VisitDayClock, second.VisitDayClock);
        Assert.InRange(second.VisitDayClock.UtcNow, VisitDayStart, VisitDayStart.AddMinutes(1));
    }
}
