using Microsoft.EntityFrameworkCore;
using Alveara.Api.Architecture.Configuration;
using Alveara.Api.Architecture.Identity;
using Xunit;
using static Alveara.Api.Tests.SchedulingTestSupport;

namespace Alveara.Api.Tests;

/// <summary>
/// ALV-N027 slice 6 Part B step 3 (Addendum 05 rev 4, sections 4.1 and 5), service level against a real database. The coded request is stored;
/// a refused request reports the first error at the top level and every field in FieldErrors; only a Dentist or Hygienist account can get a new
/// provider profile; an existing provider that becomes ineligible stays readable and schedulable (appointments, availability, blocked time, the
/// scheduling preview) and can be deactivated, while its specialty edit and its reactivation are refused until the role is fixed, which shows at once.
/// </summary>
public class ProviderEligibilityTests : SafetyTestBase
{
    private StaffProviderService People(Alveara.Api.Data.AlveraDbContext db) => TestStaff.Service(db, Clock);

    private async Task<T> WithPeople<T>(Func<StaffProviderService, Task<T>> action) { await using var db = Fixture.CreateContext(); return await action(People(db)); }

    private async Task<Guid> StaffAsync(Role? role)
    {
        await using var db = Fixture.CreateContext();
        Guid? account = null;
        if (role is not null)
        {
            var user = new UserAccount { Id = Guid.NewGuid(), Username = $"elig-{Guid.NewGuid():N}", Role = role.Value, CreatedAtUtc = DateTimeOffset.UtcNow };
            db.UserAccounts.Add(user);
            await db.SaveChangesAsync();
            account = user.Id;
        }
        return (await People(db).CreateStaffAsync($"Staff {Guid.NewGuid():N}", null, account, S.Actor, default)).Id;
    }

    private async Task SetRoleAsync(Guid user, Role role)
    {
        await using var db = Fixture.CreateContext();
        await db.UserAccounts.Where(u => u.Id == user).ExecuteUpdateAsync(u => u.SetProperty(x => x.Role, role));
    }

    private Task<ProviderProfile> GetAsync(Guid provider) => WithPeople(p => p.GetProviderAsync(provider, default));
    private static string V(ProviderProfile p) => Convert.ToBase64String(p.RowVersion);

    // ---------- coded requests ----------

    [Fact]
    public async Task A_coded_request_a_custom_request_and_an_agreeing_pair_are_stored_as_resolved()
    {
        var created = await WithPeople(async p => await p.CreateProviderAsync(await StaffAsync(Role.Dentist), new SpecialtyRequest("ENDO", null, null), S.Actor, default));
        var endo = await GetAsync(created.Id);
        Assert.Equal(("ENDO", (string?)null, false), (endo.SpecialtyCode, endo.SpecialtyCustomText, ProviderEligibility.NeedsReview(endo)));

        var custom = await WithPeople(async p => await p.CreateProviderAsync(await StaffAsync(Role.Hygienist), new SpecialtyRequest("CUSTOM", " Sleep  medicine ", "SLEEP MEDICINE"), S.Actor, default));
        Assert.Equal(("CUSTOM", "Sleep  medicine"), (custom.SpecialtyCode, custom.SpecialtyCustomText));

        var edited = await WithPeople(p => p.UpdateProviderAsync(custom.Id, new SpecialtyRequest("PED", "", null), V(custom), S.Actor, default));
        Assert.Equal(("PED", (string?)null), (edited.SpecialtyCode, edited.SpecialtyCustomText));
    }

    [Fact]
    public async Task A_refused_request_reports_the_first_error_at_the_top_and_every_field_in_FieldErrors_and_stores_nothing()
    {
        var staff = await StaffAsync(Role.Dentist);
        var e = await Assert.ThrowsAsync<ConfigurationException>(() => WithPeople(p => p.CreateProviderAsync(staff, new SpecialtyRequest("XYZ", null, ""), S.Actor, default)));
        Assert.Equal(("specialty_code_invalid", 400), (e.Code, e.StatusCode));
        Assert.Equal(new[] { "specialty", "specialtyCode" }, e.FieldErrors!.Keys.Order());

        var conflict = await Assert.ThrowsAsync<ConfigurationException>(() => WithPeople(p => p.CreateProviderAsync(staff, new SpecialtyRequest("GEN", null, "Hygiene"), S.Actor, default)));
        Assert.Equal("specialty_conflict", conflict.Code);
        Assert.Equal(new[] { "specialty" }, conflict.FieldErrors!.Keys);
        Assert.Equal(0, await S.CountAsync(db => db.ProviderProfiles.Where(p => p.StaffProfileId == staff)));
    }

    // ---------- creating: who may be a provider ----------

