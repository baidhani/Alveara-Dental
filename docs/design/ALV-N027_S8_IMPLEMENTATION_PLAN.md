# ALV-N027 slice 8: implementation plan (DRAFT for review)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-04
- **Status:** DRAFT revision 3, for review. Revision 2 (SHA-256 `0e9c6ade…1a67`) was reviewed in implementation plan review R02 (SHA-256 `db2cfde4c7a9f7507558899d516ac85e63edb37969f70826edfadd1f140a766d`): the CHECK SQL is now frozen in the migration (§1 step 1, §1a item 4; the three-way normalised comparison it then described was replaced in step 1 by two exact pins under diagnostic review R02), and the step 2 full client suite has an exact rule for the known U-054 failures (§3a). Revision 1 (SHA-256 `772b78a7…e529b`) was reviewed in implementation plan review R01 (SHA-256 `5d12f13d6221780ed43fbe8b12b12af684ce8dc65210578c4a641621f101ec6e`), which required an enforcement sequence for the guard and the hook check, an expanded step 2 estimate, and an exact CHECK proof. Those are §1 step 1 item 1 with §1a (the CHECK), §1 step 2 items 5–10 (the enforcement sequence and churn); the step 1 run estimate and approval boundary are in §3. No product code, migration or test run is authorised by it. Each step below needs its own Go; the owner sees each step's code before its focused runs.
- **Tree:** `d4fa161` (local `main`, 4 commits ahead of `origin/main` = `798c020`).
- **Contract:** `ALV-N027_S8_VERIFY_FIRST_PROPOSAL.md` revision 3 and `ALV-N027_S8_BRIEF_AMENDMENT_01.md` revision 2 (verify-first review R03), with R03's condition on the hook check.
- **Starting point:** the slice 8 baseline (`ALV-N027_S8_BASELINE_RESULTS.md`: backend 266/266 after U-093, client 475/475) and the gap captures (`d4fa161`).

## 1. Staging

Five steps, each small enough to review and undo on its own, in this order. A step starts only after the previous one is committed.

| Step | What | Product areas | Migration |
|---|---|---|---|
| 1 | Server setting: column, write, identity field | `PracticeSettings`, `PracticeConfigurationService`, `ConfigurationController`, `AuthController` | **yes** (the only one) |
| 2 | Client foundation: store, formatter, hook, session contract, settings control; **the five group A direct sites**; `useDateFormat()` in every component that calls a date formatter; the guard and the hook check, both **hard** from this step | `time/`, `components/dateOnly.ts`, `AuthContext`, configuration screen, group A files, about 75 component files (one hook line each), new guard tests | no |
| 3 | Client conversion of the raw-ISO display sites | Appendix A groups C and D (3a–3c below) | no |
| 4 | Print: version-aware dates, new template versions, financial version 5 | PDF input builders, `ReadableRecordLoader`, `FinancialDocumentBuilder`, templates and manifest | no |
| 5 | Walkthrough updates, then the final verification campaign | `e2e/` specs; a frozen campaign manifest | no |

### Step 1: server setting (U)

1. **Migration `PracticeDateFormat`:** `DateFormat nvarchar(8) NOT NULL DEFAULT N'MDY'` with `CK_PracticeSettings_DateFormat`. Down drops the CHECK, then the column. Model: `PracticeSettings.DateFormat` (default `"MDY"`), `HasDefaultValue`, `HasCheckConstraint`. Inventory pin 44 → 45.
   - **The CHECK enforces the exact codes on any collation (R01 finding 3):** `[DateFormat] COLLATE Latin1_General_BIN2 IN (N'MDY', N'YMD', N'DMY') AND DATALENGTH([DateFormat]) = 6`. The binary collation makes the comparison case-sensitive whatever the database's default collation. `DATALENGTH` is needed because SQL Server ignores trailing spaces in `=` and `IN` comparisons, even binary ones, so `'MDY '` would otherwise pass. 6 bytes is exactly three `nvarchar` characters.
   - **Frozen in the migration (R02 finding 1); two exact pins (replacing the normalised three-way comparison in step 1, under diagnostic review R02, option (a), `0ea9026e…`, after SQL Server was found to store `IN (...)` as a reversed OR chain):** the migration holds its own copy of the CHECK SQL as a constant inside the migration class (`PracticeDateFormat.CheckSql`), so a later edit to the model can never change what this historical migration installs. A test requires the live model's check SQL to equal that frozen text exactly, and separately pins the installed `sys.check_constraints.definition` to SQL Server's stored form, captured verbatim in the step 1 diagnostic run. The frozen and stored texts are not claimed equal; their equivalence is proved by the direct-SQL behaviour checks in §1a.
