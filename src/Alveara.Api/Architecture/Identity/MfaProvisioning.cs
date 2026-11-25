using QRCoder;

namespace Alveara.Api.Architecture.Identity;

/// <summary>
/// ALV-N030-C02 Stage 1 (U-050; brief section 19.3): the authenticator provisioning link and its QR picture, built locally.
/// <list type="bullet">
/// <item><see cref="BuildUri"/>: <c>otpauth://totp/DentalKeep:&lt;username&gt;?secret=..&amp;issuer=DentalKeep&amp;algorithm=SHA1&amp;digits=6&amp;period=30</c>.
/// The label parts and the issuer are percent-encoded (RFC 3986 unreserved set), so no username can change the link's meaning. Digits and period
/// come from <see cref="Totp"/>'s own constants, so the link always describes the codes the server verifies.</item>
/// <item><see cref="BuildQrSvg"/>: QRCoder's matrix and SVG renderer only, with string colours (19.1c): no type from the drawing library QRCoder brings in, no bitmap renderer,
/// no logo, no online service. The SVG holds shapes only (a background rect and one path).</item>
/// </list>
/// The secret, the link and the SVG are never logged or audited by this class or its caller (19.3 item 4).
/// Failure: QRCoder throwing (a defect path; usernames are length-limited) surfaces as <see cref="QrGenerationException"/>, which the route logs and
/// answers with 500; no partial picture is returned.
/// </summary>
public static class MfaProvisioning
{
    public const string Issuer = "DentalKeep";

    public static string BuildUri(string username, string base32Secret)
    {
        if (string.IsNullOrWhiteSpace(username)) throw new ArgumentException("A username is required.", nameof(username));
        if (string.IsNullOrWhiteSpace(base32Secret)) throw new ArgumentException("A secret is required.", nameof(base32Secret));

        var secret = base32Secret.Trim().TrimEnd('=').ToUpperInvariant();
        var issuer = Uri.EscapeDataString(Issuer);
        var label = issuer + ":" + Uri.EscapeDataString(username);
        return $"otpauth://totp/{label}?secret={secret}&issuer={issuer}&algorithm=SHA1&digits={Totp.CodeDigits}&period={Totp.CodeStepSeconds}";
    }

    public static string BuildQrSvg(string otpauthUri)
    {
        if (string.IsNullOrWhiteSpace(otpauthUri)) throw new ArgumentException("A provisioning link is required.", nameof(otpauthUri));
        try
        {
            using var generator = new QRCodeGenerator();
            using var data = generator.CreateQrCode(otpauthUri, QRCodeGenerator.ECCLevel.M);
            return new SvgQRCode(data).GetGraphic(
                pixelsPerModule: 4, darkColorHex: "#000000", lightColorHex: "#ffffff",
                drawQuietZones: true, sizingMode: SvgQRCode.SizingMode.ViewBoxAttribute);
        }
        catch (Exception ex) when (ex is QRCoder.Exceptions.DataTooLongException or ArgumentException or InvalidOperationException)
        {
            throw new QrGenerationException(ex);
        }
    }

    /// <summary>Test seam (S42a): QRCoder's module matrix for the link, without any rendering. True is a dark module; the quiet zone is included.</summary>
    internal static bool[,] BuildMatrixForTests(string otpauthUri)
    {
        using var generator = new QRCodeGenerator();
        using var data = generator.CreateQrCode(otpauthUri, QRCodeGenerator.ECCLevel.M);
        var size = data.ModuleMatrix.Count;
        var matrix = new bool[size, size];
        for (var y = 0; y < size; y++)
            for (var x = 0; x < size; x++)
                matrix[y, x] = data.ModuleMatrix[y][x];
        return matrix;
    }
}

/// <summary>QRCoder could not build the picture. Carries the class name only; the link (which holds the secret) is never in the message.</summary>
public sealed class QrGenerationException(Exception inner) : Exception("The QR code could not be generated.", inner);
