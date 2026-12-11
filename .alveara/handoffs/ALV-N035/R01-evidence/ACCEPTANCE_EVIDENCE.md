# ALV-N035 R01: acceptance evidence (brief section 10)

Proposed **6 of 9 passed; AC-3, AC-4, AC-5 supported but flagged.** Server test names are from `src/Alveara.Api.Tests`; runs in `TEST_RESULTS.md`.

## AC-1 Create and edit with the approved fields and validation - passed
- `StaffProfileInputTests` (G1-a): each rule with boundaries - names at most 60, middle initial one letter, phone 7 digits, email shape, date of birth 1900-01-01 to today, emergency contact pairing, all required fields reported together.
- `StaffProfileApiTests.Add_staff_member_stores_every_field_derives_the_name_and_refuses_bad_or_unknown_input_writing_nothing` (G1-b2): every field stored, derived "First M. Last", 400 field map with nothing written.
- Client: `staffProfileFields` tests (C1-d); AccountBootstrap, AddPracticeOwnerPanel and wizard tests fill the new fields (C1-b/c).
- Browser: W2a SP-1 (every field through the form, values read back), SP-2 (edit keeps private values).

## AC-2 Private fields - passed
- `Private_fields_are_absent_for_a_caller_without_manage_users_kept_by_their_edit_and_refused_when_they_send_them` (G1-b2): `private` absent on list and single read for ManagePracticeConfiguration-only; edit without the group keeps stored values; sending the group 403 `private_fields_not_permitted`, nothing written, audited; Front Desk refused on the reads with each refusal audited; no private value in any audit row.
- `Routes_that_show_staff_to_other_staff_return_no_new_field` (G1-b2): providers, scheduling, users and whoami carry no new field.
- `/api/me/staff-profile`: own profile, 404 without one, no edit route (legacy test, G1-b2).
- Browser: W2a SP-4 (Office Manager: no `private` property, 403 on send, form has no Phone/Email, ordinary save, owner reads private values unchanged; My profile read-only), SP-7 (Front Desk 403 on list, single read and photo; My profile "no staff profile").

## AC-3 Migration and legacy profiles - supported, flagged
- `StaffProfileMigrationTests` (G1-a): 0, 1 and many legacy rows byte-identical, new columns empty, second run no change; rollback refuses while names are shared and succeeds once they are not.
- `A_legacy_profile_works_through_the_unchanged_routes_and_completing_it_never_renames_it` (G1-b2): "To complete" fields, prescriber details, deactivate and reactivate, legacy login creation, completion keeps "Old Name Kept", a second edit still keeps it.
- Browser: W2a SP-3 (legacy fixture completed, display name unchanged, profile complete); every test-support fixture profile in W1/W2 is legacy and signs in (e.g. W2a SP-4 Office Manager, My profile showing "To complete").
- **Flag:** scheduling and provider selection of a *legacy* profile are not exercised as such (the scheduling and provider routes are covered by `Routes_that_show_staff...` and the unchanged neighbour classes in G1-b).

## AC-4 Duplicate names - supported, flagged
- `Two_staff_members_may_share_a_name_while_usernames_and_replays_keep_their_meaning` (G1-b, G1-b2): two "Pat Lee" profiles with their own ids and logins; legacy name equal to a derived name allowed and unchanged; duplicate username 409 `username_taken` with nothing written; same-key replay `already_created` with no second profile; making the **second** one a provider links exactly that id.
- `StaffMemberAndOwnerTests` (G1-b2): line 146 now expects 201 and two profiles.
- Client: `staffNameLabels` tests (C1-d) incl. same name + same job title + no login -> id-tail labels distinct.
- Browser: W1a W5 (same name, different username added as a second profile; list shows both with usernames; screenshot `W5-same-name-second-person.png`); W1a W6 (wizard provider picker shows the id-tail qualifier); W2a SP-6 (provider picker: two options with the shared name and two distinct texts; selecting the second id creates the provider for that id and not the first).
- **Flag:** the Practice Owner **transfer** picker uses the same labels (`TransferPracticeOwnerDialog.tsx`, option value = id, unchanged), but selection of the second same-named person there is **not tested**.

## AC-5 Photo - supported, flagged
- `StaffPhotoTests` (G1-a): upload re-encoded to at most 512 px with EXIF/XMP/IPTC markers absent; served back; same bytes = no-op; replace; remove; audit carries SHA-256 only; each refusal (too large, wrong type, animated PNG, dimensions, unreadable) writes nothing and leaves the current photo; **failed replacement**: stale row version (new blob deleted, current unchanged); uncertain save that did not commit (only the unreferenced new blob deleted); uncertain save that did commit (new photo stays); re-read also fails (nothing deleted, current stays); failed old-blob delete after commit (new photo current, old file listed for review). Each asserts row values, served bytes, blob presence and that the current blob is not an orphan (`StillReferenced`).
- Client: `StaffPhotoAction` tests (C1-e) - multipart with row version; refused file shows why, keeps the current image, no reload; 409 conflict message; remove; no Remove without a photo.
- Browser: W2a SP-5 - upload, replace (SHA changes), refused 32x32 replacement keeps the current photo shown and the SHA unchanged, served `no-store`, remove.
- **Flag:** "shown in My profile" is proven only for the no-photo case (SP-4, `MyProfilePage` tests); `/api/me/staff-profile/photo` is tested only for the 404 case.

## AC-6 No identification numbers; unknown fields refused - passed
- No such column or property exists. `Add_staff_member...` (G1-b2): `ssn` and an old `displayName` body refused 400 `unknown_field`; an edit with an unknown field refused. Prescriber credentials kept (legacy test asserts the NPI after completion).

## AC-7 Audit without sensitive values - passed
- Private-fields test: no audit row contains a phone, email, date of birth or emergency-contact value; refusals audited. Photo audit rows match `sha256 <64 hex>.` only. Edits list changed field names (service code; asserted through the absence of values).

## AC-8 Wizard staff step - passed
- W1a W4 (lost answer: one profile, one login, no second POST), W5 (dropped request retried with the same key, one profile; same username with different details is a conflict, nothing created; same name with another username is a new profile). W1b R0-R2 resume unchanged. Client wizard tests (C1-b).

## AC-9 Practice Owner creation - passed
- W2b S14-d (Deployment Administrator adds the owner through Add staff member with the owner flag and the new fields; temporary password shown once - screenshot deleted, see PACKAGE_EXCLUSIONS); W1a W0 and W1b R0 (owner created, first sign-in and forced change open the wizard as before).
- Add Practice Owner panel: `AddPracticeOwnerPanel` tests (C1-c) - one POST with the new fields, `practiceOwner: true`, errors keep the input. Not exercised in a browser.
