using System.Security.Cryptography;
using SkiaSharp;
using Alveara.Api.Architecture.Documents;

namespace Alveara.Api.Architecture.Imaging;

/// <summary>Why an image was refused. Each caller maps the kind to its own stable code (login backgrounds: <c>background_*</c>; staff photos: <c>photo_*</c>).</summary>
public enum ImageRefusal { Empty, TooLarge, TypeRefused, TypeMismatch, Animated, Unreadable, Dimensions, TooManyPixels }

public sealed class ImageRefusedException(ImageRefusal kind, string message, int statusCode) : Exception(message)
{
    public ImageRefusal Kind { get; } = kind;
    public int StatusCode { get; } = statusCode;
}

/// <summary>The limits of one use of the pipeline.</summary>
public sealed record ImageDerivativeOptions(int MaxInputBytes, int MinSide, int MaxSide, long MaxTotalPixels, int MaxDerivativeLongSide, int JpegQuality, string AnimatedMessage);

/// <summary>The server-generated derivative: only these bytes are ever stored or served.</summary>
public sealed record ImageDerivative(byte[] Bytes, string ContentType, string Extension, int Width, int Height, string Sha256);

/// <summary>
/// ALV-N020-C01 (review corrections 1 and 2), shared by ALV-N035 (brief section 6): turns an upload into a clean derivative, or refuses it. Order: size cap;
/// content-detected type (PNG or JPEG only, extension must agree; SVG, GIF, WebP and everything else refused before any decoder runs); header-only dimension,
/// total-pixel and frame checks with SkiaSharp's codec (nothing decoded yet); a bounded decode of exactly those pixels into sRGB; a fresh encode of the pixels
/// only (PNG stays PNG, JPEG becomes JPEG at the configured quality), scaled down when the long side exceeds the configured limit. No metadata is copied from
/// the input; the original bytes are never kept. Decoding is synchronous and bounded by the pixel limit, so it cannot run unbounded.
/// </summary>
public static class ImageDerivativePipeline
{
    private const string UnreadableMessage = "The image could not be read. It may be damaged or incomplete.";
    private const string TypeMessage = "Only PNG and JPEG images can be added (not SVG, GIF, WebP or other files).";

    /// <summary>
    /// An APNG carries an "acTL" chunk before its first image data. SkiaSharp's PNG decoder would quietly read only the first frame, so the chunk list is walked
    /// here (bounded: chunk lengths are checked against the buffer) and an animation is refused rather than flattened. A broken chunk structure is unreadable.
    /// </summary>
    public static bool IsAnimatedPng(ReadOnlySpan<byte> png)
    {
        var at = 8;                                                                                         // after the signature
        while (at + 8 <= png.Length)
        {
            var length = System.Buffers.Binary.BinaryPrimitives.ReadUInt32BigEndian(png.Slice(at, 4));
            var type = png.Slice(at + 4, 4);
            if (type.SequenceEqual("acTL"u8)) return true;
            if (type.SequenceEqual("IDAT"u8) || type.SequenceEqual("IEND"u8)) return false;                  // acTL must come before the image data
            if (length > (uint)(png.Length - at - 12)) throw new ImageRefusedException(ImageRefusal.Unreadable, UnreadableMessage, 400);
            at += 12 + (int)length;                                                                         // length + type + data + CRC
        }
        return false;
    }

    public static ImageDerivative Process(byte[] input, string? fileName, ImageDerivativeOptions o)
    {
        if (input.Length == 0) throw new ImageRefusedException(ImageRefusal.Empty, "The file is empty.", 400);
        if (input.Length > o.MaxInputBytes)
            throw new ImageRefusedException(ImageRefusal.TooLarge, $"The image can be at most {o.MaxInputBytes / (1024 * 1024)} MB.", 413);

        var detected = DocumentFileRules.DetectContent(input.AsSpan(0, Math.Min(input.Length, 1024)));
        if (detected is not (DetectedContent.Png or DetectedContent.Jpeg)) throw new ImageRefusedException(ImageRefusal.TypeRefused, TypeMessage, 415);
        var claimed = Path.GetExtension(fileName ?? string.Empty).TrimStart('.').ToLowerInvariant() switch
        {
            "png" => DetectedContent.Png,
            "jpg" or "jpeg" => DetectedContent.Jpeg,
            _ => DetectedContent.Unknown,
        };
        if (claimed != detected)
            throw new ImageRefusedException(ImageRefusal.TypeMismatch, "The file name must end in .png, .jpg or .jpeg and match the image's real type.", 415);

        if (detected == DetectedContent.Png && IsAnimatedPng(input)) throw new ImageRefusedException(ImageRefusal.Animated, o.AnimatedMessage, 400);

        using var data = SKData.CreateCopy(input);
        using var codec = SKCodec.Create(data) ?? throw new ImageRefusedException(ImageRefusal.Unreadable, UnreadableMessage, 400);
        var info = codec.Info;
        if (codec.EncodedFormat is not (SKEncodedImageFormat.Png or SKEncodedImageFormat.Jpeg)) throw new ImageRefusedException(ImageRefusal.TypeRefused, TypeMessage, 415);
        if (info.Width < o.MinSide || info.Height < o.MinSide || info.Width > o.MaxSide || info.Height > o.MaxSide)
            throw new ImageRefusedException(ImageRefusal.Dimensions, $"Each side must be between {o.MinSide} and {o.MaxSide:N0} pixels.", 400);
        if ((long)info.Width * info.Height > o.MaxTotalPixels) throw new ImageRefusedException(ImageRefusal.TooManyPixels, "The image has too many pixels.", 400);
        if (codec.FrameCount > 1) throw new ImageRefusedException(ImageRefusal.Animated, o.AnimatedMessage, 400);

        var opaque = detected == DetectedContent.Jpeg;
        var decodeInfo = new SKImageInfo(info.Width, info.Height, SKColorType.Rgba8888, opaque ? SKAlphaType.Opaque : SKAlphaType.Unpremul, SKColorSpace.CreateSrgb());
        using var decoded = new SKBitmap(decodeInfo);
        if (codec.GetPixels(decodeInfo, decoded.GetPixels()) != SKCodecResult.Success) throw new ImageRefusedException(ImageRefusal.Unreadable, UnreadableMessage, 400);

        var bitmap = decoded;
        SKBitmap? scaled = null;
        try
        {
            var longSide = Math.Max(info.Width, info.Height);
            if (longSide > o.MaxDerivativeLongSide)
            {
                var factor = (double)o.MaxDerivativeLongSide / longSide;
                var target = decodeInfo.WithSize(Math.Max(1, (int)Math.Round(info.Width * factor)), Math.Max(1, (int)Math.Round(info.Height * factor)));
                scaled = decoded.Resize(target, new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.Linear))
                    ?? throw new ImageRefusedException(ImageRefusal.Unreadable, "The image could not be processed.", 400);
                bitmap = scaled;
            }

            using var image = SKImage.FromBitmap(bitmap);
            using var encoded = opaque ? image.Encode(SKEncodedImageFormat.Jpeg, o.JpegQuality) : image.Encode(SKEncodedImageFormat.Png, 100);
            if (encoded is null) throw new ImageRefusedException(ImageRefusal.Unreadable, "The image could not be processed.", 400);
            var bytes = encoded.ToArray();
            return new ImageDerivative(bytes, opaque ? "image/jpeg" : "image/png", opaque ? "jpg" : "png", bitmap.Width, bitmap.Height,
                Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant());
        }
        finally
        {
            scaled?.Dispose();
        }
    }
}
