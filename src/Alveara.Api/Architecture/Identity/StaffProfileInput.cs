using System.Globalization;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Contact;

namespace Alveara.Api.Architecture.Identity;

/// <summary>ALV-N035: the ordinary name fields, as typed. Everything is nullable so a missing field is a field message, not a binding error.</summary>
public sealed record StaffNameFields(string? FirstName, string? MiddleInitial, string? LastName);

public sealed record EmergencyContactFields(string? Name, string? Relationship, string? Phone);

/// <summary>ALV-N035: the private group (phone, email, date of birth yyyy-MM-dd, emergency contact). Sent whole or not at all (brief section 4).</summary>
public sealed record StaffPrivateFields(string? Phone, string? Email, string? DateOfBirth, EmergencyContactFields? EmergencyContact);

public sealed record CleanStaffNames(string FirstName, string? MiddleInitial, string LastName)
{
    /// <summary>"First Last", or "First M. Last" with a middle initial (D-N35-2: not unique).</summary>
    public string DisplayName => MiddleInitial is null ? $"{FirstName} {LastName}" : $"{FirstName} {MiddleInitial}. {LastName}";
}

public sealed record CleanStaffPrivate(string Phone, string? Email, DateOnly? DateOfBirth, string? EmergencyName, string? EmergencyRelationship, string? EmergencyPhone);

/// <summary>
/// ALV-N035 (brief sections 2.1, 3.1 and 4): the staff profile rules. Names: first and last required (at most 60), middle initial one letter A to Z stored
/// upper case. Private group: phone required (at least 7 digits, at most 40); email optional, shaped like name@example.com; date of birth optional, not in
/// the future and not before 1900-01-01 (practice clock); emergency contact optional as a group, but name and phone together when any part is given.
/// All messages are collected and refused together as 400 <c>validation_failed</c> with a per-field map; nothing is written.
/// </summary>
public static class StaffProfileInput
{
    public const int MaxNameLength = 60;

    public static (CleanStaffNames Names, CleanStaffPrivate? Private) Validate(StaffNameFields? names, StaffPrivateFields? priv, bool privateRequired, DateOnly today)
    {
        var errors = new Dictionary<string, string>();
        var first = Required(errors, "firstName", "First name", names?.FirstName, MaxNameLength);
        var last = Required(errors, "lastName", "Last name", names?.LastName, MaxNameLength);
        var middle = Trimmed(names?.MiddleInitial)?.TrimEnd('.');
        if (middle is not null && (middle.Length != 1 || !char.IsAsciiLetter(middle[0])))
            errors["middleInitial"] = "Middle initial must be one letter.";

        CleanStaffPrivate? clean = null;
        if (priv is null && privateRequired) errors["phone"] = "Phone is required.";
        if (priv is not null) clean = ValidatePrivate(errors, priv, today);

        if (errors.Count > 0)
            throw new ConfigurationException("validation_failed", "Some fields need attention before the staff member can be saved.", 400, errors);
        return (new CleanStaffNames(first, middle?.ToUpperInvariant(), last), clean);
    }

    private static CleanStaffPrivate ValidatePrivate(Dictionary<string, string> errors, StaffPrivateFields p, DateOnly today)
    {
        var phone = Required(errors, "phone", "Phone", p.Phone, ContactRules.MaxPhoneLength);
        if (phone.Length > 0 && !ContactRules.HasEnoughPhoneDigits(phone)) errors["phone"] = "Phone must contain at least 7 digits.";
        var email = Optional(errors, "email", "Email", p.Email, ContactRules.MaxEmailLength);
        if (email is not null && !ContactRules.LooksLikeEmail(email)) errors["email"] = "Email must look like name@example.com.";

        DateOnly? dob = null;
        if (Trimmed(p.DateOfBirth) is { } text)
        {
            if (!DateOnly.TryParseExact(text, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d))
                errors["dateOfBirth"] = "Date of birth must be a real date in the form yyyy-MM-dd.";
            else if (d > today) errors["dateOfBirth"] = "Date of birth cannot be in the future.";
            else if (d.Year < 1900) errors["dateOfBirth"] = "Date of birth cannot be before 1900.";
            else dob = d;
        }

        var ec = p.EmergencyContact;
        string? ecName = null, ecRelationship = null, ecPhone = null;
        if (ec is not null && (Trimmed(ec.Name) ?? Trimmed(ec.Relationship) ?? Trimmed(ec.Phone)) is not null)
        {
            ecName = Required(errors, "emergencyContactName", "Emergency contact name", ec.Name, 120);
            ecRelationship = Optional(errors, "emergencyContactRelationship", "Relationship", ec.Relationship, 60);
            ecPhone = Required(errors, "emergencyContactPhone", "Emergency contact phone", ec.Phone, ContactRules.MaxPhoneLength);
            if (ecPhone.Length > 0 && !ContactRules.HasEnoughPhoneDigits(ecPhone)) errors["emergencyContactPhone"] = "Emergency contact phone must contain at least 7 digits.";
        }
        return new CleanStaffPrivate(phone, email, dob, ecName, ecRelationship, ecPhone);
    }

    /// <summary>The required fields a profile still lacks (names only, never values). A legacy profile shows them as "To complete".</summary>
    public static IReadOnlyList<string> MissingFields(StaffProfile s)
    {
        var missing = new List<string>();
        if (string.IsNullOrWhiteSpace(s.FirstName)) missing.Add("firstName");
        if (string.IsNullOrWhiteSpace(s.LastName)) missing.Add("lastName");
        if (string.IsNullOrWhiteSpace(s.Phone)) missing.Add("phone");
        return missing;
    }

    /// <summary>
    /// A profile whose display name was not derived from its names (every profile created before ALV-N035) keeps its stored display name for ever (D-N35-3),
    /// even after it is completed. Decided by the explicit <see cref="StaffProfile.DisplayNameDerived"/> marker (null on legacy rows), never by comparing names.
    /// </summary>
    public static bool HasLegacyName(StaffProfile s) => s.DisplayNameDerived != true;

    public static void ApplyPrivate(StaffProfile s, CleanStaffPrivate p)
    {
        s.Phone = p.Phone;
        s.Email = p.Email;
        s.DateOfBirth = p.DateOfBirth;
        s.EmergencyContactName = p.EmergencyName;
        s.EmergencyContactRelationship = p.EmergencyRelationship;
        s.EmergencyContactPhone = p.EmergencyPhone;
    }

    private static string? Trimmed(string? v) => v?.Trim() is { Length: > 0 } t ? t : null;

    private static string Required(Dictionary<string, string> errors, string field, string label, string? value, int max)
    {
        var v = Trimmed(value);
        if (v is null) { errors[field] = $"{label} is required."; return ""; }
        if (v.Length > max) { errors[field] = $"{label} must be {max} characters or fewer."; return ""; }
        return v;
    }

    private static string? Optional(Dictionary<string, string> errors, string field, string label, string? value, int max)
    {
        var v = Trimmed(value);
        if (v is not null && v.Length > max) { errors[field] = $"{label} must be {max} characters or fewer."; return null; }
        return v;
    }
}
