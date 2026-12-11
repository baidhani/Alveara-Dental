using Alveara.Api.Architecture.Imaging;

namespace Alveara.Api.Architecture.LoginPresentation;

/// <summary>A refused upload: a stable code for the API and a plain message for the administrator.</summary>
public sealed class LoginBackgroundRefusedException(string code, string message, int statusCode = 400) : Exception(message)
{
    public string Code { get; } = code;
    public int StatusCode { get; } = statusCode;
}

/// <summary>The server-generated derivative: only these bytes are ever stored or served.</summary>
public sealed record LoginBackgroundDerivative(byte[] Bytes, string ContentType, string Extension, int Width, int Height, string Sha256);

/// <summary>
/// ALV-N020-C01 (review corrections 1 and 2): a login background derivative. The checks and the re-encode live in the shared
/// <see cref="ImageDerivativePipeline"/> since ALV-N035; this class keeps the login background's exact limits, codes, messages and status codes.
/// </summary>
public static class LoginBackgroundPipeline
{
    public const int MaxInputBytes = 5 * 1024 * 1024;
    public const int MinSide = 256;
    public const int MaxSide = 4096;
    public const long MaxTotalPixels = 4096L * 4096L;
    public const int MaxDerivativeLongSide = 2560;
    public const int JpegQuality = 90;

    private static readonly ImageDerivativeOptions Options = new(MaxInputBytes, MinSide, MaxSide, MaxTotalPixels, MaxDerivativeLongSide, JpegQuality,
        "Animated images cannot be used as a background.");

    public static bool IsAnimatedPng(ReadOnlySpan<byte> png)
    {
        try
        {
            return ImageDerivativePipeline.IsAnimatedPng(png);
        }
        catch (ImageRefusedException ex)
        {
            throw Translate(ex);
        }
    }

    public static LoginBackgroundDerivative Process(byte[] input, string? fileName)
    {
        try
        {
            var d = ImageDerivativePipeline.Process(input, fileName, Options);
            return new LoginBackgroundDerivative(d.Bytes, d.ContentType, d.Extension, d.Width, d.Height, d.Sha256);
        }
        catch (ImageRefusedException ex)
        {
            throw Translate(ex);
        }
    }

    private static LoginBackgroundRefusedException Translate(ImageRefusedException ex) => new(ex.Kind switch
    {
        ImageRefusal.Empty => "background_empty",
        ImageRefusal.TooLarge => "background_too_large",
        ImageRefusal.TypeRefused => "background_type_refused",
        ImageRefusal.TypeMismatch => "background_type_mismatch",
        ImageRefusal.Animated => "background_animated_refused",
        ImageRefusal.Dimensions => "background_dimensions",
        ImageRefusal.TooManyPixels => "background_too_many_pixels",
        _ => "background_unreadable",
    }, ex.Message, ex.StatusCode);
}