2. **Write:** `PracticeConfigurationService.SaveDateFormatAsync(dateFormat, rowVersion, actor)` and `PUT /api/config/practice/date-format` (ManagePracticeConfiguration; the route corrected from `/api/configuration/...` under Step 1 code review R01 (`7b13f63d…`) and results review R03 (`f0c789cd…`)). In this order:
   - 400 `date_format_invalid` (exact upper-case codes only);
   - 409 `practice_not_configured`;
   - **no-op before the version check** (approved in Step 1 code review R01 (`7b13f63d…`) and results review R03 (`f0c789cd…`)): an unchanged value returns the current view with no write and no audit, whatever version it carries;
   - a change: 409 on a stale version, 400 `row_version_required` without one;
   - when changed, `PracticeDateFormatChanged` ("Date format changed: MDY -> DMY.") in the same save.
3. **Reads:** `PracticeSettingsView` gains `DateFormat`; `GET /api/auth/permissions` gains `practiceDateFormat` (missing row → `MDY`).
4. **New tests:**
   - `PracticeDateFormatMigrationTests` (real migrations on a disposable clone): backfill of an existing row, Up → Down → Up, and the **direct-SQL CHECK proof** (§1a);
   - `PracticeDateFormatTests` (service and API): each code; the refusals (unknown, empty, null, lower case); 403; both 409s; the no-op with no audit row; the audit text; the identity value with and without a row; an idempotent repeat.

### Step 2: client foundation (C), with the guard and the hook check hard from its commit

1. `time/dateFormat.ts`:
   - a small external store: `setRenderDateFormat` notifies only on a real change; `getRenderDateFormat`; `subscribe`;
   - `formatYmd(parts, format)` (zero-padded: `MM/DD/YYYY`, `YYYY-MM-DD`, `DD/MM/YYYY`);
   - `useDateFormat()` (`useSyncExternalStore`);
   - `printDate(parts)` (`d MMM yyyy`), used by the drill label only.
2. `formatDateOnly` and the date part of `formatInstant` (`date-time`, `date`, `moment`) use the store. The time part and the `time` and `time-seconds` styles are unchanged (S8-D8).
3. `AuthContext`:
   - every successful identity load sets the format beside `setRenderZone`, with unknown or missing meaning `MDY`;
   - `endSession` resets it to `MDY`;
   - a failed refresh keeps it.
4. **Settings control:** on the practice settings screen, a "Date format" choice with its own save (the new endpoint, row version, conflict message). After a successful save it refreshes the identity.
5. **Group A moves here (R01 finding 1):** the five direct sites are converted in this step, so that no direct date formatting remains outside the formatter modules when the guard lands. The sites are `drillLabels.ts:11` (the named exception, through `printDate`), `externalCaseFormat.ts:17`, `procedureText.ts:21`, `treatmentPlanLayout.ts:101` and `treatmentPlanRules.ts:17`.
6. **The hook in every component that already calls a date formatter (R01 finding 2):**
   - step 2 changes `showInstant` and `formatDateOnly`, so every component that calls them, directly or through a helper, needs `useDateFormat()` in the same commit;
   - **today's list:** 70 production files call a formatter function (61 components and 9 helper modules: `drillLabels`, `documentText`, `exportFormat`, `externalCaseFormat`, `followUpFormat`, `odontogramText`, `procedureText`, `safetyText`, `treatmentPlanRules`). Components that reach a formatter only through those helpers are added by the check's fixpoint. Expected about 75 component files, one hook line each;
   - the exact list is the hook check's own output at the step 2 commit, saved with the step evidence.
7. **The guard and the hook check (`src/test/dateFormatGuard.test.ts`):** one TypeScript program over the production sources, using the type checker.
   - **Guard:** it flags any `toLocaleDateString`, `toLocaleTimeString`, `toDateString` or `toLocaleString` call on a `Date` receiver (with or without options), any `toLocaleString` on a receiver not provably a number or bigint, and any `Intl.DateTimeFormat`, outside the three formatter modules.
   - **Hook check, per component (R03 condition):** every function component (a function or arrow returning JSX) that calls a date-formatting function (the entry points plus every helper that calls one, by fixpoint) must itself call `useDateFormat()`.
   - **Planted-defect fixtures (mandatory):**
     - the guard's cases, including a no-options `new Date(s).toLocaleString()`;
     - a component without the hook fails;
     - **a file with two components, the hook in one and a formatter call in the other, fails**;
     - a component with the hook passes.
   - If a per-component check cannot be made to work in this design, I stop and return to review (R03).
