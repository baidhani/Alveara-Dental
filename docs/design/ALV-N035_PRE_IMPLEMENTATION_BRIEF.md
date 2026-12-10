# ALV-N035 Pre-Implementation Brief: Staff Profiles (U-048)

- **Date:** 2026-12-10. **Session:** CC-20261123-q4vn. **Revision:** 2 (supersedes revision 1, committed in `20669f6`). **Status:** submitted for independent review (`.alveara/reviews/ALV-N035-BRIEF/REVIEW-REQUEST-R02.md`). Revision 1 had no review decision.
- **Story:** ALV-N035, plan item 65e, New Production. Depends on ALV-N034 (COMPLETE, closure `4ed69f6`), which is order only.
- **Authority:**
  - `docs/design/PRE_ALV-N028_COMBINED_BRIEF.md` Part B, section 4 (with sections 1, 8 and 9 rows D-8, D-9, D-10). Part B has had no review decision yet, and this brief is how it is reviewed for ALV-N035.
  - U-048, including the owner decision of 2026-11-25 on identification numbers.
  - The owner's Go of 2026-12-10 (first): keep the approved fields, preserve existing display names, keep legacy profiles usable, and give focused proof that the wizard's staff step works with the expanded form.
  - **The owner's Go of 2026-12-10 (second), which produced this revision:**
    - **Duplicate names:** allow them; preserve legacy display names; document which lookups must use the staff id; keep username conflicts and idempotent retries distinct from display-name collisions.
    - **Private fields:** both `ManagePracticeConfiguration` and `ManageUsers` are needed to read or edit another staff member's private fields. Creating a staff member with a login already requires both, so phone stays required at creation. A caller who can edit ordinary staff details can do so without supplying private fields and without clearing their stored values.
    - **Focused proof:** duplicate-name selection, private-field omission and refusal, and a failed photo replacement that leaves the current photo and blob intact.
    - D-N35-1, 3, 4, 6, 7 and 8 accepted as recommended in revision 1, with required fields enforced on **creation and profile-details edits** only.
- **Regression route:** owner amendment of 2026-12-10 (combined brief, section 1 rule 2). Focused proof is mandatory. Broad regression is `DEFERRED_TO_ALV-N028`, and `releaseCertified: false`.
- **No ALV-N035 code before this brief is approved.** Implementation and push are on hold.

### Changes from revision 1

| Area | Revision 1 | Revision 2 |
|---|---|---|
| Same derived name | refused with `staff_name_taken` | **allowed**; the unique index on `DisplayName` is dropped; lookups by name are listed and moved to the staff id (section 3.2); duplicates are told apart in lists and pickers (section 3.3) |
| Private fields | readable and editable with `ManagePracticeConfiguration` | **phone, email, date of birth and emergency contact** need `ManagePracticeConfiguration` **and** `ManageUsers`; omitted for other callers; an ordinary edit leaves them as stored (sections 2.1, 4, 5) |
| Photo replacement failure | new blob deleted when the row update fails | the same, plus an explicit guarantee and proof that the current photo, its row values and its blob are unchanged (section 6.1) |
| Owner decisions | D-N35-1 to 8 open | all answered (section 9); D-N35-9 is an implementation reading for the reviewer |
| Proof | — | G1, C1 and W2 gain duplicate-name selection, private-field omission and refusal, and failed replacement |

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
| **Duplicate display names are allowed** | owner Go 2026-12-10 (second) |
| **Private fields need `ManagePracticeConfiguration` and `ManageUsers`** | owner Go 2026-12-10 (second) |

## 1. What exists (code survey at `4ed69f6`, extended at `20669f6`)

