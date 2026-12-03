using System.Text.RegularExpressions;
using Alveara.Api.Architecture.Configuration;
using Xunit;
using Xunit.Abstractions;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 6 Part B, step 1 (Addendum 05 revision 4, section 2 and section 4.1): the catalogue-v1 pin, the frozen whitespace set W, the matching
/// rule and the request resolution, without a database. The C#/SQL parity proof comes with the migration (step 2).
/// </summary>
public class SpecialtyCatalogueV1Tests(ITestOutputHelper output)
{
    private static readonly int[] FrozenW = [9, 10, 11, 12, 13, 32, 133, 160, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8232, 8233, 8239, 8287, 12288];

    // ---- Catalogue pin ----

    [Fact]
    public void The_catalogue_is_exactly_version_1_in_table_order()
    {
        var expected = new (string Code, string Label)[]
        {
            ("GEN", "General Dentistry"), ("HYG", "Dental Hygiene"), ("ANES", "Dental Anesthesiology"), ("DPH", "Dental Public Health"),
            ("ENDO", "Endodontics"), ("OMFP", "Oral and Maxillofacial Pathology"), ("OMFR", "Oral and Maxillofacial Radiology"),
            ("OMFS", "Oral and Maxillofacial Surgery"), ("OMED", "Oral Medicine"), ("OFP", "Orofacial Pain"),
            ("ORTH", "Orthodontics and Dentofacial Orthopedics"), ("PED", "Pediatric Dentistry"), ("PERIO", "Periodontics"),
            ("PROS", "Prosthodontics"), ("CUSTOM", "Other / custom specialty"),
        };
        Assert.Equal(expected, SpecialtyCatalogueV1.Entries.Select(e => (e.Code, e.Label)).ToArray());
        Assert.Equal(["CUSTOM"], SpecialtyCatalogueV1.Entries.Where(e => e.RequiresText).Select(e => e.Code));
        Assert.DoesNotContain(SpecialtyCatalogueV1.Entries, e => e.Retired);
        Assert.Equal(15, SpecialtyCatalogueV1.Selectable.Count());
    }

    [Fact]
    public void The_aliases_are_exactly_the_frozen_list()
    {
        var aliases = SpecialtyCatalogueV1.Entries.SelectMany(e => e.Aliases.Select(a => (a, e.Code))).ToArray();
        Assert.Equal(new[]
        {
            ("General dentist", "GEN"), ("General", "GEN"), ("Hygiene", "HYG"), ("Hygienist", "HYG"), ("Endodontist", "ENDO"),
            ("Oral surgery", "OMFS"), ("Oral surgeon", "OMFS"), ("Orthodontics", "ORTH"),
            ("Pediatric", "PED"), ("Paediatric dentistry", "PED"), ("Pedodontics", "PED"), ("Periodontist", "PERIO"), ("Prosthodontist", "PROS"),
        }, aliases);
    }

    // ---- W pins ----

    [Fact]
    public void W_is_the_frozen_ordered_list_of_25_code_points()
    {
        Assert.Equal(FrozenW, SpecialtyCatalogueV1.Whitespace.Select(c => (int)c).ToArray());
    }

    /// <summary>Informational only (R02): records the runtime's view of the 25. It never fails and never authorizes changing v1.</summary>
    [Fact]
    public void Informational_the_current_runtime_classifies_the_25_as_whitespace()
    {
        var notWhite = SpecialtyCatalogueV1.Whitespace.Where(c => !char.IsWhiteSpace(c)).Select(c => $"U+{(int)c:X4}").ToArray();
        output.WriteLine(notWhite.Length == 0 ? "All 25 are whitespace on this runtime." : $"Not whitespace on this runtime: {string.Join(", ", notWhite)}");
    }

