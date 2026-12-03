# ALV-N027 slice 6, Addendum 05: provider specialty contract (catalogue v1, migration, API, eligibility)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-02
- **Revision:** 1
- **Status:** PROPOSED for independent review. **No Part B product code, fixture change or migration run before approval.**
- **Amends:** `ALV-N027_PRE_IMPLEMENTATION_BRIEF.md` §6 (specialty catalogue, PD-31) and §11 (the endpoints and responses summary). The brief itself is not edited; once approved, this addendum is the authority for N27-S6-01 (F-023, F-024).
- **Owner direction (2026-12-02):** the recommendations and corrections listed in §10. Owner rulings are marked **(owner)**.
- **Why an addendum (BR-8):** the Part B verify-first found that:
  - §11 lists no change to the provider API, yet the catalogue changes what the API takes and returns;
  - §6 leaves the old column, the rollback, the field-error shape, the count report and the behaviour of existing ineligible providers unspecified.

## 1. Verify-first facts (read-only, 2026-12-02)

**Storage:**
- `ProviderProfile.Specialty` is `nvarchar(80) NOT NULL` free text: trimmed, 1–80 characters (`ConfigurationWrite.RequireName`).
- The only writers are `StaffProviderService.CreateProviderAsync` and `UpdateProviderAsync`.

**Role:**
- `UserAccount.Role` is an enum stored as an int (`Dentist`=0, `Hygienist`=1).
- `StaffProfile.UserAccountId` is nullable, so a provider's staff profile may have no account.

**Readers of the specialty:**
- the provider DTO and `SaveProviderRequest` (`/api/config/providers`)
- `SchedulableProvider` (scheduling preview)
- `ProviderChoice` (completion screens)
- client `configApi.ts`, `completionApi.ts` and five pages

**Not affected:**
- the patient export package (it excludes `ProviderProfiles`)
- the appointment import (it does not read the specialty)

**Errors:** `ConfigurationException` carries only `code` and `message`; responses are `{ error, message }` with no field errors.

**Migrations:** the app never applies them. At startup it reports `UpgradeRequired`, and an external tool applies them (`dotnet ef database update`, through the repository scripts). SQL `PRINT` output is therefore not captured by anything the product controls.

**Precedents:**
- `20261124070258_AddAccountKindSetupTokensAndPracticeOwner` writes an audit row during the upgrade ("Actor: system (upgrade)").
- Practice-wide audit rows use `Guid.Empty` as the target (for example `DocumentSizeLimitChanged`).

**AlveraDev (counts only):**
- 2 active providers.
- "General dentistry" on a Dentist account becomes GEN by its label.
- "Hygiene" on a Hygienist account becomes HYG by its alias.
- No CUSTOM and no ineligible provider. The shortest value is 7 characters.

**Fixture impact (tests only):**
- `CompletionTestBase.ProviderAsync` makes a provider from a staff profile with **no account**; under §6 it becomes ineligible.
- 13 real-backend walkthroughs and several backend fixtures send `specialty: "General dentistry"`.

## 2. Catalogue version 1 (unchanged from brief §6)

**Codes and labels:**

| Code | Display label |
|---|---|
| `GEN` | General Dentistry |
| `HYG` | Dental Hygiene |
| `ANES` | Dental Anesthesiology |
| `DPH` | Dental Public Health |
| `ENDO` | Endodontics |
| `OMFP` | Oral and Maxillofacial Pathology |
| `OMFR` | Oral and Maxillofacial Radiology |
| `OMFS` | Oral and Maxillofacial Surgery |
| `OMED` | Oral Medicine |
| `OFP` | Orofacial Pain |
| `ORTH` | Orthodontics and Dentofacial Orthopedics |
| `PED` | Pediatric Dentistry |
| `PERIO` | Periodontics |
| `PROS` | Prosthodontics |
| `CUSTOM` | Other / custom specialty (requires text) |

**Frozen aliases:**
- "General dentist", "General" → GEN
- "Hygiene", "Hygienist" → HYG
- "Oral surgery", "Oral surgeon" → OMFS
- "Orthodontics" → ORTH
- "Pediatric", "Paediatric dentistry", "Pedodontics" → PED
- "Endodontist" → ENDO
- "Periodontist" → PERIO
- "Prosthodontist" → PROS

**Implementation:** `SpecialtyCatalogue.V1` is one immutable constant in the API (codes, labels, aliases, retired flags; none retired in v1), with a test that pins the table above exactly. Any later change is a new catalogue version through a reviewed brief.

