# ALV-N035 Pre-Implementation Brief: Staff Profiles (U-048)

- **Date:** 2026-12-10. **Session:** CC-20261123-q4vn. **Revision:** 1. **Status:** submitted for independent review (`.alveara/reviews/ALV-N035-BRIEF/REVIEW-REQUEST-R01.md`).
- **Story:** ALV-N035, plan item 65e, New Production. Depends on ALV-N034 (COMPLETE, closure `4ed69f6`), which is order only.
- **Authority:**
  - `docs/design/PRE_ALV-N028_COMBINED_BRIEF.md` Part B, section 4 (with sections 1, 8 and 9 rows D-8, D-9, D-10). Part B has had no review decision yet, and this brief is how it is reviewed for ALV-N035.
  - U-048, including the owner decision of 2026-11-25 on identification numbers.
  - The owner's Go of 2026-12-10: keep the approved fields, preserve existing display names, keep legacy profiles usable, and give focused proof that the wizard's staff step works with the expanded form.
- **Regression route:** owner amendment of 2026-12-10 (combined brief, section 1 rule 2). Focused proof is mandatory. Broad regression is `DEFERRED_TO_ALV-N028`, and `releaseCertified: false`.
- **No ALV-N035 code before this brief is approved.** Section 9 lists the points the owner must confirm.

---

## 0. Rulings carried in (not reopened)

| Ruling | Source |
|---|---|
| **Fields:** first name and last name required; optional middle initial; phone required; email optional; optional emergency contact (name, relationship, phone); date of birth; a staff photo shown on the profile | U-048, owner 2026-11-24/25; Part B section 4 |
| **No identification numbers:** SSN, Tax ID, driver licence, state ID | U-048, owner 2026-11-25 |
| **Out of scope:** address, preferred name, hire and termination dates, clinician licence number, state and expiry | Part B section 4; D-8 |
| **Visibility is enforced on the server**, not only in the screen | D-8 |
| **Existing display names are preserved exactly** | D-8; owner Go 2026-12-10 |
| **Legacy profiles keep working until completed** | D-8; owner Go 2026-12-10 |
| **The wizard's staff step uses the same "Add staff member" form** and gains the fields | Part B section 4; D-9 (ALV-N034 is closed, so no overlap issue remains) |

## 1. What exists (code survey at `4ed69f6`)

| Area | Today | Consequence for ALV-N035 |
|---|---|---|
| `StaffProfile` (`Architecture/Identity/IdentityEntities.cs`) | `DisplayName` (required), `JobTitle`, `IsActive`, `UserAccountId`, `RowVersion`, plus ALV-N026 prescriber details `CredentialLabel`, `LicenseNumber`, `LicenseJurisdiction`, `Npi` | New columns are added here. The prescriber details stay exactly as they are (section 2.4). |
| Create | `POST /api/config/staff-members` → `StaffMemberService.CreateAsync(displayName, jobTitle, username, role, key, …)`; profile and login in one transaction; idempotency by derived ids; `staff_name_taken` (409) on a duplicate display name | The request gains the new fields; the display name is derived (section 3). |
| Edit | `PUT /api/config/staff/{id}` → `StaffProviderService.UpdateStaffDetailsAsync(displayName, jobTitle, rowVersion)`; audited "Staff profile updated." without values | Gains the new fields (section 4). |
| Other staff writes | `…/active`, `…/prescriber`, `…/unlink-account`, `…/legacy-login` | **Unchanged.** They never require the new fields (section 4). |
| Read | `GET /api/config/staff`, `GET /api/config/staff/{id}`, all `ManagePracticeConfiguration`; `StaffDto` | Gains the new fields. Nobody without `ManagePracticeConfiguration` can call these today. |
| Permission | There is **no "Manage staff" permission**. Staff routes use `ManagePracticeConfiguration`, and creating a login also needs `ManageUsers`. | Part B's "Manage staff" is read as `ManagePracticeConfiguration` (D-N35-5). |
| Self view | None: no route or page shows staff members their own profile | New read-only route and page (section 5). |
| Integrity sweep | `DocumentIntegrityService` counts a stored file as referenced only by `Documents` | Must also count staff photos (section 6). |
| Image handling | `LoginBackgroundPipeline` (ALV-N020-C01, SkiaSharp): content-detected PNG/JPEG only, size and pixel caps, bounded decode, fresh encode, **no metadata copied**, the original never kept; stored through `IBlobStorage` | The staff photo reuses it with its own limits (section 6). Patient document storage strips nothing, so Part B's "through the existing document storage … no EXIF kept" is met by this pipeline plus `IBlobStorage`. |
| Phone and email rules | `PatientInput`: phone at least 7 digits (max 40); email "name@example.com" (max 200) | Reused, without copying (section 3). |
| Export | `ExportDomainCatalog` excludes `StaffProfiles` from every patient package; "staff appear in a record by display name only" | Unchanged. New columns are excluded with the table, and a test pins it. |
| Unknown request fields | Not refused anywhere (no `JsonUnmappedMemberHandling`) | Added on the staff request records only (acceptance 5). |
| File sizes | `AlveraDbContext.cs` 815 lines (one-time exception for its ALV-N034 lines only); `ConfigurationController.cs` 364; `StaffProviderService.cs` 312; `PeopleTabs.tsx` 290 | `AlveraDbContext.cs` must not grow (section 7). |

