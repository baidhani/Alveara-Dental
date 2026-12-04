# ALV-N027 slice 6 wrap-up: frozen final verification manifest

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-04
- **Status:** revision 3, after wrap-up reviews R01 (CHANGES REQUIRED; review file SHA-256 `db4fdb7d…442da`) and R02 (CHANGES REQUIRED, one correction: U-054's two signatures; review file SHA-256 `7547a4f8…53b17`). This file is frozen once the owner confirms its SHA-256.
  - After that, nothing below may change: the class list, the order, the walkthroughs, the clock, the commands or the rules.
  - Results go in `ALV-N027_S6_CLOSURE_RECONCILIATION.md` §5, never in this file.
- **Product tree under test:** `5dd675f` (Part F).
  - `origin/main` is `0c849dc`. `5dd675f` is 21 commits ahead of it. Both values were checked on 2026-12-04 and are checked again just before the freeze commit.
  - Nothing is pushed.
- **Freeze commit (the R01 working-tree ruling):**
  - Before the first run, one documents-only local commit adds this manifest (unchanged), the reconciliation marked DRAFT, and a PROGRESS.md entry.
  - The campaign then runs at that commit. Before the first run, `git diff --stat 5dd675f HEAD` must list exactly these three files.
  - The reconciliation is changed again only after the campaign, in the closure commit.

## 1. Commands

All paths are relative to the repository root. `<OUT>` is a fresh folder per run under the session scratchpad.

**Backend:**
- **Build once:** `dotnet build src/Alveara.Api.Tests`
- **Then each class, one at a time:** `dotnet test src/Alveara.Api.Tests --no-build --filter "FullyQualifiedName~Alveara.Api.Tests.<Class>."`
  - The trailing dot matches exactly that class's tests and no class whose name starts the same way.
- **Record for each run:** N/M from the summary line, and the wall-clock duration.

**Walkthroughs:** one at a time, through a child PowerShell with `Set-Location -LiteralPath` (the path contains brackets), with no `-InjectedClockUtc`, no trace and no API log. W1 builds; the rest use `-SkipBuild`:
- `.\scripts\Invoke-RealBackendWalkthrough.ps1 -Config playwright.<name>.config.ts -OutputVariable <VAR> -OutputDir '<OUT>' [-SkipBuild]`
- The full console output of each run is kept in `<OUT>`. The presentation check in §7 reads it there.

**Chain (row CH):** `.\scripts\Invoke-AccumulatedChain.ps1 -SkipBuild`
- This uses the default injected clock and no `-OnlyStage`: the same command as the last green run, `c55f3e27`.

**Client** (in `src/alveara-client`):
- **K1:** `npx tsc --noEmit -p tsconfig.app.json`
- **K2:** `npx vitest run`, started from the upper-case `C:` path
- **K3:** `npm run build`
- **K4:** `npx playwright test`, recording passed **and** skipped

**Residue:** `sqlcmd -S .\SQLEXPRESS -E -Q "SELECT name FROM sys.databases WHERE name LIKE 'AlveraTest[_]%' OR name LIKE 'AlveraWalk[_]%' OR name LIKE 'AlveraChain%'"`
- Expected: only the 2026-11-16 `AlveraTest_` leftover (1 0 0).

## 2. Backend classes (in this order)

| # | Class | Part | Why it is here | Estimate (source) |
|---|---|---|---|---|
| 1 | `UnscheduledTreatmentJobTests` | A | U-010 tests | 148 s (Part A after) |
| 2 | `SpecialtyCatalogueV1Tests` | B | catalogue v1 | 4 s |
| 3 | `CodeProviderSpecialtiesMigrationTests` | B | migration, parity, refusal cases | 119 s |
| 4 | `TransactionRollbackTests` | B | changed initializer | 28 s |
| 5 | `RealMigrationInventoryTests` | B | inventory pin (43 classes in the clone group) | 5 s |
| 6 | `ProviderSpecialtyApiTests` | B | API contract, `fieldErrors`, catalogue endpoint | 41 s |
| 7 | `ProviderEligibilityTests` | B | eligibility and needs review | 54 s |
| 8 | `StaffProviderServiceTests` | B, F | provider service; one Part F message | 88 s |
| 9 | `ConfigurationApiTests` | B | configuration API | 64 s |
| 10 | `SchedulingConfigurationTests` | B, F | fixture change; Part F location messages | 49 s |
| 11 | `AvailabilityConcurrencyTests` | B | fixture change | 41 s |
| 12 | `StaffMemberAndOwnerTests` | B | staff and owner rules | 67 s |
| 13 | `CompletedProcedureServiceTests` | B | the representative `CompletionTestBase` class (§4) | 113 s |
| 14 | `CalendarBlockedTimeApiTests` | C | the U proof for N27-S6-03 (R01): ViewSchedule permission, the label and local times, the private reason left out (**not measured before**: 11 test attributes, 15 `InlineData`) | ~155 s |
| 15 | `ProcedureCatalogApiTests` | C | duplicate-code wording | ~115 s (share of Part C B2's 266 s) |
| 16 | `ProcedureCatalogRulesTests` | C, E | wording; negative-fee sentence | 151 s |
| 17 | `PatientMergeServiceTests` | D | the U proof for N27-S6-10 (R01), including `A_field_conflict_needs_an_answer_and_each_answer_is_applied_and_recorded_with_the_value_it_replaced` | 135 s |
| 18 | `BillingDocumentServiceTests` | E | the practice header versus the location name (O-E7a) | 112 s |
| 19 | `PracticeOwnerInvariantTests` | F | `PracticeOwnerGuard` message | 80 s |
| 20 | `InactivateIdentifierPinTests` | F | identifiers pinned to literal pre-change values | 4 s |
| 21 | `StaffInactivationServiceTests` | F | changed message (**not measured before**; 9 tests) | ~70 s |
| 22 | `PracticeConfigurationServiceTests` | F | changed messages (**not measured before**; 14 test attributes, 10 `InlineData`) | ~130 s |
| 23 | `PatientEditTests` | F | changed message (**not measured before**; 12 test attributes, 3 `InlineData`) | ~90 s |
| 24 | `ProcedureCatalogLifecycleTests` | F | changed messages (**not measured before**; 18 tests) | ~110 s |

- **Subtotal:** about 1,970 s (33 minutes), plus the build (about 20 s).
- **Unmeasured rows (14, 21–24):** estimated as about 25 s of startup plus about 5 s per test case, the rate of the measured database classes. Stop rule 4 applies to them.

## 3. Walkthroughs and chain (after the backend, in this order)

| # | Config | `-OutputVariable` | Covers | Estimate (Part F A3 unless noted) |
|---|---|---|---|---|
| W1 | `playwright.treatment-plans-complete.config.ts` | `TREATMENT_PLANS_COMPLETE_E2E_OUT` | A (U-021), F | 69 s, plus the build |
| W2 | `playwright.provider-specialty.config.ts` | `PROVIDER_SPECIALTY_E2E_OUT` | B, U-087, F | 51 s |
| W3 | `playwright.auth.config.ts` | `AUTH_E2E_OUT` | B (U-090), C, F | 62 s |
| W4 | `playwright.procedures.config.ts` | `PROCEDURES_E2E_OUT` | C, E, F | 43 s |
| W5 | `playwright.patient-merge.config.ts` | `PATIENT_MERGE_E2E_OUT` | D | 54 s (Part D A3) |
| W6 | `playwright.documents.config.ts` | `DOCUMENTS_E2E_OUT` | F | 47 s |
| W7 | `playwright.documents-library.config.ts` | `DOCUMENTS_LIBRARY_E2E_OUT` | F | 55 s |
| W8 | `playwright.workspace.config.ts` | `WORKSPACE_E2E_OUT` | F | 74 s |
| CH | chain, unfiltered (kept by R01) | — | B fixtures (U-088, U-089); stage 3 creates providers | 396 s (`c55f3e27`) |

- **`-OutputVariable` names:** each is the name its spec reads (checked 2026-12-04). The auth spec reads none; `AUTH_E2E_OUT` is passed as in the Part F runs and does no harm.
- **`PROVIDER_SPECIALTY_BASELINE` and `PROVIDER_SPECIALTY_PRESENTATION_SOFT`:** both must be unset, so W2's presentation checks are hard assertions.
- **Subtotal:** about 850 s (14 minutes).

## 4. Scope (R01 decisions)

- **Provider fixture:**
  - One representative `CompletionTestBase` class (row 13), accepted by R01.
  - The other 35 classes passed when the fixture changed (`1be6e3f`).
  - `CompletionTestBase.cs`, `MergeChartTestBase.cs` and `TestStaff.cs` have not changed since.
- **Chain:** kept, unfiltered. Its last green run, `c55f3e27`, predates Parts C–F.
- **Not part of this verification:**
  - the once-only full frontend regression (BR-7, after slice 8);
  - the broad backend regression (deferred to ALV-N028).

## 5. Client (after the chain, in this order)

| # | Check | Estimate |
|---|---|---|
| K1 | Type check | ~15 s |
| K2 | Full client unit suite, reported as N/M | ~225 s (Part B K2: 222 s) |
| K3 | Build | ~12 s |
| K4 | Mocked Playwright, passed and skipped. Expected: 191 passed and 33 skipped, as after Part B. | ~26 s |
| R | Leftover test databases | — |

## 6. Total estimate

1,970 s (backend) + 20 s (build) + 850 s (walkthroughs and chain) + 280 s (client) = 3,120 s, about **52 minutes**. The 60-minute cap in stop rule 5 stays.

## 7. The walkthrough presentation rule (R01)

A walkthrough passes only if both conditions below hold. Failing either one is a failure under stop rule 1, even when Playwright exits 0.

**(a) Every test passed, with no soft-assertion error.**
- Read from the Playwright summary of the run and recorded as N/M.
- Each slice 6 presentation check is an `expect.soft`. In Playwright, an unmet soft assertion marks its test failed.
- The Part C checks (W3 and W4) exist only as soft assertions and console lines; the runner's log does not keep those lines. For them, (a) is the check.
- The W3 Part C test soft-asserts all six fields (`errorWhileTyping`, `saveDisabledWhileInvalid`, `errorGoneAfterRevert`, `previewShowsBlock`, `previewOmitsLater`, `previewOmitsReason`) `toBe(true)`. The W4 test does the same for `addAboveList`, `bannerNamesPracticeCode` and `bannerHidesInternalName` (checked in the specs on 2026-12-04).

**(b) Every recorded slice 6 presentation value equals its after-change value.**
- These values are read directly from the evidence JSON that the walkthrough writes into `<OUT>`, with no test-tree edit.
- The required values are those of the accepted after-runs, re-read from their output on 2026-12-04.

| Walkthrough | File, key | Required value |
|---|---|---|
| W4 (procedures) | `procedures-evidence.json`, `partE` | `hintForPractice` true; `hintForCdt` false; `minus5` and `dollarMinus5` "The fee cannot be negative. Enter 0 for no charge."; `minusAbc` "Enter an amount in dollars with at most two decimals, such as 95 or 95.50."; `apiMessage` has `fieldErrors.fee` "The fee cannot be negative. Enter 0 for no charge." |
| W4 | `procedures-evidence.json`, `partF` | `openerText` "Deactivate"; `dialogTitle` "Deactivate procedure CLEAN-1"; `route` "/api/procedures/{id}/inactivate"; `notice` "CLEAN-1 deactivated."; `historyShowsDeactivated` true |
| W5 (patient-merge) | `patient-merge-evidence.json`, `partD` | `sentence` the approved U-026 sentence; `checkboxInsideAlert` false; `checkboxColours.label` equals `.body` and differs from `.alert`; `tables` 1; `separateSection` 0; `groupsInTable` [1,1,1]; `arrowKeyChecksOne` 1; all four `overflow` false; all four `axe-*` empty |
| W2 (provider-specialty) | — | Its presentation checks are hard assertions here, because `PROVIDER_SPECIALTY_BASELINE` and `PROVIDER_SPECIALTY_PRESENTATION_SOFT` are unset; (a) covers them |

A missing file, a missing key or a value that cannot be read counts as unmet.

## 8. Known-failure signatures

A failure counts as known only when the exact previously recorded test **and** failure signature recur:

- **U-054:** `src/app/MfaEnrollmentRequired.test.tsx`. Two separate signatures (R02). Each counts only with its own test name and failing line:
  - **Test "after confirming, the notice is gone and Continue opens the app"** (declared at line 84; failing at line 89): `TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Set up an authenticator app"`.
  - **Test "a gated user lands on the enrolment page with the notice, from the dashboard or a deep link, and sees no app page"** (declared at line 63; failing at line 68): `TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Set up an authenticator app"`. The owner accepted it as an additional U-054 signature during Part B K2, 2026-12-03 (recorded in U-054).
- **U-072:** `src/pages/BackupRecoveryPage.test.tsx`, test "makes notification delivery testable and shows a broken channel as a failure", with `TestingLibraryElementError: Found multiple elements with the text: /could NOT be delivered/` at line 127.
- **No other failure is known.**
  - U-085 (`follow-ups`) is not in this campaign.
  - U-087 to U-090 are fixed: a recurrence of any of them counts as an unknown failure.
  - No walkthrough presentation difference is known (§7).

## 9. Stop rules

1. **Any failure that is not a known signature (§8), including any unmet presentation record (§7):** stop the campaign at once and report. No fix, rerun or loosening without the owner's decision.
2. **A known signature:** match it to §8 before continuing. A suite with any failure is reported as N/M and is never called green.
3. **A walkthrough or chain failure:** no diagnostic rerun and no trace or API-log capture without the owner's approval (capture only on recurrence: the U-085 ruling).
4. **An unmeasured class (rows 14, 21–24)** that runs past twice its estimate or past 5 minutes: let it finish, then stop at that boundary and report before the next run.
5. **Time:** if the total passes 60 minutes, stop at the next safe boundary (between runs) and report.
6. **Residue:** any leftover database beyond the 1 0 0 baseline is reported. It is not deleted without the owner's decision.
7. **The tree:**
   - Before the first run, `HEAD` must be the freeze commit, and `git diff --stat 5dd675f HEAD` must list only this manifest, the draft reconciliation and PROGRESS.md.
   - At the start and between runs, `git status` may show only the two never-committed files (`GPT Docs/Alveara_Dental_Execution_Plan_v4.md`, `docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md`).
   - Anything else: stop before the next run.
