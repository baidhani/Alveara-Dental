using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Auditing;
using Alveara.Api.Data;

namespace Alveara.Api.Architecture.Billing;

/// <summary>
/// ALV-N032 S3 (brief rev2 section 8.3, decision D-8): the reversal route's permission refusal is audited. The route keeps its own <c>RequirePermission(ManageBilling)</c>
/// filter unchanged; this filter runs before it (lower order), lets it decide, and when the result is a 403 records one <see cref="NoShowFeeAuditEvents.ReversalRefused"/>
/// entry: the actor, the account (or the patient id when no account exists) and the entry number asked for - no amounts, no names. The global permission filter is not changed.
/// The actor's role in the audit text comes from their account row (U-146). Failure modes: an account, role or audit lookup (including a SQL read failure) or an audit save that fails is logged with its error class and the 403 still goes back (the refusal itself must not turn into a 500).
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class AuditReversalRefusalAttribute : Attribute, IAsyncActionFilter, IOrderedFilter
{
    public int Order => -100;

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var done = await next();
        if (done.Result is not ObjectResult { StatusCode: StatusCodes.Status403Forbidden }) return;
        if (!Guid.TryParse(context.HttpContext.User.FindFirstValue(ClaimTypes.NameIdentifier), out var actor)) return;
        var patientId = context.RouteData.Values.TryGetValue("patientId", out var p) && Guid.TryParse(p?.ToString(), out var pid) ? pid : Guid.Empty;
        var entry = context.ActionArguments.Values.OfType<Controllers.ReversalRequest>().FirstOrDefault()?.EntryNumber;
        var services = context.HttpContext.RequestServices;
        try
        {
            var db = services.GetRequiredService<AlveraDbContext>();
            var accountId = await db.BillingAccounts.AsNoTracking().Where(a => a.PatientId == patientId).Select(a => (Guid?)a.Id).FirstOrDefaultAsync(context.HttpContext.RequestAborted);
            // U-146: the role for the audit text is read from the actor's account row, not from the role claim, so the only filters that read the role claim stay the two
            // permission attributes (AuthorizationArchitectureTests). The permission filter has already decided; this lookup changes nothing but the audit text.
            var role = (await db.UserAccounts.AsNoTracking().Where(u => u.Id == actor).Select(u => (Identity.Role?)u.Role).FirstOrDefaultAsync(context.HttpContext.RequestAborted))?.ToString() ?? "unknown";
            AuditService.Record(db, NoShowFeeAuditEvents.ReversalRefused, accountId is null ? "Patient" : nameof(BillingAccount), accountId ?? patientId, actor,
                $"A reversal of entry {(entry is int n ? n.ToString(System.Globalization.CultureInfo.InvariantCulture) : "(none)")} by a {role} was refused: ManageBilling required.");
            await db.SaveChangesAsync(context.HttpContext.RequestAborted);
        }
        catch (Exception ex) when (ex is DbUpdateException or Microsoft.Data.SqlClient.SqlException or InvalidOperationException or OperationCanceledException)
        {
            services.GetService<ILogger<AuditReversalRefusalAttribute>>()?.LogError("billing_reversal_refusal_audit_failed error_class={ErrorClass}", ex.GetType().Name);
        }
    }
}