| Area | Today | Consequence for ALV-N035 |
|---|---|---|
| `StaffProfile` (`Architecture/Identity/IdentityEntities.cs`) | `DisplayName` (required), `JobTitle`, `IsActive`, `UserAccountId`, `RowVersion`, plus ALV-N026 prescriber details `CredentialLabel`, `LicenseNumber`, `LicenseJurisdiction`, `Npi` | New columns are added here. The prescriber details stay exactly as they are (section 2.4). |
| Display-name uniqueness | **A unique database index** (`AlveraDbContext.cs` line 255, `HasIndex(s => s.DisplayName).IsUnique()`), plus pre-checks returning 409 `staff_name_taken` in `StaffMemberService.CreateAsync` (line 72), `StaffProviderService.UpdateStaffDetailsAsync` (line 57) and the test-support fixture `TestStaffProfilesController` (line 38) | The index becomes non-unique and all three checks are removed (section 3.2). |
| Create | `POST /api/config/staff-members` → `StaffMemberService.CreateAsync(displayName, jobTitle, username, role, key, …)`; profile and login in one transaction; idempotency by derived ids; `username_taken` (409) on a duplicate username. **Needs `ManagePracticeConfiguration` (attribute) and `ManageUsers` (checked in `StaffMembersController.RunAsync`).** | The request gains the new fields; the display name is derived (section 3). The caller always holds both permissions, so private fields are accepted and phone stays required. |
| Edit | `PUT /api/config/staff/{id}` → `StaffProviderService.UpdateStaffDetailsAsync(displayName, jobTitle, rowVersion)`; `ManagePracticeConfiguration`; audited "Staff profile updated." without values | Gains ordinary fields and an optional private group (section 4). |
| Other staff writes | `…/active`, `…/prescriber`, `…/unlink-account`, `…/legacy-login` | **Unchanged.** They never require the new fields (section 4). |
| Read | `GET /api/config/staff`, `GET /api/config/staff/{id}`, `ManagePracticeConfiguration`; `StaffDto` | Gains ordinary fields for every caller of these routes; private fields only when the caller also holds `ManageUsers` (section 5). |
| Permission | There is **no "Manage staff" permission**. Staff routes use `ManagePracticeConfiguration`. | Part B's "Manage staff" is read as `ManagePracticeConfiguration` (D-N35-5); private fields add `ManageUsers`. |
| Self view | None | New read-only route and page (section 5). |
| Integrity sweep | `DocumentIntegrityService` counts a stored file as referenced only by `Documents` | Must also count staff photos (section 6). |
| Image handling | `LoginBackgroundPipeline` (ALV-N020-C01, SkiaSharp): content-detected PNG/JPEG only, size and pixel caps, bounded decode, fresh encode, **no metadata copied**, the original never kept; stored through `IBlobStorage` | The staff photo reuses it with its own limits (section 6). |
| Phone and email rules | `PatientInput`: phone at least 7 digits (max 40); email "name@example.com" (max 200) | Reused, without copying (section 3). |
| Export | `ExportDomainCatalog` excludes `StaffProfiles` from every patient package | Unchanged; a test pins it. |
| Unknown request fields | Not refused anywhere (no `JsonUnmappedMemberHandling`) | Added on the staff request records only (acceptance 6). |
| File sizes | `AlveraDbContext.cs` 815 lines (one-time exception for its ALV-N034 lines only); `ConfigurationController.cs` 364; `StaffProviderService.cs` 312; `PeopleTabs.tsx` 290 | `AlveraDbContext.cs` must not grow (section 7). |

## 2. Data model (one migration, additive apart from one index)

### 2.1 New columns on `StaffProfiles` (all nullable)

| Column | Type | Class | Rule on create or details edit |
|---|---|---|---|
| `FirstName` | nvarchar(60) | ordinary | required |
| `MiddleInitial` | nchar(1) | ordinary | optional, one letter A to Z, stored upper case |
| `LastName` | nvarchar(60) | ordinary | required |
| `Phone` | nvarchar(40) | **private** | required on create; on a details edit, required only when the private group is sent (section 4) |
| `Email` | nvarchar(200) | **private** | optional, email shape |
| `DateOfBirth` | date | **private** | optional (D-N35-1); not in the future and not before 1900-01-01 (practice clock) |
| `EmergencyContactName`, `EmergencyContactRelationship`, `EmergencyContactPhone` | nvarchar(120), nvarchar(60), nvarchar(40) | **private** | optional as a group. If any part is given, name and phone are required (relationship optional), and the phone follows the phone rule. |
| `PhotoBlobId`, `PhotoContentType`, `PhotoSha256`, `PhotoWidth`, `PhotoHeight` | uniqueidentifier, nvarchar(20), char(64), int, int | ordinary | set only by the photo routes (section 6) |

- **Private fields** are exactly: phone, email, date of birth and the three emergency-contact columns. Everything else is ordinary. The photo is treated as ordinary: it is the picture shown on the profile, not contact data (D-N35-9).
- The emergency contact is three plain columns, not an owned type. Part B's "owned type" wording is satisfied in substance: one group, validated together.

### 2.2 Migration

