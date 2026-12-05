# ALV-N027 slice 8: brief amendment 01 (DRAFT for review)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-04
- **Status:** DRAFT revision 2, for independent review. Revision 1 (SHA-256 `46dc8858…dec4dcc`) was reviewed in verify-first review R02 (SHA-256 `e8c0662994338102d0c99ee80da586b625c9bb2762bc292e5b9435aad42fbbbf`): owner decisions S8-D6 to S8-D8 are now recorded, and A2 and A5 carry its two corrections. Nothing in it takes effect until it is approved. No code, migration, baseline or test run is authorised by it.
- **Amends:** `ALV-N027_PRE_IMPLEMENTATION_BRIEF.md` §8 (date-format architecture, BR-6, PD-37), §10 (slice 8 entry), §11 (endpoints and audit), and §1.2 / BR-8 (a new endpoint needs an amendment). The brief text itself is not edited; this document records each departure and its authority.
- **Authority:** verify-first review R01 (SHA-256 `3cd45fbf46ed6517005a4fd3f3fdc6baaf963a9f41edd3f0d84d5a47dcb1a4da`), owner rulings S8-D1 to S8-D5; verify-first review R02 (SHA-256 `e8c0662994338102d0c99ee80da586b625c9bb2762bc292e5b9435aad42fbbbf`), owner rulings S8-D6 to S8-D8. The findings are in `ALV-N027_S8_VERIFY_FIRST_PROPOSAL.md` revision 3.

## Unchanged from the brief

- Values `MDY` (default), `YMD`, `DMY`. It is a practice setting, never the browser locale.
- One migration: `PracticeSettings.DateFormat nvarchar(8) NOT NULL DEFAULT 'MDY'` with a CHECK. The default backfills the singleton row, and first-run setup is unchanged. The migration inventory pin moves 44 → 45.
- ManagePracticeConfiguration for the write. The audit is named `PracticeDateFormatChanged` and holds the old and new codes only.
- The read path: `practiceDateFormat` in `GET /api/auth/permissions`, beside `practiceTimeZoneId`, with the server as the authority. A missing or unknown value is `MDY`.
- The value classes: date-only values are never zone-converted; instants are converted to the practice zone, then the date part follows the setting; times and durations are unchanged.
- The print form is always unambiguous, whatever the setting.
- The ALV-N026 fidelity rule: the recorded version is used, there is no PDF byte or prior-hash comparison, and `integrity_mismatch` applies where history cannot be verified.

## A1. A new endpoint for the write (S8-D1; brief §8 "Write", §11)

