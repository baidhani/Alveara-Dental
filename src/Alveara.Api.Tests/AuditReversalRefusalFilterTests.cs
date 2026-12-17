using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
using Alveara.Api.Architecture.Billing;
using Alveara.Api.Data;

namespace Alveara.Api.Tests;

/// <summary>
/// U-146 (ALV-N028 Stage 2 R23 Window 1, B01): the reversal-refusal audit filter reads the actor's role from the account row. When that lookup fails (here: the context is
/// already disposed, so the first query throws), the filter logs the failure and the caller still gets the permission filter's 403, unchanged and without an exception.
/// No database is created: the context never opens a connection.
/// </summary>
public class AuditReversalRefusalFilterTests
{
    [Fact]
    public async Task A_failed_audit_lookup_leaves_the_callers_403_intact()
    {
        var db = new AlveraDbContext(new DbContextOptionsBuilder<AlveraDbContext>().UseSqlServer("Server=.;Database=AuditReversalRefusalFilterNeverOpened;Trusted_Connection=True").Options);
        await db.DisposeAsync();
        var services = new ServiceCollection().AddSingleton(db).AddLogging().BuildServiceProvider();

        var http = new DefaultHttpContext { RequestServices = services };
        http.User = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, Guid.NewGuid().ToString()), new Claim(ClaimTypes.Role, "FrontDesk")], "test"));
        var route = new RouteData();
        route.Values["patientId"] = Guid.NewGuid().ToString();
        var actionContext = new ActionContext(http, route, new ActionDescriptor());
        var executing = new ActionExecutingContext(actionContext, [], new Dictionary<string, object?>(), controller: new object());
        var forbidden = new ObjectResult("forbidden") { StatusCode = StatusCodes.Status403Forbidden };
        var executed = new ActionExecutedContext(actionContext, [], controller: new object()) { Result = forbidden };

        await new AuditReversalRefusalAttribute().OnActionExecutionAsync(executing, () => Task.FromResult(executed));   // must not throw

        Assert.Same(forbidden, executed.Result);
        Assert.Equal(StatusCodes.Status403Forbidden, ((ObjectResult)executed.Result!).StatusCode);
        Assert.Null(executed.Exception);
    }

    /// <summary>U-146 (owner condition): a SQL read failure in the audit lookup (here a real <see cref="Microsoft.Data.SqlClient.SqlException"/> from a closed local port,
    /// 2 s connect timeout, nothing created) is logged and the caller still gets the same 403.</summary>
    [Fact]
    public async Task A_sql_failure_in_the_audit_lookup_leaves_the_callers_403_intact()
    {
        await using var db = new AlveraDbContext(new DbContextOptionsBuilder<AlveraDbContext>()
            .UseSqlServer("Server=tcp:127.0.0.1,1;Database=AuditReversalRefusalFilterNeverOpened;Integrated Security=true;TrustServerCertificate=true;Connect Timeout=2").Options);
        var (executing, executed, forbidden) = Contexts(db);

        await new AuditReversalRefusalAttribute().OnActionExecutionAsync(executing, () => Task.FromResult(executed));   // must not throw

        Assert.Same(forbidden, executed.Result);
        Assert.Equal(StatusCodes.Status403Forbidden, ((ObjectResult)executed.Result!).StatusCode);
        Assert.Null(executed.Exception);
    }

    private static (ActionExecutingContext, ActionExecutedContext, ObjectResult) Contexts(AlveraDbContext db)
    {
        var services = new ServiceCollection().AddSingleton(db).AddLogging().BuildServiceProvider();
        var http = new DefaultHttpContext { RequestServices = services };
        http.User = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, Guid.NewGuid().ToString()), new Claim(ClaimTypes.Role, "FrontDesk")], "test"));
        var route = new RouteData();
        route.Values["patientId"] = Guid.NewGuid().ToString();
        var actionContext = new ActionContext(http, route, new ActionDescriptor());
        var forbidden = new ObjectResult("forbidden") { StatusCode = StatusCodes.Status403Forbidden };
        return (new ActionExecutingContext(actionContext, [], new Dictionary<string, object?>(), controller: new object()),
                new ActionExecutedContext(actionContext, [], controller: new object()) { Result = forbidden }, forbidden);
    }
}