- `ALTER TABLE ADD` for the new columns, all nullable, and **the `DisplayName` index changes from unique to non-unique** (drop and recreate). It stays as an index because the staff lists order by display name. **No data update:** `DisplayName` and every existing value are untouched.
- `Down` drops the new columns and restores the unique index. If duplicate names exist by then, the `Down` fails before changing anything, with an error naming the duplicates; this is documented in the migration, and nothing is half-applied (one transaction).
- Repeat run: EF applies a migration once (`__EFMigrationsHistory`), so a second `database update` changes nothing. The proof is byte comparison of every existing `StaffProfiles` row before and after, for 0, 1 and many profiles (acceptance 3).

### 2.3 "Legacy" and "to complete"

- **Legacy profile:** any profile with `FirstName`, `LastName` or `Phone` empty. Every profile is legacy right after the migration.
- **Incompleteness changes nothing.** It never affects sign-in, scheduling, provider selection, inactivation, prescriber details, `legacy-login`, reports or any other existing use. It is only shown: the staff list shows a "Profile incomplete" badge, and the profile lists "To complete: …" for each missing required field.
- `StaffDto` gains `profileComplete` (bool) and `missingFields` (string[]), computed, not stored. `missingFields` names a missing field without any value. "phone" can appear in it for a caller without `ManageUsers`, whose screen says that someone with both permissions must complete it.

### 2.4 Identification numbers

- No column, request field or form field for SSN, Tax ID, driver licence or state ID. The staff request records refuse unknown fields (section 3), so such a field is rejected with 400 and never silently dropped.
- **Unchanged:** the ALV-N026 prescriber details (`CredentialLabel`, `LicenseNumber`, `LicenseJurisdiction`, `Npi`) are professional credentials printed on prescriptions, not personal identification (D-N35-6, accepted).

## 3. Create: "Add staff member" (form, wizard step 2, Practice Owner panel)

### 3.1 Request and validation

- **Request:** `AddStaffMemberRequest` gains `FirstName`, `MiddleInitial`, `LastName`, `Phone`, `Email`, `DateOfBirth`, and `EmergencyContact { Name, Relationship, Phone }`. **`DisplayName` is removed from the request.** Its record carries `[JsonUnmappedMemberHandling(Disallow)]`, so an old client sending `displayName`, or any unknown field, gets 400 `unknown_field`.
- **Permissions:** unchanged: `ManagePracticeConfiguration` and `ManageUsers`. The creator therefore always holds both, so the private fields are accepted and **phone is required on create**.
- **Validation:** one shared `StaffProfileInput` (new, about 90 lines) implements the section 2.1 rules. It reuses the patient phone-digit and email-shape helpers by extracting them into a small shared `ContactRules` (patient behaviour and messages unchanged, proven by the existing patient tests). Field errors come back as 400 with a per-field map.
- **Derived display name:** `First Last`, or `First M. Last` when a middle initial is given, trimmed and with single spaces.

### 3.2 Duplicate names: what is a conflict and what is not

| Situation | Result |
|---|---|
| Same derived display name as an existing profile (active or inactive), different username | **Allowed.** A second profile is created with its own id and login. No 409. |
| Same username as an existing login | **409 `username_taken`**, nothing written (unchanged). The username is the unique sign-in name and is the conflict that remains. |
| Replay with the same Idempotency-Key | **200 `already_created`**, no new rows, no password (unchanged; the ids derive from actor and key, not from the name). U-108 stays UNASSIGNED and is not widened. |
| Two different keys, same names and same username | the second gets `username_taken` |

**Lookups by display name, and what changes** (survey: search for display-name comparisons, finds and maps across the server, test support, client and e2e specs):

| Place | Today | Change |
|---|---|---|
| `StaffMemberService.CreateAsync` line 72; `StaffProviderService.UpdateStaffDetailsAsync` line 57 | uniqueness pre-check by name | **removed** |
| `TestStaffProfilesController` line 38 (test support) | uniqueness pre-check by name | **removed**; `TestSupportGuardTests` line 224 changes from expecting `staff_name_taken` to expecting a second fixture |
| Unique index, `AlveraDbContext.cs` line 255 | enforces uniqueness | non-unique (section 2.2) |
| Staff list ordering (`StaffProviderService` lines 23 and 107; `SchedulingConfiguration` line 36) | `OrderBy(DisplayName)` | add `.ThenBy(Id)` so duplicates sort deterministically |
| Wizard save reconciliation (`PeopleTabs.tsx` line 141, `staffWithLogins`) | finds the row **by username** (ALV-N034) | unchanged; it compares the new submitted fields with the reloaded row |
| Client pickers and labels (`PeopleTabs.tsx` provider "Staff member" select line 204 and label line 262; `TransferPracticeOwnerDialog.tsx` lines 98 and 133; calendar `NewAppointmentPanel.tsx` line 95 and `AppointmentPanel.tsx` line 155) | choose and look up by **id**, show the display name | values stay ids; the shown label uses the section 3.3 disambiguation |
| Records that print a name (prescriptions, audit reader, billing, clinical, documents "by …") | resolve the staff member by id and print the name, or print a stored name snapshot | unchanged; see section 13 |
| Real-backend specs finding staff by display name: `practice-setup-wizard-real-backend` (lines 278, 312, 323, 330, 331, 391), `owner-transfer-recovery-real-backend` (line 109), `mfa-admin-reset-real-backend` (line 160) | `find(s => s.displayName === …)` | find by the id or username created; the wizard spec is run in W1; the other two are changed the same way and deferred (N35-4) |

