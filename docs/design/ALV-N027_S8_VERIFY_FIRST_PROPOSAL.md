# ALV-N027 slice 8 (date-format setting): verify-first proposal

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-04
- **Status:** DRAFT revision 3, for review. Revision 2 (SHA-256 `10423167…4e396c`) was reviewed in verify-first review R02 (SHA-256 `e8c0662994338102d0c99ee80da586b625c9bb2762bc292e5b9435aad42fbbbf`), which decided S8-D6 to S8-D8 and required two corrections: the guard must catch a `Date`'s no-options `toLocaleString()` (§3), and an already open screen must update after a successful identity refresh (§2.2). Revision 1 (SHA-256 `3515df54…e815cb`) was reviewed in verify-first review R01 (SHA-256 `3cd45fbf46ed6517005a4fd3f3fdc6baaf963a9f41edd3f0d84d5a47dcb1a4da`), which ruled on S8-D1 to S8-D5 and asked for a checked inventory, the drill-label reconciliation, the formatter contract and a full print inventory. Read-only: no product, test or migration change, no baseline and no test run.
- **Tree read:** `798c020` (`origin/main` = local `main`).
- **Contract:** brief §8 (BR-6; PD-37), the slice 8 entry in §10, §11 and §12, BR2-1 (the ALV-N026 fidelity rule), as amended by the draft `ALV-N027_S8_BRIEF_AMENDMENT_01.md` (for review).
- **Item:** N27-S8-01 (PD-37), required proof **U + C + print**.

## 1. Owner rulings (verify-first review R01)

| Id | Ruling | Where it lands |
|---|---|---|
| S8-D1 | A dedicated date-format write under ManagePracticeConfiguration, with the row version, no write or audit when unchanged, `PracticeDateFormatChanged` with the old and new codes only | §2.1; amendment A1 (new endpoint) |
| S8-D2 | An enumerated inventory of real date-formatting sites and formatter entry points, not a count. Numeric `toLocaleString` is not date formatting | §3 and Appendix A; amendment A2 |
| S8-D3 | The print date style is chosen in each C# input builder from the recorded version; each new Typst version folder is created and pinned, even where nearly identical; p3 fixes the prescription's slice | §2.3, §4 and Appendix B; amendment A3 |
| S8-D4 | Financial content **version 5** with `statement/v5` and `receipt/v5`; `FinancialDocumentBuilder` and `IsSupported` extended; versions 1–4 still rebuild and render; the version-5 content and hash contract tested; no separate render-version column and no second migration | §2.3, §4; amendment A4 |
| S8-D5 | Print form `d MMM yyyy` (`4 Mar 1985`); printed times stay 24-hour `HH:mm`, only their date part changes; independent of the screen setting | §2.3; amendment A3 |

**Correction to revision 1:** it said the five named files hold six direct date calls. They hold **five**, one each (Appendix A, group A). The sixth was `treatmentPlanRules.ts:95` (`formatFee`), a money format.

## 2. Plan

### 2.1 Server (U)

1. **Migration `PracticeDateFormat`** (the only slice 8 migration): `PracticeSettings.DateFormat nvarchar(8) NOT NULL DEFAULT 'MDY'`, plus `CHECK ([DateFormat] IN ('MDY','YMD','DMY'))`. The default fills the existing singleton row, and first-run setup is unchanged. Down drops the CHECK, then the column. Migration inventory pin 44 → 45.
2. **Write (S8-D1):** `PUT /api/configuration/practice/date-format`, body `{ dateFormat, rowVersion }`, ManagePracticeConfiguration only.
   - 400 `date_format_invalid` for anything outside the three codes (exact upper case, no trimming).
   - 409 `practice_not_configured` when no practice row exists (as the visit-workflow write does).
   - 409 on a stale row version (the existing `ApplyExpectedVersion`).
   - When unchanged: no write and no audit, and it returns the current view.
   - When changed: one save holds the change and the audit `PracticeDateFormatChanged`, detail "Date format changed: MDY -> DMY." (codes only).
   - Response: the practice settings view, which gains `dateFormat`.
