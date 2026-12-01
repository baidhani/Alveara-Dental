using Microsoft.Extensions.FileProviders;

namespace Alveara.Api.Architecture.Hosting;

/// <summary>
/// ALV-N027 S3-11 (A4 R03 F6, Addendum 02 Revision 4, approved R04 2026-11-30; U-075): which requests the built client's page (index.html) may answer.
/// </summary>
public static class ClientShellPaths
{
    /// <summary>
    /// The exact ASP.NET Core <c>nonfile</c> rule (the negation of <c>FileNameRouteConstraint</c>) on the FINAL URL segment: file-like when that segment
    /// contains a dot followed, somewhere after it, by at least one character that is not a dot. "/route" and "/route." are not file-like;
    /// "/route.name.", "/.well-known" and "/assets/missing.js" are; "/folder.name/route" is not (only the final segment counts).
    /// </summary>
    public static bool IsFileLike(PathString path)
    {
        var value = path.Value ?? "";
        var segment = value[(value.LastIndexOf('/') + 1)..];
        var dot = segment.IndexOf('.');
        if (dot < 0) return false;
        for (var i = dot + 1; i < segment.Length; i++)
            if (segment[i] != '.') return true;
        return false;
    }

    /// <summary>/api, /api/ and /api/... in any letter case: never answered by the client page.</summary>
    public static bool IsApiSpace(PathString path) => path.StartsWithSegments("/api", StringComparison.OrdinalIgnoreCase);
}

/// <summary>
/// ALV-N027 F6 Addendum 02 Revision 4: serves the client page for a GET or HEAD that routing matched to NO endpoint (a 405 is an endpoint, so it passes
/// through), outside the API space, and not file-like. It adds no endpoint, so every API answer is the same with and without a client build.
/// index.html is looked up per request: if it is gone the request continues to the ordinary 404. GET sends the file with the request's abort token;
/// HEAD sends the same headers and no body. Range, ETag, Last-Modified and 304 are deliberately not offered for the page (approved, R04 Q1).
/// </summary>
public sealed class ClientShellMiddleware(RequestDelegate next, IFileProvider clientFiles)
{
    public async Task InvokeAsync(HttpContext context)
    {
        var request = context.Request;
        var eligible = context.GetEndpoint() is null
            && (HttpMethods.IsGet(request.Method) || HttpMethods.IsHead(request.Method))
            && !ClientShellPaths.IsApiSpace(request.Path)
            && !ClientShellPaths.IsFileLike(request.Path);
        var page = eligible ? clientFiles.GetFileInfo("index.html") : null;
        if (page is null || !page.Exists || page.IsDirectory)
        {
            await next(context);
            return;
        }
        context.Response.StatusCode = StatusCodes.Status200OK;
        context.Response.ContentType = "text/html; charset=utf-8";
        context.Response.ContentLength = page.Length;
        if (HttpMethods.IsHead(request.Method)) return;
        await context.Response.SendFileAsync(page, context.RequestAborted);
    }
}
