using Alveara.Api.Architecture.Scheduling;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>ALV-N036 (brief rev3 section 3.1): the replace fingerprint covers the submitted fields with <c>omitted</c> markers, normalizes text the way it is stored, and is unambiguous.</summary>
public class ReplaceFingerprintTests
{
    private static readonly Guid O = Guid.Parse("11111111-1111-1111-1111-111111111111"), T = Guid.Parse("22222222-2222-2222-2222-222222222222"), P = Guid.Parse("33333333-3333-3333-3333-333333333333");

    private static string F(int? duration = null, Guid? room = null, DateTime? start = null, string reason = "Crown prep", string? notes = null) =>
        ReplaceFingerprint.Compute(O, T, P, duration, room, start, reason, notes);

    [Fact]
    public void The_same_request_gives_the_same_64_hex_fingerprint()
    {
        Assert.Equal(F(), F());
        Assert.Matches("^[0-9a-f]{64}$", F());
    }

    [Fact]
    public void An_omitted_field_differs_from_any_value_including_its_default()
    {
        Assert.NotEqual(F(), F(duration: 60));
        Assert.NotEqual(F(), F(room: T));
        Assert.NotEqual(F(), F(start: new DateTime(2030, 1, 14, 9, 0, 0)));
        Assert.NotEqual(F(), F(notes: ""));   // omitted = copy the original's note; blank text = no note
    }

    [Fact]
    public void Text_is_trimmed_and_CRLF_is_LF_so_a_client_retry_with_other_line_endings_is_the_same_request()
    {
        Assert.Equal(F(reason: "a\nb"), F(reason: "  a\r\nb "));
        Assert.Equal(F(notes: "x\ny"), F(notes: "x\r\ny  "));
    }

    [Fact]
    public void The_encoding_is_unambiguous_whatever_the_text_contains()
    {
        Assert.NotEqual(F(reason: "a", notes: "b"), F(reason: "a|6:text:b", notes: null));
        Assert.NotEqual(F(reason: "a|b"), F(reason: "a", notes: "|b"));
    }

    [Fact]
    public void The_start_is_kept_as_practice_local_text_to_the_minute_or_second()
    {
        Assert.Equal("2030-01-14T09:00", ReplaceFingerprint.LocalText(new DateTime(2030, 1, 14, 9, 0, 0)));
        Assert.Equal("2030-01-14T09:00:30", ReplaceFingerprint.LocalText(new DateTime(2030, 1, 14, 9, 0, 30)));
    }
}
