using Xunit;
using Alveara.Api.Architecture.Recall;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 5 Part D2 (Addendum 04 revision 4 §5): the value-free recall audit text. Only fields whose stored value changed are named, in the fixed
/// order interval, opt-out, opt-out reason; the reader accepts only the exact format with allowlisted names in that order and no duplicates; every other
/// text - a legacy value-bearing one, an unknown, duplicated or reordered name, a malformed separator or prefix - gives null.
/// </summary>
public class RecallAuditTextTests
{
    [Fact]
    public void Only_changed_fields_are_named_in_the_fixed_order_and_a_new_plan_names_what_it_sets()
    {
        Assert.Equal(new[] { "interval" }, RecallAuditText.Changed((90, false, null), (120, false, null)));
        Assert.Equal(new[] { "opt-out", "opt-out reason" }, RecallAuditText.Changed((90, false, null), (90, true, "Moved away")));
        Assert.Equal(new[] { "interval", "opt-out", "opt-out reason" }, RecallAuditText.Changed((90, true, "x"), (120, false, null)));
        Assert.Equal(new[] { "opt-out reason" }, RecallAuditText.Changed((90, false, "stale"), (90, false, null)));        // the D1 stale-reason clear
        Assert.Empty(RecallAuditText.Changed((90, true, "same"), (90, true, "same")));
        Assert.Equal(new[] { "interval" }, RecallAuditText.Changed(null, (120, false, null)));                            // a new plan: what it sets
        Assert.Equal(new[] { "opt-out", "opt-out reason" }, RecallAuditText.Changed(null, (null, true, "Moved away")));
    }

    [Fact]
    public void The_text_names_fields_and_never_a_value()
    {
        Assert.Equal("Recall plan changed. Fields: interval.", RecallAuditText.Format(["interval"]));
        Assert.Equal("Recall plan changed. Fields: interval, opt-out, opt-out reason.", RecallAuditText.Format(["interval", "opt-out", "opt-out reason"]));
        Assert.Equal("Recall plan reset to the practice default.", RecallAuditText.Reset);
        Assert.Throws<ArgumentException>(() => RecallAuditText.Format([]));
        Assert.Throws<ArgumentException>(() => RecallAuditText.Format(["opt-out", "interval"]));
        Assert.Throws<ArgumentException>(() => RecallAuditText.Format(["987"]));
    }

    [Theory]
    [InlineData("Recall plan changed. Fields: interval.", "interval")]
    [InlineData("Recall plan changed. Fields: opt-out, opt-out reason.", "opt-out|opt-out reason")]
    [InlineData("Recall plan changed. Fields: interval, opt-out, opt-out reason.", "interval|opt-out|opt-out reason")]
    public void The_exact_new_format_is_read(string details, string expected) =>
        Assert.Equal(expected.Split('|'), RecallAuditText.Parse(details));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("Recall plan set for patient 1b2c: interval 180, opted out True.")]                   // legacy, value-bearing: never parsed
    [InlineData("Recall plan reset to the practice default for patient 1b2c.")]
    [InlineData("Recall plan changed. Fields: .")]                                                    // empty
    [InlineData("Recall plan changed. Fields: shade.")]                                               // unknown
    [InlineData("Recall plan changed. Fields: interval, interval.")]                                  // duplicated
    [InlineData("Recall plan changed. Fields: opt-out, interval.")]                                   // reordered
    [InlineData("Recall plan changed. Fields: interval,opt-out.")]                                    // malformed separator
    [InlineData("Recall plan changed. Fields:  interval.")]                                           // extra space
    [InlineData("Recall plan changed. Fields: interval")]                                             // no full stop
    [InlineData("recall plan changed. Fields: interval.")]                                            // wrong case of the prefix
    [InlineData("Recall plan changed. Fields: interval. 987")]                                        // trailing text
    [InlineData("Recall plan changed. Fields: Interval.")]                                            // wrong case of a name
    public void Anything_else_is_legacy_and_gives_no_fields(string? details) => Assert.Null(RecallAuditText.Parse(details));
}