No other business logic on the server looks staff up by display name: every other use resolves the staff member by id and only shows the name.

### 3.3 Telling duplicates apart in lists and pickers

- **Rule:** when two or more entries **in the same list or picker** share a display name, each of them shows a qualifier after the name: the job title when present, then the username when the profile has a login, for example `Pat Lee (Hygienist, pat.lee2)`. If both are empty, the qualifier is `staff ` plus the last four characters of the staff id. Entries with a unique name show the name alone, so nothing changes for practices without duplicates.
- **Where:** one pure client function `distinguishStaffNames(rows)` (new `staffNameLabels.ts`, under 60 lines, unit tested), used by the staff list, the provider "Staff member" picker, the Practice Owner transfer picker and the calendar provider labels. The provider list and scheduling snapshot gain `jobTitle` and `username` where they do not already carry them.
- **Legacy display names are preserved:** the qualifier is display-only and never stored; `DisplayName` is never rewritten. The staff list also shows the username column, so two rows are always distinguishable there.

### 3.4 Other create callers

- **Practice Owner panel** (`AddPracticeOwnerPanel.tsx`, used by the Deployment Administrator) sends the same request, so it gains the same fields. **Setup itself is unchanged:** the Deployment Administrator has no staff profile.
- **Wizard (ALV-N034):** step 2 renders the same `StaffTab`, so it gets the expanded form with no wizard code change. Save-outcome reconciliation already finds the row by username and compares the submitted fields with the reloaded row; the compared fields become the new ones. Date of birth and phones are compared in normalised form (date-only string; phone as entered).

## 4. Edit and completing a legacy profile

- `PUT /api/config/staff/{id}` (`SaveStaffRequest`, unknown fields refused) carries:
  - **ordinary fields** (always): `FirstName`, `MiddleInitial`, `LastName`, `JobTitle`, `RowVersion`;
  - **an optional `Private` group**: `{ Phone, Email, DateOfBirth, EmergencyContact }`.
- **Private group absent:** the stored private values are kept exactly. This is how a caller with only `ManagePracticeConfiguration` edits ordinary details. Omission never clears.
- **Private group present:** it needs `ManageUsers` as well. Without it, the whole request is refused 403 `private_fields_not_permitted`, nothing is written, and the refusal is audited (no values). With it, the group replaces the stored private values as a whole (an empty email or a missing emergency contact inside the group clears that value), and phone is required inside it.
- **Required-field rule on a details edit:** first and last name are always required. Phone is required whenever the private group is sent. A legacy profile without a phone can therefore have its names completed by a caller without `ManageUsers`; it stays "To complete: phone" until someone with both permissions adds it.
- **The existing display name is never changed by an edit or by completion** (D-N35-3, accepted). For a profile created after the migration, an edit re-derives the display name from the edited names. A legacy profile keeps its stored name, and the form shows it read-only with the note "Kept from before profiles had separate names."
- `…/active`, `…/prescriber`, `…/unlink-account` and `…/legacy-login` **never require the new fields**. Inactivating, reactivating, editing prescriber details or creating a login for an incomplete legacy profile works exactly as before (acceptance 3).
- Row-version concurrency is unchanged (stale save → 409, nothing written).
- **Client:** the form shows the private section only when the caller holds both permissions (from the existing effective-permissions read). Without `ManageUsers`, the private section is not rendered and the request never contains the group. The server rule above is the enforcement; the screen only follows it.

## 5. Who sees what (server-enforced)