**Normalization (one function, used everywhere: migration, API, adapter):**
1. Trim.
2. Collapse each run of internal whitespace to one space.
3. Compare **case-insensitively and accent-sensitively**: upper-case both sides and compare ordinally (in SQL, `UPPER(...)` with `COLLATE Latin1_General_BIN2`), so the result does not depend on any installation's collation.

**No fuzzy matching.** Only an exact normalized label or alias becomes a standard code. A typo such as "Genral Dentistry" becomes CUSTOM with its own text, shown as "Custom: Genral Dentistry". It is never a standard-looking code **(owner)**.

## 3. Storage and migration (the slice's one migration)

**Model:**
- `ProviderProfile.SpecialtyCode`: `nvarchar(16) NOT NULL`.
- `ProviderProfile.SpecialtyCustomText`: `nvarchar(100) NULL`.
- The `Specialty` property and column are **removed**.

**Database constraints:**
- `CK_ProviderProfiles_SpecialtyCode`: the code is one of the 15 catalogue-v1 codes.
- `CK_ProviderProfiles_SpecialtyCustom`:
  - when the code is `CUSTOM`: the text is not null and, after trimming, at least 1 character
  - for any other code: the text is null
  - The database allows a 1-character custom text **only so that migrated data stays valid**. API writes require 2–100 (§4) **(owner)**.

**Up** (one transaction):
1. Add both new columns, nullable.
2. Populate them from `Specialty` with the §2 normalization against the frozen v1 labels and aliases. A match gets its code and a null text. Anything else becomes `CUSTOM` with the original text, trimmed: a 1-character legacy value stays as it is **(owner)**.
3. Make `SpecialtyCode` `NOT NULL` and add both CHECK constraints.
   - This **validates** every populated row.
   - A row that does not fit fails the statement, and the whole migration rolls back with no partial change.
   - No guard number is needed for Up.
4. Drop the old `Specialty` column, after validation **(owner)**.
5. **Count report** (§7): if any provider rows existed, insert one audit row with the counts.

