using System.Reflection;
using System.Security.Cryptography;
using System.Text;

namespace Alveara.Api.Architecture.Identity;

/// <summary>ALV-N027 (U-047): the random source for a temporary password. Production uses <see cref="CryptoTemporaryPasswordRandom"/>; tests pass a fake
/// so they can prove exactly which word and digit each index selects.</summary>
public interface ITemporaryPasswordRandom
{
    /// <summary>A uniformly random integer in [0, <paramref name="exclusiveMax"/>).</summary>
    int Next(int exclusiveMax);
}

/// <summary>The production source: <see cref="RandomNumberGenerator.GetInt32(int)"/>, which is uniform (no modulo bias).</summary>
public sealed class CryptoTemporaryPasswordRandom : ITemporaryPasswordRandom
{
    public static readonly CryptoTemporaryPasswordRandom Instance = new();
    public int Next(int exclusiveMax) => RandomNumberGenerator.GetInt32(exclusiveMax);
}

/// <summary>
/// ALV-N027 (U-047, N27-S1-04, Amendments A1 R02 and A2): temporary passwords are <c>Adjective-Noun-NNN</c>, e.g. <c>Silver-Harbor-427</c>: a capitalised word from
/// the 256 frozen adjectives, a capitalised word from the 1,024 frozen nouns and three independent random digits (256 × 1,024 × 1,000, about 27.97 bits, an
/// owner-accepted risk). 13 to 18 characters.
/// <para>The two lists travel inside the assembly and are pinned by the SHA-256 the reviewer approved. If either embedded file differs, the first use throws
/// <see cref="InvalidOperationException"/> - a changed list is a new version with a new review, never a silent swap. The value is returned to the caller only;
/// it is never logged or audited here.</para>
/// </summary>
public static class TemporaryPasswordGenerator
{
    public const string AdjectivesSha256 = "1a63bf01825a7b68fe753b4b2aca72cb40e53bccbe2ba3bde91cf8bcffce9029";
    public const string NounsSha256 = "4124c12826480df95c88548bf5fbffb2d1aa116e0d37376ba34626c5ee5a36c2";
    public const int AdjectiveCount = 256;
    public const int NounCount = 1024;
    public const int DigitCount = 3;

    private static readonly Lazy<IReadOnlyList<string>> LazyAdjectives = new(() => Load("Alveara.Api.TemporaryPasswordAdjectives.v1.txt", AdjectivesSha256, AdjectiveCount));
    private static readonly Lazy<IReadOnlyList<string>> LazyNouns = new(() => Load("Alveara.Api.TemporaryPasswordNouns.v1.txt", NounsSha256, NounCount));

    public static IReadOnlyList<string> Adjectives => LazyAdjectives.Value;
    public static IReadOnlyList<string> Nouns => LazyNouns.Value;

    /// <summary>Picks the adjective, then the noun, then each digit, in that order, from <paramref name="random"/> (production: the crypto source).</summary>
    public static string Generate(ITemporaryPasswordRandom? random = null)
    {
        var r = random ?? CryptoTemporaryPasswordRandom.Instance;
        var adjective = Adjectives[r.Next(AdjectiveCount)];
        var noun = Nouns[r.Next(NounCount)];
        var digits = new char[DigitCount];
        for (var i = 0; i < DigitCount; i++) digits[i] = (char)('0' + r.Next(10));
        return $"{Capitalise(adjective)}-{Capitalise(noun)}-{new string(digits)}";
    }

    private static string Capitalise(string word) => char.ToUpperInvariant(word[0]) + word[1..];

    /// <summary>Reads one embedded list and checks its exact bytes against the approved hash, its size and its shape.</summary>
    internal static IReadOnlyList<string> Load(string resourceName, string expectedSha256, int expectedCount)
    {
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(resourceName)
            ?? throw new InvalidOperationException($"The temporary-password word list '{resourceName}' is missing from the assembly.");
        using var buffer = new MemoryStream();
        stream.CopyTo(buffer);
        var bytes = buffer.ToArray();
        var actual = Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
        if (actual != expectedSha256)
            throw new InvalidOperationException($"The temporary-password word list '{resourceName}' does not match its approved SHA-256 (expected {expectedSha256}, found {actual}).");
        var words = Encoding.ASCII.GetString(bytes).Split('\n', StringSplitOptions.RemoveEmptyEntries);
        if (words.Length != expectedCount)
            throw new InvalidOperationException($"The temporary-password word list '{resourceName}' has {words.Length} words, expected {expectedCount}.");
        return words;
    }
}
