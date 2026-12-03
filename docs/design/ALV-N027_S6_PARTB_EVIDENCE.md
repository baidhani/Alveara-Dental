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

**Step 1 correction (owner, 2026-12-02):** the long-s test comment was inaccurate. It now reads: `ToUpperInvariant` gives S, `OrdinalIgnoreCase` does not fold it; the ASCII gate refuses it either way. No behaviour change.

**Owner rulings on the step 1 readings (2026-12-02):** all three approved. During API wiring, the first error in the order code, custom text, legacy supplies the top-level code and message, while `fieldErrors` carries every field's message. Also recorded: `specialtyCustomText` takes part only when `specialtyCode` is supplied; on its own it does not create a coded form (it is then "nothing supplied": `specialty_required`).

## 3. Step 2: migration, model, compile bridge, inventory, parity

**Scope (owner Option A):** the migration `20261203052242_CodeProviderSpecialties`, the model change, a temporary compile bridge on exactly the five product paths that read or wrote `ProviderProfile.Specialty`, the inventory entry, and the parity and migration tests. No API contract, client, eligibility or fixture change.

**Model:** `ProviderProfile.Specialty` removed; `SpecialtyCode` (nvarchar(16), required) and `SpecialtyCustomText` (nvarchar(100), null) added. Both CHECK constraints are declared on the model from `ProviderSpecialtyConstraints` (built from catalogue v1, W as `NCHAR(n)`); the migration carries its own frozen literal text, and a test proves the two copies are identical. `dotnet ef migrations has-pending-model-changes`: none.

**Migration (hand-written SQL in place of the scaffolded operations):** Up adds the columns, fills them with the migration's own frozen mapping (terms table, W trimming, W-to-space replacement over the 25 code points, a bounded collapse loop, the section 2 match expression verbatim), makes the code NOT NULL, adds both constraints `WITH CHECK`, drops `Specialty`, and writes the count row when providers exist. Down: guard 51314 (`DATALENGTH > 160`, more than 80 UTF-16 code units), then rebuilds `Specialty` from the v1 label or the custom text.

**Implementation correction (owner-approved, no addendum revision):** the first run showed `CK_ProviderProfiles_SpecialtyCode` written as `[SpecialtyCode] IN (...)` accepted `gen`, because the comparison followed the column's case-insensitive collation. Revision 4's exact-code invariant requires refusal. The constraint is now, identically in the migration and the model:
`[SpecialtyCode] COLLATE Latin1_General_BIN2 IN (N'GEN', ..., N'CUSTOM') AND DATALENGTH([SpecialtyCode]) = DATALENGTH(RTRIM([SpecialtyCode]))`
The byte-length clause refuses trailing spaces, which `=` and `IN` ignore. Refusal cases added: `gen`, `Gen`, ` GEN`, `GEN `, `GEN<tab>`, `GENX`, and `CUSTOM ` with text. The catalogue, the API contract, the parity rules and the migration semantics are unchanged.

**Compile bridge (temporary, owner Option A):**
- `StaffProviderService.CreateProviderAsync` / `UpdateProviderAsync`: signatures unchanged; the legacy string goes through `SpecialtyCatalogueV1.Resolve(null, null, specialty)`; a refusal throws only the first error as `ConfigurationException(code, message)`.
- `ConfigurationController.ProviderDto`: `specialty` = `Display(code, text)` (materialized entity).
- `SchedulingConfiguration`: `Display(...)` on the already materialized providers.
- `CompletedProcedureService.Readiness`: filtering and ordering stay in the database; the query projects id, name, code and text; `ProviderChoice` is built in memory with `Display(...)`.
- **Approved step 2 effects:** `specialty` in responses is now the canonical display string (for example "General dentistry" is shown as "General Dentistry"); legacy custom text must be 2-100 characters after W-trimming (previously 1-80 after trimming).

