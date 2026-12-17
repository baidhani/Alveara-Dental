using System.Diagnostics;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;

namespace Alveara.Api.ChainHost;

/// <summary>
/// ALV-N028 Amendment A-H1 (owner approval 2026-12-15; independent review condition 2): the server's side of the walkthrough failure diagnostics, added by this
/// test host only (nothing in <c>Alveara.Api</c> changes). With <c>CHAIN_REQUEST_LOG</c> set (the walkthrough runner sets it to a run-local temporary file and keeps
/// the file only when the walkthrough fails), every <c>/api</c> request appends one JSON line: when it was received (machine UTC), the walkthrough's correlation
/// marker (<c>X-Alv-Diag</c>, kept only when it has the marker's shape), the method, the matched route TEMPLATE (never the path: an unmatched request is
/// <c>(no endpoint)</c>), the status, the duration, whether the response had started, whether the client aborted, and the exception CLASS when one was thrown
/// or handled. No path values, query string, headers, cookies, bodies or exception messages are written.
/// Failure handling: a write that fails is dropped (diagnostics never change a request's outcome); the request's own exception is always rethrown unchanged.
/// </summary>
public sealed class RequestDiagnosticsLog
{
    public const string EnvironmentVariable = "CHAIN_REQUEST_LOG";
    private readonly string _path;
    private readonly object _gate = new();
    private int _droppedWrites;

    public RequestDiagnosticsLog(string path) => _path = path;

    public static RequestDiagnosticsLog? FromEnvironment() =>
        Environment.GetEnvironmentVariable(EnvironmentVariable) is { Length: > 0 } path ? new RequestDiagnosticsLog(path) : null;

    public int DroppedWrites => _droppedWrites;

    public void Write(RequestDiagnosticsEntry entry)
    {
        var line = JsonSerializer.Serialize(entry, RequestDiagnosticsEntry.JsonOptions) + "\n";
        try { lock (_gate) File.AppendAllText(_path, line); }
        catch (IOException) { Interlocked.Increment(ref _droppedWrites); }        // diagnostics must never fail the request
        catch (UnauthorizedAccessException) { Interlocked.Increment(ref _droppedWrites); }
    }
}

public sealed record RequestDiagnosticsEntry(
    string AtUtc, string Walk, string Method, string Route, int Status, long Ms, bool ResponseStarted, bool Aborted, string? Exception)
{
    internal static readonly JsonSerializerOptions JsonOptions = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
}

public sealed partial class RequestDiagnosticsMiddleware(RequestDelegate next, RequestDiagnosticsLog log)
{
    private static readonly HashSet<string> Methods = new(StringComparer.Ordinal) { "GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS" };

    [GeneratedRegex("^[a-z0-9]{1,16}(\\.[a-z0-9]{1,16}){0,2}$")]
    private static partial Regex MarkerShape();

    /// <summary>The marker as sent, only when it has the marker's shape; otherwise "-" (fail closed: an unexpected value is never written).</summary>
    public static string Marker(HttpRequest request) =>
        request.Headers["X-Alv-Diag"].ToString() is { Length: > 0 } value && MarkerShape().IsMatch(value) ? value : "-";

    /// <summary>The matched route template, never the request path: values cannot appear in a template.</summary>
    public static string Route(HttpContext context) =>
        context.GetEndpoint() is RouteEndpoint { RoutePattern.RawText: { } raw } ? "/" + raw.TrimStart('/') : "(no endpoint)";

    public async Task InvokeAsync(HttpContext context)
    {
        if (!context.Request.Path.StartsWithSegments("/api")) { await next(context); return; }
        var received = DateTimeOffset.UtcNow;                    // machine time, not the practice clock: it lines up with the browser's lines
        var watch = Stopwatch.StartNew();
        string? thrown = null;
        try { await next(context); }
        catch (Exception ex) { thrown = ex.GetType().FullName; throw; }
        finally
        {
            var handled = context.Features.Get<IExceptionHandlerFeature>()?.Error?.GetType().FullName;
            var method = Methods.Contains(context.Request.Method) ? context.Request.Method : "OTHER";
            var status = thrown is not null && !context.Response.HasStarted ? 500 : context.Response.StatusCode;
            log.Write(new RequestDiagnosticsEntry(received.ToString("O"), Marker(context.Request), method, Route(context), status, watch.ElapsedMilliseconds,
                context.Response.HasStarted, context.RequestAborted.IsCancellationRequested, thrown ?? handled));
        }
    }
}

/// <summary>Puts <see cref="RequestDiagnosticsMiddleware"/> first in the pipeline, so it sees every request and the final status.</summary>
public sealed class RequestDiagnosticsStartupFilter : IStartupFilter
{
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
    {
        app.UseMiddleware<RequestDiagnosticsMiddleware>();
        next(app);
    };
}
