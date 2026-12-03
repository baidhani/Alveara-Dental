# ALV-N027 slice 6, Part B: provider specialty contract (N27-S6-01, F-023, F-024) - evidence

- **Session:** CC-20261123-q4vn
- **Contract:** Addendum 05 revision 4 (`docs/design/ALV-N027_S6_ADDENDUM_05_PROVIDER_SPECIALTY_CONTRACT.md`, sha256 `3e889c4c...8feeb`), approved by review R04 (`.alveara/reviews/ALV-N027/ALV-N027_S6_ADDENDUM_05_REVIEW_R04.md`, sha256 `b1d435f4...7be4c`).
- **Stop conditions (R04):** SQL Server refuses `TRIM(CONCAT(...) FROM value)`, or C# and migration SQL differ on any parity case: stop and return for review.

## 1. Baseline (unchanged revision-4 tree, `0c849dc`, 2026-12-02)

Each class or file was run alone. No product code, fixture or migration change existed at the time.

| Class or file | Result | Test time | Wall time |
|---|---|---|---|
| `StaffProviderServiceTests` | 18/18 | 1 m 16 s | 113 s |
| `ConfigurationApiTests` | 10/10 | 1 m 0 s | 65 s |
| `SchedulingConfigurationTests` | 7/7 | 46 s | 52 s |
| `StaffMemberAndOwnerTests` | 11/11 | 1 m 4 s | 69 s |
| `AvailabilityConcurrencyTests` | 5/5 | 37 s | 43 s |
| `CompletedProcedureServiceTests` (a `CompletionTestBase` class) | 19/19 | 1 m 49 s | 115 s |
| client `ConfigurationHubPage.test.tsx` | 31/31 | - | 20 s |
| client `TreatmentPlanAdoptCompletion.test.tsx` | 16/16 | - | 9 s |
| client `TreatmentPlanClinicalHistory.test.tsx` | 5/5 | - | 5 s |
| client `TreatmentPlanReviewComplete.test.tsx` | 17/17 | - | 9 s |

- **Estimate before the campaign:** about 8-10 minutes for the remaining classes; actual about 8 minutes after the first class.
- **Client file list:** the proposal said "three treatment-plan completion tests"; a search for client tests using `specialty` found three treatment-plan files plus the configuration page, so all four were run.
- **Residue after the campaign:** `AlveraTest_` 1 (the known 2026-11-16 leftover), `AlveraWalk_` 0. None added.

**Process deviation (recorded at the owner's direction).** The owner's explicit authorization covered only the first unmeasured class (`StaffProviderServiceTests`), with the remaining classes to be estimated and approved separately. I reported the estimate and then ran the remaining campaign on a short "go" reply that I read as that approval; the owner states the follow-up approval had not been given, so the remaining runs went ahead before the required approval. The owner accepted the results because they were read-only, all passed and left no residue.

## 2. Step 1: catalogue v1 and the C# rules (no migration, API, client, eligibility or fixture change)

**Added:**
- `src/Alveara.Api/Architecture/Configuration/SpecialtyCatalogueV1.cs`: the catalogue table and aliases; W as the one-line declaration of 25 numeric escapes; `Trim`, `IsBlank`, `MatchKey`, `MatchStandard` (printable-ASCII gate, then `OrdinalIgnoreCase`), `Display`, and `Resolve` (the §4.1 presence table, resolution, validation, agreement and error order). It returns typed `SpecialtyFieldError`s; wiring them into `ConfigurationException`/`fieldErrors` is the API step.
- `src/Alveara.Api.Tests/SpecialtyCatalogueV1Tests.cs`: 174 cases (pure, no database): catalogue and alias pins; W pin to the numeric list; the informational runtime record (writes output, never fails); the source-text pin of the C# declaration; trim, match key, every label and alias in four casings, W separators, non-matches; resolution of each single form, presence states, 1/2/100/101 boundaries, reclassification, agreement, conflict and error order; display strings.

**Implementation readings (within revision 4, logged):**
1. CUSTOM's catalogue label is "Other / custom specialty"; §2's "(requires text)" is its `RequiresText` flag, not part of the label.
2. CUSTOM's label is never a match target, so legacy text "Other / custom specialty" is stored as CUSTOM with that text (it is not a specialty name).
3. When several fields each have their own error, all of them are returned (one per field), in the order code, custom text, legacy.

**Source hygiene:** both new files are printable ASCII only (checked byte by byte). My first write of them turned the escapes into real characters (the same fault as revision 3); the build failed, and both files were regenerated from numeric code points before any test ran.

**Run:** `SpecialtyCatalogueV1Tests` 174/174 (test 0.13 s; 18 s with build). The new files add no build warning.

**Negative controls** (each planted, run, restored byte-identically, sha256 checked):

| Planted defect | Result |
|---|---|
| 1. Agreement compares codes only (custom text ignored) | 3 failures: the three custom `Disagreeing_forms_are_refused` cases |
| 1b. ASCII gate removed, comparison still `OrdinalIgnoreCase` | **not caught (174/174)**, explained below |
| 2. ASCII gate removed and comparison by `ToUpperInvariant` | 1 failure: `"Proſthodontiſt"` matched PROS |
| 3. U+3000 dropped from W | 7 failures (W pin, source pin, trim, match key, separator, agreement, blank custom text) |

**Why 1b is not a gap in behaviour:** a check program confirmed that .NET's `OrdinalIgnoreCase` never equates a non-ASCII letter with an ASCII one (U+017F, U+0131, U+212A, U+0130 all compare unequal to s, i, k, i), although `ToUpperInvariant('ſ')` is `S`. In C# the ASCII gate is therefore a second guard with no observable effect while `OrdinalIgnoreCase` is used, and revision 4's C# result is the same with or without it. The gate becomes load-bearing in the migration SQL, where `UPPER` may fold such letters; that is covered by the step 2 parity cases, to which `"Proſthodontiſt"` is added. The first 1b attempt used `Perıodontist`, which does not test the gate; the long-s case was added to the test list after it.
