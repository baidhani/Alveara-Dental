using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Alveara.Api.Architecture.Identity;
using Alveara.Api.Controllers;
using Alveara.Api.Data;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N030-C02 Stage 1 at the HTTP boundary (brief 19.4): the exact <c>qrSvg</c> the API returns enrols a working factor (S43); the response is
/// not cached (S44); neither the secret nor the link reaches a log or the audit (S45); the enrolment rules are unchanged with the new fields (S46).
/// A real API on a real SQL Server test database.
/// </summary>
public class MfaEnrollmentQrApiTests : IAsyncLifetime
{
    private readonly TestDatabaseFixture _fixture = new();
    private readonly CapturingLoggerProvider _logs = new();

    public Task InitializeAsync() => _fixture.InitializeAsync();
    public Task DisposeAsync() => _fixture.DisposeAsync();

    private WebApplicationFactory<Program> CreateFactory() =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("ConnectionStrings:Alveara", _fixture.ConnectionString);
            builder.ConfigureServices(s => s.AddLogging(l => l.AddProvider(_logs)));
        });

    private static async Task<string> CsrfAsync(HttpClient client) =>
        (await (await client.GetAsync("/api/auth/csrf-token")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;

    private static async Task<HttpResponseMessage> PostAsync(HttpClient client, string url, object? body = null)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, url) { Content = body is null ? null : JsonContent.Create(body) };
        request.Headers.Add("X-CSRF-Token", await CsrfAsync(client));
        return await client.SendAsync(request);
    }

    private async Task<(WebApplicationFactory<Program> Factory, HttpClient Client, string Username)> SignedInAsync()
    {
        var factory = CreateFactory();
        var client = factory.CreateClient();
        var username = $"qr-{Guid.NewGuid():N}"[..20];
        await TestAccounts.SeedFirstAdminResponseAsync(factory, username, "password");
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(username, "password"))).StatusCode);
        return (factory, client, username);
    }

    [Fact]
    public async Task S43_S44_S45_the_returned_QR_enrols_a_working_factor_the_response_is_not_cached_and_nothing_secret_is_logged_or_audited()
    {
        var (factory, client, username) = await SignedInAsync();
        await using var _ = factory;

        var enroll = await PostAsync(client, "/api/auth/mfa/enroll");
        Assert.Equal(HttpStatusCode.OK, enroll.StatusCode);
        Assert.Contains("no-store", enroll.Headers.CacheControl?.ToString() ?? "");                       // S44
        var body = await enroll.Content.ReadFromJsonAsync<JsonElement>();
        var base32 = body.GetProperty("base32Secret").GetString()!;
        var link = body.GetProperty("otpauthUri").GetString()!;
        var qrSvg = body.GetProperty("qrSvg").GetString()!;
        Assert.Equal(MfaProvisioning.BuildUri(username, base32), link);
        Assert.Equal(10, body.GetProperty("recoveryCodes").GetArrayLength());

        // S43: decode the exact string the API sent; take the secret from the decoded link, not from base32Secret.
        var decoded = QrSvgTestReader.DecodeSvg(qrSvg);
        Assert.Equal(link, decoded);
        var decodedSecret = System.Web.HttpUtility.ParseQueryString(new Uri(decoded!).Query)["secret"]!;
        var code = Totp.GenerateCodeForTests(Totp.FromBase32(decodedSecret));
        Assert.Equal(HttpStatusCode.OK, (await PostAsync(client, "/api/auth/mfa/confirm", new { code })).StatusCode);

        // MFA is on: a fresh sign-in now asks for a code, and the decoded secret's code completes it.
        var fresh = factory.CreateClient();
        var login = await fresh.PostAsJsonAsync("/api/auth/login", new LoginRequest(username, "password"));
        Assert.Equal(HttpStatusCode.Accepted, login.StatusCode);
        var challenge = (await login.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("challengeToken").GetString()!;
        var next = Totp.GenerateCodeForTests(Totp.FromBase32(decodedSecret));
        var completed = await fresh.PostAsJsonAsync("/api/auth/mfa/challenge", new MfaChallengeRequest(challenge, next));
        Assert.Equal(HttpStatusCode.OK, completed.StatusCode);

        // S45: neither the secret (either spelling) nor the link appears in any log line or in any audit row.
        var needles = new[] { base32, base32.TrimEnd('='), link, "otpauth://" };
        foreach (var entry in _logs.Entries)
            foreach (var n in needles) Assert.DoesNotContain(n, entry.Message, StringComparison.OrdinalIgnoreCase);
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AlveraDbContext>();
        var audit = await db.AuditLogEntries.AsNoTracking().Select(a => a.Details).ToListAsync();
        Assert.NotEmpty(audit);
        foreach (var details in audit)
            foreach (var n in needles) Assert.DoesNotContain(n, details, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task S46_replacing_a_factor_still_needs_the_current_password_and_the_old_factor_works_until_confirmation()
    {
        var (factory, client, username) = await SignedInAsync();
        await using var _ = factory;

        var first = await (await PostAsync(client, "/api/auth/mfa/enroll")).Content.ReadFromJsonAsync<JsonElement>();
        var oldSecret = Totp.FromBase32(first.GetProperty("base32Secret").GetString()!);
        Assert.Equal(HttpStatusCode.OK, (await PostAsync(client, "/api/auth/mfa/confirm", new { code = Totp.GenerateCodeForTests(oldSecret) })).StatusCode);

        // No password: refused, unchanged code and wording.
        var refused = await PostAsync(client, "/api/auth/mfa/enroll");
        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
        Assert.Equal("current_password_required", (await refused.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("error").GetString());

        // With the password: a new pending factor, with the new fields present; nothing confirmed yet.
        var replacement = await PostAsync(client, "/api/auth/mfa/enroll", new { currentPassword = "password" });
        Assert.Equal(HttpStatusCode.OK, replacement.StatusCode);
        var rb = await replacement.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(rb.GetProperty("otpauthUri").GetString(), QrSvgTestReader.DecodeSvg(rb.GetProperty("qrSvg").GetString()!));

        // The old factor still signs in until the replacement is confirmed.
        var fresh = factory.CreateClient();
        var login = await fresh.PostAsJsonAsync("/api/auth/login", new LoginRequest(username, "password"));
        var challenge = (await login.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("challengeToken").GetString()!;
        Assert.Equal(HttpStatusCode.OK, (await fresh.PostAsJsonAsync("/api/auth/mfa/challenge", new MfaChallengeRequest(challenge, Totp.GenerateCodeForTests(oldSecret)))).StatusCode);
    }

    [Fact]
    public async Task S46_an_unauthenticated_enrol_is_refused_and_carries_no_provisioning_fields()
    {
        await using var factory = CreateFactory();
        var client = factory.CreateClient();
        var response = await PostAsync(client, "/api/auth/mfa/enroll");
        Assert.True(response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden or HttpStatusCode.BadRequest, response.StatusCode.ToString());
        var text = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("otpauth", text);
        Assert.DoesNotContain("qrSvg", text);
    }
}