    [Fact]
    public void The_C_sharp_W_declaration_is_one_printable_ASCII_line_of_25_escapes_in_the_frozen_order()
    {
        var path = Path.Combine(RepoRoot, "src", "Alveara.Api", "Architecture", "Configuration", "SpecialtyCatalogueV1.cs");
        var lines = File.ReadAllText(path).Split('\n').Where(l => l.Contains("public static readonly char[] Whitespace", StringComparison.Ordinal)).ToArray();
        var line = Assert.Single(lines).TrimEnd('\r').Trim(' ');
        Assert.All(line, c => Assert.InRange(c, ' ', '~'));
        var m = Regex.Match(line, @"^public static readonly char\[\] Whitespace = \{ ((?:'\\u[0-9A-F]{4}', )*'\\u[0-9A-F]{4}') \};$");
        Assert.True(m.Success, line);
        var escapes = Regex.Matches(m.Groups[1].Value, @"'\\u([0-9A-F]{4})'").Select(x => Convert.ToInt32(x.Groups[1].Value, 16)).ToArray();
        Assert.Equal(FrozenW, escapes);
    }

    private static string RepoRoot => Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", ".."));

    // ---- Trim and match key ----

    [Fact]
    public void Trim_removes_W_at_both_ends_and_keeps_internal_whitespace()
    {
        Assert.Equal("Sleep  medicine", SpecialtyCatalogueV1.Trim("\u00A0\t Sleep  medicine \u3000\r\n"));
        Assert.Equal("a\u2003b", SpecialtyCatalogueV1.Trim("\u0085a\u2003b\u205F"));
        Assert.Equal("\u200Bx\uFEFF", SpecialtyCatalogueV1.Trim(" \u200Bx\uFEFF "));   // zero-width space and BOM are not W
        Assert.True(SpecialtyCatalogueV1.IsBlank(" \t\u00A0\u3000"));
        Assert.False(SpecialtyCatalogueV1.IsBlank("\u200B"));
    }

    [Fact]
    public void The_match_key_replaces_every_W_with_a_space_and_collapses_runs()
    {
        Assert.Equal("General Dentistry", SpecialtyCatalogueV1.MatchKey("  General \t\r\n\u00A0 Dentistry\u3000"));
        Assert.Equal("Oral surgery", SpecialtyCatalogueV1.MatchKey("Oral\u2003surgery"));
    }

    // ---- Matching ----

    public static TheoryData<string, string> EveryLabelAndAlias()
    {
        var data = new TheoryData<string, string>();
        foreach (var e in SpecialtyCatalogueV1.Entries.Where(e => e.Code != SpecialtyCatalogueV1.Custom))
        {
            foreach (var name in e.Aliases.Prepend(e.Label))
            {
                data.Add(name, e.Code);
                data.Add(name.ToUpperInvariant(), e.Code);
                data.Add(name.ToLowerInvariant(), e.Code);
                data.Add(string.Concat(name.Select((c, i) => i % 2 == 0 ? char.ToUpperInvariant(c) : char.ToLowerInvariant(c))), e.Code);
            }
        }
        return data;
    }

    [Theory]
    [MemberData(nameof(EveryLabelAndAlias))]
    public void Every_label_and_alias_matches_its_code_in_any_ASCII_case(string value, string code) =>
        Assert.Equal(code, SpecialtyCatalogueV1.MatchStandard(value));

    [Theory]
    [InlineData("General\u00A0Dentistry", "GEN")]
    [InlineData("General\u2003Dentistry", "GEN")]
    [InlineData("General\u3000Dentistry", "GEN")]
    [InlineData("General\u0085Dentistry", "GEN")]
    [InlineData("  oral   SURGEON\t", "OMFS")]
    [InlineData("Dental\r\nHygiene", "HYG")]
    public void W_separators_match_after_collapsing(string value, string code) => Assert.Equal(code, SpecialtyCatalogueV1.MatchStandard(value));

    [Theory]
    [InlineData("Genral Dentistry")]          // a typo is never a standard code
    [InlineData("P\u00E9diatric dentistry")]       // accents are not folded
    [InlineData("Endodont\u00EDcs")]
    [InlineData("Pro\u017Fthodonti\u017Ft")]   // U+017F (long s): ToUpperInvariant gives S, OrdinalIgnoreCase does not fold it; the ASCII gate refuses it either way
    [InlineData("Per\u0131odontist")]              // U+0131 folds to I in some casing tables; never here
    [InlineData("\uFF27\uFF25\uFF2E\uFF25\uFF32\uFF21\uFF2C")]             // full-width letters
    [InlineData("General\u200BDentistry")]    // zero-width space is not W
    [InlineData("\uFEFFGeneral")]
    [InlineData("Other / custom specialty")]  // CUSTOM is not a match target
    [InlineData("CUSTOM")]
    [InlineData("GEN")]                        // a code is not a label or alias
    [InlineData("")]
    public void Anything_else_matches_nothing(string value) => Assert.Null(SpecialtyCatalogueV1.MatchStandard(value));

