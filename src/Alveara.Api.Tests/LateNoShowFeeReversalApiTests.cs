using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Xunit;
using Alveara.Api.Architecture.Billing;
using Session = Alveara.Api.Tests.SchedulingApiHarness.Session;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N032 S3 (AC-6, T-F10, decision D-8): a no-show fee is reversed through the existing reversal route by a ManageBilling holder with a reason; a FrontDesk or Dentist caller
/// gets 403, one <see cref="NoShowFeeAuditEvents.ReversalRefused"/> audit entry each (no amounts, no names), and the ledger is unchanged. The fee rows are written straight to the
/// ledger here (the job that posts them is proven in LateNoShowFeeJobTests); the route under test only reads and reverses.
/// </summary>
public class LateNoShowFeeReversalApiTests : IAsyncLifetime
{
    private readonly TestDatabaseFixture _fixture = new();
    private SchedulingTestSupport _s = null!;
    private SchedulingApiHarness _api = null!;
    private Guid _ann, _bo;

    public Task InitializeAsync() => _fixture.InitializeOwnerAsync(async () =>
    {
        _s = new SchedulingTestSupport(_fixture);
        _api = new SchedulingApiHarness(_fixture);
        await _s.ArrangeAsync();
        _ann = await _s.PatientAsync();
        _bo = await _s.PatientAsync("Bo", "Kim");
    });
    public Task DisposeAsync() { _api.Dispose(); return _fixture.DisposeAsync(); }

    private static string Url(Guid patient, string tail = "") => $"/api/patients/{patient}/billing{tail}";

    /// <summary>A no-show appointment and its system-posted fee (entry 1) on a new account.</summary>
    private async Task PostedFeeAsync(Guid patient, int hour)
    {
        var a = (await _s.ScheduleAsync(_s.Request(patient, SchedulingTestSupport.At(hour), patient == _ann ? _s.ProviderA : _s.ProviderB, patient == _ann ? _s.Op1 : _s.Op2))).Appointment;
        await using var db = _fixture.CreateContext();
        var row = await db.Appointments.SingleAsync(x => x.Id == a.Id);
        row.Status = Architecture.Scheduling.AppointmentStatuses.NoShow;
        var account = new BillingAccount { Id = Guid.NewGuid(), PatientId = patient, CreatedAtUtc = DateTimeOffset.UtcNow };
        db.BillingAccounts.Add(account);
        db.BillingEntries.Add(new BillingEntry
        {
            Id = Guid.NewGuid(), AccountId = account.Id, PatientId = patient, EntryNumber = 1, Kind = BillingKinds.NoShowFee, Amount = 25m, AppointmentId = a.Id,
            IdempotencyKey = BillingService.NoShowFeeKey(a.Id), RecordedAtUtc = DateTimeOffset.UtcNow,
        });
        await db.SaveChangesAsync();
    }

    private async Task<(int Refusals, int Entries)> CountsAsync(Guid patient)
    {
        await using var db = _fixture.CreateContext();
        return (await db.AuditLogEntries.CountAsync(e => e.EventType == NoShowFeeAuditEvents.ReversalRefused), await db.BillingEntries.CountAsync(e => e.PatientId == patient));
    }

    private static async Task<(HttpStatusCode Status, JsonElement Body)> ReverseAsync(Session by, Guid patient, string key)
    {
        var account = await by.SendAsync(HttpMethod.Get, Url(patient));
        var version = account.Status == HttpStatusCode.OK ? account.Body.GetProperty("rowVersion").GetString() : "AAAAAAAAAAA=";
        return await by.SendAsync(HttpMethod.Post, Url(patient, "/reversals"), new { entryNumber = 1, reason = "Waived: the patient called ahead", rowVersion = version, idempotencyKey = key });
    }

    [Fact]
    public async Task Front_desk_and_dentist_are_refused_and_audited_while_billing_and_the_office_manager_reverse_the_fee()
    {
        await PostedFeeAsync(_ann, 9);
        await PostedFeeAsync(_bo, 10);

        var expected = 0;
        foreach (var role in new[] { "FrontDesk", "Dentist" })
        {
            var refused = await ReverseAsync(await _api.SessionAsync(role), _ann, $"rev-{role}");
            Assert.Equal(HttpStatusCode.Forbidden, refused.Status);
            Assert.Equal((++expected, 1), await CountsAsync(_ann));                                    // one refusal audit each, ledger unchanged
        }
        await using (var db = _fixture.CreateContext())
        {
            var audits = await db.AuditLogEntries.AsNoTracking().Where(e => e.EventType == NoShowFeeAuditEvents.ReversalRefused).ToListAsync();
            Assert.All(audits, a =>
            {
                Assert.NotNull(a.PerformedByUserAccountId);
                Assert.Contains("entry 1", a.Details);
                Assert.DoesNotContain("25", a.Details);
                Assert.DoesNotContain("Ann", a.Details);
            });
            // U-146: the recorded role is the actor's own, read from their account row (one entry per refused caller)
            Assert.Single(audits, a => a.Details!.Contains("by a FrontDesk was refused"));
            Assert.Single(audits, a => a.Details!.Contains("by a Dentist was refused"));
            Assert.DoesNotContain(audits, a => a.Details!.Contains("by a unknown"));
        }

        foreach (var (role, patient) in new[] { ("Billing", _ann), ("OfficeManager", _bo) })
        {
            var done = await ReverseAsync(await _api.SessionAsync(role), patient, $"rev-ok-{role}");
            Assert.Equal(HttpStatusCode.OK, done.Status);
            Assert.Equal(0m, done.Body.GetProperty("balanceOwed").GetDecimal());
            Assert.Equal((2, 2), await CountsAsync(patient));                                         // reversal added; no new refusal
        }
    }
}