## 2. Data model (one migration, additive)

### 2.1 New columns on `StaffProfiles` (all nullable)

| Column | Type | Rule on create or details edit |
|---|---|---|
| `FirstName` | nvarchar(60) | required |
| `MiddleInitial` | nchar(1) | optional, one letter A to Z, stored upper case |
| `LastName` | nvarchar(60) | required |
| `Phone` | nvarchar(40) | required, at least 7 digits |
| `Email` | nvarchar(200) | optional, email shape |
| `DateOfBirth` | date | optional (D-N35-1); not in the future and not before 1900-01-01 (practice clock) |
| `EmergencyContactName`, `EmergencyContactRelationship`, `EmergencyContactPhone` | nvarchar(120), nvarchar(60), nvarchar(40) | optional as a group. If any part is given, name and phone are required (relationship optional), and the phone follows the phone rule. |
| `PhotoBlobId`, `PhotoContentType`, `PhotoSha256`, `PhotoWidth`, `PhotoHeight` | uniqueidentifier, nvarchar(20), char(64), int, int | set only by the photo routes (section 6) |

The emergency contact is three plain columns, not an owned type. That is simpler, and nothing else shares the shape. Part B's "owned type" wording is satisfied in substance: one group, validated together.

### 2.2 Migration

- `ALTER TABLE ADD` only, all nullable. **No data update:** `DisplayName` and every existing value are untouched. The `Down` drops the new columns.
- Repeat run: EF applies a migration once (`__EFMigrationsHistory`), so a second `database update` changes nothing. The proof is byte comparison of every existing `StaffProfiles` row before and after, for 0, 1 and many profiles (acceptance 3).

### 2.3 "Legacy" and "to complete"

- **Legacy profile:** any profile with `FirstName`, `LastName` or `Phone` empty. Every profile is legacy right after the migration.
- **Incompleteness changes nothing.** It never affects sign-in, scheduling, provider selection, inactivation, prescriber details, `legacy-login`, reports or any other existing use. It is only shown: the staff list shows a "Profile incomplete" badge, and the profile lists "To complete: …" for each missing required field.
- `StaffDto` gains `profileComplete` (bool) and `missingFields` (string[]), computed, not stored.

### 2.4 Identification numbers

- No column, request field or form field for SSN, Tax ID, driver licence or state ID. The staff request records refuse unknown fields (section 3), so such a field is rejected with 400 and never silently dropped.
- **Unchanged:** the ALV-N026 prescriber details (`CredentialLabel`, `LicenseNumber`, `LicenseJurisdiction`, `Npi`) are professional credentials printed on prescriptions, not personal identification. U-048 itself places NPI and DEA with providers. Acceptance 5 is worded to say so, and they are not touched (D-N35-6).

## 3. Create: "Add staff member" (form, wizard step 2, Practice Owner panel)