| Caller | Can read | Can edit |
|---|---|---|
| `ManagePracticeConfiguration` **and** `ManageUsers` | every field of every profile, through `/api/config/staff*` | every field (create and edit) |
| `ManagePracticeConfiguration` only | ordinary fields, `profileComplete`, `missingFields` and the photo of every profile. **Private properties are omitted from the response** (absent, not null). | ordinary fields only (section 4); cannot create staff (needs `ManageUsers`, as today) |
| Any signed-in staff member, for their **own** linked profile | `GET /api/me/staff-profile` (new): own names, job title, phone, email, date of birth, emergency contact, photo, completeness (D-N35-7, accepted) | nothing in this story |
| Any other caller | none of the new fields. No existing route that shows staff to other staff (directories, schedules, message pickers, reports, audit reader, clinical names) returns them | — |

- **Omission, not masking:** `StaffDto` carries its private part as a separate nested `Private` object that the controller fills only when `ManageUsers` is held; otherwise the values are never loaded into the response. A test asserts the property is absent from the JSON.
- A caller without `ManagePracticeConfiguration` gets 403 on `/api/config/staff*`, as today. This story adds an audit row `StaffProfileAccessRefused` (actor and route, no values) for that refusal on the staff read routes and for `private_fields_not_permitted`.
- A Deployment Administrator or an account with no linked profile gets 404 `no_staff_profile` from `/api/me/staff-profile`.

## 6. Staff photo

- **Routes** (all `ManagePracticeConfiguration`; the photo is an ordinary field, D-N35-9):
  - `PUT /api/config/staff/{id}/photo` (multipart, CSRF, row version);
  - `DELETE /api/config/staff/{id}/photo` (CSRF, row version);
  - `GET /api/config/staff/{id}/photo`;
  - `GET /api/me/staff-profile/photo` (own profile only);
  - all `no-store`, stored content type, `X-Content-Type-Options: nosniff`.
- **Processing:** `LoginBackgroundPipeline`'s checks and re-encode are lifted into a shared `ImageDerivativePipeline(options)`. The login background keeps its exact constants and behaviour (its existing tests, unchanged). Staff photo options (D-N35-8, accepted): input up to 5 MiB, PNG or JPEG by content, extension must agree; each side 64 to 4,096 px; animated PNG refused; derivative long side at most 512 px; no metadata kept; the original bytes never stored.
- **Storage:** derivative through `IBlobStorage`; the profile row holds the blob id and SHA-256.
- **Integrity sweep (shared component, required change):** `DocumentIntegrityService` treats a stored file as unreferenced when no `Documents` row points to it (`ListOrphansAsync`; `RemoveOneAsync` line 171). ALV-N035 makes both checks also count `StaffProfiles.PhotoBlobId`. A staff photo is never listed, and `RemoveOrphansAsync` answers `StillReferenced` for it.

### 6.1 Replacing a photo, and what a failure leaves

Order of operations:

1. Validate and re-encode **in memory**. Any refusal stops here: nothing stored, row untouched.
2. Same SHA-256 as the current photo: no-op, 200, no new blob.
3. Write the new blob.
4. Update the row (row version checked) in one `SaveChanges`.
5. After commit, delete the old blob.

| Failure | What is left | Current photo |
|---|---|---|
| Refused at step 1 (`photo_too_large`, `photo_type_not_allowed`, `photo_dimensions`, `photo_unreadable`) | nothing written | **row values and blob unchanged** |
| Blob write fails at step 3 | nothing referenced; a partial file, if any, is reported by the sweep | **unchanged** |
| Row update fails at step 4 (stale row version → 409, or a database error) | the new blob is deleted; if that delete also fails, it is logged with an error class and the sweep lists it as an orphan | **unchanged**: same `PhotoBlobId` and `PhotoSha256`, same bytes served, old blob still present and not listed as an orphan |
| Old-blob delete fails at step 5 | new photo current; old file logged with an error class and listed by the sweep | the new one |

The old blob is never deleted before the row points at the new one, so no failure can leave the profile pointing at a missing file. Errors are never swallowed.

- **Audit:** `StaffPhotoReplaced` / `StaffPhotoRemoved` with the profile id and SHA-256 only.

## 7. Placement and file sizes

