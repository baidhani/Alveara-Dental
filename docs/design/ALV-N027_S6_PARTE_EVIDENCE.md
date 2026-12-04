# ALV-N027 slice 6, Part E: section 9 observation rulings (N27-S6-06, N27-S6-07) - evidence

- **Session:** CC-20261123-q4vn
- **Scope:** brief section 9 as amended by `ALV-N027_S6_SECTION9_AMENDMENT_01.md`, approved by the owner on 2026-12-03 with two edits (recorded in `d9ca9a1`):
  - O-E7a, O-E8a, O-E8c, O-E9a and O-E10a (N27-S6-06);
  - O-E8b (N27-S6-07).
- **No migration, no endpoint, no permission and no API shape change.**

## 1. Verify-first

- The raw v6 log, lines 133-140, was checked against each row. O-E8c and O-E9a described something else, and the O-E7a ruling was too wide.
- The slice stopped, and the brief was amended (BR-8). The table is in amendment section 1.

## 2. Changes

| Row | Change | Files |
|---|---|---|
| O-E8a | The Code hint "A practice code must not look like a CDT code (D followed by four digits)." is shown only when the code system is Practice code. For CDT and External only "It cannot be changed later." remains. | `ProcedureForm.tsx` |
| O-E8c | A numeric negative amount (`^-\d+(\.\d{1,2})?$` after `$` and commas are removed) gets "The fee cannot be negative. Enter 0 for no charge." The server says the same sentence. "-abc" and every other invalid text keep their existing messages. | `procedureText.ts` (`NEGATIVE_FEE`), `ProcedureRules.cs:81` |
| O-E9a | The menu label is now "Patient registration requirements", the same as the page title. The required-field behaviour of Register patient is unchanged, as ruled. | `moduleRegistry.ts` |
| O-E7a | No product change. Verification (amendment section 3): every label meant to name the practice reads `PracticeSettings.Name`. The sidebar shows the product name, and the scheduling preview labels the location's own name as "Active location". The "AD" brand mark is logged as U-091, outside Part E. | tests only |
| O-E10a | **Verification note:** the raw log closes it ("Times match ... O-E10a CLOSED, no finding"). The fee history shows the practice-zone time of the change, as designed. No change. | none |
| O-E8b | **Verification note:** the same as Q-5bu. The session lifetime is fixed by design (slice 5 Part E evidence). No change. | none |

## 3. Tests

**Adapted, as approved wording:** the old menu label in `AppShell.menuGroups.test.tsx` (1), `AppShell.menuPerRole.test.tsx` (2) and `PatientRequirements.test.tsx` (2). The checks are otherwise unchanged.

**New client tests (15):**
- **`procedureText.test.ts` (11):**
  - 4 numeric negatives: "-5", "-0.50", "$-5", " -1,000 ";
  - 6 texts that keep the format message: "-abc", "-", "-5.123", "abc", "5.123", "--5";
  - 1 boundary: 0, $95.50, the empty message and the too-large message.
- **`ProcedureCatalogPage.test.tsx` (2):**
  - the hint for Practice code, hidden for CDT and External, and back again;
  - a negative fee is refused on screen and nothing is sent.
- **`ConfigurationHubPage.test.tsx` (1):** the Practice tab shows "Baghdad Test Dental", the preview shows "Active location: Mansor White Dental", and the practice name does not appear in the preview.
- **`AppShell.menuGroups.test.tsx` (1):** the brand is "DentalKeep", and the shell never reads `/api/config/practice`.
- **`PatientRequirements.test.tsx`:** one added assertion that the page's h1 equals the menu link text.

**New server tests (2):**
- `ProcedureCatalogRulesTests.A_negative_fee_is_refused_with_the_same_sentence_as_the_screen`.
- `BillingDocumentServiceTests.The_practice_header_names_the_practice_from_its_settings_never_a_location`:
  - the practice is "Baghdad Test Dental" and the active location "Mansor White Dental";
  - the statement's practice name is the practice's;
  - the location name appears nowhere in the statement.

**Walkthrough:** a new final `PART E` test in `procedures-real-backend.spec.ts`.
- **Hard checks:** "-5", "$-5" and "-abc" are each refused beside the field; the API returns 400 for fee -5; nothing named NEG-1 or NEG-2 was saved.
- **Soft checks:** the hint for Practice and CDT, the screen messages and the API sentence.

## 4. Runs (each separate; all under 5 minutes)

| Run | What | Result | Time |
|---|---|---|---|
| B1 | 5 client files before | 87/87 | 19 s |
| B2a | `ProcedureCatalogRulesTests` before | 34/34 | 150 s |
| B2b | `BillingDocumentServiceTests` before | 18/18 | 112 s (not measured before; estimated 2.5-3.5 min, timeout 5 min) |
| B3 | procedures walkthrough before, with PART E | 9/9 existing; PART E passed every hard check, and its soft checks recorded the old screen | 46 s |
| A1 | 6 client files after | 102/102 (87 + 15) | 18 s |
| A2a | `ProcedureCatalogRulesTests` after | 35/35 | 151 s |
| A2b (1st) | `BillingDocumentServiceTests` after | 18/19: the new test's setup broke the single-active-location rule (`UX_PracticeLocations_SingleActive`) | 117 s |
| A2b | after the setup fix (rename the active location in place, or add one) | 19/19 | 112 s |
| A3 | procedures walkthrough after | 10/10, every PART E soft check met | 46 s |

**What the B3 soft checks recorded on the old screen:**
- the hint was shown for CDT code;
- "-5" and "$-5" got the generic format message;
- the API said "A fee cannot be negative.".

**A1 first attempt:** 101/102. The new O-E7a preview test stubbed empty providers, operatories and appointment types, so the preview correctly showed "Nothing is schedulable yet". The test data was corrected by adding one operatory.

**Other checks:**
- `tsc -p tsconfig.app.json` and `vite build` pass.
- oxlint shows 0 findings in the three changed product files (0 at HEAD) and in the touched test files.
- The backend build passes. Its 41 warnings are the build's usual count; none is in a changed file.
- Residue is 1 0 0, the baseline.

**Walkthrough output:**
- B3: `C:\.alvera-data\Test-Data\Temp\walkthrough-output\AlveraWalk_playwright_procedures_config_488d536a`
- A3: `C:\.alvera-data\Test-Data\Temp\walkthrough-output\AlveraWalk_playwright_procedures_config_cf308cc0`

## 5. Negative controls (the 6 client files; each restored byte-identical)

| NC | Mutation | Caught by |
|---|---|---|
| NC1 | the hint is always shown | the O-E8a hint test (1 failed) |
| NC2 | a numeric negative gets the old format message | the 4 negative `parseFee` cases plus the page test (5 failed) |
| NC3 | any text starting with "-" gets the negative message | "-abc", "-", "-5.123", "--5" (4 failed) |
| NC4 | the old menu label | the frozen-menu, per-role and nav-link tests (4 failed) |
| NC5 | the sidebar brand shows a practice name | the O-E7a brand test (1 failed) |

**Not done:** no server negative control. Reverting `ProcedureRules.cs` would need two backend rebuilds around a 151 s run. The exact-sentence server test pins the text instead.
