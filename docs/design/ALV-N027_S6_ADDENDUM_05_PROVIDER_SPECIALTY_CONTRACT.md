# ALV-N027 slice 6, Addendum 05: provider specialty contract (catalogue v1, migration, API, eligibility)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-02
- **Revision:** 4 (answers review R03, CHANGES REQUIRED; R01 and R02 answered in revisions 2 and 3; see §11 History)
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

**Two implementations of one rule, proved equal (R01 finding 1):**
- **C#:** one helper, `SpecialtyCatalogueV1` (`Trim`, `MatchKey`, `Resolve`), used by every current API path: the coded request, the compatibility adapter and the reclassification of custom text.
- **SQL:** one self-contained, **frozen** catalogue-v1 mapping written inside the migration (its own labels, aliases and expressions as literals). The migration never calls the runtime helper, so a later helper change cannot alter what this migration did.
- **Parity tests** run one shared case list through both and compare the resulting code and custom text exactly (§8).

**Whitespace (W), one fixed, frozen set for trimming and collapsing:** exactly these 25 code points, in this order (decimal in brackets). The list itself is the definition; it is **not** derived from any runtime's Unicode tables, and a future .NET or Unicode change cannot alter it (R02):
U+0009 (9), U+000A (10), U+000B (11), U+000C (12), U+000D (13), U+0020 (32), U+0085 (133), U+00A0 (160), U+1680 (5760), U+2000–U+200A (8192–8202, eleven code points), U+2028 (8232), U+2029 (8233), U+202F (8239), U+205F (8287), U+3000 (12288).
- Anything else, including U+200B (zero-width space) and U+FEFF, is an ordinary character.
- **No invisible characters in any source file (R02).** Both implementations build W from numeric code points written in visible printable ASCII, so a checkout's line-ending conversion cannot touch it:
  - **C#:** `SpecialtyCatalogueV1.Whitespace` is a `char[]` written as visible numeric escapes in the order above, all 25 entries, on one line (R03). The complete production declaration is:
    ```csharp
    public static readonly char[] Whitespace = { '\u0009', '\u000A', '\u000B', '\u000C', '\u000D', '\u0020', '\u0085', '\u00A0', '\u1680', '\u2000', '\u2001', '\u2002', '\u2003', '\u2004', '\u2005', '\u2006', '\u2007', '\u2008', '\u2009', '\u200A', '\u2028', '\u2029', '\u202F', '\u205F', '\u3000' };
    ```
    It is never the parameterless `string.Trim()`.
  - **SQL:** the migration holds one private string constant, `WhitespaceSql`, with exactly this expression, on one line:
    ```sql
    CONCAT(NCHAR(9), NCHAR(10), NCHAR(11), NCHAR(12), NCHAR(13), NCHAR(32), NCHAR(133), NCHAR(160), NCHAR(5760), NCHAR(8192), NCHAR(8193), NCHAR(8194), NCHAR(8195), NCHAR(8196), NCHAR(8197), NCHAR(8198), NCHAR(8199), NCHAR(8200), NCHAR(8201), NCHAR(8202), NCHAR(8232), NCHAR(8233), NCHAR(8239), NCHAR(8287), NCHAR(12288))
    ```
    `TRIM`'s characters argument accepts a function call, so this `CONCAT` is used directly. **If the supported SQL Server refuses this expression, implementation stops and returns for review**; no other rule is substituted silently (R03). The migration uses this **same constant** everywhere W is needed: the trim when populating, the replacement before collapsing (each of the 25 code points, taken from the same ordered list, replaced by `NCHAR(32)`), and the CHECK constraint. Text is always cast to `COLLATE Latin1_General_BIN2` first, so matching is by code point.
- **Pins (R02):**
  - The C# array equals the 25 numeric code points above, in order. That list is the authority.
  - A separate **informational** test records that the current runtime's `char.IsWhiteSpace` is true for each of the 25. Runtime classification of any other character never affects pass or fail, and never authorizes changing v1.
  - The executed SQL construction (`SELECT {WhitespaceSql}` on a disposable database) returns exactly the ordered 25-code-point string, compared by `UNICODE()` position by position.

