# ALV-N027 slice 8: measured baseline plan (DRAFT for review)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-04
- **Status:** DRAFT revision 2, for review. Revision 1 (SHA-256 `4fd94ddf…90ac6f`) was reviewed in baseline plan review R01 (SHA-256 `514cbe2d6d900d0f38e194782975a06fdc5826270249f8de2d5424b3c0e88e37`): the backend list and run controls were accepted; the client list had to map the external-case formatter and the group C and D displays, document the gaps, and recalculate the time. No run has started. Once approved, the runs need their own Go; nothing here starts implementation.
- **Tree to baseline:** `0610221` (the slice 8 contract commit). Its product and test source equals `798c020` (= `origin/main`). The working tree may hold only the two never-committed files and this plan.
- **Contract:** `ALV-N027_S8_VERIFY_FIRST_PROPOSAL.md` revision 3 and `ALV-N027_S8_BRIEF_AMENDMENT_01.md` revision 2 (review R03).
- **Purpose:** record, before any slice 8 change, the current result and duration of every existing test class that slice 8 will change or must leave unchanged. That gives each later focused run a known starting point, and gives the unmeasured classes a measured time.

## 1. Commands

All paths are relative to the repository root. Every run saves its **complete** output (slice 7 lesson).

- **Backend build (once):** `dotnet build src/Alveara.Api.Tests --nologo -v q`, with the output saved to `B0-build.txt`.
- **Backend class (each alone, in order):**
  - command: `dotnet test src/Alveara.Api.Tests --no-build --filter "FullyQualifiedName~Alveara.Api.Tests.<Class>."`;
  - output: one file per class, `B<n>-<Class>.txt`, holding the command, the tree, the start and end times, the complete stdout and stderr, the exit code, the summary line and the wall-clock seconds. This is the same wrapper as the slice 7 supplemental segment.
- **Client file group (in `src/alveara-client`, started from the upper-case `C:` path):**
  - command: `npx vitest run <files>`;
  - output: the same header and complete output, saved to `K<n>-<name>.txt`.
- **Residue:** `sqlcmd -S .\SQLEXPRESS -E` count of `AlveraTest_`, `AlveraWalk_` and `AlveraChain` databases. Expected 1 0 0, before and after.
- **Evidence folder:** `docs/design/evidence/ALV-N027_S8_BASELINE/` (`backend/` and `client/`). It is committed only in a later documents-only commit, after a check for secrets and patient data, with committed-blob hashes as primary.

## 2. Backend classes (in this order)

"Facts" counts `[Fact]` and `[Theory]` attributes. A theory may run more cases, so the reported total can be higher.

| # | Class | Why it is baselined | Facts | Estimate (source) | Cap |
|---|---|---|---|---|---|
| B1 | `RealMigrationInventoryTests` | the pin moves 44 → 45 | 5 | 5–15 s (slice 7: 3 s, 11 s) | 1 min |
| B2 | `PracticeConfigurationServiceTests` | the practice view gains `dateFormat` | 14 | 93 s (recorded 21/21) | 5 min |
| B3 | `VisitWorkflowSettingsTests` | the pattern the new write follows; must stay unchanged | 6 | ~45 s (**unmeasured**) | 5 min |
| B4 | `ConfigurationApiTests` | the configuration routes; the new route joins them | 10 | ~60 s (**unmeasured**) | 5 min |
| B5 | `PracticeTimeZoneSessionTests` | the identity call beside the new field | 4 | ~20 s (recorded 28 s together with B6) | 2 min |
| B6 | `AuthControllerPermissionMatrixTests` | the identity call's permission behaviour | 8 | ~60 s (recorded 1 m 1 s) | 5 min |
| B7 | `UserPreferencesApiTests` | the identity call's last additive field (slice 3) | 3 | ~30 s (**unmeasured**) | 2 min |
| B8 | `PrescriptionPdfTextTests` | p2 text; p3 is added | 3 | ~10 s (**unmeasured**, no database) | 1 min |
| B9 | `PrescriptionWorkflowApiTests` | p2 issue and reprint, including the rendered date of birth | 23 | ~120 s (**unmeasured**) | 5 min |
| B10 | `FinancialDocumentTemplateVersionTests` | versions 1–4; version 5 is added | 17 | ~10 s (**unmeasured**, no database) | 1 min |
| B11 | `BillingDocumentTemplateVersionServiceTests` | version selection at issue and reprint | 8 | 32 s (recorded 8/8) | 2 min |
| B12 | `BillingDocumentBuilderTests` | canonical content and hash | 9 | ~10 s (**unmeasured**, no database) | 1 min |
| B13 | `BillingDocumentServiceTests` | issue and reprint through the service | 16 | 112 s (recorded 18/18) | 5 min |
| B14 | `BillingStatementsApiTests` | statements over HTTP | 14 | ~90 s (**unmeasured** alone) | 5 min |
| B15 | `TreatmentPlanCopyApiTests` | copy v2; v3 is added | 7 | 43 s (recorded 13/13) | 2 min |
| B16 | `ClinicalRecordCopyApiTests` | copy v1; v2 is added | 5 | 45 s (recorded 16/16) | 2 min |
| B17 | `ReadableRecordLoaderTests` | the shared loader gains a date-style parameter; ISO must stay | 8 | 74 s (recorded 8/8) | 5 min |
| B18 | `PracticeTimeTextTests` | `Day` and `Moment` (ISO stays for the export) | 4 | ~5 s (**unmeasured**, no database) | 1 min |
| B19 | `PatientReadableRecordServiceTests` | the export's readable record must stay ISO | 5 | 52 s (recorded 5/5) | 5 min |
| B20 | `PatientDataPackageServiceTests` | the export package must stay ISO | 12 | 101 s (recorded 12/12) | 5 min |
| B21 | `PdfEngineTests` | the template manifest and pins | 13 | ~12 s (an earlier record reads "16/18 (12 s)"; its context is not verified, so this run sets the reference) | 1 min |