- **Request:** `AddStaffMemberRequest` gains `FirstName`, `MiddleInitial`, `LastName`, `Phone`, `Email`, `DateOfBirth`, and `EmergencyContact { Name, Relationship, Phone }`. **`DisplayName` is removed from the request.** Its record carries `[JsonUnmappedMemberHandling(Disallow)]`, so an old client sending `displayName`, or any unknown field, gets 400 `unknown_field`. A stale client cannot create an incomplete profile by accident.
- **Validation:** one shared `StaffProfileInput` (new, about 80 lines) implements the section 2.1 rules. It reuses the patient phone-digit and email-shape helpers by extracting them into a small shared `ContactRules` (the patient behaviour and messages are unchanged and proven by the existing patient tests). Field errors come back as 400 with a per-field map, as patient validation does.
- **Derived display name:** `First Last`, or `First M. Last` when a middle initial is given, trimmed and with single spaces. A collision with any existing display name, active or inactive, is the existing 409 `staff_name_taken`. Its message becomes: "A staff member named … already exists. Add a middle initial or check that this is not the same person." (D-N35-2). This keeps the uniqueness the wizard's save reconciliation relies on (ALV-N034: `staff_name_taken` is a key conflict, and reload-and-compare then finds the record by derived name).
- **Idempotency:** unchanged (ids derived from actor and Idempotency-Key). **U-108 interaction:** a replay with the same key and a different body is still answered "already created". U-108 stays UNASSIGNED and is not widened by this story. The wizard's per-submission key (ALV-N034) still prevents it in the wizard.
- **Practice Owner panel** (`AddPracticeOwnerPanel.tsx`, used by the Deployment Administrator) sends the same request, so it gains the same fields. **Setup itself is unchanged:** the Deployment Administrator has no staff profile.
- **Wizard (ALV-N034):** step 2 renders the same `StaffTab`, so it gets the expanded form with no wizard code change. Save-outcome reconciliation compares the submitted fields with the reloaded profile. The compared fields become the new ones, and the derived display name is the lookup key. That is a change in `PeopleTabs.tsx`'s `staffWithLogins` comparison only. Date of birth and phones are compared in normalised form (date-only string; phone as entered, because nothing is reformatted).

## 4. Edit and completing a legacy profile

- `PUT /api/config/staff/{id}` (`SaveStaffRequest`, unknown fields refused) carries `JobTitle` and all section 2.1 fields.
- **Each details save must satisfy the required-field rule.** This is how a legacy profile is completed: the form opens with the missing fields marked "To complete".
- **The existing display name is never changed by an edit or by completion** (D-N35-3). Display names are preserved exactly, including when a legacy profile is completed. For a profile created after the migration, an edit re-derives the display name from the edited names. A legacy profile keeps its stored name, and the form shows it read-only with the note "Kept from before profiles had separate names."
- `…/active`, `…/prescriber`, `…/unlink-account` and `…/legacy-login` **never require the new fields**. Inactivating, reactivating, editing prescriber details or creating a login for a legacy profile works exactly as before (acceptance 3).
- Row-version concurrency is unchanged (stale save → 409, nothing written).

## 5. Who sees what (server-enforced)

| Caller | Can read | Can edit |
|---|---|---|
| `ManagePracticeConfiguration` (D-N35-5) | every field of every profile, through the existing `/api/config/staff*` routes | every field, through the routes above. Create also needs `ManageUsers`, as today |
| Any signed-in staff member, for their **own** linked profile | `GET /api/me/staff-profile` (new): own names, job title, phone, email, date of birth, emergency contact, photo, completeness | nothing in this story |
| Any other caller | none of the new fields. No existing route that shows staff to other staff (directories, schedules, message pickers, reports, audit reader, clinical names) returns them; they keep returning display names only | — |

- A caller without `ManagePracticeConfiguration` gets 403 on `/api/config/staff*`, as today. This story adds an audit row for that refusal on the staff read routes: `StaffProfileAccessRefused`, actor and route, no values.
- A Deployment Administrator or an account with no linked profile gets 404 `no_staff_profile` from `/api/me/staff-profile`.
- Proof: a field-level response test for each existing route that serialises staff, asserting that none of the new property names appear, plus the 403/404 cases above (acceptance 2).

## 6. Staff photo