- **Brief:** "the existing practice-settings update".
- **Amended:** a dedicated `PUT /api/config/practice/date-format`. (Corrected in step 1 under Step 1 code review R01 (`7b13f63d…`) and results review R03 (`f0c789cd…`): revision 2 wrote `/api/configuration/...`; the configuration controller's prefix is `api/config`, which every practice route and the client already use.)
  - **Request:** `{ "dateFormat": "MDY" | "YMD" | "DMY", "rowVersion": string }`.
  - **Response 200:** the practice settings view (`GET /api/config/practice`), which gains `dateFormat`.
  - **Refusals:**
    - 400 `date_format_invalid` (anything else, including lower case, empty or null);
    - 403 without ManagePracticeConfiguration;
    - 409 `practice_not_configured` when the practice row does not exist yet;
    - a **change** with a stale `rowVersion` gets 409, and one with none gets 400 `row_version_required` (the existing configuration concurrency answers).
  - **No-op, checked before the version** (approved in Step 1 code review R01 (`7b13f63d…`) and results review R03 (`f0c789cd…`)): once the code is valid and the practice row exists, an unchanged value returns the current view with no write and no audit, whatever `rowVersion` it carries, stale or absent. So retrying a request that already succeeded is safe; only a change needs the current version.
  - **Audit:** a change writes `PracticeDateFormatChanged` ("Date format changed: MDY -> DMY.") in the same save.
- **§11 additions:**
  - new endpoint: `PUT /api/config/practice/date-format` (ManagePracticeConfiguration);
  - changed response: `GET /api/config/practice` gains `dateFormat` (additive).
- **Why:** it matches the visit-workflow write pattern. A no-op writes nothing, so the audit trail holds only real changes.

## A2. An enumerated inventory replaces "21 direct client callers" (S8-D2, S8-D6; brief §8 "Conversion")

- **Brief:** "the 21 direct client callers are converted", plus a guard test on `toLocaleDateString`, `toLocaleString` and `Intl.DateTimeFormat` outside the formatter module.
- **Found:** the "21" does not match the tree. Most `toLocaleString()` calls are numbers.
- **Amended (S8-D6, decided):** every enumerated display site in proposal revision 3, Appendix A, is converted:
  - group A: 5 direct date-formatting sites;
  - group B: the formatter entry points, which change once;
  - group C: 18 sites of practice-local date text built by slicing;
  - group D: 19 date-only values shown raw as ISO.

  ISO strings used as data, keys, URLs, inputs, comparisons and exports stay ISO. Correctness is proved per listed site; the counts are an inventory aid.
- **Guard (review R02 correction 1):** type-aware, using the TypeScript compiler API and type checker over the production program. Outside the three formatter modules it fails on:
  - `toLocaleDateString`, `toLocaleTimeString`, `toDateString` and `toLocaleString` on a `Date` receiver, **with or without options**;
  - `toLocaleString` on any receiver not provably `number` or `bigint` (fail closed);
  - any `Intl.DateTimeFormat` construction.

  Numeric `toLocaleString`, with or without options, stays allowed.
- **Planted-defect checks:** an in-memory fixture proves the guard flags `new Date(s).toLocaleString()` (no options), a `Date` variable, an `any` receiver and `Intl.DateTimeFormat`, and allows number and bigint calls.
- **List test:** the group C and D files are pinned (each imports the shared formatter), because a raw ISO string cannot be found by a pattern.
- **Out of scope:** number formats, date input fields, the CSV export and the patient data-export package.

## A3. Print dates are formatted in the C# input builders, by recorded version (S8-D3, S8-D5; brief §8 "Print")

- **Brief:** the templates change as new versions (p3, v5, v5, v3, v2), each with a new SHA pin.
- **Found:** the Typst templates do not format dates. The C# input builders pass ready strings (`yyyy-MM-dd`, `yyyy-MM-dd HH:mm`). The one template-side date operation is `prescription/p2/main.typ:28` (`data.issued.slice(0, 10)`).
- **Amended:**
  - each builder chooses the date style from the document's **recorded** version;
  - recorded old versions keep their ISO text exactly;
  - new versions print `d MMM yyyy` (`4 Mar 1985`, no leading zero, invariant English month abbreviation) and `d MMM yyyy HH:mm` (24-hour) for dates with times. The form is independent of the practice's screen setting;
  - each new version still gets its own Typst folder and `templates.manifest.json` pin, even where its text is unchanged, and each new SHA is disclosed;
  - `prescription/p3` replaces the slice with a ready field.
- **Clinical-record copy v2:** its body is built by `ReadableRecordLoader`, shared with the patient data-export package. The loader takes a date-style parameter: ISO for the package (unchanged) and for copy v1, the print form for copy v2.
- **Print inventory:** every issued-document date field is listed in proposal revision 2, Appendix B, including dates combined with times and the clinical-record body.
- **Tests (rendered text and version selection, never bytes):**
  - every new version under all three practice settings shows the same print form;
  - every old version still shows its ISO dates;
  - a new issue records the new version, and a reprint uses the recorded one.

## A4. Financial documents: content version 5 (S8-D4; brief §8 "Print")

- **Brief:** `receipt/v4` → v5 and `statement/v4` → v5, as template versions.
- **Found:** a financial document's version is an int inside its issued content (`FinancialDocument.TemplateVersion`, `FinancialDocumentBuilder.CurrentTemplateVersion = 4`, `IsSupported` 1–4). The ledger rebuild is checked against that content's hash. The PDF template is chosen from the version: 1–3 use `financial-legacy/v1`; 4 uses `statement/v4` or `receipt/v4`. These three share one identical `.typ` file.
- **Amended (owner ruling):**
  - `CurrentTemplateVersion` becomes 5 and `IsSupported` becomes 1–5;
  - version 5 renders with new `statement/v5` and `receipt/v5` folders and pins;
  - **version 5's canonical content equals version 4's except `templateVersion = 5`**, and its content and hash are tested explicitly;
  - versions 1–4 still rebuild and render exactly as before;
  - no separate render-version column and no second migration.
- **Consequences recorded (contract, not migration):**
  - a document issued after slice 8 records version 5;
  - a client or tool that reads `templateVersion` sees 5 for new documents;
  - an older build of the server cannot reprint a version-5 document. It refuses it with the existing `UnsupportedTemplateVersionException`, which is the intended fail-closed behaviour;
  - the CSV export is a live export and is unchanged.

## A5. The client formatter contract and render invalidation (review R01; review R02 correction 2)

- **Ownership:** the authenticated identity owns the value. `AuthContext.refresh` passes it to the shared formatter store with `setRenderDateFormat`, next to `setRenderZone`, on every successful identity load.
- **Reset:** sign-out, expiry and revocation reset it to `MDY`.
- **Failure:** a failed refresh keeps the last value, so the visible dates do not change.
- **Refresh:** the settings screen refreshes the identity after a successful save.
- **Render invalidation:**
  - the store notifies subscribers when the value changes, and only then;
  - every component that renders a formatted date reads the format with `useDateFormat()` (`useSyncExternalStore`), so an already mounted screen re-renders on a change, including screens that never call `useAuth`. Route pages are rendered through `<Outlet>` from elements created once, so a re-render of the shell alone would not reach them;
  - a static test, on the guard's TypeScript program, requires every `.tsx` file that calls a date-formatting function (the entry points, plus every exported function that calls one, found by fixpoint) to call `useDateFormat()`. A planted fixture without the hook must fail;
  - remounting the routed content on a change was rejected, because it would discard unsaved input on open forms.
- **Tests:**
  - a mounted screen without `useAuth` (the patient search date of birth) and a mounted date-time display update after a successful save and identity refresh, without navigation, with the time part unchanged;
  - a failed refresh leaves the visible dates unchanged;
  - sign-out resets the store to `MDY`;
  - an unchanged value sends no notification.

## A6. The restore-drill label is a named exception (S8-D7, decided)

- **Earlier rule:** a restore drill is named by its start time with the month as a word, "30 Nov 2026 at 2:03 PM", so day and month cannot be confused (owner ruling, 2026-11-30, A4 F5 part 15, row 83).
- **Amended:**
  - the label stays an explicit exception to the practice setting, because it is an identifying name where unambiguity is the purpose;
  - its date part is `d MMM yyyy` (the same text as today), produced by the shared formatter module, not a local `Intl` call;
  - its time stays 12-hour;
  - a test pins that the label is identical under MDY, YMD and DMY.

## A6a. Time style on screen (S8-D8, decided)

- Each screen keeps its current time style, 12-hour displays included. Only the displayed date part follows the practice setting.
- Printed times stay 24-hour `HH:mm` (S8-D5).
- Date-only values are never time-zone converted.

## A7. Slice 8 proof (brief §10 slice 8 entry, as amended)

- **U:** the migration (backfill, CHECK, Up → Down → Up on a disposable clone), the inventory pin, the new write (each refusal, the no-op, the audit text), the identity value, financial version 5 (content, hash, `IsSupported`), and version selection for every print builder.
- **C:** the formatter per format × value class, the contract and render invalidation (A5) with its static hook test, the type-aware guard with its planted-defect checks and the list test (A2), the settings control, and the drill exception (A6).
- **Print:** rendered-text tests per Appendix B (A3).
- **Evidence rule:** every backend run saves its full output to the evidence folder.

## Decisions

All owner decisions are made: S8-D1 to S8-D5 (review R01) and S8-D6 to S8-D8 (review R02). This revision asks only for approval of A1 to A7, with the two R02 corrections in A2 and A5.