**Rule, step by step:**
1. **Trim:** remove W characters at both ends. This is the stored form of custom text.
2. **Match key** (for matching only, never stored): replace every W character with U+0020, then collapse each run of spaces to one.
3. **Match:** a key matches a label or alias only if **every character is printable ASCII (U+0020–U+007E)** and it equals the label or alias **ignoring ASCII letter case only**.
   - All catalogue-v1 labels and aliases are printable ASCII, so this is exact, accent-sensitive ("Pédiatric" is CUSTOM) and independent of any culture or collation. A non-ASCII letter that some casing tables fold to ASCII (for example "ı", U+0131) can never match.
   - **C#:** `key.All(c => c >= ' ' && c <= '~') && string.Equals(key, label, StringComparison.OrdinalIgnoreCase)`. With the ASCII gate, `OrdinalIgnoreCase` folds only a–z.
   - **SQL, exact expression** (the fixed collation is applied **before** case conversion and before the range test):
     ```sql
     k.MatchKey COLLATE Latin1_General_BIN2 NOT LIKE N'%[^ -~]%'
     AND UPPER(k.MatchKey COLLATE Latin1_General_BIN2) = UPPER(c.Term COLLATE Latin1_General_BIN2)
     ```
     Under `Latin1_General_BIN2` the range `[ -~]` is code points 0x20–0x7E. After that gate the operand is ASCII only, and `UPPER` changes only a–z under any collation. The migration test pins this expression text (it reads it back from the migration source) and pins its result on the parity cases.
   - **SQL collapse:** the migration copies the trimmed value into a temporary work table, replaces each W character with a space (`REPLACE` over `… COLLATE Latin1_General_BIN2`), then repeats `REPLACE(MatchKey, N'  ', N' ')` while any row still contains two spaces. The loop is bounded: each pass at least halves the longest run, and the input is at most 80 characters.

**No fuzzy matching.** Only an exact normalized label or alias becomes a standard code. A typo such as "Genral Dentistry" becomes CUSTOM with its own text, shown as "Custom: Genral Dentistry". It is never a standard-looking code **(owner)**.

## 3. Storage and migration (the slice's one migration)

**Model:**
- `ProviderProfile.SpecialtyCode`: `nvarchar(16) NOT NULL`.
- `ProviderProfile.SpecialtyCustomText`: `nvarchar(100) NULL`.
- The `Specialty` property and column are **removed**.

