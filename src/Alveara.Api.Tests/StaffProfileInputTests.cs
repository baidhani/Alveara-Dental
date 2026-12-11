using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;

namespace Alveara.Api.Tests;

/// <summary>ALV-N035 (brief sections 2.1 and 3.1, acceptance 1): the staff profile rules, without a database. Boundaries at both sides of each limit.</summary>
public class StaffProfileInputTests
{
    private static readonly DateOnly Today = new(2026, 12, 10);
    private static readonly StaffNameFields Ann = new("Ann", null, "Carter");
    private static StaffPrivateFields Priv(string? phone = "555-010-0100", string? email = null, string? dob = null, EmergencyContactFields? ec = null) => new(phone, email, dob, ec);

    private static IReadOnlyDictionary<string, string> Errors(StaffNameFields? names, StaffPrivateFields? priv, bool required = true)
    {
        var ex = Assert.Throws<ConfigurationException>(() => StaffProfileInput.Validate(names, priv, required, Today));
        Assert.Equal("validation_failed", ex.Code);
        return ex.FieldErrors!;
    }

    [Fact]
    public void A_complete_profile_is_cleaned_and_the_display_name_is_derived()
    {
        var (names, priv) = StaffProfileInput.Validate(new(" Ann ", "b.", " Carter "),
            Priv(" (555) 010-0100 ", " ann@example.com ", "1980-02-29", new(" Bob Carter ", " Spouse ", "555 010 0200")), true, Today);
        Assert.Equal(("Ann", "B", "Carter", "Ann B. Carter"), (names.FirstName, names.MiddleInitial, names.LastName, names.DisplayName));
        Assert.Equal(new CleanStaffPrivate("(555) 010-0100", "ann@example.com", new DateOnly(1980, 2, 29), "Bob Carter", "Spouse", "555 010 0200"), priv);
        Assert.Equal("Ann Carter", StaffProfileInput.Validate(Ann, Priv(), true, Today).Names.DisplayName);
    }

    [Fact]
    public void Required_names_and_phone_are_all_reported_together()
    {
        var e = Errors(new(" ", null, null), Priv(phone: " "));
        Assert.Equal(["firstName", "lastName", "phone"], e.Keys.Order().ToArray());
        Assert.Equal("phone", Assert.Single(Errors(Ann, null).Keys));                    // create: the private group is required
        Assert.Null(StaffProfileInput.Validate(Ann, null, privateRequired: false, Today).Private);   // ordinary edit: no group, no phone needed
    }

    [Theory]
    [InlineData(60, true)]
    [InlineData(61, false)]
    public void Names_are_at_most_60_characters(int length, bool ok)
    {
        var name = new string('a', length);
        if (ok) Assert.Equal(name, StaffProfileInput.Validate(new(name, null, name), Priv(), true, Today).Names.FirstName);
        else Assert.Equal(["firstName", "lastName"], Errors(new(name, null, name), Priv()).Keys.Order().ToArray());
    }

    [Theory]
    [InlineData("ab")]
    [InlineData("1")]
    [InlineData("é")]
    public void A_middle_initial_is_one_letter(string middle) => Assert.Equal("middleInitial", Assert.Single(Errors(new("Ann", middle, "Carter"), Priv()).Keys));

    [Theory]
    [InlineData("555-0100", false)]      // 7 digits
    [InlineData("555-010", true)]        // 6 digits
    public void A_phone_needs_seven_digits(string phone, bool refused)
    {
        if (refused) Assert.Equal("Phone must contain at least 7 digits.", Errors(Ann, Priv(phone))["phone"]);
        else Assert.Equal(phone, StaffProfileInput.Validate(Ann, Priv(phone), true, Today).Private!.Phone);
    }

    [Theory]
    [InlineData("ann@example")]
    [InlineData("ann example.com")]
    [InlineData("a@b@example.com")]
    public void An_email_must_look_like_one(string email) => Assert.Equal("email", Assert.Single(Errors(Ann, Priv(email: email)).Keys));

    [Theory]
    [InlineData("1900-01-01", null)]
    [InlineData("2026-12-10", null)]
    [InlineData("1899-12-31", "Date of birth cannot be before 1900.")]
    [InlineData("2026-12-11", "Date of birth cannot be in the future.")]
    [InlineData("2026-02-30", "Date of birth must be a real date in the form yyyy-MM-dd.")]
    [InlineData("10/12/1980", "Date of birth must be a real date in the form yyyy-MM-dd.")]
    public void A_date_of_birth_is_a_real_past_date_from_1900(string dob, string? message)
    {
        if (message is null) Assert.Equal(DateOnly.Parse(dob), StaffProfileInput.Validate(Ann, Priv(dob: dob), true, Today).Private!.DateOfBirth);
        else Assert.Equal(message, Errors(Ann, Priv(dob: dob))["dateOfBirth"]);
    }

    [Fact]
    public void An_emergency_contact_needs_a_name_and_a_phone_together_and_an_empty_one_is_none()
    {
        Assert.Equal(["emergencyContactName", "emergencyContactPhone"], Errors(Ann, Priv(ec: new(null, "Spouse", null))).Keys.Order().ToArray());
        Assert.Equal("emergencyContactPhone", Assert.Single(Errors(Ann, Priv(ec: new("Bob", null, "123"))).Keys));
        var none = StaffProfileInput.Validate(Ann, Priv(ec: new(" ", "", null)), true, Today).Private!;
        Assert.Equal((null, null, null), (none.EmergencyName, none.EmergencyRelationship, none.EmergencyPhone));
    }

    [Fact]
    public void Missing_fields_name_fields_never_values_and_a_legacy_name_is_recognised_by_its_marker()
    {
        var legacy = new StaffProfile { DisplayName = "Dr Smith" };
        Assert.Equal(["firstName", "lastName", "phone"], StaffProfileInput.MissingFields(legacy));
        Assert.True(StaffProfileInput.HasLegacyName(legacy));
        legacy.FirstName = "John"; legacy.LastName = "Smith"; legacy.Phone = "555-010-0100";
        Assert.Empty(StaffProfileInput.MissingFields(legacy));
        Assert.True(StaffProfileInput.HasLegacyName(legacy));                               // completed, still legacy: the name is kept
        Assert.False(StaffProfileInput.HasLegacyName(new StaffProfile { DisplayName = "John Smith", DisplayNameDerived = true }));
    }
}