**Subtotal:** about 1,000 s (17 minutes), plus the build (about 15–30 s).

The recorded N/M values come from earlier runs; some classes have changed since. The baseline records today's N/M and does not have to equal them.

## 3. Client file groups (a separate segment, after the backend)

### 3.1 Mapping from the contract's display sites to existing tests

The proposal's Appendix A lists the sites. Each site's tests were found in two ways: tests that import the source file, and tests that render the screen (found by component name or by the text the screen shows). For each mapped file, the count of assertions that contain a date text (an ISO date such as `1985-03-14`, or a month-word date) was taken by search. This shows whether a file checks **some** date text. It does not prove which site that assertion covers; that is checked site by site when slice 8 converts each one.

| Site (Appendix A) | Existing test files | Date-text assertions | Status |
|---|---|---|---|
| A1 drill label (`drillLabels.ts`) | `pages/backup/RestoreTargetDialog.test.tsx` (K3) | in K3 | covered |
| A2 external case `formatDay` (`externalCaseFormat.ts`) | `pages/externalcases/ExternalCaseScreens.test.tsx` | 3 | covered (**added: K5**) |
| A3 `procedureText.dateText` | `pages/procedures/procedureText.test.ts` (K3) | in K3 | covered |
| A4, A5 treatment-plan dates | `treatmentPlanLayout.test.ts`, `treatmentPlanRules.test.ts` (K3) | in K3 | covered |
| C1 `schedulingApi.dateOf` display: appointment history | `pages/calendar/AppointmentHistory.test.tsx` | 2 | covered (K6) |
| C1 appointment panel "When" (`AppointmentPanel.tsx:307,363`) | rendered by `Calendar.test.tsx`; no assertion on the "When" text found | — | **gap** |
| C1 booking announcement (`CalendarPage.tsx:222`) | `Calendar.test.tsx` | 16 in the file | covered by the file (K6) |
| C1 carried-over card (`VisitCardView.tsx:78`) | `FlowBoard.test.tsx` | 3 | covered (K7) |
| C1 booking confirmation (`SchedulePage.tsx:138`) | `Schedule.test.tsx` | 3 | covered (K6) |
| C2 `dayLabel` and "Week of" (calendar and flow headings) | `pages/calendar/calendarLayout.test.ts`, `Calendar.test.tsx`, `FlowBoard.test.tsx` | 22, 16, 3 | covered (K6, K7) |
| C3–C6 availability, blocked time, overlap notice, scheduling preview | `pages/ConfigurationHubPage.test.tsx` (K4) | 12 | covered by the file |
| C5 patient appointments tab (`PatientAppointmentsTab.tsx:60`) | rendered by `PatientWorkspace.grouping.test.tsx`, `App.patientWorkspaceRoutes.test.tsx` | 0 | **gap** |
| D date of birth: patient header (`PatientHeader.tsx:52`) | `PatientWorkspace.test.tsx` | 1 | covered (K8) |
| D date of birth: registration, duplicates, picker, fields view | `pages/PatientRegistrationPage.test.tsx`, `pages/PatientRegistrationDuplicates.test.tsx`, `PatientHousehold.test.tsx` | 2, 1, 1 | covered by the files (K8) |
| D date of birth: patient search results (`PatientSearchPage.tsx:107`) | rendered by route tests; no date-text assertion found | — | **gap** |
| D date of birth: merge screens (`PatientMergePage.tsx:118`, `mergeReviewRows.ts:41`) | `pages/patientmerge/PatientMergeScreens.test.tsx`, `mergeReviewRows.test.ts` | 0, 0 | **gap** (the files run in K8 as regression) |
| D billing responsibility `effectiveFrom` (`BillingResponsibilityPanel.tsx:67,74`) | `pages/billing/BillingGuarantor.test.tsx` | 0 | **gap** (runs in K9 as regression) |
| D report period (`ReportFrame.tsx:27`) | `pages/reports/ReportsHubPage.test.tsx`, `FinancialClinicalViews.test.tsx` | 7, 2 | covered (K9) |
| D baselines and comparison (`BaselineSection.tsx`, `ComparisonSection.tsx`) | `pages/reports/MeasurementView.test.tsx` | 6 | covered (K9) |
| D completed procedures day (`CompletedProceduresView.tsx:39`) | `pages/reports/FinancialClinicalViews.test.tsx` | 2 in the file | covered by the file (K9) |
| D case document option (`CaseDocumentsSection.tsx:40`) | `ExternalCaseScreens.test.tsx` (K5); no assertion on the option title found | — | **gap** |