- **Routes:**
  - `PUT /api/config/staff/{id}/photo` (multipart, CSRF): `ManagePracticeConfiguration`.
  - `DELETE /api/config/staff/{id}/photo` (CSRF): `ManagePracticeConfiguration`.
  - `GET /api/config/staff/{id}/photo`: `ManagePracticeConfiguration`.
  - `GET /api/me/staff-profile/photo`: own profile only.
  - All are `no-store` and served with the stored content type and `X-Content-Type-Options: nosniff`.
- **Processing:** `LoginBackgroundPipeline`'s checks and re-encode are lifted into a shared `ImageDerivativePipeline(options)`. The login background keeps its exact constants and behaviour (proven by its existing tests, unchanged). Staff photo options:
  - input up to 5 MiB, PNG or JPEG by content, extension must agree;
  - each side 64 to 4,096 px; animated PNG refused;
  - derivative long side at most 512 px; no metadata kept; the original bytes never stored.
- **Storage:** derivative through `IBlobStorage`; the profile row holds the blob id and SHA-256. Patient documents use the same store, so the store's backup and restore cover staff photos too.
- **Integrity sweep (shared component, required change):** `DocumentIntegrityService` treats a stored file as unreferenced when no `Documents` row points to it (`ListOrphansAsync`; `RemoveOneAsync` line 171). Unchanged, it would list every staff photo as an orphan, and a reviewer could delete it. ALV-N035 makes both checks also count `StaffProfiles.PhotoBlobId` as a reference. Proof: a staff photo is never listed and `RemoveOrphansAsync` answers `StillReferenced` for it. A replaced photo's old file, once unreferenced, is listed as usual. The existing integrity tests run in G1.
- **Replacing a photo:** write the new blob, update the row (row version checked), then delete the old blob after commit. Uploading the same bytes again gives the same SHA-256, which is a no-op with no new blob. A failed old-blob delete is logged with an error class and leaves an orphan blob, which the existing integrity sweep reports; it is never silently swallowed.
- **Refusals** (400, nothing written; the message names the limit):
  - `photo_too_large`
  - `photo_type_not_allowed`
  - `photo_dimensions`
  - `photo_unreadable`
- **Audit:** `StaffPhotoReplaced` / `StaffPhotoRemoved` with the profile id and SHA-256 only.

## 7. Placement and file sizes

| File | Plan | Expected lines |
|---|---|---|
| `AlveraDbContext.cs` (815) | Move the existing `StaffProfile` configuration into `Data/StaffProfileConfiguration.cs` (`IEntityTypeConfiguration`), applied by one line. The new columns are configured there. **The file gets smaller.** | ≤ 815 |
| `IdentityEntities.cs` (163) | new properties | about 185 |
| `StaffMemberService.cs` (231) | takes a `StaffProfileFields` value instead of `displayName` | about 240 |
| `StaffProviderService.cs` (312) | details update takes `StaffProfileFields` | about 320 |
| new `StaffProfileInput.cs`, `ContactRules.cs`, `StaffPhotoService.cs`, `ImageDerivativePipeline.cs`, `MyStaffProfileController.cs` | one responsibility each | each under 200 |
| `ConfigurationController.cs` (364) | photo routes go in a new `StaffPhotoController.cs` | ≤ 380 |
| client: `PeopleTabs.tsx` (290), `StaffMemberDialogs.tsx` (138), `AddPracticeOwnerPanel.tsx` (83) | the shared field set goes in a new `StaffProfileFields.tsx`, used by all three | each ≤ 500 |
| new client page `MyProfilePage.tsx`, route `/my-profile`, link in the account area | read-only | under 200 |

No file passes 500 lines, and no exception is needed.

## 8. Callers that must change in this story

The request shape changes (`displayName` is removed, and the required fields must be sent). Every caller is updated in the implementation diff. **Changed specs that are not run in this story are listed and deferred to ALV-N028 (N35-4).**