    [Theory]
    [InlineData(null)]
    [InlineData(Role.FrontDesk)]
    [InlineData(Role.Admin)]
    [InlineData(Role.Assistant)]
    public async Task Only_a_Dentist_or_Hygienist_account_can_get_a_new_provider_profile(Role? role)
    {
        var staff = await StaffAsync(role);
        var e = await Assert.ThrowsAsync<ConfigurationException>(() => WithPeople(p => p.CreateProviderAsync(staff, "General dentistry", S.Actor, default)));
        Assert.Equal(("provider_role_ineligible", 400), (e.Code, e.StatusCode));
        Assert.Equal(ProviderEligibility.IneligibleMessage, e.FieldErrors!["staffProfileId"]);
        Assert.Equal(0, await S.CountAsync(db => db.ProviderProfiles.Where(p => p.StaffProfileId == staff)));

        foreach (var ok in new[] { Role.Dentist, Role.Hygienist })
        {
            var provider = await WithPeople(async p => await p.CreateProviderAsync(await StaffAsync(ok), "General dentistry", S.Actor, default));
            Assert.False(ProviderEligibility.NeedsReview(provider));
        }
    }

    // ---------- an existing provider that becomes ineligible ----------

    [Fact]
    public async Task A_provider_whose_role_changes_needs_review_at_once_stays_readable_and_schedulable_and_can_be_deactivated_but_not_edited_or_reactivated()
    {
        await SetRoleAsync(S.ProviderAUser, Role.FrontDesk);

        var read = await GetAsync(S.ProviderA);
        Assert.True(ProviderEligibility.NeedsReview(read));
        Assert.Contains(await WithPeople(p => p.ListProvidersAsync(false, default)), p => p.Id == S.ProviderA && ProviderEligibility.NeedsReview(p));
        await using (var db = Fixture.CreateContext())
        {
            Assert.Contains((await new SchedulingConfiguration(db, Clock).GetSnapshotAsync(default)).Providers, p => p.ProviderId == S.ProviderA);
        }

        var booked = await S.ScheduleAsync(S.Request(Ann, At(9), provider: S.ProviderA));                              // appointments: unchanged
        Assert.True(booked.Created);
        await WithPeople(p => p.ReplaceCurrentAsync(S.ProviderA, [new AvailabilityWindow(DayOfWeek.Saturday, "09:00", "12:00")], S.Actor));   // availability: unchanged
        await WithPeople(p => p.AddBlockedTimeAsync(S.ProviderA, At(13, dayOffset: 7), At(14, dayOffset: 7), "Course", S.Actor, default));   // blocked time: unchanged

        var current = await GetAsync(S.ProviderA);
        var edit = await Assert.ThrowsAsync<ConfigurationException>(() => WithPeople(p => p.UpdateProviderAsync(S.ProviderA, new SpecialtyRequest("ENDO", null, null), V(current), S.Actor, default)));
        Assert.Equal(("provider_needs_review", 409, ProviderEligibility.NeedsReviewMessage), (edit.Code, edit.StatusCode, edit.Message));
        Assert.Equal("GEN", (await GetAsync(S.ProviderA)).SpecialtyCode);

        var inactive = await WithPeople(p => p.SetProviderActiveAsync(S.ProviderA, false, V(current), S.Actor, default));   // deactivating: allowed
        Assert.False(inactive.IsActive);
        var reactivate = await Assert.ThrowsAsync<ConfigurationException>(() => WithPeople(p => p.SetProviderActiveAsync(S.ProviderA, true, V(inactive), S.Actor, default)));
        Assert.Equal(("provider_needs_review", 409), (reactivate.Code, reactivate.StatusCode));
        Assert.False((await GetAsync(S.ProviderA)).IsActive);

        await SetRoleAsync(S.ProviderAUser, Role.Hygienist);                                                           // fixed: shows at once
        var fixedRole = await GetAsync(S.ProviderA);
        Assert.False(ProviderEligibility.NeedsReview(fixedRole));
        Assert.True((await WithPeople(p => p.SetProviderActiveAsync(S.ProviderA, true, V(fixedRole), S.Actor, default))).IsActive);
    }

    [Fact]
    public async Task A_provider_whose_staff_profile_loses_its_account_needs_review()
    {
        await using (var db = Fixture.CreateContext())
        {
            var staffId = await db.ProviderProfiles.Where(p => p.Id == S.ProviderB).Select(p => p.StaffProfileId).SingleAsync();
            await db.StaffProfiles.Where(s => s.Id == staffId).ExecuteUpdateAsync(s => s.SetProperty(x => x.UserAccountId, (Guid?)null));   // test-only: unlinked
        }
        var provider = await GetAsync(S.ProviderB);
        Assert.True(ProviderEligibility.NeedsReview(provider));
        var e = await Assert.ThrowsAsync<ConfigurationException>(() => WithPeople(p => p.UpdateProviderAsync(S.ProviderB, "Hygiene", V(provider), S.Actor, default)));
        Assert.Equal("provider_needs_review", e.Code);
        Assert.False(ProviderEligibility.NeedsReview(await GetAsync(S.ProviderA)));                                    // the other provider is unaffected
    }
}