3. **Read:** `practiceDateFormat` in `GET /api/auth/permissions`, beside `practiceTimeZoneId`. A missing row reads as `MDY`.
4. **Tests:**
   - each code accepted;
   - unknown, empty, null and lower case refused (400);
   - 403 without the permission;
   - 409 stale;
   - the no-op (no audit row);
   - the audit detail (codes only);
   - the identity value, including a missing row;
   - the migration (backfill, the CHECK refusal, Up → Down → Up, on a disposable clone);
   - the inventory pin.

### 2.2 Client (C)

**Contract (review R01):** the authenticated identity owns the value, and the shared formatter receives it through the same controlled session path as the practice zone:
- On every successful identity load, `AuthContext.refresh` calls `setRenderDateFormat(value)` next to `setRenderZone` (`AuthContext.tsx:89-92`). An unknown or missing value becomes `MDY`. It is also exposed on the signed-in state, as `practiceTimeZoneId` is.
- `endSession` (sign-out, expiry or revocation) resets it to `MDY` next to `setRenderZone(null)` (line 49).
- A failed refresh (network, 5xx; the `catch` at line 112) keeps the last known value, as the zone is kept.
- After the date-format write succeeds, the settings screen calls `refresh()`.

**Render invalidation (review R02 correction 2):**
- **Why it is needed:** the format is module state, and changing it notifies nothing. Route pages are created once in `App.tsx` and rendered through `<Outlet>`, so re-rendering the shell does not re-render a page. No component uses `React.memo` today, but that does not help: a page re-renders only when its own state, props or a context it reads changes.
- **The path:** `time/dateFormat.ts` is a small external store. `setRenderDateFormat` notifies subscribers only when the value actually changes. A hook, `useDateFormat()` (`useSyncExternalStore` over that store), returns the current format. **Every component that renders a formatted date calls it**, so a change re-renders exactly those components, whether or not they use `useAuth`.
- **Enforcement:** a static test (the same TypeScript program as the guard, §3) computes the set of date-formatting functions: the formatter entry points, plus, by fixpoint over the call graph, every exported function that calls one (for example `documentText.formatDate`, `when`, `dayLabel`, `localDayText`). Every `.tsx` component file that calls any function in that set must call `useDateFormat()`.
  - Planted-defect check: a fixture component that calls `showInstant` without the hook fails.
- **Rejected alternative:** remounting the routed content (a `key` on `<Outlet>`) whenever the format changes. It is simpler, but it would discard unsaved input on any open form when another administrator changes the format.
- **Tests:**
  - an already mounted screen that does **not** call `useAuth` (the patient search results, showing a date of birth) changes from `03/14/1985` to `14/03/1985` after a successful date-format save and identity refresh, without navigating;
  - a mounted calendar or visit-board heading and a `showInstant` date-time follow the same way, with the time part unchanged;
  - a failed refresh (network error, 503) leaves the visible dates unchanged;
  - sign-out resets the store to `MDY`;
  - an identity refresh that returns the same format causes no re-render through the store (no notification).

**The formatter:**
- `time/dateFormat.ts` holds `setRenderDateFormat`, `getRenderDateFormat` and `formatYmd({year, month, day}, format)` (zero-padded numeric: `MM/DD/YYYY`, `YYYY-MM-DD`, `DD/MM/YYYY`).
- `formatDateOnly` and the date part of `formatInstant` (styles `date-time`, `date` and `moment`) use it. The time part and the `time` and `time-seconds` styles are unchanged.

**Conversion (S8-D6, decided):** every display site in Appendix A, groups A, C and D. ISO values used as data stay ISO.

**Tests:**
- every format × each value class: date-only, instant `date`, instant `date-time`, `moment`, an instant at a zone day boundary, 29 February, a one-digit day and month;
- the contract: set on load, reset on sign-out, kept on a failed refresh, refreshed after save;
- the guard test (§3);
- the settings control (choose, save, conflict, no-op).

### 2.3 Print