| File | Plan | Expected lines |
|---|---|---|
| `AlveraDbContext.cs` (815) | Move the existing `StaffProfile` configuration into `Data/StaffProfileConfiguration.cs` (`IEntityTypeConfiguration`), applied by one line. The new columns and the non-unique index are configured there. **The file gets smaller.** | ≤ 815 |
| `IdentityEntities.cs` (163) | new properties | about 185 |
| `StaffMemberService.cs` (231) | takes a `StaffProfileFields` value; uniqueness check removed | about 235 |
| `StaffProviderService.cs` (312) | details update takes ordinary fields and an optional private group; uniqueness check removed; `ThenBy(Id)` | about 330 |
| new `StaffProfileInput.cs`, `ContactRules.cs`, `StaffPhotoService.cs`, `ImageDerivativePipeline.cs`, `MyStaffProfileController.cs`, `StaffPhotoController.cs` | one responsibility each | each under 200 |
| `ConfigurationController.cs` (364) | private-field gate on the staff read and edit routes | ≤ 390 |
| client: `PeopleTabs.tsx` (290), `StaffMemberDialogs.tsx` (138), `AddPracticeOwnerPanel.tsx` (83), `TransferPracticeOwnerDialog.tsx` | the shared field set goes in a new `StaffProfileFields.tsx`; labels through `staffNameLabels.ts` | each ≤ 500 |
| new client page `MyProfilePage.tsx`, route `/my-profile`, link in the account area | read-only | under 200 |

No file passes 500 lines, and no exception is needed.

## 8. Callers that must change in this story

The create request changes (`displayName` removed, required fields added) and `staff_name_taken` no longer exists. Every caller is updated in the implementation diff. **Changed specs that are not run in this story are listed and deferred to ALV-N028 (N35-4).**

| Caller | Change | Run in this story? |
|---|---|---|
| Backend tests using `staff-members` or `StaffMemberService` (`ConfigurationApiTests`, `MfaEnrollmentGateTests`, `PracticeOwnerCreationTests`, `PrescriptionWorkflowApiTests`, `ProviderSpecialtyApiTests`, `StaffMemberAndOwnerTests` incl. line 146, `TemporaryPasswordGeneratorTests`, `TemporaryPasswordLifecycleTests`, `TestSupportGuardTests` line 224, `TestSupport/TestStaff.cs`) | one shared test builder `TestStaffFields`; the two `staff_name_taken` expectations become duplicate-allowed expectations | yes, G1 |
| Client tests: `PracticeSetupWizardPage.test.tsx`, `AccountBootstrap.test.tsx`, `OwnerAdministration.test.tsx`, `AddPracticeOwnerPanel.test.tsx`, `TransferPracticeOwnerDialog` tests, Practice Configuration tests | fake servers, form fills, labels | yes, C1 |
| Real-backend specs posting `staff-members` directly: `auth`, `completion`, `patient-flow`, `visit-board`, `calendar`, `schedule` | send the fields through one helper in `e2e/support/testAccounts.ts` | no (ALV-N028) |
| Real-backend specs finding staff by display name: `owner-transfer-recovery`, `mfa-admin-reset` | find by id or username | no (ALV-N028) |
| Real-backend specs using the form: `account-bootstrap`, `auth` | fill the fields through one helper | `account-bootstrap` yes (W2); `auth` no (ALV-N028) |
| `practice-setup-wizard-real-backend` and `practice-setup-wizard-resume-real-backend` (ALV-N034) | form fills; staff found by username; the same-name conflict case is replaced (acceptance 8) | **yes** (W1) |

## 9. Owner decisions (all answered)

| # | Question | Decision |
|---|---|---|
| D-N35-1 | Are date of birth and photo required? | **Both optional.** Accepted 2026-12-10. |
| D-N35-2 | Same derived name | **Allowed.** Legacy names preserved; lookups by id; username conflicts and replays kept distinct (section 3.2); duplicates told apart by a display-only qualifier (section 3.3). Owner 2026-12-10. |
| D-N35-3 | Completing a legacy profile: may it change the display name? | **No.** Accepted 2026-12-10. |
| D-N35-4 | Required fields on the server | **Yes, on creation and profile-details edits only.** Deactivation, prescriber edits and the other existing actions work on incomplete legacy profiles. Accepted 2026-12-10. |
| D-N35-5 | Permissions | **`ManagePracticeConfiguration`** for staff and ordinary fields; **plus `ManageUsers`** to read or edit another staff member's private fields. No new permission. Owner 2026-12-10. |
| D-N35-6 | Prescriber details as identification numbers? | **No.** Unchanged. Accepted 2026-12-10. |
| D-N35-7 | Self view | **Read-only "My profile".** Accepted 2026-12-10. |
| D-N35-8 | Photo limits | PNG/JPEG, at most 5 MiB, each side 64 to 4,096 px, stored at most 512 px, no metadata. Accepted 2026-12-10. |
| D-N35-9 | Is the photo a private field? | **Implementation reading, for the reviewer to confirm:** no. It is the profile picture, not contact data, and the owner's list of private fields (contact details, date of birth, emergency contact) does not include it. It follows `ManagePracticeConfiguration`. |

