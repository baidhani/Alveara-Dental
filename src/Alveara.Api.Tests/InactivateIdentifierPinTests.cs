using System.Reflection;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Documents;
using Alveara.Api.Architecture.LoginPresentation;
using Alveara.Api.Architecture.Notifications;
using Alveara.Api.Architecture.Procedures;
using Alveara.Api.Controllers;
using Microsoft.AspNetCore.Mvc;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 6 Part F (PD-34; owner 2026-12-03): the screens now say "Deactivate", "Deactivated" and "Inactive", but the API routes, audit event names, stored values and notification keys
/// stay exactly as they were. Every expected value is the LITERAL pre-change string (never the constant itself), so renaming any of them fails here. Pure: no database.
/// </summary>
public class InactivateIdentifierPinTests
{
    [Fact]
    public void Audit_event_names_are_unchanged()
    {
        Assert.Equal("ConfigurationInactivated", ConfigurationAuditEvents.Inactivated);
        Assert.Equal("StaffLoginDisabledOnInactivation", ConfigurationAuditEvents.StaffLoginDisabledOnInactivation);
        Assert.Equal("StaffInactivationFailed", ConfigurationAuditEvents.StaffInactivationFailed);
        Assert.Equal("LoginBackgroundInactivated", LoginPresentationAuditEvents.BackgroundInactivated);
    }

    [Fact]
    public void Stored_values_and_notification_keys_are_unchanged()
    {
        Assert.Equal("Inactivated", DocumentEventKinds.Inactivated);
        Assert.Equal("Inactive", DocumentStatuses.Inactive);
        Assert.Equal("Inactivated", ProcedureChanges.Inactivated);
        Assert.Equal("staff.inactivation_failed", NotificationKinds.StaffInactivationFailed);
        var id = Guid.Parse("0123456789abcdef0123456789abcdef");
        Assert.Equal("StaffInactivationFailed:0123456789abcdef0123456789abcdef", InAppStaffInactivationAlert.SourceKeyFor(id));
    }

    [Theory]
    [InlineData(typeof(DocumentsController), "api/documents/{documentId:guid}/inactivate")]
    [InlineData(typeof(ProceduresController), "api/procedures/{id:guid}/inactivate")]
    public void The_inactivate_routes_are_unchanged(Type controller, string route)
    {
        var action = controller.GetMethod("Inactivate", BindingFlags.Public | BindingFlags.Instance);
        Assert.NotNull(action);
        Assert.Equal(route, action!.GetCustomAttribute<HttpPostAttribute>()?.Template);
    }
}