- **New versions:**
  - prescription **p3**;
  - treatment-plan copy **v3**;
  - clinical-record copy **v2**;
  - financial content **version 5** with `statement/v5` and `receipt/v5`.

  Each is a new folder with a new `templates.manifest.json` pin, and each new SHA is disclosed. New issues use the new version. Old issues keep their recorded version and render exactly as before.
- **Date style by version:** each builder chooses the style from the recorded version. Old versions keep `yyyy-MM-dd` and `yyyy-MM-dd HH:mm`. New versions print `d MMM yyyy` and `d MMM yyyy HH:mm` (invariant culture, English month abbreviations).
- **p3:** the template stops slicing `issued`; the builder passes a ready date.
- **Financial version 5** has the same canonical content as version 4 except `templateVersion = 5`. Its content hash is tested explicitly.
  - `IsSupported` becomes 1–5.
  - Versions 1–3 still render with `financial-legacy/v1` and version 4 with `statement/v4` or `receipt/v4`, all unchanged.
  - The CSV export is a live export, not print, and stays as it is.
- **Clinical-record copy v2:** its body comes from `ReadableRecordLoader`, which the patient data-export package's readable record (`PatientDataPackageBuilder`, `PatientReadableRecordService`) also uses. The loader gains a date-style parameter. It is ISO for the export package (unchanged) and for copy v1, and the print form for copy v2.
- **Print tests (rendered text, never bytes):**
  - each new version prints the print form for every date field in Appendix B, for each of the three practice settings;
  - each old version still prints its ISO dates;
  - version selection: a new issue records the new version, and a reprint uses the recorded one;
  - financial version 5: the content and hash;
  - an unsupported version is still refused.

## 3. Guard test (S8-D2; review R02 correction 1)

- **Mechanism:** the guard is a vitest file that builds a TypeScript program over the production sources (`tsconfig.app.json`; tests, `src/test/` and `e2e/` excluded) and walks every call with the compiler API and the type checker. A text pattern cannot tell `new Date(x).toLocaleString()` from `count.toLocaleString()`; the receiver's type can.
- **Fails on**, outside `time/practiceTime.ts`, `time/dateFormat.ts` and `components/dateOnly.ts`:
  - `toLocaleDateString`, `toLocaleTimeString`, `toDateString` and `toLocaleString` called on a receiver whose type is `Date`, **with or without options**;
  - `toLocaleString` on a receiver whose type is not provably `number` or `bigint` (`any`, `unknown`, a union containing `Date`): fail closed;
  - `new Intl.DateTimeFormat(…)` and `Intl.DateTimeFormat(…)`, with any arguments.
- **Allowed:** `toLocaleString` on a `number` or `bigint` receiver, with or without options (counts, money).
- **Planted-defect checks:** the same checker runs on an in-memory fixture, so the guard proves it can fail.
  - Flagged: `new Date(s).toLocaleString()`, `d.toLocaleString()` with `d: Date`, `(v as any).toLocaleString()`, `d.toLocaleDateString()`, and `new Intl.DateTimeFormat("en-US")`.
  - Not flagged: `(5).toLocaleString()`, `n.toLocaleString("en-US", { style: "currency", currency: "USD" })`, and `10n.toLocaleString()`.
- **Raw ISO strings** (groups C and D) cannot be found by any pattern. A list test pins those files: each must import the shared formatter. Their component tests assert the formatted text.
- **Cost:** one program build, about as long as the type check (~11 s).

## 4. Failure modes handled

