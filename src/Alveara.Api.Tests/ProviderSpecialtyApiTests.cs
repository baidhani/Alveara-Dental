using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Alveara.Api.Controllers;
using Xunit;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 6 Part B step 3 (Addendum 05 rev 4, sections 4.2 and 4.3) through the real host: the additive response fields, the coded and
/// legacy request forms, the fieldErrors body (first error at the top level), existing errors without fieldErrors, the ineligible create (400 on
/// staffProfileId), the catalogue endpoint and its permission refusal.
/// </summary>
public class ProviderSpecialtyApiTests : IAsyncLifetime
{
    private readonly TestDatabaseFixture _fixture = new();

    public Task InitializeAsync() => _fixture.InitializeAsync();
    public Task DisposeAsync() => _fixture.DisposeAsync();

    private WebApplicationFactory<Program> CreateFactory() =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder.UseSetting("ConnectionStrings:Alveara", _fixture.ConnectionString));

    private static async Task<(HttpClient Client, string Csrf)> AdminAsync(WebApplicationFactory<Program> factory)
    {
        var client = factory.CreateClient();
        var username = $"admin-{Guid.NewGuid():N}";
        await TestAccounts.SeedFirstAdminResponseAsync(factory, username, "admin-password");
        await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(username, "admin-password"));
        return (client, await CsrfAsync(client));
    }

    private static async Task<string> CsrfAsync(HttpClient client) =>
        (await (await client.GetAsync("/api/auth/csrf-token")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;

    private static HttpRequestMessage Req(HttpMethod method, string url, string? csrf, object? body = null)
    {
        var request = new HttpRequestMessage(method, url);
        if (csrf is not null) request.Headers.Add("X-CSRF-Token", csrf);
        if (body is not null) request.Content = JsonContent.Create(body);
        return request;
    }

    private static async Task<Guid> StaffAsync(HttpClient admin, string csrf, string role = "Dentist")
    {
        var request = Req(HttpMethod.Post, "/api/config/staff-members", csrf, new AddStaffMemberRequest($"Staff {Guid.NewGuid():N}", null, $"staff-{Guid.NewGuid():N}", role));
        request.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
        var created = await admin.SendAsync(request);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        return (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("staffProfileId").GetGuid();
    }

    private static async Task<(HttpStatusCode Status, JsonElement Body)> PostProviderAsync(HttpClient admin, string csrf, object body)
    {
        var response = await admin.SendAsync(Req(HttpMethod.Post, "/api/config/providers", csrf, body));
        return (response.StatusCode, await response.Content.ReadFromJsonAsync<JsonElement>());
    }

    [Fact]
    public async Task Coded_custom_and_legacy_requests_return_the_display_string_and_the_additive_fields()
    {
        await using var factory = CreateFactory();
        var (admin, csrf) = await AdminAsync(factory);

        var coded = await PostProviderAsync(admin, csrf, new { staffProfileId = await StaffAsync(admin, csrf), specialtyCode = "ORTH" });
        Assert.Equal(HttpStatusCode.Created, coded.Status);
        Assert.Equal(("Orthodontics and Dentofacial Orthopedics", "ORTH", JsonValueKind.Null, false),
            (coded.Body.GetProperty("specialty").GetString(), coded.Body.GetProperty("specialtyCode").GetString(), coded.Body.GetProperty("specialtyCustomText").ValueKind, coded.Body.GetProperty("needsReview").GetBoolean()));

        var custom = await PostProviderAsync(admin, csrf, new { staffProfileId = await StaffAsync(admin, csrf, "Hygienist"), specialtyCode = "CUSTOM", specialtyCustomText = " Sleep medicine " });
        Assert.Equal(("Custom: Sleep medicine", "CUSTOM", "Sleep medicine"),
            (custom.Body.GetProperty("specialty").GetString(), custom.Body.GetProperty("specialtyCode").GetString(), custom.Body.GetProperty("specialtyCustomText").GetString()));

        var legacy = await PostProviderAsync(admin, csrf, new { staffProfileId = await StaffAsync(admin, csrf), specialty = "General dentistry" });
        Assert.Equal(("General Dentistry", "GEN"), (legacy.Body.GetProperty("specialty").GetString(), legacy.Body.GetProperty("specialtyCode").GetString()));

        var list = await (await admin.GetAsync("/api/config/providers")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.All(list.EnumerateArray(), p => { Assert.True(p.TryGetProperty("needsReview", out _)); Assert.True(p.TryGetProperty("specialtyCode", out _)); });
    }

    [Fact]
    public async Task A_refusal_has_the_first_error_at_the_top_and_every_field_message_and_an_existing_error_has_no_fieldErrors_key()
    {
        await using var factory = CreateFactory();
        var (admin, csrf) = await AdminAsync(factory);
        var staff = await StaffAsync(admin, csrf);

        var both = await PostProviderAsync(admin, csrf, new { staffProfileId = staff, specialtyCode = "XYZ", specialty = "" });
        Assert.Equal(HttpStatusCode.BadRequest, both.Status);
        Assert.Equal("specialty_code_invalid", both.Body.GetProperty("error").GetString());
        Assert.Equal("Choose a specialty from the list.", both.Body.GetProperty("message").GetString());
        Assert.Equal(new[] { "specialty", "specialtyCode" }, both.Body.GetProperty("fieldErrors").EnumerateObject().Select(f => f.Name).Order());

        var conflict = await PostProviderAsync(admin, csrf, new { staffProfileId = staff, specialtyCode = "CUSTOM", specialtyCustomText = "Sleep medicine", specialty = "Sleep medicin" });
        Assert.Equal("specialty_conflict", conflict.Body.GetProperty("error").GetString());
        Assert.True(conflict.Body.GetProperty("fieldErrors").TryGetProperty("specialty", out _));

        var custom = await PostProviderAsync(admin, csrf, new { staffProfileId = staff, specialtyCode = "CUSTOM" });
        Assert.Equal("Type the specialty.", custom.Body.GetProperty("fieldErrors").GetProperty("specialtyCustomText").GetString());

        var missing = await admin.GetAsync($"/api/config/providers/{Guid.NewGuid()}");                       // an existing error: unchanged body
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
        Assert.False((await missing.Content.ReadFromJsonAsync<JsonElement>()).TryGetProperty("fieldErrors", out _));
        var noVersion = await admin.SendAsync(Req(HttpMethod.Put, $"/api/config/providers/{Guid.NewGuid()}", csrf, new { specialtyCode = "GEN" }));
        Assert.False((await noVersion.Content.ReadFromJsonAsync<JsonElement>()).TryGetProperty("fieldErrors", out _));
    }

    [Fact]
    public async Task An_ineligible_staff_member_is_refused_with_400_on_staffProfileId()
    {
        await using var factory = CreateFactory();
        var (admin, csrf) = await AdminAsync(factory);
        var refused = await PostProviderAsync(admin, csrf, new { staffProfileId = await StaffAsync(admin, csrf, "FrontDesk"), specialtyCode = "GEN" });
        Assert.Equal(HttpStatusCode.BadRequest, refused.Status);
        Assert.Equal("provider_role_ineligible", refused.Body.GetProperty("error").GetString());
        Assert.Equal("Only a dentist or hygienist can be a provider. Give this staff member a Dentist or Hygienist account first.",
            refused.Body.GetProperty("fieldErrors").GetProperty("staffProfileId").GetString());
    }

    [Fact]
    public async Task The_catalogue_endpoint_lists_the_15_selectable_entries_in_order_and_needs_ManagePracticeConfiguration()
    {
        await using var factory = CreateFactory();
        var (admin, csrf) = await AdminAsync(factory);
        var list = await (await admin.GetAsync("/api/config/provider-specialties")).Content.ReadFromJsonAsync<JsonElement>();
        var entries = list.EnumerateArray().Select(e => (e.GetProperty("code").GetString(), e.GetProperty("label").GetString(), e.GetProperty("requiresText").GetBoolean())).ToList();
        Assert.Equal(15, entries.Count);
        Assert.Equal(("GEN", "General Dentistry", false), entries[0]);
        Assert.Equal(("CUSTOM", "Other / custom specialty", true), entries[^1]);
        Assert.Single(entries, e => e.Item3);

        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateClient().GetAsync("/api/config/provider-specialties")).StatusCode);
        var username = $"user-{Guid.NewGuid():N}";
        var registered = await (await TestAccounts.SeedRegisteredResponseAsync(factory, username, "password")).Content.ReadFromJsonAsync<JsonElement>();
        var id = registered.GetProperty("id").GetGuid();
        await admin.SendAsync(Req(HttpMethod.Put, $"/api/auth/{id}/role", csrf, new ChangeRoleRequest("FrontDesk")));
        await admin.SendAsync(Req(HttpMethod.Put, $"/api/auth/{id}/enabled", csrf, new SetEnabledRequest(true)));
        var frontDesk = factory.CreateClient();
        await frontDesk.PostAsJsonAsync("/api/auth/login", new LoginRequest(username, "password"));
        Assert.Equal(HttpStatusCode.Forbidden, (await frontDesk.GetAsync("/api/config/provider-specialties")).StatusCode);
    }
}