| Caller | Change | Run in this story? |
|---|---|---|
| Backend tests using `staff-members` or `StaffMemberService` (`ConfigurationApiTests`, `MfaEnrollmentGateTests`, `PracticeOwnerCreationTests`, `PrescriptionWorkflowApiTests`, `ProviderSpecialtyApiTests`, `StaffMemberAndOwnerTests`, `TemporaryPasswordGeneratorTests`, `TemporaryPasswordLifecycleTests`, `TestSupport/TestStaff.cs`) | one shared test builder `TestStaffFields` | yes, focused group G1 (section 10) |
| Client tests: `PracticeSetupWizardPage.test.tsx`, `AccountBootstrap.test.tsx`, `OwnerAdministration.test.tsx`, `AddPracticeOwnerPanel.test.tsx`, Practice Configuration tests | fake servers and form fills | yes, C1 |
| Real-backend specs posting `staff-members` directly: `auth`, `completion`, `patient-flow`, `visit-board`, `calendar`, `schedule` | send the fields through one helper in `e2e/support/testAccounts.ts` | no (ALV-N028) |
| Real-backend specs using the form: `account-bootstrap`, `auth` | fill the fields through one helper | `account-bootstrap` yes (W2); `auth` no (ALV-N028) |
| `practice-setup-wizard-real-backend` and `practice-setup-wizard-resume-real-backend` (ALV-N034) | `fillStaff` / owner creation fill the fields | **yes** (W1, the wizard proof) |

## 9. Decisions for the owner (recommendations; nothing built before the answers)