    // ---- Resolution: single forms ----

    [Fact]
    public void A_standard_code_alone_resolves_to_itself()
    {
        var r = SpecialtyCatalogueV1.Resolve("ORTH", null, null);
        Assert.True(r.Succeeded);
        Assert.Equal(("ORTH", (string?)null), (r.Code, r.CustomText));
    }

    [Theory]
    [InlineData("gen")]
    [InlineData(" GEN")]
    [InlineData("GEN ")]
    [InlineData("XYZ")]
    [InlineData("")]
    [InlineData(" \t")]
    public void A_code_that_is_not_exactly_a_selectable_code_is_invalid(string code) =>
        AssertOnlyError(SpecialtyCatalogueV1.Resolve(code, null, null), "specialty_code_invalid", "specialtyCode");

    [Fact]
    public void Custom_needs_text_and_stores_it_trimmed_with_internal_whitespace_kept()
    {
        var r = SpecialtyCatalogueV1.Resolve("CUSTOM", " \u00A0Sleep  medicine\t", null);
        Assert.Equal(("CUSTOM", "Sleep  medicine"), (r.Code, r.CustomText));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" \u3000\t")]
    public void Custom_without_text_is_refused(string? text) =>
        AssertOnlyError(SpecialtyCatalogueV1.Resolve("CUSTOM", text, null), "specialty_custom_required", "specialtyCustomText");

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    public void A_standard_code_beside_absent_or_blank_custom_text_is_accepted(string? text) =>
        Assert.Equal("PED", SpecialtyCatalogueV1.Resolve("PED", text, null).Code);

    [Fact]
    public void Custom_text_beside_a_standard_code_is_refused() =>
        AssertOnlyError(SpecialtyCatalogueV1.Resolve("PED", "Kids", null), "specialty_custom_not_allowed", "specialtyCustomText");

    [Theory]
    [InlineData(1, false)]
    [InlineData(2, true)]
    [InlineData(100, true)]
    [InlineData(101, false)]
    public void Custom_text_must_be_2_to_100_characters_after_trimming(int length, bool ok)
    {
        var text = "  " + new string('x', length) + " ";
        var coded = SpecialtyCatalogueV1.Resolve("CUSTOM", text, null);
        var legacy = SpecialtyCatalogueV1.Resolve(null, null, text);
        if (ok)
        {
            Assert.Equal(new string('x', length), coded.CustomText);
            Assert.Equal(new string('x', length), legacy.CustomText);
        }
        else
        {
            AssertOnlyError(coded, "specialty_custom_length", "specialtyCustomText");
            AssertOnlyError(legacy, "specialty_custom_length", "specialty");
        }
    }

    [Fact]
    public void Custom_text_that_is_a_label_or_alias_is_stored_as_that_code()
    {
        var r = SpecialtyCatalogueV1.Resolve("CUSTOM", " orthodontics ", null);
        Assert.Equal(("ORTH", (string?)null), (r.Code, r.CustomText));
    }

    [Theory]
    [InlineData("General dentistry", "GEN", null)]
    [InlineData("Hygiene", "HYG", null)]
    [InlineData("  Sleep medicine ", "CUSTOM", "Sleep medicine")]
    [InlineData("Genral Dentistry", "CUSTOM", "Genral Dentistry")]
    public void The_legacy_field_alone_goes_through_the_adapter(string specialty, string code, string? text)
    {
        var r = SpecialtyCatalogueV1.Resolve(null, null, specialty);
        Assert.Equal((code, text), (r.Code, r.CustomText));
    }

    // ---- Presence states ----

    [Fact]
    public void Nothing_supplied_is_refused_on_the_code_field()
    {
        AssertOnlyError(SpecialtyCatalogueV1.Resolve(null, null, null), "specialty_required", "specialtyCode");
        AssertOnlyError(SpecialtyCatalogueV1.Resolve(null, "Sleep medicine", null), "specialty_required", "specialtyCode");   // text alone is not a specialty
        AssertOnlyError(SpecialtyCatalogueV1.Resolve(null, "", null), "specialty_required", "specialtyCode");
    }

    [Theory]
    [InlineData("")]
    [InlineData(" \t\u00A0")]
    public void A_blank_legacy_field_is_supplied_and_empty(string specialty)
    {
        AssertOnlyError(SpecialtyCatalogueV1.Resolve(null, null, specialty), "specialty_required", "specialty");
        AssertOnlyError(SpecialtyCatalogueV1.Resolve("GEN", null, specialty), "specialty_required", "specialty");
    }

    // ---- Both forms ----

    [Theory]
    [InlineData("General Dentistry")]
    [InlineData("general dentist")]
    [InlineData(" GENERAL ")]
    public void Agreeing_standard_forms_resolve_to_the_code(string specialty) =>
        Assert.Equal("GEN", SpecialtyCatalogueV1.Resolve("GEN", null, specialty).Code);

    [Theory]
    [InlineData("SLEEP  MEDICINE")]              // case and internal whitespace
    [InlineData("\tSleep medicine\u00A0")]       // surrounding whitespace
    [InlineData("sleep\u3000medicine")]          // internal W of another kind
    public void Agreeing_custom_forms_store_the_trimmed_coded_text(string specialty)
    {
        var r = SpecialtyCatalogueV1.Resolve("CUSTOM", " Sleep  medicine ", specialty);
        Assert.Equal(("CUSTOM", "Sleep  medicine"), (r.Code, r.CustomText));
    }

    [Theory]
    [InlineData("CUSTOM", "Sleep medicine", "Sleep medicin")]
    [InlineData("GEN", null, "Hygiene")]
    [InlineData("CUSTOM", "Sleep medicine", "General")]
    [InlineData("CUSTOM", "M\u00E9decine du sommeil", "M\u00C9DECINE DU SOMMEIL")]   // non-ASCII case is compared exactly
    [InlineData("CUSTOM", "Medecine du sommeil", "M\u00E9decine du sommeil")]   // an accent is a difference
    public void Disagreeing_forms_are_refused(string code, string? text, string specialty) =>
        AssertOnlyError(SpecialtyCatalogueV1.Resolve(code, text, specialty), "specialty_conflict", "specialty");

    [Fact]
    public void A_field_error_wins_over_a_disagreement()
    {
        AssertOnlyError(SpecialtyCatalogueV1.Resolve("gen", null, "Hygiene"), "specialty_code_invalid", "specialtyCode");
        AssertOnlyError(SpecialtyCatalogueV1.Resolve("CUSTOM", null, "Sleep medicine"), "specialty_custom_required", "specialtyCustomText");
        AssertOnlyError(SpecialtyCatalogueV1.Resolve("GEN", null, "x"), "specialty_custom_length", "specialty");
    }

    [Fact]
    public void Each_field_reports_its_own_error()
    {
        var r = SpecialtyCatalogueV1.Resolve("XYZ", null, "");
        Assert.False(r.Succeeded);
        Assert.Equal(new[] { ("specialty_code_invalid", "specialtyCode"), ("specialty_required", "specialty") }, r.Errors.Select(e => (e.Code, e.Field)).ToArray());
    }

    // ---- Display ----

    [Fact]
    public void The_display_string_is_the_label_or_Custom_text()
    {
        Assert.Equal("Dental Hygiene", SpecialtyCatalogueV1.Display("HYG", null));
        Assert.Equal("Custom: Sleep  medicine", SpecialtyCatalogueV1.Display("CUSTOM", "Sleep  medicine"));
    }

    private static void AssertOnlyError(SpecialtyResolution r, string code, string field)
    {
        Assert.False(r.Succeeded);
        var e = Assert.Single(r.Errors);
        Assert.Equal((code, field), (e.Code, e.Field));
        Assert.False(string.IsNullOrWhiteSpace(e.Message));
        Assert.Null(r.Code);
    }
}
