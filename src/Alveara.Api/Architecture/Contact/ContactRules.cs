namespace Alveara.Api.Architecture.Contact;

/// <summary>
/// ALV-N035: the phone and email shape rules shared by patient registration and staff profiles. Extracted from <c>PatientInput</c> without any change:
/// a phone needs at least <see cref="MinPhoneDigits"/> digits; an email looks like name@example.com.
/// </summary>
public static class ContactRules
{
    public const int MinPhoneDigits = 7;
    public const int MaxPhoneLength = 40;
    public const int MaxEmailLength = 200;

    public static string DigitsOf(string value) => new(value.Where(char.IsDigit).ToArray());

    public static bool HasEnoughPhoneDigits(string phone) => DigitsOf(phone).Length >= MinPhoneDigits;

    public static bool LooksLikeEmail(string value)
    {
        var at = value.IndexOf('@');
        return at > 0 && at == value.LastIndexOf('@') && value.IndexOf('.', at) > at + 1 && !value.EndsWith('.') && !value.Contains(' ');
    }
}
