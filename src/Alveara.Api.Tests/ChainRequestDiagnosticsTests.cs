using System.Text.Json;
using Alveara.Api.ChainHost;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.Routing.Patterns;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N028 Amendment A-H1 (review condition 2): the chain host's server-side walkthrough diagnostics write the route template, status, duration, abort and
/// exception class of each /api request, and never a path value, query string, header, cookie, body or exception message. Synthetic controls: a non-2xx answer,
/// a thrown exception (rethrown unchanged), an exception the product handled, a client abort, an unmatched route, a malformed marker, a non-API request.
/// </summary>
public sealed class ChainRequestDiagnosticsTests : IDisposable
{
    private readonly string _file = Path.Combine(Path.GetTempPath(), $"alv-reqdiag-{Guid.NewGuid():N}.jsonl");
    private const string PatientId = "3f2b8c1e-0d4a-4b6e-9a51-7c2d9e8f1a23";

    public void Dispose() { if (File.Exists(_file)) File.Delete(_file); }

    private static DefaultHttpContext Context(string method, string path, string? query = null, string? marker = null, string? template = null)
    {
        var c = new DefaultHttpContext();
        c.Request.Method = method;
        c.Request.Path = path;
        if (query is not null) c.Request.QueryString = new QueryString(query);
        if (marker is not null) c.Request.Headers["X-Alv-Diag"] = marker;
        c.Request.Headers.Cookie = "alv.session=secret-cookie-value";
        c.Request.Headers.Authorization = "Bearer secret-token-value";
        if (template is not null) c.SetEndpoint(new RouteEndpoint(_ => Task.CompletedTask, RoutePatternFactory.Parse(template), 0, EndpointMetadataCollection.Empty, "test"));
        return c;
    }

    private async Task<(JsonElement Line, string Raw)> Run(HttpContext c, RequestDelegate next)
    {
        var m = new RequestDiagnosticsMiddleware(next, new RequestDiagnosticsLog(_file));
        try { await m.InvokeAsync(c); } catch (InvalidOperationException) { }   // the control's own exception, asserted where it matters
        var raw = File.ReadAllText(_file);
        return (JsonDocument.Parse(raw.Trim().Split('\n').Last()).RootElement, raw);
    }

    private static void NoValues(string raw)
    {
        Assert.DoesNotContain(PatientId, raw);
        Assert.DoesNotContain("smith", raw, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("secret", raw);
        Assert.DoesNotContain("boom message", raw);
    }

    [Fact]
    public async Task NonSuccessAnswer_RecordsTemplateStatusAndMarker_NoValues()
    {
        var c = Context("GET", $"/api/patients/{PatientId}", "?name=smith", "ab12cd34.ctx3", "api/patients/{id:guid}");
        var (line, raw) = await Run(c, ctx => { ctx.Response.StatusCode = 404; return Task.CompletedTask; });
        Assert.Equal("/api/patients/{id:guid}", line.GetProperty("route").GetString());
        Assert.Equal(404, line.GetProperty("status").GetInt32());
        Assert.Equal("ab12cd34.ctx3", line.GetProperty("walk").GetString());
        Assert.Equal("GET", line.GetProperty("method").GetString());
        Assert.Equal(JsonValueKind.Null, line.GetProperty("exception").ValueKind);
        NoValues(raw);
    }

    [Fact]
    public async Task ThrownException_IsRethrownUnchanged_AndOnlyItsClassIsRecorded()
    {
        var c = Context("POST", "/api/patients", template: "api/patients");
        var m = new RequestDiagnosticsMiddleware(_ => throw new InvalidOperationException("boom message for smith"), new RequestDiagnosticsLog(_file));
        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() => m.InvokeAsync(c));
        Assert.Equal("boom message for smith", ex.Message);
        var raw = File.ReadAllText(_file);
        var line = JsonDocument.Parse(raw.Trim()).RootElement;
        Assert.Equal("System.InvalidOperationException", line.GetProperty("exception").GetString());
        Assert.Equal(500, line.GetProperty("status").GetInt32());
        Assert.False(line.GetProperty("responseStarted").GetBoolean());
        NoValues(raw);
    }

    [Fact]
    public async Task ExceptionHandledInsideTheApplication_RecordsItsClass()
    {
        var c = Context("GET", "/api/calendar/day", template: "api/calendar/day");
        var (line, raw) = await Run(c, ctx =>
        {
            ctx.Features.Set<IExceptionHandlerFeature>(new ExceptionHandlerFeature { Error = new TimeoutException("boom message"), Path = "/api/calendar/day" });
            ctx.Response.StatusCode = 500;
            return Task.CompletedTask;
        });
        Assert.Equal("System.TimeoutException", line.GetProperty("exception").GetString());
        Assert.Equal(500, line.GetProperty("status").GetInt32());
        NoValues(raw);
    }

    [Fact]
    public async Task ClientAbort_IsRecorded()
    {
        var c = Context("GET", "/api/flow/today", template: "api/flow/today");
        var lifetime = new CancellationTokenSource();
        c.Features.Set<IHttpRequestLifetimeFeature>(new HttpRequestLifetimeFeature { RequestAborted = lifetime.Token });
        var (line, _) = await Run(c, _ => { lifetime.Cancel(); return Task.CompletedTask; });
        Assert.True(line.GetProperty("aborted").GetBoolean());
    }

    [Fact]
    public async Task UnmatchedRoute_FailsClosed_NoPathWritten()
    {
        var c = Context("GET", $"/api/unknown/{PatientId}/smith");
        var (line, raw) = await Run(c, ctx => { ctx.Response.StatusCode = 404; return Task.CompletedTask; });
        Assert.Equal("(no endpoint)", line.GetProperty("route").GetString());
        NoValues(raw);
    }

    [Theory]
    [InlineData("Smith.ctx1")]
    [InlineData("ab12cd34 ctx1")]
    [InlineData("ab12cd34.ctx1.x.y")]
    [InlineData("ab12cd34.ctx1;name=smith")]
    public async Task MalformedMarker_IsNotWritten(string marker)
    {
        var c = Context("GET", "/api/health", marker: marker, template: "api/health");
        var (line, raw) = await Run(c, _ => Task.CompletedTask);
        Assert.Equal("-", line.GetProperty("walk").GetString());
        NoValues(raw);
    }

    [Fact]
    public async Task NonApiRequest_IsNotRecorded()
    {
        var m = new RequestDiagnosticsMiddleware(_ => Task.CompletedTask, new RequestDiagnosticsLog(_file));
        await m.InvokeAsync(Context("GET", "/assets/index-abc.js"));
        Assert.False(File.Exists(_file));
    }

    [Fact]
    public async Task UnwritableLog_NeverChangesTheRequest()
    {
        var log = new RequestDiagnosticsLog(Path.Combine(Path.GetTempPath(), $"alv-missing-{Guid.NewGuid():N}", "x.jsonl"));
        var m = new RequestDiagnosticsMiddleware(ctx => { ctx.Response.StatusCode = 204; return Task.CompletedTask; }, log);
        var c = Context("DELETE", "/api/x", template: "api/x");
        await m.InvokeAsync(c);
        Assert.Equal(204, c.Response.StatusCode);
        Assert.Equal(1, log.DroppedWrites);
    }
}
