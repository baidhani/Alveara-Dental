# ALV-N027 slice 8 step 3c: evidence note

- **Session:** CC-20261123-q4vn. **Date:** 2026-12-05.
- **Plan:** `ALV-N027_S8_IMPLEMENTATION_PLAN.md` revision 3, step 3 sub-step 3c (group D: dates of birth, billing responsibility, report periods and days, baselines, case-document option), plus `ScheduleView`'s report-day labels carried from 3a.
- **Reviews (committed byte-unchanged in `.alveara/reviews/ALV-N027/`):** step 3b commit review R03 (`S8-STEP3B-COMMIT-R03.md`, `58648d29…`), 3c code review R01 (`S8-STEP3C-CODE-R01.md`, `ff5442c6…`), 3c results review R02 (`S8-STEP3C-RESULTS-R02.md`, `a2d14fd8…`).
- **Hashes:** committed-blob SHA-256 is primary.
- **Result:** focused checks all pass; the full client suite is **2799/2801, not green** - its only failures are U-054's two exact signatures (lines 68 and 89).

## Display site map (display only; ISO data, keys, URLs, drill filters and inputs unchanged)

| Site | What now follows the practice format |
|---|---|
| `PatientHeader.tsx:52` | "DOB {date} ({age} y)" |
| `PatientSearchPage.tsx:107` | the results' date of birth (gap 3 capture) |
| `PatientRegistrationPage.tsx:128` | "…, born {date}, is now in the system." |
| `PatientPicker.tsx:54`, `:90` | "born {date}" in the selected line and the options |
| `DuplicateComparisonPanel.tsx:66`, `:67` | the entered and candidate dates of birth |
| `PatientFieldsView.tsx:22` | "Date of birth" ("Not recorded" kept when empty) |
| `PatientMergePage.tsx:120`, `mergeReviewRows.ts:41` | the pair list and the review table (gap 4 capture) |
| `BillingResponsibilityPanel.tsx:67`, `:74` | "effective from {date}" and the history column (gap 5 capture) |
| `ReportFrame.tsx:29` | the report period "{from} to {to}" |
| `BaselineSection.tsx:54`, `:76` | the "saved for" message (now stored as the baseline, formatted at render) and the table periods |
| `ComparisonSection.tsx:38`, `:50` | the baseline options and the "Compared with" sentence |
| `CaseDocumentsSection.tsx:42`/`:88` | the link picker's option titles (now stored as raw parts, built at render; gap 6 capture) |
| `CompletedProceduresView.tsx:39` | day row headings, button labels, and the drill-down title ("Performed on {day}", filled at render) |
| **`ScheduleView.tsx:59` (carried from 3a)** | **the report-day row headings and every "show the records: {day}, …" button label; the drill-down titles keep a `{day}` placeholder and the raw day, filled at render; each drill still filters on the ISO day** |
| **`PatientHistoryPanel.tsx:22` (inventory gap 4)** | a date-of-birth change's old and new values |

`useDateFormat()` added to 11 more components; the hook check reports 137 rendering components, 63 formatting functions, 0 findings.

## Inventory gap 4 (group D; not in proposal Appendix A)

`PatientHistoryPanel.tsx` showed a date-of-birth change's old and new values as raw ISO. Found by a client-wide search for plain variables rendered as text, after the property-name search; recorded under 3c code review R01. New test: a history with two date-of-birth changes shows ["Date of birth", "03/14/1985", "04/13/1985"] and ["Date of birth", "—", "03/14/1985"].

## Mounted-screen proof (plan step 2 item 9 note)

New test in `PatientWorkspace.test.tsx`: an open patient search shows Ben Moss born "03/14/1985"; the fake server's identity answer switches to DMY (`fakePatientServer.sessionDateFormat`); a window `focus` event fires the app's own identity refresh; the same row then shows "14/03/1985" - no navigation, no remount. Passed in S3c-K8 and the full suite.

## Stored-text patterns (code review R01 of 3a, applied here)

`BaselineSection` (saved message), `CaseDocumentsSection` (option titles) and the report drill-down titles (`CompletedProceduresView`, `ScheduleView`) used to keep formatted text in state; they now keep raw values and format at render, so a format change re-renders them.

## Assertion changes (same element and date, ISO -> MDY; each tied to its site above)

`PatientWorkspace.test.tsx:48` (header), `:338` (search, G3; title and comment updated), plus the two new tests; `PatientMergeScreens.test.tsx:189`, `:196` (G4); `BillingLedgerPanel.test.tsx:143`, `:146` (G5); `ExternalCaseScreens.test.tsx:249` (G6); `PatientRegistrationPage.test.tsx:59`; `PatientHousehold.test.tsx:79`; `FinancialClinicalViews.test.tsx:233` (`:240` keeps the ISO request parameter); `MeasurementView.test.tsx:85`, `:113`, `:184`, `:205`; `ReportsHubPage.test.tsx:123`, `:198`, `:210`, `:220`. Unchanged as data: typed date inputs, request parameters, file names, fixtures.

## Runs

| Run | Output | Result | Time | SHA-256 (committed blob) |
|---|---|---|---|---|
| S3c-0-typecheck | `S3c-0-typecheck.txt` | exit 0 | 11 s | `d07781cb4b1c35fddb19e7c14ba23bf03237c2889fb8d682e87544028eb3cb4f` |
| S3c-1-guard | `S3c-1-guard.txt` | 10/10 | 13 s | `5c8ab9a1a09965d6245734b5e3cbc74c50cde7b7402073eb702567e74543f514` |
| (list) | `S3c-1-hook-renderers.txt` | 137 components, 63 formatting functions, 0 findings | - | `95a43bf37ef16ac437d58e7ecf49f18f7f1af5eee0a45d468f9c0dd90739d79c` |
| S3c-K8 | `S3c-K8.txt` | 106/106 | 14 s | `9b35dd1ecdce7a31aa10a71f316a8bc688714bdd2a3e6b23e843498c5f657f7e` |
| S3c-K9 | `S3c-K9.txt` | 85/85 | 8 s | `aadd4f23c7946a4c1ea1918daef2e2982b7a85335c72c9f2c02f3bcabf00fe77` |
| S3c-BillingLedgerPanel | `S3c-BillingLedgerPanel.txt` | 35/35 | 13 s | `56b044381d6842d87b2fb2ebf085ca5ce6c95eed5b928ff94fbf4ff90636326e` |
| S3c-K5 | `S3c-K5.txt` | 35/35 | 12 s | `e8df56bfa60ae02839e4d727e3de109a6b7d0b93fb7f518dedeecabf58d08f20` |
| S3c-K-full | `S3c-K-full.txt` | **2799/2801, not green**: U-054 lines 68 and 89 only | 222 s | `26b204374873c3aff1372d87d6858e2c979fc00bbf6f1f680c68aacc1bb66e70` |

K8 = `PatientWorkspace`, `PatientRegistrationPage`, `PatientRegistrationDuplicates`, `PatientHousehold`, `PatientMergeScreens`, `mergeReviewRows`; K9 = `ReportsHubPage`, `FinancialClinicalViews`, `MeasurementView`, `BillingGuarantor`; K5 = `ExternalCaseScreens`. The full suite is the first since step 2, so it also covers 3a and 3b (focused-only until now). U-072 did not fail.

## Open findings (no server or API change in slice 8)

- **U-094** (open): the billing timeline's server-built "Completed procedure performed {ISO}".
- **U-095** (new, open): the clearance card's server-supplied `documentName` ("… (2026-09-03)") and the server-built diagnosis link summary ("Periodontal chart of 2026-09-01").