| # | Question | Recommendation |
|---|---|---|
| D-N35-1 | Are date of birth and photo required? U-048 and Part B list them without "required". | **Both optional.** |
| D-N35-2 | A derived name that already exists (two "John Smith"s) | **Refuse with `staff_name_taken`** and ask for a middle initial. This keeps display-name uniqueness, which wizard reconciliation and existing screens rely on. |
| D-N35-3 | Completing a legacy profile: may it change the display name? | **No.** Legacy display names are never changed automatically, which follows from "preserve exactly". Profiles created after the migration derive their name on create and edit. |
| D-N35-4 | Required-field rule on the server for every create and details edit, with `displayName` removed from the create request | **Yes.** A stale client is refused (400), not allowed to create an incomplete profile. This is what makes the section 8 caller updates necessary. |
| D-N35-5 | "Manage staff" in Part B | **`ManagePracticeConfiguration`** (today's staff permission). No new permission. Note: any role granted it through the permission policy sees date of birth and emergency contacts. |
| D-N35-6 | Do the ALV-N026 prescriber details (licence number, jurisdiction, NPI) count as "identification numbers"? | **No.** They are professional credentials on prescriptions; U-048 places NPI and DEA with providers. Unchanged. |
| D-N35-7 | Self view | **Read-only "My profile"** for every staff member. Self-editing is not in scope. |
| D-N35-8 | Photo limits | PNG/JPEG, at most 5 MiB, each side 64 to 4,096 px, stored at most 512 px, no metadata. |

## 10. Acceptance (ALV-N035, from Part B section 4; wording made testable)

1. Users with `ManagePracticeConfiguration` (create also needs `ManageUsers`) create and edit the approved fields with validation: required first name, last name and phone; middle initial one letter; phone at least 7 digits; email shape; date of birth not in the future and not before 1900; emergency contact name and phone together. A refused save writes nothing and shows the field messages.
2. Callers without `ManagePracticeConfiguration` cannot read any new field or edit any field through any route, and the refusals on the staff routes are audited. Each staff member can read only their own profile through `/api/me/staff-profile`, with no edit route. Existing routes that show staff to other staff return no new field.
3. Existing profiles migrate without loss:
   - every existing column value, including `DisplayName`, is byte-for-byte unchanged, for 0, 1 and many profiles;
   - a second migration run changes nothing;
   - a legacy profile keeps working (sign-in, scheduling, provider selection, inactivation and reactivation, prescriber details, legacy login) and shows "To complete" until completed;
   - completing it never changes its display name.
4. The photo uploads, is shown on the profile and in "My profile", is replaced and is removed. The stored file is a re-encoded derivative without metadata. Oversized, wrong-type, wrong-size, unreadable and animated files are refused with a message, and nothing is written. Re-uploading the same bytes is a no-op.
5. No personal identification number (SSN, Tax ID, driver licence, state ID) can be stored: there is no field, and the staff create and edit requests refuse unknown fields with 400. The existing prescriber credentials are unchanged (D-N35-6).
6. Create, edit, photo changes and refused reads are audited without the sensitive values (names of changed fields only; never phone, email, date of birth, emergency contact or photo bytes).
7. **The wizard's staff step works with the expanded form:**
   - a new staff member is added through step 2 with the required fields;
   - a lost response is still a confirmed save (one profile, one login, no second POST);
   - a request that never arrived is retried with the same Idempotency-Key and creates exactly one profile;
   - the same owner submitting the same derived name with different details gets a conflict, and nothing is written.
8. The Practice Owner is created with the required fields, both by the Deployment Administrator's panel and by "Add staff member" with the owner flag, and the first-sign-in wizard flow is unchanged.

## 11. Focused proof (each run of 5 minutes or less unless the owner approves)

| Group | Content | Expected time |
|---|---|---|
| **G1** server | new `StaffProfileInputTests` (each rule, boundaries: 60/61 characters, 7 digits, 1900-01-01, today and tomorrow, middle initial "ab"/"1"); `StaffProfileApiTests` (create and edit happy paths, 400 field maps, 400 unknown field incl. `ssn` and `displayName`, 409 `staff_name_taken` for derived collisions, stale row version, legacy profile usable through each unchanged route, completion keeps the display name, permission matrix and audited refusal, `/api/me/staff-profile` own/other/none, field-absence on existing staff-returning routes, audit rows without values); `StaffPhotoTests` (happy path, replace, same-bytes no-op, delete, each refusal, metadata absent after re-encode, served headers); `StaffProfileMigrationTests` (0, 1 and many legacy rows byte-identical; second run no change; `Down`); `ExportDomainCatalogTests` (unchanged exclusion); the document integrity tests plus the staff-photo reference cases; the existing login-background tests (shared pipeline) and the updated classes in section 8 | about 3 to 4 min |
| **C1** client | `tsc`; vitest for `StaffProfileFields`, the Staff tab (create, edit, "To complete", read-only legacy name), `MyProfilePage`, `AddPracticeOwnerPanel`, the wizard staff tests (reconciliation on the new fields), and the section 8 client tests | about 1 min |
| **W1** real backend, wizard | `practice-setup-wizard-real-backend` (W0 to W9, updated) and `practice-setup-wizard-resume-real-backend` (R0 to R2): the Practice Owner's creation (W0) and wizard step 2 (W4, W5) with the expanded form, including lost answer, dropped request with the same key, and same-name conflict (acceptance 7, 8) | about 2 min |
| **W2** real backend, staff profiles | new `staff-profile-real-backend` spec: add a staff member with every field; edit; complete a legacy profile created through the test-support fixture (display name unchanged); upload, replace and remove a photo; a refused photo; "My profile" for the staff member; a front-desk user refused; plus `account-bootstrap-real-backend` (Practice Owner creation) | about 2 min |
| **M** listing | the new spec added to `REAL_BACKEND_SPECS`; the mocked listing excludes it and its config finds it | seconds |

All new specs run with `-DatabaseState Fresh` and an absolute `-OutputDir`, and are launched so that Playwright's output reaches the committed log (ALV-N034 lesson). No screenshot may show a temporary password: password panels are never captured, and every image is checked before packaging.

**Broad regression owed to ALV-N028** (ledger rows added at closure):
- **N35-1:** full backend suite.
- **N35-2:** the migration upgraded on a copy of a populated database.
- **N35-3:** full client suite, build, lint and the mocked Playwright suite.
- **N35-4:** the real-backend specs changed in section 8 and not run here (`auth`, `completion`, `patient-flow`, `visit-board`, `calendar`, `schedule`).

## 12. Failure behaviour

| Failure | Behaviour |
|---|---|
| Create transaction fails part-way | rolled back, no profile without its login (unchanged) |
| Photo stored, row update fails | new blob deleted, error logged with class |
| Old photo blob delete fails after commit | logged with class; the now-unreferenced file is listed by the integrity sweep for a reviewer to remove |
| Image decode exceeds limits | refused before decoding (header checks), as the login background does |
| Concurrent edits | row version: second save 409, nothing written |
| Replay of a create | unchanged: "already created", no password (U-108 unchanged) |

## 13. Out of scope

- Address, preferred name, hire and termination dates, licence state and expiry (D-8).
- Self-editing.
- A "Manage staff" permission.
- Changing U-108.
- Any change to providers, prescriber details, sign-in or the wizard's own code.
- Re-deriving legacy display names.