**Gaps (6 sites, no existing assertion on their date text):** the appointment panel "When", the patient appointments tab, the patient search date of birth, the merge screens' date of birth, the billing responsibility `effectiveFrom`, and the case-document option title. As review R01 directs, **their pre-change capture is part of the later slice 8 test work**: before a gap site is converted, a test asserting today's ISO text is added and run on the unchanged code, then updated with the conversion. The baseline does not add tests.

### 3.2 Client groups

K1–K4 are unchanged from revision 1. K5–K9 are added by the mapping above.

| # | Files | Covers | Estimate | Cap |
|---|---|---|---|---|
| K1 | `src/time/practiceTime.test.ts`, `src/components/dateOnly.test.tsx` | group B entry points | ~10 s | 2 min |
| K2 | `src/contexts/AuthContext.test.tsx`, `src/contexts/AuthContext.practiceZone.test.tsx` | the session path | ~15 s | 2 min |
| K3 | `src/pages/procedures/procedureText.test.ts`, `src/pages/treatmentplan/treatmentPlanLayout.test.ts`, `src/pages/treatmentplan/treatmentPlanRules.test.ts`, `src/pages/backup/RestoreTargetDialog.test.tsx` | A1, A3–A5 | ~15 s | 2 min |
| K4 | `src/pages/ConfigurationHubPage.test.tsx` | the settings screen; C3–C6 | ~20 s | 2 min |
| K5 | `src/pages/externalcases/ExternalCaseScreens.test.tsx` | A2; the case-document option (gap) | ~15 s | 2 min |
| K6 | `src/pages/calendar/calendarLayout.test.ts`, `src/pages/calendar/AppointmentHistory.test.tsx`, `src/Calendar.test.tsx`, `src/Schedule.test.tsx` | C1, C2 (calendar and schedule) | ~60 s | 3 min |
| K7 | `src/FlowBoard.test.tsx` | C1 carried-over, C2 flow heading | ~25 s | 2 min |
| K8 | `src/PatientWorkspace.test.tsx`, `src/pages/PatientRegistrationPage.test.tsx`, `src/pages/PatientRegistrationDuplicates.test.tsx`, `src/PatientHousehold.test.tsx`, `src/pages/patientmerge/PatientMergeScreens.test.tsx`, `src/pages/patientmerge/mergeReviewRows.test.ts` | D dates of birth | ~60 s | 3 min |
| K9 | `src/pages/reports/ReportsHubPage.test.tsx`, `src/pages/reports/FinancialClinicalViews.test.tsx`, `src/pages/reports/MeasurementView.test.tsx`, `src/pages/billing/BillingGuarantor.test.tsx` | D reports; billing responsibility (gap) | ~45 s | 3 min |

**Estimates:** none of these file groups has been timed alone. The figures are scaled from the full client suite (about 226 s for 204 files) and the slice 7 report files (5 files in 8 s), with the large screen tests given more. **All K groups count as unmeasured**, so the rule of twice the estimate applies to each.

**Client subtotal:** about 265 s (4.5 minutes).

## 4. Segments and total

The client set now adds about 4.5 minutes, so the baseline runs as **two segments with a safe stop between them**:

| Segment | Runs | Estimate | Cap |
|---|---|---|---|
| S1 backend | residue check, B0 build, B1–B21, residue check | about 17.5 minutes | 25 minutes |
| S2 client | K1–K9, then the working-tree check | about 4.5 minutes | 10 minutes |

- Between them, I report the S1 results and wait. S2 starts only on your word, which may be given with the Go for S1.
- **Total:** about 22 minutes.
- Not included: the chain, the walkthroughs and the full client suite (those are for the final slice 8 campaign and BR-7).

## 5. Stop rules

1. **Any failure** (a non-zero exit code, a failed test or a build error): stop at once and report N/M with the saved output. No fix, rerun or loosening without your decision. A baseline failure is a finding about the unchanged tree; it is recorded as an unassigned finding only on your instruction.
2. **A skipped test:** record the count and reason from the output. An unexplained skip stops the segment.
3. **A run over its cap**, or an **unmeasured** class or K group over twice its estimate: let it finish, then stop at that boundary and report before the next run.
4. **Time:** if a segment passes its cap (S1 25 minutes, S2 10 minutes), stop at the next boundary between runs and report.
5. **Residue:** anything other than 1 0 0 before or after is reported and not deleted without your decision.
6. **Tree:** between runs, `git status` may show only the two never-committed files, this plan and the new evidence folder. Anything else: stop.
7. **`AlveraDev`:** no command targets it.
8. **No diagnostic capture** (traces, API logs or reruns) without your approval.
9. **Output:** a run whose output file is missing or incomplete counts as not run.

## 6. After the baseline

- The results (N/M and seconds per run, with the file hashes) go into a short baseline record for review. Nothing is committed without a separate decision.
- The measured times replace the estimates in later slice 8 run plans.