8. **Enforcement sequence (no allow-list, no exemption):**

   | After commit | Guard | Hook check | Why it is green |
   |---|---|---|---|
   | step 2 | **hard** | **hard** | Group A is converted (item 5). Every component that calls a formatter has the hook (item 6). The raw-ISO sites in groups C and D call no formatter yet, so the check does not reach them. That is correct: they are not yet rendered by the shared formatter. |
   | each step 3 sub-step | hard | hard | Each converted site starts calling the formatter, so the check covers it in that commit, and the sub-step adds its hook. |
   | step 3 end | hard | hard | Every listed display site goes through the formatter, and the list test (A2) pins the group C and D files. |

   The guard's allow-list is only the three formatter modules from the start; there is no temporary list to shrink.
9. **Tests:**
   - the formatter: every format × date-only, instant `date`, `date-time` and `moment`, a zone-boundary instant, 29 February, one-digit day and month;
   - the contract: set on load, reset on sign-out, kept on a failed refresh, no notification for an unchanged value;
   - a mounted `showInstant` date-time display re-renders after a date-format save and identity refresh, without navigating, with its time part unchanged;
   - the settings control;
   - the group A sites' existing tests (K3, K5), updated per §2.

   **The mounted-screen test on a group D site** (an open patient search, born `1985-03-14`: MDY `03/14/1985` changes to DMY `14/03/1985`) lands in step 3c, where that site is converted. `1990-01-01` is not used, because it reads the same in MDY and DMY.
10. **Expected churn in step 2:**
    - about 75 component files gain one hook line;
    - `showInstant` and `formatDateOnly` output changes from the browser's unpadded locale form (`1/14/2030, 9:00:00 AM`) to the padded MDY form (`01/14/2030, 9:00:00 AM`). Today 3 test files (15 lines) assert the unpadded form;
    - other tests that build their expected text with the same formatter follow automatically;
    - each changed assertion is tied to its entry point (§2).

### Step 3: client conversion of the raw-ISO sites (C), in three sub-steps

Each sub-step converts its sites (Appendix A of the proposal), adds `useDateFormat()` to each rendering component, and updates each affected assertion from the ISO text to the MDY text. Each sub-step's conversion must turn its gap-capture test (G2–G6) or existing site assertion from ISO to the practice format.

| Sub-step | Sites | Proof files (existing, plus the gap captures) |
|---|---|---|
| 3a | group C: calendar, appointment panel, history, schedule, flow headings and cards | K6, K7 files; `Calendar.test.tsx:307` and `:470` |
| 3b | group C: availability, blocked time, overlap notice, scheduling preview, patient appointments tab | K4; G2 |
| 3c | group D: dates of birth, billing responsibility, report periods and days, baselines, case-document option; the mounted-screen test | K8, K9; G3, G4, G5, G6; `BillingLedgerPanel.test.tsx` |

### Step 4: print (U + print)

