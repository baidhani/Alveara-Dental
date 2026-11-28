using Alveara.Api.Architecture.Identity;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 (U-047, N27-S1-04, Amendment A1 R02): the Adjective-Noun-NNN generator. No database. Proves the frozen lists are the approved ones (SHA-256,
/// sizes, mechanical rules), the exact format, deterministic index-to-word and digit mapping through a fake random source, and that the production path
/// uses the crypto source and always satisfies the password policy.
/// </summary>
public class TemporaryPasswordGeneratorTests
{
    /// <summary>Adjective (4-6 letters), noun (4-7 letters), three digits; each word capitalised; hyphens between.</summary>
    public const string Format = "^[A-Z][a-z]{3,5}-[A-Z][a-z]{3,6}-[0-9]{3}$";

    /// <summary>Returns the queued values in order and records each bound it was asked for.</summary>
    private sealed class QueuedRandom(params int[] values) : ITemporaryPasswordRandom
    {
        private readonly Queue<int> _values = new(values);
        public List<int> Bounds { get; } = [];
        public int Next(int exclusiveMax) { Bounds.Add(exclusiveMax); return _values.Dequeue(); }
    }

    [Fact]
    public void The_embedded_lists_are_the_approved_frozen_versions()
    {
        Assert.Equal(256, TemporaryPasswordGenerator.Adjectives.Count);
        Assert.Equal(1024, TemporaryPasswordGenerator.Nouns.Count);
        Assert.Equal("1a63bf01825a7b68fe753b4b2aca72cb40e53bccbe2ba3bde91cf8bcffce9029", TemporaryPasswordGenerator.AdjectivesSha256);
        Assert.Equal("4124c12826480df95c88548bf5fbffb2d1aa116e0d37376ba34626c5ee5a36c2", TemporaryPasswordGenerator.NounsSha256);
        Assert.Equal("able", TemporaryPasswordGenerator.Adjectives[0]);
        Assert.Equal("zippy", TemporaryPasswordGenerator.Adjectives[^1]);
        Assert.Equal("acorn", TemporaryPasswordGenerator.Nouns[0]);
        Assert.Equal("zipper", TemporaryPasswordGenerator.Nouns[^1]);
    }

    [Fact]
    public void The_lists_keep_their_mechanical_rules()
    {
        var adjectives = TemporaryPasswordGenerator.Adjectives;
        var nouns = TemporaryPasswordGenerator.Nouns;
        Assert.Equal(adjectives.OrderBy(w => w, StringComparer.Ordinal), adjectives);
        Assert.Equal(nouns.OrderBy(w => w, StringComparer.Ordinal), nouns);
        Assert.Equal(adjectives.Count, adjectives.Distinct().Count());
        Assert.Equal(nouns.Count, nouns.Distinct().Count());
        Assert.All(adjectives, w => Assert.Matches("^[a-z]{4,6}$", w));
        Assert.All(nouns, w => Assert.Matches("^[a-z]{4,7}$", w));
        Assert.Empty(adjectives.Intersect(nouns));
        var every = adjectives.Concat(nouns).ToList();
        Assert.Empty(from a in every from b in every where a != b && b.StartsWith(a, StringComparison.Ordinal) select (a, b));
    }

    [Fact]
    public void A_changed_list_is_refused_at_load()
    {
        var wrong = new string('0', 64);
        var ex = Assert.Throws<InvalidOperationException>(() => TemporaryPasswordGenerator.Load("Alveara.Api.TemporaryPasswordNouns.v1.txt", wrong, 1024));
        Assert.Contains("approved SHA-256", ex.Message);
        Assert.Throws<InvalidOperationException>(() => TemporaryPasswordGenerator.Load("Alveara.Api.NoSuchList.txt", wrong, 1024));
    }

    [Theory]
    [InlineData(0, 0, 0, 0, 0, "Able-Acorn-000")]
    [InlineData(255, 1023, 9, 9, 9, "Zippy-Zipper-999")]
    [InlineData(1, 2, 4, 2, 7, "Active-Actor-427")]
    public void Each_index_selects_its_word_and_each_digit_is_used_as_given(int a, int n, int d1, int d2, int d3, string expected)
    {
        var random = new QueuedRandom(a, n, d1, d2, d3);
        Assert.Equal(expected, TemporaryPasswordGenerator.Generate(random));
        Assert.Equal([256, 1024, 10, 10, 10], random.Bounds);   // adjective, noun, then three independent digits
    }

    [Fact]
    public void Every_adjective_and_every_noun_is_reachable_and_maps_by_index()
    {
        for (var i = 0; i < 256; i++)
            Assert.StartsWith(char.ToUpperInvariant(TemporaryPasswordGenerator.Adjectives[i][0]) + TemporaryPasswordGenerator.Adjectives[i][1..] + "-",
                TemporaryPasswordGenerator.Generate(new QueuedRandom(i, 0, 0, 0, 0)));
        for (var i = 0; i < 1024; i++)
            Assert.Contains("-" + char.ToUpperInvariant(TemporaryPasswordGenerator.Nouns[i][0]) + TemporaryPasswordGenerator.Nouns[i][1..] + "-",
                TemporaryPasswordGenerator.Generate(new QueuedRandom(0, i, 0, 0, 0)));
    }

    [Fact]
    public void The_production_path_uses_the_crypto_source_and_every_value_meets_the_policy()
    {
        for (var i = 0; i < 200; i++)
        {
            var value = TemporaryPasswordGenerator.Generate();
            Assert.Matches(Format, value);
            Assert.InRange(value.Length, 13, 18);
            Assert.True(value.Length >= DeploymentSetupService.MinimumPasswordLength);
            var parts = value.Split('-');
            Assert.Contains(parts[0].ToLowerInvariant(), TemporaryPasswordGenerator.Adjectives);
            Assert.Contains(parts[1].ToLowerInvariant(), TemporaryPasswordGenerator.Nouns);
        }
        Assert.IsType<CryptoTemporaryPasswordRandom>(CryptoTemporaryPasswordRandom.Instance);
        Assert.Equal(StaffMemberService.GenerateTemporaryPassword().Split('-').Length, 3);   // staff creation goes through this generator
    }
}