**Existing tests adapted:**
- `TransactionRollbackTests`: one initializer line, `Specialty = "General"` to `SpecialtyCode = "GEN"`. Its foreign-key failure and rollback assertions are unchanged (2/2).
- `RealMigrationInventoryTests`: the pinned count of the clone group 42 to 43, for the new class (the count's own comment names it).
- No other existing test reads the stored specialty text; the classes that create providers through the bridge pass unchanged.

**Runs (each class alone):**

| Run | Result | Wall time |
|---|---|---|
| `CodeProviderSpecialtiesMigrationTests` (first run) | 13/19, then 18/19 after two test-harness fixes (a `DBNull` raw parameter; a wrong `("CUSTOM","x")` refusal case, since the database deliberately allows 1 character), then the `gen` finding above | 101 s, 103 s |
| `CodeProviderSpecialtiesMigrationTests` (after the correction) | **25/25** (the 19 plus 6 new refusal cases) | 119 s |
| `SpecialtyCatalogueV1Tests` | 174/174 | 4 s |
| `TransactionRollbackTests` | 2/2 | 28 s |
| `RealMigrationInventoryTests` | 4/5 before the pin update (42 vs 43), then 5/5 | 4 s, 5 s |
| `StaffProviderServiceTests` | 18/18 | 89 s |
| `ConfigurationApiTests` | 10/10 | 62 s |
| `SchedulingConfigurationTests` | 7/7 | 49 s |
| `StaffMemberAndOwnerTests` | 11/11 | 70 s |
| `AvailabilityConcurrencyTests` | 5/5 | 42 s |
| `CompletedProcedureServiceTests` | 19/19 | 112 s |

**What the migration tests prove (real migrator, clone):** C#/SQL parity on 129 cases, byte for byte (every label and alias in four casings, W separators, U+200B/U+FEFF, accents, U+0131, U+017F, full-width letters, a typo, 1- and 80-character values, internal whitespace, the CUSTOM label, a code as text); the executed W and the stored custom constraint both give the 25 code points in order; both constraints enabled and trusted; the exact count sentence with no seeded name, username, id or text; no audit row on an empty table; Down rebuilds labels and custom text; Up -> Down -> Up identical with a second audit row and the first unchanged; a legacy empty or all-W value refuses Up with 547 and leaves columns, constraints, rows, audit log and migration history unchanged; guard 51314 at 81 characters with nothing changed, and 80 rolls back; every constraint refusal case (547) with valid and 1-character controls accepted.

**Stop conditions:** SQL Server accepts `TRIM(CONCAT(...) FROM value)` in the real migration and CHECK; no parity case differs; no different matching or whitespace rule was needed; Up/Down, 51314, the constraints (after the correction above) and the audit row match revision 4.

**Final search:** no product reference to `ProviderProfile.Specialty` (outside migration history). The remaining `request.Specialty` hits are the legacy request field the bridge keeps.

**Source hygiene:** the new test file was again affected by escape conversion on writing; it was regenerated with every non-ASCII character as a `\uXXXX` escape. All new files are printable ASCII.

**Residue:** `AlveraTest_` 1 (the 2026-11-16 leftover), `AlveraWalk_` 0.

## 4. Step 3: API contract, fieldErrors, catalogue endpoint, eligibility

**Product changes:**
- `ConfigurationException` gains optional `FieldErrors`; `ConfigurationController.Run` adds `fieldErrors` to the body only when present (existing errors unchanged).
- New `ProviderEligibility.cs`: `SpecialtyRequest` (code, custom text, legacy); `IsEligible` (account role Dentist or Hygienist; no account is ineligible); `NeedsReview` (computed from the current account, never stored); `Ineligible()` (400 `provider_role_ineligible`, field `staffProfileId`); `NeedsReviewRefusal()` (409 `provider_needs_review`); `ResolveSpecialty` (first error in code, custom text, legacy order at the top level; every field message in `fieldErrors`).
- `StaffProviderService`: create and update take a `SpecialtyRequest` (the legacy-string overloads remain for existing callers and send only `specialty`); create checks eligibility after the staff checks; update refuses a provider that needs review (409); reactivation refuses one (409); deactivation, availability and blocked time are unchanged. Provider reads now load `StaffProfile.UserAccount`. The step 2 bridge method is removed.
- `SaveProviderRequest` gains `SpecialtyCode` and `SpecialtyCustomText` (additive, optional). The provider response gains `specialtyCode`, `specialtyCustomText` and `needsReview`. New `GET /api/config/provider-specialties` (ManagePracticeConfiguration, as listing providers): the 15 selectable entries `{ code, label, requiresText }` in table order.

**Fixture changes (owner-approved (a) and (b)):** a test helper `TestStaff.NewDentistAccountAsync` gives a provider's staff fixture a Dentist account, used in `CompletionTestBase.ProviderAsync`, `AvailabilityConcurrencyTests.SeedProviderAsync`, `SchedulingConfigurationTests` (four places) and `StaffProviderServiceTests` (two places). `StaffProviderServiceTests.Account_staff_and_provider_are_distinct_records...` makes its provider from a self-registered account (role Unassigned), which the rule refuses; that test now gives the seeded account the Dentist role. No business assertion changed.

**New tests:**
- `ProviderSpecialtyApiTests` (4): coded, custom and legacy requests with the display string and additive fields; the fieldErrors body (first error at the top, all fields), conflict, custom text required, and no `fieldErrors` key on existing errors (404, missing version); the ineligible create (400 on `staffProfileId`); the catalogue endpoint (15 entries in order, CUSTOM last with `requiresText`, 401 anonymous, 403 FrontDesk).
- `ProviderEligibilityTests` (8 cases): coded/custom/agreeing storage and an edit clearing text; refusal with FieldErrors storing nothing; creation refused for no account, FrontDesk, Admin, Assistant and allowed for Dentist and Hygienist; an existing provider whose role changes needs review at once, stays in the list and the scheduling preview, can be booked, have its availability replaced and blocked time added, and be deactivated, while its specialty edit and reactivation are refused (409) and its code is unchanged; restoring an eligible role clears needs review at once and allows reactivation; a staff profile that loses its account needs review.

**Runs (each class alone):**

| Class | Result | Wall time |
|---|---|---|
| `ProviderSpecialtyApiTests` (new) | 4/4 | 41 s |
| `ProviderEligibilityTests` (new) | 8/8 | 54 s |
| `SpecialtyCatalogueV1Tests` | 174/174 | 3 s |
| `ConfigurationApiTests` | 10/10 | 64 s |
| `StaffProviderServiceTests` | 17/18 first (the self-registered account above, diagnosed: role Unassigned), then 18/18 | 87 s, 88 s |
| `SchedulingConfigurationTests` | 7/7 | 49 s |
| `AvailabilityConcurrencyTests` | 5/5 | 41 s |
| `StaffMemberAndOwnerTests` | 11/11 | 67 s |
| `CompletedProcedureServiceTests` (a `CompletionTestBase` class) | 19/19 | 113 s |

**Not run:** the other 26 `CompletionTestBase` classes (a separate run decision); the client and walkthroughs (steps 4 onward).
**Residue:** AlveraTest_/AlveraWalk_ = 1/0.

## 5. Fixture runs: every CompletionTestBase class on the step 3 tree (1be6e3f)

**Authorization:** owner Go of 2026-12-03 for the direct classes (45-minute cap, first class timed), then the 11 classes reaching `CompletionTestBase` through `MergeChartTestBase` (separate 20-minute cap), then `ReadableRecordLoaderTests` alone (5-minute cap). Each class ran alone with `--no-build` after one build of the step 3 tree.

**Count correction:** the step 3 report said "26 other classes". In fact 25 classes inherit `CompletionTestBase` directly besides `CompletedProcedureServiceTests` (already run in section 4), and 11 more inherit it through `MergeChartTestBase`. All 36 use the changed `ProviderAsync` fixture.

**Direct classes (all passed; 291 tests, about 31 minutes):**

| Class | Result | Wall time |
|---|---|---|
| `BalancesReportTests` (timed first) | 8/8 | 52 s |
| `BillingReconciliationTests` | 1/1 | 30 s |
| `BillingTimelineAgingTests` | 5/5 | 46 s |
| `CancellationCategoryTests` | 11/11 | 62 s |
| `CancellationReportTests` | 6/6 | 44 s |
| `CheckoutTests` | 22/22 | 113 s |
| `ClinicalReportsTests` | 10/10 | 70 s |
| `CompletedProcedureAdoptionHardeningTests` | 8/8 | 60 s |
| `CompletedProcedureAdoptionServiceTests` | 27/27 | 140 s |
| `CompletedProcedureAmendmentTests` | 14/14 | 87 s |
| `CompletedProcedureEffectsTests` | 18/18 | 103 s |
| `CompletedProcedureHistoryTests` | 5/5 | 44 s |
| `CompletedProcedureMigrationTests` | 1/1 | 38 s |
| `CompletedProcedureSchemaTests` | 52/52 | 246 s |
| `CompletionAdoptionSchemaTests` | 11/11 | 89 s |
| `CompletionChartEvidenceTests` | 22/22 | 154 s |
| `CompletionDeadlockTests` | 10/10 | 90 s |
| `CompletionReconciliationTests` | 11/11 | 71 s |
| `FinancialReportsTests` | 12/12 | 83 s |
| `FollowUpReportTests` | 7/7 | 47 s |
| `GateCHistoryIntegrityTests` | 4/4 | 43 s |
| `GateDHistoryIntegrityTests` | 2/2 | 34 s |
| `MeasurementBaselineTests` | 11/11 | 64 s |
| `MetricsTests` | 6/6 | 54 s |
| `ProviderActivityTests` | 7/7 | 56 s |

**Through `MergeChartTestBase` (all passed; 146 tests):**

| Class | Result | Wall time |
|---|---|---|
| `AllPatientsPackageTests` (timed first) | 13/13 | 106 s |
| `ExportHistoryServiceTests` | 6/6 | 55 s |
| `PatientDataPackageDocumentTests` | 9/9 | 61 s |
| `PatientDataPackageServiceTests` | 12/12 | 101 s |
| `PatientMergeChartPreservationTests` | 1/1 | 35 s |
| `PatientMergeHostileInputTests` | 67/67 | 484 s |
| `PatientMergeRecoveryTests` | 6/6 | 71 s |
| `PatientReadableRecordServiceTests` | 5/5 | 52 s |
| `PatientUnmergeSchemaTests` | 6/6 | 65 s |
| `PatientUnmergeServiceTests` | 13/13 | 147 s |
| `ReadableRecordLoaderTests` (separate Go, 5-minute cap) | 8/8 | 74 s |

**Estimate miss (disclosed):** the remaining-ten estimate (about 13 minutes) counted `[Fact]`/`[Theory]` attributes and `InlineData` only; `PatientMergeHostileInputTests` expands to 67 cases through member data and took 8 minutes. The run's guard stopped before `ReadableRecordLoaderTests` at about 18 of 20 minutes, which then ran under its own Go after its data-driven cases were checked (8 facts, none data-driven).

**Residue:** AlveraTest_/AlveraWalk_ = 1/0.

## 6. Step 4: client (provider form, catalogue read states, field errors, "Needs review")

**Product changes:**
- `configApi.ts`: `ProviderRecord` gains `specialtyCode`, `specialtyCustomText`, `needsReview` (`specialty` is the display string); new `SpecialtyOption` and `listProviderSpecialties(signal)` (returns `unknown`, validated by the caller); `createProvider`/`updateProvider` send `specialtyCode` and `specialtyCustomText` (never the legacy `specialty`).
- New `pages/configuration/specialtyCatalogue.ts`: `parseCatalogue` (section 6 validity: non-empty array; non-empty string code and label, boolean requiresText; unique codes; exactly one requiresText entry and it is CUSTOM) and `useSpecialtyCatalogue` (Loading / Ready / Failed; each start aborts and replaces the previous read; an answer or failure for an aborted or replaced read is ignored; an aborted read shows nothing; nothing cached).
- `PeopleTabs.tsx` `ProvidersTab`: Specialty select from the catalogue (disabled with "Loading specialties…" while loading); "Custom specialty" text (required, 2-100) shown only for the requiresText entry; custom text sent only with it; Failed shows the section 6 alert with Try again and no select; Save disabled unless Ready; the "Needs review" badge with the section 5 sentence; Edit not offered for a provider that needs review, Reactivate not offered for an inactive one, Inactivate offered.
- `ConfigEntityPanel.tsx` (opt-in props, other tabs unchanged): `onFormOpenChange`, `submitDisabled`, `formNotice`, `canEdit`, `canToggleActive`; a server `fieldErrors` entry for a field the form shows is placed beside that field instead of the form-level message. `validateFields.ts`: `visibleWhen`, `minLength`, `disabled`, `placeholder`, and `visibleFields` (hidden fields are neither shown nor validated). 485 lines (ceiling 500).
- `ConfigEntityPanel.css`: `.alv-status-badge--review` from the existing warning tokens.

**New tests:** `ProvidersTab.test.tsx` (24): the select offers exactly the catalogue and sends a standard code with null text; custom text required and min-length, sent with CUSTOM; text dropped on switching back; field errors beside their fields (custom text via `aria-describedby`; `staffProfileId` refusal once, beside the staff select); an error without `fieldErrors` stays form-level; edit of a custom provider prefilled and sent; Loading state; Failed on 500, 403 and network failure (alert, no select, Save disabled, server text not shown, Try again succeeds, other values kept); five malformed answers Failed plus three more `parseCatalogue` refusals; late success and late failure ignored after close and reopen; closing aborts and the aborted read shows no alert; each opening reads afresh; display strings; "Needs review" active (badge, sentence, no Edit, Inactivate) and inactive (no Reactivate; an eligible inactive provider keeps it).

**Runs:**

| Check | Result | Wall time |
|---|---|---|
| `ProvidersTab.test.tsx` (new) | 24/24 | 13 s |
| `ConfigEntityPanel.test.tsx` + `ConfigurationHubPage.test.tsx` | 55/55 | 17 s |
| `tsc -p tsconfig.app.json --noEmit` | clean | - |
| `vite build` | built (existing large-chunk warning only) | - |

**Walkthrough fixtures (read-only check):** every walkthrough and the stage-3 chain create providers from a Dentist (or, in the chain, Hygienist) account, so the eligibility rule should not refuse them; confirmed only when the walkthroughs run.

**Not run:** negative controls, the full client suite and the walkthrough (the evidence phase).

## 7. Evidence runs (owner Go 2026-12-03: phases 1-5 with caps and stop rules)

**Phase 1, client negative controls** (plant, `ProvidersTab.test.tsx`, restore, sha256): C1 2 caught, C2 1, C3 **not caught at first** (24/24), C4 1, C5 1, C6 2, C7 2, C8 1, C9 9, C10 1, C11 3, C12 20; every restore matched. C3 diagnosis: the late-success test's fake fetch rejected on abort, so the stale answer was never delivered. Owner-approved test-only repair: that test now uses an abort-ignoring fake (as the late-failure test does), assertions unchanged; then C3 caught (1) and C4 caught (1), restores matched. Disclosed: the failure-path "replaced" and "aborted" conditions cover each other (every replaced read is also aborted), so C4 removes the whole guard. Harness notes: vitest must be started with an upper-case `C:` path (lower case loads two vitest copies); anchors match each file's CRLF.

**Phase 2, backend negative controls** (plant, build, one class, restore, sha256; 5.2 min, cap 15): B1 `IsEligible` any role - 4 caught; B2 update skips the needs-review refusal - 2; B3 reactivate skips it - 1; B4 body drops `fieldErrors` - 2; B5 catalogue endpoint without permission - 1. All restores matched; final clean build ok.

**Phase 3, client gates:**

| # | Check | Result | Time |
|---|---|---|---|
| K1 | `tsc -p tsconfig.app.json` | clean | 10 s |
| K2 | full client suite | **2718/2720, not green.** Both failures in `MfaEnrollmentRequired.test.tsx`: line 89 (the recorded U-054 signature) and line 68 (owner-accepted as an additional U-054 signature, recorded in U-054; the file passed 3/3 alone on the current tree and on 0c849dc; cause unproven). U-072 passed this run. | 222 s |
| K3 | build | ok | 2 s |
| K4 | mocked Playwright | first 191 passed / 33 skipped / **2 failed**: the new real-backend spec was not in `REAL_BACKEND_SPECS`; added (owner Go); rerun 191 passed / 33 skipped | 27 s, 22 s |

**Phase 4, new walkthrough** (`e2e/provider-specialty-real-backend.spec.ts`, `playwright.provider-specialty.config.ts`): P1 standard code, P2 custom (field errors first), P6 scheduling-preview display strings, P3 ineligible FrontDesk staff (UI error beside "Staff member"; API strictly 400 `provider_role_ineligible` on `staffProfileId`, no provider created, count unchanged), P4 role change -> Needs review (badge, sentence, no Edit, Inactivate with a quick "Show inactive" toggle, no Reactivate, server 409, role restored -> Reactivate and Edit), P5 custom -> standard edit, M the matrix.

- **Matrix:** 1280 x 800, 390 x 844 and the zoom cell, each in light and dark; screens (a) list with the badge, (b) add form with a field error, (c) catalogue refused (route 500 in that context only); each: axe (no critical/serious), no sideways overflow, full-page screenshot, contrast >= 4.5, box inside the viewport.
- **Zoom cell = zoom emulation**, not the browser zoom control: a 640 x 400 CSS-pixel viewport at device scale factor 2. The run asserts the layout values of 200 % zoom of a 1280 x 800 window - innerWidth 640, innerHeight 400, devicePixelRatio 2, root font 16 px - and that every width/height breakpoint in the app's CSS (900, 820, 52rem, 800, 760, 700, 40rem: match; 520, 480: no match; max-height 600: match) evaluates as at that zoom. Both themes recorded identical values.
- **Harness fixes to the new spec during the phase:** per-worker name suffix and create the (single) location only if none exists (a worker restarted after a failure re-ran setup and got 409); `actionTimeout` 15 s (a missing control otherwise waited the 5-minute test timeout); evidence file per worker; baseline mode (below); P5 and M set up their own provider through the API when missing (owner decision).
- **Unchanged product (0c849dc, isolated worktree `C:\tmp\ps6base`, spec and config copied byte-identical, node_modules linked):** earlier runs retained (logs in `docs/design/evidence/ALV-N027_S6_PARTB_walkthrough/`): run 1 (5 not run: setup 409), run 2 (all 7 failed; output not captured), run 3 = `baseline-run.log` (7/7 fail on business reasons: no select, no badge). Revised baseline mode (`PROVIDER_SPECIALTY_BASELINE=1`; setup through the old free-text field; slice-6 feature checks recorded as expected differences; storage and no-unintended-write checks hard; presentation soft): `baseline-r2-run.log` (evidence lost to the worker restart) and **`baseline-r3-run.log`: 6/7, P4 failed hard at the inactive row (U-087, present on the unchanged product)**; expected differences recorded in `baseline-r3/*.json` (coded fields absent, display "Sleep care" vs "Custom: Sleep care", ineligible staff created, no badge, Edit offered, no catalogue form).
- **Current code, first run** (`after-run.log`): 4/7 - P4 failed: after Inactivate and a quick "Show inactive", the inactivated row was missing; P5 and M failed only through the worker restart. Diagnosis: U-087 (shared panel reload race, pre-existing since ALV-N020). Owner decision: separate fix, P4 keeps the quick toggle - commit f4abc05 (three deferred-response unit tests, negative controls U1 and U2 caught, focused 82/82).
- **Current code after the fix** (`after-r2-run.log`, all checks hard): **7/7** (71 s with build). 18 screens: axe blocking 0, sideways overflow 0 px, 24 contrasts 5.12-15.01 (lowest: the needs-review sentence in light), all boxes in view; P5 and M needed no API setup; FrontDesk was offered in the select (P3's API check strict regardless).

**Phase 5, existing provider-creating walkthroughs** (one at a time, fresh database each, -SkipBuild after the Phase 4 build; 10.9 min, cap 30): E1 calendar 13/13 (56 s), E2 schedule 10/10 (43 s), E3 flow (clock 2030-01-14T13:30:00Z) 12/12 (48 s), E4 board (same clock) 18/18 (86 s), E5 reports 7/7 (44 s), E6 safety 11/11 (62 s), E7 work-queue 8/8 (68 s), E8 bulk-import 14/14 (90 s), E9 completion 11/11 (43 s), E10 completion-adoption 8/8 (41 s), E11 finalized-encounter 1/1 (32 s), E12 treatment-plan-integrity 9/9 (41 s). **130/130.** The legacy `specialty: "General dentistry"` path and the Dentist-account fixtures are accepted by the eligibility rule.

**Chain stage 0: not run.** `Invoke-AccumulatedChain.ps1` always runs every `chain/stage-*.spec.ts` (its `-Stage` is only a label; Playwright is called with the config and no file filter), so stage 0 cannot be timed alone without a runner change.

**Residue:** AlveraTest_/AlveraWalk_ = 1/0 before and after.

## 8. Chain runner stage filter and chain stage 0 (owner decision 2026-12-03, option (a))

**Change:** `scripts/Invoke-AccumulatedChain.ps1` gains optional `-OnlyStage <int[]>`; `Get-ChainStageFilter` turns each number into a Playwright file filter (` stage-<n>\.spec\.ts`) appended to the unchanged command; omitted, it returns '' and the command is byte-identical to before. The run's `meta.json` records `onlyStage`.

**Verification (no chain run):** the script parses (0 errors); the function returns `''` for no stages, ` stage-0\.spec\.ts` for 0 and ` stage-1\.spec\.ts stage-3\.spec\.ts` for 3,1; `--list` with the unfiltered command selects stage-0, 1, 3 and 4; with the stage-0 filter only stage-0. The first version returned '' for `-OnlyStage 0` (`-not @(0)` is true in PowerShell) - caught by this check before any run and fixed (count test only).

**Stage 0 alone** (`-OnlyStage 0 -SkipBuild`, cap 5 min): **PASS 9, FAIL 0** (S-09a-d, C-01, B-01, B-02, E10, CLEAN), Playwright 7 passed in 4.7 s, **29 s** in all; runner exit 0; `meta.json` onlyStage [0]; its database dropped. Test counts by `--list`: stage 0 = 7, stage 1 = 13, stage 3 = 13, stage 4 = 7.

**Baseline worktree removed:** the `node_modules` junction removed first (`rmdir`, junction only), the main `node_modules` verified (121 entries before and after; @playwright/test, vitest, vite, typescript, react present; `vitest --version` and `playwright --version` run), then `git worktree remove --force C:\tmp\ps6base`.

## 9. Full unfiltered chain run (owner Go 2026-12-03, cap 8 min)

**Run** `3f5c24bfc6514cb9b5a9e773b92eef41` (`-SkipBuild`, injected clock): **42 s; PASS 12, FAIL 3, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 27; runner exit 1. Not green.** Playwright: 10 passed, 3 failed, 27 did not run. Leftover databases after the run: AlveraTest_ 1 (old), AlveraWalk_ 0, AlveraChain 0.

**Stages:** `meta.json` records `onlyStage: []` (the unfiltered default, so no filter was applied); the stages actually run are in `playwright-report.json`: stage-0, stage-1, stage-3 and stage-4 (`stage: 0` in `meta.json` is the runner's fixed label).

**Failures:**
- **1.04** "an account that is still disabled cannot sign in" (stage 1): the account `chain-pending`, made by `createUser(..., keepDisabled = true)` through `POST /api/test-support/accounts`, signed in and reached the Dashboard; the "this account has been disabled" text never appeared. Since ALV-N030 (commit 4109925, 2026-11-24) that fixture route "creates an enabled account directly", so `keepDisabled` no longer yields a disabled account. The last full chain runs on record (2026-11-15 and 2026-11-16) predate that change. Not related to slice 6 (no identity, account or fixture-route change in this slice). Not fixed: awaiting an owner decision.
- **3.00** (stage 3 setup) and **3.11** (stage 4): "Alice Anderson is registered" - undefined. Alice is registered by stage check 2.01, which was SKIPPED_BLOCKED after 1.04 failed (serial chain); consequences of 1.04, not separate causes.
- Stage 0 passed in this run as in section 8. The provider-related setup in stage 3 (Dr. Dana and Harper as providers with `specialty: title`) was not reached.

**Rerun after the U-088 chain repair** (commit 8074e56, test-only, recorded separately from slice 6 product work): run `5d2ea2b924f3434ea83e4150c96ffb2f`, **454 s (cap 480); PASS 36, FAIL 2, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 6; exit 1. Not green.** Playwright 32 passed, 2 failed, 6 did not run. Stages executed per `playwright-report.json`: stage-0, stage-1, stage-3, stage-4 (`onlyStage: []` = no filter). No leftover database.
- 1.04 now passes; 2.01 and stage 3 setup 3.00 pass, including the providers Dr. Dana and Harper created with `specialty: title` (the legacy adapter path under the eligibility rule) and checks 3.01-3.08 and 3.11.
- **New failures, both stale chain steps from A4 (2026-11-29), not slice 6:** 3.09 waits for the calendar drawer's "Close drawer" button (the drawer became the shared side panel in a205d22); 3.12 "Complete waits for the checkout" waits for "Show checkout for Alice Anderson" on the visit card (checkout moved to side panels in 5da9e9d). Neither label exists in the client any more. 3.10, 3.13, 3.14 and three later 3.12 checks were blocked by them. Stopped under the stop rule; not repaired.
**Second rerun after the U-089 chain repair, part 1** (commit b94c872, test-only, owner option 1): 3.09 "Close drawer" became "Close panel". In 3.12, the checkout opens through "Checkout for Alice Anderson" in its side panel. Two later 3.12 locators were also stale and were updated: the complete confirmation is now answered in the board alertdialog (A4 F5 row 28b), and the keep-despite-block reason and button are now used in their dialog (A4 F5 part 13). Business assertions unchanged. Run `80d09dc71c054f409c05af764858c00d`, **400 s (cap 480); PASS 41, FAIL 1, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 2; exit 1. Not green.** Stages 0, 1, 3, 4. No new leftover database (AlveraTest_ 1 old, AlveraWalk_ 0, AlveraChain 0).
- 3.09 and all six 3.12 checks pass.
- **New failure 3.10** (stale since A4 F1, dc8f22f; not slice 6): the settle check `heading { name: patient }` matched two headings in the side panel ("Appointment: Dev Dalton" title and the inner "Dev Dalton" heading): strict-mode violation. 3.13 and 3.14 were blocked. Stopped under the stop rule.

**Final run after the U-089 chain repair, part 2** (commit ec0ded7, test-only, owner Go): the 3.10 settle check uses the exact inner patient heading (`exact: true`); the settle and business assertions are unchanged. U-089 FIXED. Run `c55f3e272a214813bbbe1d8f56460634` (unfiltered, `onlyStage: []`), **396 s (cap 480); runner PASS 44, FAIL 0, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 0; exit 0. Green.** `playwright-report.json`: expected 40, unexpected 0, skipped 0 (stage-0 7, stage-1 13, stage-3 13, stage-4 7; 373 s). No new leftover database (AlveraTest_ 1 old, AlveraWalk_ 0, AlveraChain 0). Recorded in PROGRESS (aa2916c). The earlier failed runs above remain the record of the stale setup and selectors.