1. A shared C# helper, `PrintDates`, returns `d MMM yyyy` and `d MMM yyyy HH:mm` (invariant culture) or ISO, chosen by a `PrintDateStyle` that each builder derives from the recorded version.
2. **Prescription:** `TemplateVersion = "p3"` for new issues; `prescription/p3/main.typ` without `.slice(0, 10)` (the builder passes `issuedDate`); p2 is unchanged.
3. **Treatment-plan copy:** v3 for new issues; the `treatment-plan-copy/v3` folder. `issued[..10]` is replaced by a ready field.
4. **Clinical-record copy:** v2 for new issues; the `clinical-record-copy/v2` folder. `ReadableRecordLoader` and `PracticeTimeText` take the style. The data-export package and copy v1 pass ISO and are unchanged.
5. **Financial documents:** `CurrentTemplateVersion = 5`, `IsSupported` 1–5. Version 5 content is version 4's with `templateVersion = 5`. The `statement/v5` and `receipt/v5` folders render with print dates; versions 1–4 keep `financial-legacy/v1`, `statement/v4` and `receipt/v4` exactly.
6. `templates.manifest.json` gains five entries (p3, v3, v2, v5, v5), each SHA disclosed in the step report. No existing entry changes.
7. **Tests:**
   - for each new version, every date field in Appendix B renders the print form, under each of MDY, YMD and DMY;
   - for each old version, its ISO dates are unchanged;
   - version selection: a new issue records the new version, and a reprint uses the recorded one;
   - financial version 5's canonical content and hash;
   - `IsSupported(5)` is true, and 6 is refused (U-093's case);
   - rendered-text checks only, never bytes.

## 1a. The CHECK proof (step 1; R01 finding 3)

In `PracticeDateFormatMigrationTests`, on a disposable clone migrated through `PracticeDateFormat`:

1. **Collation:** the test reads the database's default collation (`DATABASEPROPERTYEX(DB_NAME(), 'Collation')`) and the column's collation, and records both. The installation default is case-insensitive (`SQL_Latin1_General_CP1_CI_AS` on this SQL Server Express). The test asserts it is case-insensitive, so the proof is made on the case where a plain `IN` would fail.
2. **Refused by direct SQL** (`UPDATE [PracticeSettings] SET [DateFormat] = @v`, parameterised), each with error 547 (CHECK violation) and the row unchanged afterwards:
   - lower and mixed case: `mdy`, `Mdy`, `dmY`;
   - trailing space: `MDY ` and `MDY  `;
   - leading space: ` MDY`;
   - other values: `MDYX`, `MD`, the empty string, `ISO`;
   - a tab and a non-breaking space after `MDY`.
3. **Accepted by direct SQL:** exactly `MDY`, `YMD` and `DMY`, each read back byte-exactly.
4. **Two exact text pins (replacing the normalised three-way comparison in step 1, under diagnostic review R02, option (a), `0ea9026e…`, after SQL Server was found to store `IN (...)` as a reversed OR chain):** the live model's check SQL equals the frozen migration constant `PracticeDateFormat.CheckSql` character for character; and `sys.check_constraints.definition` for `CK_PracticeSettings_DateFormat` equals SQL Server's stored form exactly as captured. No normaliser is used, and no equality between the frozen and stored texts is claimed: items 2 and 3 (direct SQL) prove they enforce the same rule.
5. **Up → Down → Up** leaves the same constraint definition.

### Step 5: walkthroughs, then the campaign

- Up to 13 walkthrough specs (12 real-backend) contain ISO date text in assertions or names. Some are input values, which stay ISO.
- Each spec's display assertions are listed and updated to the default MDY form in a test-only sub-step, then that walkthrough runs. Each walkthrough runs separately, with saved output.
- Then a frozen final verification manifest (as in slice 7) is drafted for review. The campaign itself is a separate Go.

## 2. Expected test churn (not loosening)

- **Up to 51 client test files (161 lines)** contain ISO dates in assertions or accessible names. Some are input values or data and stay as they are.
- The display ones change because the product intentionally changes from ISO to the default MDY.
- **Rule:** each updated assertion is tied, in the step report, to its Appendix A site or formatter entry point, and keeps the same element and the same date; only the format changes.
- An assertion that cannot be tied to a listed site **stops the step** (possible inventory gap) and is reported.
- No assertion is deleted or weakened.

## 3. Focused runs per step (estimates from the slice 8 baseline)

Each run is alone, with its complete output saved under `docs/design/evidence/ALV-N027_S8_IMPL/step<n>/`. Every run stays under 5 minutes; each step's set stays under 10 minutes unless stated. The owner sees the code first.

| Step | Runs (measured baseline time) | Step estimate |
|---|---|---|
| 1 | build (~30 s); `PracticeDateFormatMigrationTests` (new, ~90 s: slice 7 B1 took 67–71 s, plus the CHECK proof's direct-SQL cases); `PracticeDateFormatTests` (new, ~90 s); `RealMigrationInventoryTests` (5 s); `PracticeConfigurationServiceTests` (96 s); `VisitWorkflowSettingsTests` (46 s); `ConfigurationApiTests` (64 s); `PracticeTimeZoneSessionTests` (44 s); `AuthControllerPermissionMatrixTests` (56 s); `UserPreferencesApiTests` (38 s); model check (27 s) | ~11 min (**over 10 minutes: asks first**). Its Go is separate from the code review: I show the step 1 code, then ask for the run set with this estimate. |
| 2 | type check (11 s); guard and hook check (new, ~15 s); K1 (12 s); K2 (3 s); K3 (6 s); K4 (19 s); K5 (13 s); the three test files with unpadded-date assertions; then, because about 75 component files change, **the full client unit suite once** (measured 225 s in slice 7; ~4 min), so that no component's test is missed | ~6–8 min (each run under 5 min; the set under 10 min). The full suite follows §3a. |
| 3a–3c | type check; the guard and hook check; each sub-step's proof files from §1 (baseline K4 19 s, K6 32 s, K7 15 s, K8 15 s, K9 9 s; G2–G6 10–15 s each) | ~1–2 min each |
| 4 | build; `PrescriptionPdfTextTests` (3 s); `PrescriptionWorkflowApiTests` (198 s); `FinancialDocumentTemplateVersionTests` (3 s); `BillingDocumentBuilderTests` (3 s); `BillingDocumentTemplateVersionServiceTests` (62 s); `BillingDocumentServiceTests` (117 s); `BillingStatementsApiTests` (148 s); `TreatmentPlanCopyApiTests` (87 s); `ClinicalRecordCopyApiTests` (72 s); `ReadableRecordLoaderTests` (75 s); `PracticeTimeTextTests` (2 s); `PatientReadableRecordServiceTests` (58 s); `PatientDataPackageServiceTests` (103 s); `PdfEngineTests` (10 s) | ~17 min (**over 10: asks first**, run as two segments) |
| 5 | each updated walkthrough alone (~45–90 s each) | estimated per spec before it runs |

## 3a. The step 2 full client suite and the known U-054 failures (R02 finding 2)

- **Command:** `npx vitest run` in `src/alveara-client`, started from the upper-case `C:` path. Its complete output is saved as `docs/design/evidence/ALV-N027_S8_IMPL/step2/K-full.txt`, and the result is reported as N/M.
- **Known failures:** only the two U-054 signatures, as frozen in the slice 7 manifest §7, count as known. Each must match the exact test **and** signature:
  - `src/app/MfaEnrollmentRequired.test.tsx`, test "a gated user lands on the enrolment page with the notice, from the dashboard or a deep link, and sees no app page", failing at line 68 with `TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Set up an authenticator app"`;
  - the same file, test "after confirming, the notice is gone and Continue opens the app", failing at line 89 with the same error text.
  - Line numbers follow the file at the step 2 tree. That file is not changed in step 2, so they stay 68 and 89.
- **If they recur:** the output is preserved, and the suite is reported as **not green** (N/M with both signatures named). The step may continue to its other runs.
- **Any other failure** stops the step at once. That includes the U-072 test, which was not in the frozen known list for this step, and a U-054 test failing with a different line or error. It is reported with the saved output; there is no fix, rerun or loosening without your decision.
- **If no failure occurs,** the suite is reported N/M, all passing, and the U-054 tests are noted as passing on that run.

**The full client suite** is otherwise not run per step. It runs in the final campaign, and BR-7 is separate.

## 4. Stop rules (every step)

1. **Any unexplained failure:** stop, report N/M with the saved output; no fix, rerun or loosening without the owner. A failure on the unchanged parts of a tree is diagnosed read-only first (as U-092 and U-093 were).
2. **An assertion change not tied to a listed site** (§2): stop.
3. **A run over 5 minutes**, or over twice its estimate if new: finish, then stop and report. A step set over 10 minutes needs approval first.
4. **The tree:** only the step's own files may change. Anything else stops the step.
5. **The R03 hook-check condition:** if a per-component check cannot be made to work, stop and return to review before any architecture change. The guard and the hook check must be green at every commit from step 2 on; any need for an exemption or allow-list entry stops the step.
6. **Print:** a change to any existing template folder or manifest entry, or to an old version's rendered text, stops the step.
7. **Residue:** 1 0 0 before and after every backend set; nothing targets `AlveraDev`.
8. **No diagnostic capture** (traces, API logs) without approval.
9. **Output:** a missing or incomplete output file counts as not run.

## 5. Commits

- One local commit per step (3 as three commits), each with its PROGRESS entry, its saved outputs and its evidence note with committed-blob hashes.
- Each commit is made only after the owner reviews that step's results.
- No push and no checkpoint without a separate decision.

## 6. Failure modes the implementation handles

- An unknown or missing format becomes `MDY`.
- A stale version gets 409. A missing practice row gets 409.
- A failed identity refresh keeps the last format; sign-out resets it.
- An unsupported template version is refused as today. A rebuild hash mismatch gives `integrity_mismatch`.
- The old print versions render as before.