**Down** (one transaction):
1. **Guard 51314** **(owner)**. If any `CUSTOM` text is longer than 80 characters (the old column's limit), Down executes `THROW 51314, 'A custom provider specialty is longer than 80 characters; shorten it before rolling back.', 1` before any change. It never truncates.
2. Add `Specialty` (`nvarchar(80)`, nullable), and fill it:
   - standard codes from their **catalogue-v1 label**
   - `CUSTOM` from its text
3. Make it `NOT NULL`, then drop both constraints and both new columns.
4. The count-report audit row is not removed, because the audit log is append-only. Down writes no audit row.

**Rollback fidelity (stated explicitly) (owner):** Down preserves meaning, not bytes.
- A legacy alias returns as its catalogue label: "Hygiene" → "Dental Hygiene"; "General dentistry" → "General Dentistry".
- Custom text returns unchanged.
- Up → Down → Up gives the same codes and texts as the first Up.

**Guard allocation:** 51314 is used by this migration's Down **(owner)**. Slice 7 takes the next free number through its own amendment.

**Inventory:** the migration test class calls the real migrator, so it joins `RealMigrationInventory` (marked `[RealMigrations]`, counted in its group).

## 4. API contract (amends §11)

### 4.1 Requests: `POST /api/config/providers` and `PUT /api/config/providers/{id}`

**Fields:**
- `specialtyCode` (new)
- `specialtyCustomText` (new)
- `specialty` (legacy, kept for compatibility) **(owner)**
- unchanged: `staffProfileId` (POST) and `rowVersion` (PUT)

**Resolution (one deterministic function):**

| Supplied | Result |
|---|---|
| `specialtyCode` only (with `specialtyCustomText` for `CUSTOM`) | That code, after validation (below). |
| `specialty` only | The **compatibility adapter**: the §2 normalization against the frozen v1 labels and aliases. A match gives that code and no text; anything else gives `CUSTOM` with the trimmed text, which must then pass the custom-text rule. |
| Both | The adapter's result must **equal** the coded result (same code; same normalized text for `CUSTOM`). If not, the request is refused (`specialty_conflict`), never silently resolved **(owner)**. |
| Neither | Refused: `specialty_required`. |

**Validation** (each a field error, §4.3):

| Condition | Field | Code |
|---|---|---|
| unknown or retired code (a retired code may stay stored, but is not selectable) | `specialtyCode` | `specialty_code_invalid` |
| `CUSTOM` with no text | `specialtyCustomText` | `specialty_custom_required` |
| text supplied with a standard code | `specialtyCustomText` | `specialty_custom_not_allowed` |
| custom text not 2–100 characters after trimming | `specialtyCustomText` (or `specialty` when it came through the adapter) | `specialty_custom_length` |
| old and new fields disagree | `specialty` | `specialty_conflict` |
| none supplied | `specialtyCode` | `specialty_required` |

- **API writes always enforce 2–100 for custom text.** A migrated 1-character value stays readable. An edit of that provider must supply a valid specialty, because the request always restates it.
- Custom text that normalizes to a standard label or alias is **stored as that code** with no text (brief §6).

### 4.2 Responses (additive)

**Provider DTO** (list, get, create, update):
- keeps `specialty`, now the **display string**: the label, "Custom: <text>", or for a retired code "<label> (retired)"
- adds `specialtyCode`, `specialtyCustomText` and `needsReview` (§5)

**`SchedulableProvider` and `ProviderChoice`:** keep their `specialty` string, now the same display string. No new fields.

**New read endpoint** `GET /api/config/provider-specialties`:
- **Permission:** the same as listing providers.
- **Returns:** catalogue v1's **selectable** entries in table order: `{ code, label, requiresText }`. `CUSTOM` is last, with `requiresText: true`.
- **Why:** the client offers exactly the server's catalogue rather than a second copy that could drift.

### 4.3 Field-error response shape (additive)

- `ConfigurationException` gains optional `FieldErrors` (field name → message).
- When present, the configuration controller adds `fieldErrors` to the existing `{ error, message }` body. For example: `400 { "error": "specialty_custom_required", "message": "…", "fieldErrors": { "specialtyCustomText": "Type the specialty." } }`.
- Existing errors are unchanged: no `fieldErrors` key.

## 5. Provider eligibility (amends §6 "Provider eligibility")

**Eligible:** a staff profile whose **account** has the role Dentist or Hygienist. A staff profile **without an account is ineligible** **(owner)**.

**`needsReview`:** true when a provider's staff profile is currently ineligible. It is computed at read time from the current account and role, never stored, so a later role change shows up at once.

**Behaviour (owner ruling):**

| Action | Eligible provider | Provider that needs review |
|---|---|---|
| Read (lists, details, scheduling preview, completion choices) | yes | yes, with "Needs review" |
| Scheduling (appointments, availability, blocked time) | yes | yes, unchanged |
| Create a provider profile | yes | refused: 400, `staffProfileId`, `provider_role_ineligible` |
| Ordinary edit (specialty) | yes | refused: 409 `provider_needs_review` |
| Deactivate | yes | **allowed** |
| Reactivate | yes | refused: 409 `provider_needs_review` |

**Messages:**
- **`provider_role_ineligible`:** "Only a dentist or hygienist can be a provider. Give this staff member a Dentist or Hygienist account first."
- **`provider_needs_review`:** "This provider needs review: only a dentist or hygienist can be a provider. Change the staff member's account role to Dentist or Hygienist first."

**Nothing is removed.** No schedule changes silently.

**Assumption for the reviewer:** "ordinary edits" means the provider profile edit (the specialty). Availability and blocked-time edits count as scheduling and stay allowed, following "keep them readable and schedulable".

## 6. Client

- **Provider form** (`PeopleTabs.tsx`):
  - a Specialty select filled from the new endpoint
  - choosing "Other / custom specialty" shows a required text field (2–100 characters)
  - each field error is shown beside its field
- **Provider list:** shows the display string. A provider that needs review carries a "Needs review" badge and the eligibility sentence. Its Edit and Reactivate actions are not offered, and Deactivate is.
- **Elsewhere:** the scheduling preview, availability and completion screens show the display string, unchanged in code.
- **Wording (PD-34):** the slice's Part F sweep covers the user-facing text here as well.

## 7. Migration count report: mechanism and capture

**Emitted by** the migration's Up, inside its transaction, as **one audit row**, only when at least one provider row existed:
- `EventType` `ProviderSpecialtiesCoded` (new)
- `EntityType` `ProviderProfile`
- `TargetUserAccountId` `Guid.Empty` (practice-wide)
- `PerformedByUserAccountId` null
- `Reason` null
- `Details`, a fixed sentence with numbers only, for example: "Upgrade (ALV-N027 slice 6): provider specialties coded with catalogue version 1. GEN=1, HYG=1, CUSTOM=0, other standard codes=0. Providers needing review: 0. Actor: system (upgrade)."
  - The per-code list names every code with a non-zero count, in table order.
  - **No name, id, or specialty text.**

**Why an audit row:**
- It is durable and append-only.
- It survives whichever external tool ran the upgrade.
- It is visible on the existing audit log screen.
- It follows the 20261124070258 precedent.

A `PRINT` would be discarded.

**Capture is tested** (§8). A fresh install, with no provider rows, writes no row.

## 8. Tests (each with its failure path)

**Catalogue:**
- the pin test (codes, labels, aliases, order)
- normalization cases: trim, internal whitespace, case, accents not folded
- the typo stays CUSTOM

**Adapter and validation** (unit):
- every alias and label maps to its code
- an unmatched value becomes CUSTOM
- every row of §4.1's resolution and validation tables, including the conflict and the 2–100 boundaries (1, 2, 100 and 101 characters)
- custom text equal to a label is stored as the code

**Service and API** (real SQL Server):
- create and edit with code, with legacy text, and with both (agreeing and disagreeing)
- the field-error body shape; existing errors have no `fieldErrors` key
- the eligibility table in §5, row by row, including a staff profile with no account and a role changed after creation
- deactivating an ineligible provider succeeds; reactivating it is refused
- scheduling still works for an ineligible provider
- `GET /api/config/provider-specialties`, including its permission refusal

**Migration** (`[RealMigrations]`, real migrator, disposable databases):
- legacy rows covering every alias, a label in odd case and spacing, an unmatched value, a 1-character value, and an 80-character value: the expected codes and texts
- the audit row's exact `Details`, with no name, id or text
- an empty database writes no audit row
- Down reconstructs labels and custom text
- Down with a custom text of 81 characters refuses with 51314 and changes nothing (schema and rows compared before and after)
- Up → Down → Up gives identical codes and texts
- the CHECK constraints refuse a bad code, `CUSTOM` without text, and text with a standard code

**Inventory:** `RealMigrationInventoryTests` passes with the new class counted.

**Client:**
- the form: select, custom text, field errors
- the "Needs review" badge, with Edit and Reactivate hidden and Deactivate shown
- the display strings

**Walkthrough:** a provider-configuration scenario (create with a standard code, a custom one, a refused ineligible staff profile, the badge), real browser, at 1280 px, 390 px and 200 % zoom in both themes.

**Fixtures** (test-only, after approval):
- `CompletionTestBase.ProviderAsync` gives its staff profile a Dentist account.
- Fixtures sending `specialty: "General dentistry"` keep working through the adapter, so no walkthrough fixture change is needed.

## 9. Risks

| Risk | Handling |
|---|---|
| A rollback after new custom text longer than 80 characters | Down refuses with 51314; never truncates. |
| Rollback changes alias text to labels | Disclosed (§3); meaning preserved. |
| An installation's collation changes matching | Matching uses `UPPER` + `Latin1_General_BIN2`, not the column collation. |
| A role change makes a provider ineligible | Shown at once as "Needs review"; still schedulable; Deactivate stays available. |
| Old clients send `specialty` text | The compatibility adapter; conflicts refused. |
| Count report lost | It is an audit row in the same transaction as the change, so it exists exactly when the change committed. |

## 10. Owner decisions applied (2026-12-02)

**Approved:**
- backward-compatible legacy specialty requests
- additive `specialtyCode` and `specialtyCustomText`, with `specialty` as the display string including "Custom: …"
- no account means ineligible
- existing ineligible providers stay, shown "Needs review"
- counts reported without names or ids
- 1-character legacy values kept as CUSTOM, while new saves require 2–100

**Correction:** the old column is **not** kept. Up drops it after populating and validating. Down rebuilds standard specialties from v1 labels and CUSTOM from its text. Down refuses with 51314 on any custom text over 80 characters, and never truncates. The rollback preserves meaning, not bytes.

**Also settled:**
- disagreement between old and new fields is refused
- unknown codes, missing CUSTOM text and text with a standard code are field errors
- 1-character CUSTOM only as migrated data
- the count mechanism, specified and tested (§7)
- ineligible-provider behaviour (§5)
- the adapter uses only the frozen v1 rules, with no fuzzy matching