**Database constraints:**
- `CK_ProviderProfiles_SpecialtyCode`: the code is one of the 15 catalogue-v1 codes.
- `CK_ProviderProfiles_SpecialtyCustom`:
  - when the code is `CUSTOM`: the text is not null, at least 1 character, **and already equal to its own trimmed form** (R01 finding 3)
  - for any other code: the text is null
  - Exact, complete expression (W is §2's `WhitespaceSql`; lengths are compared by `DATALENGTH`, because `=` on strings ignores trailing spaces):
    ```sql
    ([SpecialtyCode] = N'CUSTOM' AND [SpecialtyCustomText] IS NOT NULL
       AND DATALENGTH([SpecialtyCustomText]) >= 2
       AND DATALENGTH([SpecialtyCustomText])
           = DATALENGTH(TRIM(CONCAT(NCHAR(9), NCHAR(10), NCHAR(11), NCHAR(12), NCHAR(13), NCHAR(32), NCHAR(133), NCHAR(160), NCHAR(5760), NCHAR(8192), NCHAR(8193), NCHAR(8194), NCHAR(8195), NCHAR(8196), NCHAR(8197), NCHAR(8198), NCHAR(8199), NCHAR(8200), NCHAR(8201), NCHAR(8202), NCHAR(8232), NCHAR(8233), NCHAR(8239), NCHAR(8287), NCHAR(12288)) FROM [SpecialtyCustomText] COLLATE Latin1_General_BIN2)))
    OR ([SpecialtyCode] <> N'CUSTOM' AND [SpecialtyCustomText] IS NULL)
    ```
    `TRIM` removes characters only at the ends, so equal byte lengths mean nothing was trimmed. Padded text, or text that is all W, is refused.
  - The database allows a 1-character custom text **only so that migrated data stays valid**. API writes require 2–100 (§4) **(owner)**.

**Up** (one transaction):
1. Add both new columns, nullable.
2. Populate them from `Specialty` with the migration's frozen SQL mapping (§2) against the v1 labels and aliases. A match gets its code and a null text. Anything else becomes `CUSTOM` with the W-trimmed text, internal whitespace kept as it is: a 1-character legacy value stays as it is **(owner)**.
   - **A legacy value that is empty or all W** (the old column had no database trim rule, so a direct write could have stored one) becomes `CUSTOM` with empty text. Step 3's CHECK then refuses it (error 547, naming `CK_ProviderProfiles_SpecialtyCustom`), and the whole migration rolls back: the old schema, every row and the audit log are unchanged. The operator fixes the row and re-runs. No guess is made.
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
4. The count-report audit row is not removed, because the audit log is append-only. Down writes no audit row. A later Up **appends a new, truthful row** for that run; it never rewrites or deletes an earlier one (R01 finding 4).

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

**Presence of each field (R01 finding 2).** "Blank" means empty or all W (§2).

| Field | Omitted or JSON `null` | Blank string | Other string |
|---|---|---|---|
| `specialtyCode` | absent | **supplied and invalid**: `specialty_code_invalid` | supplied; matched **exactly and case-sensitively** against the selectable codes (`"gen"` and `" GEN"` are invalid) |
| `specialtyCustomText` | absent | absent (a form may send `""` beside a standard code) | supplied; its W-trimmed form is the candidate text |
| `specialty` (legacy) | absent | **supplied and empty**: `specialty_required` on `specialty` | supplied; goes through the adapter |

**Resolution (one deterministic function):**

| Supplied | Result |
|---|---|
| `specialtyCode` only (with `specialtyCustomText` for `CUSTOM`) | **The coded result:** that code, after validation (below). For `CUSTOM`, the text is the trimmed `specialtyCustomText`. If that text's match key matches a label or alias, it is reclassified to that code with no text (brief §6). |
| `specialty` only | **The adapter's result:** the §2 rule against the v1 labels and aliases. A match gives that code and no text. Anything else gives `CUSTOM` with the W-trimmed `specialty`, which must then pass the custom-text rule. |
| Both | Both are resolved as above, and they must **agree**: the same code and, for `CUSTOM`, match keys equal ignoring ASCII letter case only (non-ASCII characters compared exactly). If they disagree, the request is refused (`specialty_conflict`), never silently resolved **(owner)**. **When they agree, the coded fields are authoritative:** the stored text is the trimmed `specialtyCustomText`. The legacy field only corroborates and is never stored. |
| Neither | Refused: `specialty_required`. |

**Stored custom text:** trimmed at both ends with W; **internal whitespace is kept as sent** (not collapsed). Collapsing is used only for matching and agreement. Length is counted in UTF-16 code units on the stored form.

**Example of agreement:** `specialtyCode: "CUSTOM"`, `specialtyCustomText: " Sleep  medicine "`, `specialty: "SLEEP MEDICINE"` agree, and `Sleep  medicine` is stored (two internal spaces kept). The same request with `specialty: "Sleep medicin"` is refused with `specialty_conflict`.

**Validation** (each a field error, §4.3):

| Condition | Field | Code |
|---|---|---|
| unknown or retired code (a retired code may stay stored, but is not selectable) | `specialtyCode` | `specialty_code_invalid` |
| `CUSTOM` with no text | `specialtyCustomText` | `specialty_custom_required` |
| text supplied with a standard code | `specialtyCustomText` | `specialty_custom_not_allowed` |
| custom text not 2–100 characters after trimming | `specialtyCustomText` (or `specialty` when it came through the adapter) | `specialty_custom_length` |
| old and new fields disagree | `specialty` | `specialty_conflict` |
| none supplied | `specialtyCode` | `specialty_required` |
| `specialty` supplied but blank | `specialty` | `specialty_required` |

**Order:** each field's own errors are checked first. `specialty_conflict` is reported only when both forms are individually valid.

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
- **Catalogue read states (R01 finding 5).** Each opening of the provider form starts its own read, with its own `AbortController`. The form has exactly one of three states:
  - **Loading:** the select is disabled and says "Loading specialties…"; Save is disabled.
  - **Ready:** only after a **valid** answer. Valid means: a non-empty array; every entry has a non-empty string `code` and `label` and a boolean `requiresText`; codes are unique; and exactly one entry, `CUSTOM`, has `requiresText: true`.
  - **Failed:** a refusal (any `ApiError`), an unreachable server (`TypeError`) or an answer that is not valid. The form shows a `role="alert"` message, "The list of specialties could not be loaded. Try again, or close the form and open it again.", with a **Try again** button that starts a new read. The select is not shown as an empty list, and **Save is disabled**. The server's error text is not shown. The form's other values are kept.
  - **Late answers:** closing the form aborts its read. An answer or failure that arrives for a closed form, or for a read replaced by Try again or by reopening, is ignored and never changes the current form's state. An aborted read is not a failure and shows nothing.
  - **Never stale:** each opening reads afresh. Nothing is cached across openings, so a save never uses another form's catalogue.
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
- `Details`: **one exact sentence (R01 finding 4)**. It lists **all 15** catalogue-v1 codes in table order, **zeros included**, with no aggregate, then the needing-review count:

  `Upgrade (ALV-N027 slice 6): provider specialties coded with catalogue version 1. GEN=<n>, HYG=<n>, ANES=<n>, DPH=<n>, ENDO=<n>, OMFP=<n>, OMFR=<n>, OMFS=<n>, OMED=<n>, OFP=<n>, ORTH=<n>, PED=<n>, PERIO=<n>, PROS=<n>, CUSTOM=<n>. Providers needing review: <n>. Actor: system (upgrade).`

  - Each `<n>` is a base-10 integer with no grouping or padding. The counts cover all provider rows, active and inactive.
  - "Needing review" uses the §5 rule at upgrade time: no account, or a role other than Dentist (0) or Hygienist (1).
  - **No name, id or specialty text.**
- **Repeats:** each Up writes its own row. After Down and a later Up, there are two rows, each true for its own run; the earlier one is never rewritten or deleted.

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
- **the W pins (R02):**
  - the C# array equals the frozen ordered list of 25 numeric code points
  - informational only: the current runtime classifies each of the 25 as whitespace (never a pass/fail rule for anything outside the list)
  - the executed `WhitespaceSql` returns exactly the ordered 25-code-point string
  - **line-ending independence (narrowed, R03):** the test reads exactly two declarations from source, the `SpecialtyCatalogueV1.Whitespace` declaration and the migration's `WhitespaceSql` constant (not other prose or code). Each must be one line of printable ASCII (U+0020–U+007E only), and must match its expected syntax: 25 `'\uXXXX'` escapes in the frozen order, and the exact `CONCAT(NCHAR(n), …)` text with the 25 decimal values in the frozen order. Line-ending conversion therefore cannot change either. The test also reads back the CHECK definition from `sys.check_constraints` after the real migrator has run and confirms it rebuilds the same ordered 25 code points.
- the typo stays CUSTOM

**C#/SQL parity (R01 finding 1).** One shared case list runs through `SpecialtyCatalogueV1.Resolve` and, on a disposable database, through the migration's frozen SQL mapping (the real migrator over seeded legacy rows). The resulting code and custom text must be **identical, byte for byte**. The list covers:
- every label and every alias, as written, all upper case, all lower case, and in mixed case
- repeated internal spaces, a tab, CR/LF, and leading and trailing W
- U+00A0, U+2003, U+3000 and U+0085 as separators (they match after collapsing)
- U+200B and U+FEFF (not W, so CUSTOM, kept as sent)
- accents: "Pédiatric dentistry", "Endodontícs" (CUSTOM)
- non-ASCII letters that fold to ASCII in some casing tables: "Perıodontist" (U+0131), "ＧＥＮＥＲＡＬ" (full-width) (CUSTOM)
- a typo, a 1-character value, an 80-character value, and internal whitespace kept in the stored custom text
- the pinned SQL match expression, read back from the migration source and compared with §2's text

**Adapter and validation** (unit):
- every alias and label maps to its code
- an unmatched value becomes CUSTOM
- every row of §4.1's resolution and validation tables, including the conflict and the 2–100 boundaries (1, 2, 100 and 101 characters)
- custom text equal to a label is stored as the code
- **presence states (R01 finding 2)**, each of the three fields omitted, `null`, `""` and all-W, against the §4.1 presence table
- agreeing dual-field custom values that differ only in case, in surrounding whitespace, or in internal whitespace: accepted, and the trimmed `specialtyCustomText` is what is stored
- dual-field values that differ in a non-ASCII letter's case, or in an accent: refused with `specialty_conflict`
- a field error and a disagreement together: the field error wins

**Service and API** (real SQL Server):
- create and edit with code, with legacy text, and with both (agreeing and disagreeing)
- the field-error body shape; existing errors have no `fieldErrors` key
- the eligibility table in §5, row by row, including a staff profile with no account and a role changed after creation
- deactivating an ineligible provider succeeds; reactivating it is refused
- scheduling still works for an ineligible provider
- `GET /api/config/provider-specialties`, including its permission refusal

**Migration** (`[RealMigrations]`, real migrator, disposable databases):
- legacy rows covering every alias, a label in odd case and spacing, an unmatched value, a 1-character value, and an 80-character value: the expected codes and texts
- the audit row's **complete** `Details` sentence pinned exactly, with all 15 codes including zeros. It must contain no seeded provider name, account name, id or specialty text (each seeded value is searched for)
- an empty database writes no audit row
- Up → Down → Up leaves **two** audit rows; the first is unchanged
- **a legacy whitespace-only value** (and an empty one): Up refuses with 547 naming `CK_ProviderProfiles_SpecialtyCustom`, and the schema (the `Specialty` column present, the new columns and constraints absent), every row and the audit log are unchanged, with the migration not recorded in `__EFMigrationsHistory`
- the custom CHECK refuses padded text (leading space, trailing space, trailing U+00A0, trailing tab) and all-W text, using the W set
- Down reconstructs labels and custom text
- Down with a custom text of 81 characters refuses with 51314 and changes nothing (schema and rows compared before and after)
- Up → Down → Up gives identical codes and texts
- the CHECK constraints refuse a bad code, `CUSTOM` without text, and text with a standard code

**Inventory:** `RealMigrationInventoryTests` passes with the new class counted.

**Client:**
- the form: select, custom text, field errors
- **catalogue failures (R01 finding 5):**
  - refusal (HTTP 500 and 403) and network failure: the alert is shown, no empty select, Save is disabled; Try again then succeeds and enables Save
  - malformed answers (not an array, an empty array, a missing label, duplicate codes, no `CUSTOM`): treated as failed
  - a late answer: the form is closed and reopened while the first read is pending; the first read's answer (success, and separately failure) arrives last and does not change the second form's state
  - an aborted read shows no alert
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
| An installation's collation changes matching | `Latin1_General_BIN2` is applied before the ASCII gate and `UPPER`, so only ASCII a–z is case-folded (§2). |
| C# and SQL drift apart | The migration's SQL is frozen; parity tests compare both on one case list (§8). |
| A legacy blank value blocks the upgrade | Up refuses as a whole, with no partial change (§3); the operator fixes the row and re-runs. |
| The catalogue read fails in the form | A visible failure with Try again; Save is disabled; no empty list (§6). |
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

## 11. History

| Revision | Date | Change |
|---|---|---|
| 1 | 2026-12-02 | First draft (`2f2e245`, sha256 `c85b7939…f0e1`). Review R01: **CHANGES REQUIRED**, five blocking findings. Recorded unchanged as `.alveara/reviews/ALV-N027/ALV-N027_S6_ADDENDUM_05_REVIEW_R01.md` (sha256 `3b49a3eb8d8551ef555b2912ea34606c0cd2d206b4ed6b4133b3048b81b79e99`). |
| 2 | 2026-12-02 | Answers R01 as below. The scope R01 accepted is unchanged. Sha256 `f77c37c0…c05` (`b21fcd3`, with checksum correction `d9a6c57`). Review R02: **CHANGES REQUIRED**, one blocking finding; R01 corrections accepted. Recorded unchanged as `.alveara/reviews/ALV-N027/ALV-N027_S6_ADDENDUM_05_REVIEW_R02.md` (sha256 `32d71c5fb430e319f1be3530237bdd4d88035e631e35ac078938568a53f10264`). |
| 3 | 2026-12-02 | Answers R02 as below. Everything else is unchanged. Sha256 `b0769225…571a` (`81f88e2`). Review R03: **CHANGES REQUIRED**, one blocking finding (the C# example held real invisible characters); R02 design accepted. Recorded unchanged as `.alveara/reviews/ALV-N027/ALV-N027_S6_ADDENDUM_05_REVIEW_R03.md` (sha256 `2b34d83d167306ffc17a201038fcacf3d278b15878c73e8d91aecf6cf9ee6a4c`). |
| 4 | 2026-12-02 | Answers R03 as below. Everything else is unchanged. |

**How each R01 finding is answered:**

| R01 finding | Correction in revision 2 |
|---|---|
| 1. One function cannot serve both C# and migration SQL; the case rule and "whitespace" are undefined | §2: one C# helper for the API paths, plus one frozen, self-contained SQL mapping in the migration, proved equal by parity tests (§8). W is defined as 25 exact code points. Case folding is ASCII a–z only, behind a printable-ASCII gate, with `Latin1_General_BIN2` applied **before** `UPPER`; the exact SQL expression is stated and pinned. The parity set covers labels, every alias, odd case, repeated whitespace, accents and Unicode edge cases. |
| 2. Dual-field resolution leaves the stored text and the presence states ambiguous | §4.1: a presence table (omitted, `null`, empty, all-W) for each field; the agreement rule; the coded fields are authoritative and the trimmed `specialtyCustomText` is stored; internal whitespace is kept. §8: boundary tests for each presence state and each kind of agreeing difference. |
| 3. The CHECK does not enforce trimmed storage | §3: the CHECK also requires the text to equal its W-trimmed form (compared by `DATALENGTH`). A legacy empty or all-W value makes Up refuse as a whole. §8: the migration-failure test (schema, rows and audit unchanged) and padded-text CHECK tests. |
| 4. The count-report format is not deterministic | §7: one exact sentence with all 15 codes in table order, zeros included, no aggregate, then the needing-review count. The test pins the complete sentence and searches for every seeded value. A later Up appends a new row; nothing is rewritten. |
| 5. No client failure contract for the catalogue read | §6: Loading, Ready and Failed states; a validity rule for the answer; a visible alert with Try again; Save disabled; late and aborted answers ignored; no cache across openings. §8: tests for refusal, network failure, malformed answers and a late answer. |

**How the R02 finding is answered:**

| R02 finding | Correction in revision 3 |
|---|---|
| 1. W is tied to the runtime's `char.IsWhiteSpace` and to an invisible SQL literal; the CHECK used the placeholder `N'<W>'` | §2: W is the frozen ordered list of 25 numeric code points, independent of any runtime. The C# array uses numeric escapes; the migration uses one visible `CONCAT(NCHAR(…), …)` constant for trimming, replacement and the CHECK. §3: the CHECK is now the complete expression. §8: the array and the executed SQL are pinned to the ordered list; runtime classification is informational only; a test proves the source is printable ASCII and that the constraint read back from the database yields the same 25 code points, so line endings cannot change W. |

**How the R03 finding is answered:**

| R03 finding | Correction in revision 4 |
|---|---|
| 1. The C# example contained a literal tab, a line break and a U+3000 instead of escapes | §2: replaced by the complete one-line production declaration, 25 visible `'\uXXXX'` escapes in the frozen order. The bytes were checked after editing: the declaration line is printable ASCII only. §8: the source test is narrowed to the two declarations (the C# array and `WhitespaceSql`), each pinned to one line of printable ASCII and its exact expected syntax and order. If SQL Server refuses `TRIM(CONCAT(...) FROM …)`, implementation stops and returns for review (R03). |