## 10. Acceptance (ALV-N035, from Part B section 4; wording made testable)

1. Users with `ManagePracticeConfiguration` and `ManageUsers` create staff with the approved fields and validation: required first name, last name and phone; middle initial one letter; phone at least 7 digits; email shape; date of birth not in the future and not before 1900; emergency contact name and phone together. They edit every field. A refused save writes nothing and shows the field messages.
2. **Private fields:**
   - a caller with `ManagePracticeConfiguration` but not `ManageUsers` receives staff responses **without** the private properties (absent from the JSON), on the list and the single-profile route;
   - that caller can save ordinary details without the private group, and every stored private value is byte-for-byte unchanged afterwards;
   - that caller sending the private group is refused 403 `private_fields_not_permitted`, nothing is written, and the refusal is audited;
   - callers without `ManagePracticeConfiguration` cannot read any new field or edit anything through `/api/config/staff*`, and the refusals are audited;
   - each staff member reads only their own profile through `/api/me/staff-profile`, with no edit route;
   - existing routes that show staff to other staff return no new field.
3. Existing profiles migrate without loss:
   - every existing column value, including `DisplayName`, is byte-for-byte unchanged, for 0, 1 and many profiles;
   - a second migration run changes nothing;
   - a legacy profile keeps working (sign-in, scheduling, provider selection, inactivation and reactivation, prescriber details, legacy login) and shows "To complete" until completed;
   - completing it never changes its display name.
4. **Duplicate names:**
   - two staff members with the same derived name are both created, each with its own id and login;
   - a legacy display name equal to a new derived name is allowed, and the legacy name is unchanged;
   - a duplicate username is still 409 `username_taken` with nothing written, and a same-key replay is still `already_created` with no second profile;
   - in the staff list, the provider "Staff member" picker and the Practice Owner transfer picker, the two entries carry different visible labels, and **selecting the second one acts on the second profile's id** (the provider is created for, or ownership is transferred to, that id and not the other).
5. The photo uploads, is shown on the profile and in "My profile", is replaced and is removed. The stored file is a re-encoded derivative without metadata. Oversized, wrong-type, wrong-size, unreadable and animated files are refused with a message, and nothing is written. Re-uploading the same bytes is a no-op. **A failed replacement (a refused file, and a row update that fails after the new blob is written) leaves the current photo's row values, served bytes and blob unchanged, leaves no new referenced blob, and the old blob is not listed as an orphan.**
6. No personal identification number (SSN, Tax ID, driver licence, state ID) can be stored: there is no field, and the staff create and edit requests refuse unknown fields with 400. The existing prescriber credentials are unchanged.
7. Create, edit, photo changes and refused reads and writes are audited without the sensitive values (names of changed fields only; never phone, email, date of birth, emergency contact or photo bytes).
8. **The wizard's staff step works with the expanded form:**
   - a new staff member is added through step 2 with the required fields;
   - a lost response is still a confirmed save (one profile, one login, no second POST);
   - a request that never arrived is retried with the same Idempotency-Key and creates exactly one profile;
   - a second submission with **the same username** and different details gets `username_taken`, and nothing is written;
   - a second staff member with **the same name and a different username** is added as a separate profile.
9. The Practice Owner is created with the required fields, both by the Deployment Administrator's panel and by "Add staff member" with the owner flag, and the first-sign-in wizard flow is unchanged.

## 11. Focused proof (each run of 5 minutes or less unless the owner approves)