- An unknown stored value (blocked by the CHECK) or a missing row reads as `MDY` on the server and the client.
- A stale row version: 409, nothing written. A missing practice row: 409 `practice_not_configured`.
- A failed identity refresh keeps the last format. Sign-out resets to `MDY`.
- A recorded version the code does not support is refused, as today: `UnsupportedTemplateVersionException` for financial documents, and the manifest pin check for the others.
- A version-5 financial document whose rebuild does not match its hash: the existing `integrity_mismatch`.
- **Not handled (out of scope):** per-user formats, number formats, date input fields (`<input type="date">` shows the browser's own form) and the CSV and data-export packages.

## 5. The restore-drill label (review R01)

- **The conflict:** `pages/backup/drillLabels.ts` deliberately names a drill as "30 Nov 2026 at 2:03 PM", with the month as a word so day and month cannot be confused (owner ruling, 2026-11-30, A4 F5 part 15, row 83). The new rule says screen dates follow the practice setting.
- **Reconciliation (decided, S8-D7):** keep the drill label as an **explicit, named exception**. It is not a date shown for reading but an identifying name, where unambiguity is the whole point. That is the same reason the print form ignores the setting.
- To make it consistent with print, its date part becomes the shared print form `d MMM yyyy` (the same text as today), produced by the formatter module, not a local `Intl` call, so it leaves the guard's allow-list.
- Its time stays 12-hour as the owner ruled (unlike print's `HH:mm`).
- The exception is written in the amendment and in a comment beside the call. A test pins that the label is identical under MDY, YMD and DMY.

## 6. Decisions (all decided)

| Id | Decision | Authority |
|---|---|---|
| S8-D1 to S8-D5 | As in §1 | review R01 |
| S8-D6 | Convert every enumerated **display** site in Appendix A groups A, C and D, plus the group B entry points. ISO strings used as data, keys, URLs, inputs, comparisons and exports stay ISO. The counts are an inventory aid; correctness is proved per listed site | review R02 |
| S8-D7 | The restore-drill label stays a named, month-word exception: `d MMM yyyy` through the shared formatter, time 12-hour, identical under MDY, YMD and DMY (§5) | review R02 |
| S8-D8 | Each screen keeps its current time style, 12-hour included; only the displayed date part follows the setting. Printed times stay 24-hour (S8-D5) | review R02 |

Date-only values are never zone-converted, and the historical print-version tests (§2.3) stay.

## 7. Measured run estimates (each run saves its full output to the evidence folder)

| Run | Estimate | Source |
|---|---|---|
| New migration test class | ~60–75 s | slice 7 B1: 67 s and 71 s |
| `RealMigrationInventoryTests` | ~5–15 s | slice 7: 3 s and 11 s |
| Practice configuration and identity tests (affected classes) | ~1–2 min each | not measured; baselined first |
| PDF print classes (`PrescriptionPdfTextTests`, the financial template classes, the treatment-plan copy and clinical-record copy classes) | ~1–2 min each | not measured; baselined first |
| Client formatter, guard, contract and settings files | ~10–30 s | slice 7 step 6: 5 files in 8 s |
| Client type check | ~11 s | slice 7 K1 |

Each focused run stays under 5 minutes. The baselines are a separate Go.

## Appendix A: client inventory (tree `798c020`)

**Group A: direct date formatting outside the formatter modules (5 sites, 5 files)**
1. `pages/backup/drillLabels.ts:11`: `Intl.DateTimeFormat` (the drill label; §5)
2. `pages/externalcases/externalCaseFormat.ts:17`: `toLocaleDateString` (`formatDay`)
3. `pages/procedures/procedureText.ts:21`: `toLocaleDateString` (`dateText`)
4. `pages/treatmentplan/treatmentPlanLayout.ts:101`: `toLocaleDateString` (phase target date)
5. `pages/treatmentplan/treatmentPlanRules.ts:17`: `toLocaleDateString` (`dayOf`)

**Group B: formatter entry points (they change once; every caller follows)**
- `components/dateOnly.ts`: `formatDateOnly` (callers `documents/documentText.ts:13` `formatDate`, used in 3 files; `treatmentplan/TreatmentPlanPatientCopy.tsx:82`).
- `time/practiceTime.ts`: `formatInstant` and `showInstant`. `showInstant` has 76 calls in 54 files: 63 `date-time`, 11 `date`, 1 `time`, 1 `time-seconds`. `formatInstant` is called directly in `exports/exportFormat.ts:9` (`moment`).
- `documents/documentText.ts`: `formatDateTime`, `encounterLabel` (via `showInstant`).
- Not affected: `toPracticeLocalInput` and `localInputText` (input values), and `practiceToday` and `sessionToday` (data).

**Group C: practice-local date text built by slicing (18 display sites, 13 files)**
1. `services/schedulingApi.ts:124` `dateOf`, used for display at `calendar/AppointmentHistory.tsx:45`, `calendar/AppointmentPanel.tsx:307` and `:363`, `calendar/CalendarPage.tsx:222`, `flow/VisitCardView.tsx:78` and `scheduling/SchedulePage.tsx:138`. Its data uses (state, keys, URLs, comparisons) are unchanged; display goes through a new `localDayText`.
2. `calendar/calendarLayout.ts:23` `dayLabel` (weekday + ISO day): calendar and flow headings (`CalendarGrid.tsx:54,65,66,70`; `CalendarPage.tsx:169`; `FlowBoardPage.tsx:266`), plus "Week of {day} to {day}" at `CalendarPage.tsx:169`.
3. `configuration/AvailabilityTab.tsx:414`, `:415` and `:419`: `startLocal`/`endLocal.replace("T", " ")`.
4. `configuration/BlockOverlapNotice.tsx:14` `time()`, used at `:37`.
5. `appointments/PatientAppointmentsTab.tsx:60`: `startLocal.replace("T", " ")` (the link text; the URL is unchanged).
6. `configuration/SchedulingPreviewTab.tsx:20-21`: the blocked-time day text.

**Group D: date-only values shown raw as ISO (19 sites, 14 files)**
- Date of birth: `app/PatientHeader.tsx:52`; `components/DuplicateComparisonPanel.tsx:66,67`; `components/PatientPicker.tsx:54,90`; `components/PatientFieldsView.tsx:22`; `patientmerge/PatientMergePage.tsx:118`; `patientmerge/mergeReviewRows.ts:41` (display value); `PatientRegistrationPage.tsx:128`; `PatientSearchPage.tsx:107`.
- Billing responsibility: `billing/BillingResponsibilityPanel.tsx:67,74` (`effectiveFrom`).
- Reports: `reports/ReportFrame.tsx:27` (period); `reports/BaselineSection.tsx:52,74`; `reports/ComparisonSection.tsx:38,50`; `reports/CompletedProceduresView.tsx:39` (day heading and "Performed on").
- Documents: `externalcases/CaseDocumentsSection.tsx:40` (`e.date` in the option title).

Excluded as not date formatting: numeric `toLocaleString()` (33 lines in the reports views, and `SignInScreenTab.tsx:169`); money formats (`importFormat.ts:14`, `treatmentPlanRules.ts:95`); ISO values used as keys, query strings, URLs, `data-` attributes or comparisons; `requestedFrom` (free text, not a date).

## Appendix B: print inventory (every issued-document date)

| Document (builder) | Date fields | Old style kept for |
|---|---|---|
| Prescription (`Prescribing/PrescriptionPdf.cs:43-71`; template slice at `prescription/p2/main.typ:28`) | `issued` (date and time), `produced` (date and time), `prescribed` (date), patient `dateOfBirth` (date-only), the status line's end date ("… on {day}") | p2 |
| Statement and receipt (`Billing/FinancialDocumentPdf.cs:26-59`) | `issued`, `produced` (date and time); `dates`: `line{n}` (recorded), `service{n}` (service), `asOf`, `received`; `legacyLabel` (legacy only; contains `produced`) | versions 1–4 (`financial-legacy/v1`, `statement/v4`, `receipt/v4`) |
| Treatment-plan copy (`Treatment/TreatmentPlanCopyPdf.cs:28-65`) | item "planned for {date}", phase "target {date}", `issued`, `produced` (date and time), "Prepared … on {issued[..10]}" | v2 |
| Clinical-record copy (`Patients/Portability/Package/ClinicalRecordCopy.cs:90-99` plus `ReadableRecordLoader*.cs`, 25 date sites, and `PracticeTimeText.Day` and `Moment`) | title "generated as of {date time}", `produced`, summary "Date of birth", and every dated row in the record sections | v1 (and the data-export package, unchanged) |
| Self-test (`selftest/v1`) | none | unchanged |
| Financial CSV export (`FinancialDocumentBuilder.cs:160-174`) | not print (live export) | unchanged |