| Group | Content | Expected time |
|---|---|---|
| **G1** server | new `StaffProfileInputTests` (each rule; boundaries: 60/61 characters, 7 digits, 1900-01-01, today and tomorrow, middle initial "ab"/"1"); `StaffProfileApiTests` (create and edit happy paths, 400 field maps, 400 unknown field incl. `ssn` and `displayName`; **duplicate names**: same name twice → two profiles, legacy name equal to a new derived name, `username_taken`, same-key replay; stale row version; legacy profile usable through each unchanged route; completion keeps the display name; **private fields**: matrix of both / `ManagePracticeConfiguration` only / neither on list, single read, edit without the group (stored private values byte-identical), edit with the group (403, nothing written, audited); `/api/me/staff-profile` own/other/none; field absence on existing staff-returning routes; audit rows without values); `StaffPhotoTests` (happy path, replace, same-bytes no-op, delete, each refusal, metadata absent, served headers; **failed replacement**: a refused file, and an injected row-update failure after the blob write, each asserting that the row's photo columns, the served bytes and the old blob are unchanged, the new blob is gone, and the sweep does not list the old blob); `StaffProfileMigrationTests` (0, 1 and many legacy rows byte-identical; index non-unique; second run no change; `Down` with and without duplicates); `ExportDomainCatalogTests`; the document integrity tests plus the staff-photo reference cases; the login-background tests (shared pipeline); the updated classes in section 8 | about 3 to 4 min |
| **C1** client | `tsc`; vitest for `StaffProfileFields` (private section shown only with both permissions; the edit request has no private group without `ManageUsers`), `staffNameLabels` (no duplicates → names alone; duplicates → qualifiers; id fallback), the Staff tab (create, edit, "To complete", read-only legacy name, duplicate rows), the provider picker and the transfer picker (**selecting the second of two same-name entries submits the second id**), `MyProfilePage`, `AddPracticeOwnerPanel`, the wizard staff tests, and the section 8 client tests | about 1 min |
| **W1** real backend, wizard | `practice-setup-wizard-real-backend` (W0 to W9, updated) and `practice-setup-wizard-resume-real-backend` (R0 to R2): the Practice Owner's creation and wizard step 2 with the expanded form, including lost answer, dropped request with the same key, same-username conflict and a same-name second staff member (acceptance 8, 9) | about 2 min |
| **W2** real backend, staff profiles | new `staff-profile-real-backend` spec: add a staff member with every field; add a second with the same name, then make the second one a provider through the picker and check the provider is linked to the second id; edit; complete a legacy profile created through the test-support fixture (display name unchanged); a user with `ManagePracticeConfiguration` only (a test role granted through the permission policy) sees no private fields and saves ordinary details, and the owner then reads the private values back unchanged; upload, replace and remove a photo; a refused replacement leaves the current photo shown; "My profile" for the staff member; a front-desk user refused; plus `account-bootstrap-real-backend` | about 2 to 3 min |
| **M** listing | the new spec added to `REAL_BACKEND_SPECS`; the mocked listing excludes it and its config finds it | seconds |

All new specs run with `-DatabaseState Fresh` and an absolute `-OutputDir`, launched so Playwright's output reaches the committed log (ALV-N034 lesson). No screenshot may show a temporary password: password panels are never captured, and every image is checked before packaging. Screenshots showing private fields use fictitious test values only.

The injected row-update failure in G1 uses a `SaveChanges` interceptor registered only in the test host; no production switch is added.

**Broad regression owed to ALV-N028** (ledger rows added at closure):
- **N35-1:** full backend suite.
- **N35-2:** the migration upgraded on a copy of a populated database.
- **N35-3:** full client suite, build, lint and the mocked Playwright suite.
- **N35-4:** the real-backend specs changed in section 8 and not run here (`auth`, `completion`, `patient-flow`, `visit-board`, `calendar`, `schedule`, `owner-transfer-recovery`, `mfa-admin-reset`).

## 12. Failure behaviour

| Failure | Behaviour |
|---|---|
| Create transaction fails part-way | rolled back, no profile without its login (unchanged) |
| Private group sent without `ManageUsers` | 403, nothing written, audited |
| Photo failures | section 6.1; the current photo is never lost |
| Image decode exceeds limits | refused before decoding (header checks), as the login background does |
| Concurrent edits | row version: second save 409, nothing written |
| Replay of a create | unchanged: "already created", no password (U-108 unchanged) |
| Migration `Down` with duplicate names | fails before changing anything, naming the duplicates |

## 13. Out of scope

- Address, preferred name, hire and termination dates, licence state and expiry (D-8).
- Self-editing.
- A "Manage staff" permission.
- Changing U-108.
- Any change to providers, prescriber details, sign-in or the wizard's own code.
- Re-deriving legacy display names.
- **Historical records that print a staff name** (prescriptions, audit, clinical and billing "by …" text) are unchanged. Where two staff share a name, those printed names do not tell them apart; the records keep the staff id, so nothing is lost. A qualifier on printed records would need its own finding, which I will log as a U-finding at implementation if the owner wants one.
