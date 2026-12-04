# ALV-N027 slice 6 (configuration, procedures, merge review and wording): closure reconciliation (CLOSED / APPROVED)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-04
- **Status:** **CLOSED / APPROVED.** Slice 6 is closed by closure review R03 (APPROVED FOR SLICE 6 CLOSURE, 2026-12-04; review file SHA-256 `8719f1233c3d777858678567cb396fd61ce52402e73496c7313cb8169b05bf8c`). The content is revision 4, unchanged apart from this status and §10.
  - **ALV-N027 as a whole remains open:** slices 7 and 8, the final ALV-N027 review and the story closure are still outstanding. Nothing here marks ALV-N027 complete.
  - **Known limitation, not a green gate:** the final full client suite was 2763/2765. Both failures match the frozen U-054 signatures (lines 68 and 89). U-054 and U-091 remain open.
- **Frozen product source tree:** `5dd675f` (Part F), 21 commits ahead of `origin/main` (`0c849dc`) when it was frozen. Later commits change only documents, evidence and, in `718078b`, two test classes (U-092). Local `main` was at `a07dbd2` at closure review R01. Nothing is pushed.
- **Final verification manifest:** `docs/design/ALV-N027_S6_FINAL_VERIFICATION_MANIFEST.md`, revision 3, SHA-256 `e1c0ce876f4594a5cdf30a9227283c179335fa871173933a1f0f997997fcb5c8`. It was frozen in `feda166`, after wrap-up review R03.
- **Resume manifest (segment 2):** `docs/design/ALV-N027_S6_FINAL_VERIFICATION_RESUME_MANIFEST.md`, SHA-256 `d5a37b6313f7010b811b8827b7c7e936692d19bc301ee2b3d133c53ad9fa97d6`. It was frozen in `6eb6d96`, after resume review R01.
- **Authority:** the pre-implementation brief (`ALV-N027_PRE_IMPLEMENTATION_BRIEF.md`, slice 6 and §9) is **not modified**. Where slice 6 departs from it, these amend it (§4):
  - Addendum 05, with its four review rounds;
  - the Section 9 Amendment 01;
  - the owner decisions recorded in each part's evidence.

## 1. Proof-type legend

The brief's proof codes:

| Code | Meaning |
|---|---|
| **U** | a server test |
| **C** | a client component test |
| **B** | a real-browser check |
| **W** | a walkthrough recheck |
| **build** | a build result, here the absence of a compiler warning |
| **none** | answered by a recorded decision; no test proof is required |

"Required" is the brief's tag for the item. "Delivered" is what the closing part actually added or rechecked.

## 2. Items

| Id | Finding | Required | Part, commit | Outcome | Delivered | Evidence |
|---|---|---|---|---|---|---|
| N27-S6-01 | F-023, F-024 (PD-31): any staff member can be a provider; Specialty is free text | U + C | B: `3679a7a`, `39fcf85`, `1be6e3f`, `a70d04d`; evidence `d429cbc` | Done: catalogue v1 (coded specialty plus custom text); migration `CodeProviderSpecialties` with exact-code CHECK constraints; eligibility (Dentist or Hygienist); "Needs review"; `fieldErrors`; new catalogue endpoint | U, C, W (new provider-specialty walkthrough), migration and parity tests, the fixture runs of all 36 `CompletionTestBase` classes | `ALV-N027_S6_PARTB_EVIDENCE.md`; Addendum 05 |
| N27-S6-02 | F-025, O-E6a, O-E6b: an availability row error stays after a revert; Save is enabled for an invalid row | C | C, `6e94b72` | Done: errors derived from the rows and keyed by a stable row key; Save waits for valid rows | C, W | `ALV-N027_S6_PARTC_EVIDENCE.md` |
| N27-S6-03 | F-026 (N27-7): the scheduling preview shows no blocked time | U + C | C, `6e94b72` | Done: the preview shows 14 practice-zone days of blocked time, by label only, through the existing `GET /api/calendar/blocked-time`, with no server change | C, W, and U through the existing `CalendarBlockedTimeApiTests` (ViewSchedule permission, label and local times, private reason left out), accepted by R01 and rerun in the final campaign (manifest row 14); no new server test | Part C evidence |
| N27-S6-04 | F-027: "Add a procedure" sits at the end of the list | C | C, `6e94b72` | Already fixed in A4 (`1a93e6a`); pinned by a component test | C, W | Part C evidence |
| N27-S6-05 | F-028: the duplicate-code banner says "the Local code system" | U | C, `6e94b72` | Done: the code system's display name ("Practice code", "CDT code", "External code set"); code and status unchanged | U, W | Part C evidence |
| N27-S6-06 | O-E7a, O-E8a, O-E8c, O-E9a, O-E10a (section 9) | per-row ruling | E: `d9ca9a1` (amendment), `ce205d0` | Per Amendment 01: O-E8a hint only for Practice code; O-E8c the negative-fee sentence on the screen and the server; O-E9a menu label; O-E7a verified with pin tests, no product change (U-091 logged); O-E10a a verification note | C, U, W | `ALV-N027_S6_PARTE_EVIDENCE.md`; `ALV-N027_S6_SECTION9_AMENDMENT_01.md` |
| N27-S6-07 | O-E8b: the session notice reappears (= Q-5bu) | none | E, `ce205d0` | Recorded: the session lifetime is fixed by design (slice 5 Part E) | none | Part E evidence |
| N27-S6-08 | PD-34: "Deactivate" wording | C + U | F, `5dd675f` | Done: user-facing copy says Deactivate, Deactivating or Deactivated; "Inactive" and "Reactivate" are unchanged. Routes, audit names, audit-detail sentences, stored values and keys are unchanged and pinned | C (wording guard, history label, exact routes), U (`InactivateIdentifierPinTests`), W | `ALV-N027_S6_PARTF_EVIDENCE.md` |
| N27-S6-09 | U-025, U-026: merge review wording and checkbox | C | D, `2b8069c` | U-025: already fixed (A4 F5 part 12), recorded only. U-026: the sentence names "Keep the other record instead"; the checkbox sits outside the alert | C, W | `ALV-N027_S6_PARTD_EVIDENCE.md` |
| N27-S6-10 | U-027: the merge review is split into a table and a separate section (MRG-1 stands) | C + U | D, `2b8069c` | Done: one table with every choice; nothing pre-selected; `choice_required` unchanged; no API change (D3 (a)) | Combined proof accepted by R01: C, the exact `mergePatients` request built from the new table; U, the existing `PatientMergeServiceTests.A_field_conflict_needs_an_answer_and_each_answer_is_applied_and_recorded_with_the_value_it_replaced` (fixed choices; asserts the stored and returned results), 20/20 before and after Part D and rerun in the final campaign (manifest row 17); plus unit and W. No new server test | Part D evidence |
| N27-S6-11 | U-021: a practice-header load failure is silent | C | A, `192b273` | Done: a visible failure notice | C, B (walkthrough scenario) | `ALV-N027_S6_PARTA_EVIDENCE.md` |
| N27-S6-12 | U-010: a null episode key | build + U | A, `192b273` | Done: an explicit null check; the build has no warning; U tests | build, U, W | Part A evidence |

**Finding survey:** done (§9). Each item's outcome, with its part and commit, is in the slice 6 rows of `ALV-N027_FINDING_SURVEY.md` (rows F-023 to F-028, the O-E row, and PD-34).

## 3. Contract changes

**Addendum 05 (Part B):**
- New endpoint `GET /api/config/provider-specialties` (ManagePracticeConfiguration).
- `SaveProviderRequest` gains `SpecialtyCode` and `SpecialtyCustomText`; they are additive and optional, and the legacy `specialty` is still accepted.
- The provider response gains `specialtyCode`, `specialtyCustomText` and `needsReview`.
- `ConfigurationException` errors gain an optional `fieldErrors`, present only when set.
- New refusals: 400 `provider_role_ineligible` and 409 `provider_needs_review`.
- Migration `CodeProviderSpecialties`: `ProviderProfile.Specialty` becomes `SpecialtyCode` plus `SpecialtyCustomText`, with two CHECK constraints.

**Parts A, C, D, E, F:** no contract change.
- **Message text only:** the duplicate-code sentence (C), the negative-fee sentence (E), and the Part F server sentences.
- **Unchanged:** codes, statuses, routes and response shapes.

**Test infrastructure:**
- `Invoke-AccumulatedChain.ps1` gains an optional `-OnlyStage` (`55815c0`). Without it, the command is byte-identical to before.

## 4. Departures from the brief, and their authority

| Departure | Authority |
|---|---|
| Migration, new endpoint and response fields for provider specialty | Addendum 05 (`2f2e245`): R01 CHANGES REQUIRED (`b21fcd3`); R02 CHANGES REQUIRED (`81f88e2`); R03 CHANGES REQUIRED (`6ecfd0d`); R04 APPROVED FOR IMPLEMENTATION (`0c849dc`) |
| The CHECK constraint written for an exact, case-sensitive code (it first accepted `gen`) | An implementation correction approved by the owner, with no addendum revision (Part B evidence §3) |
| Section 9 rulings for O-E7a, O-E8c and O-E9a | `ALV-N027_S6_SECTION9_AMENDMENT_01.md` (`d9ca9a1`), approved by the owner with two edits |
| PD-34 scope: audit-detail sentences, event names and past entries unchanged; "Deactivated" as the display label for the stored `Inactivated` | Owner decisions 1–3 of 2026-12-03 (Part F evidence) |
| U-027 without an API change (D3 (a)); no default selection (D4) | Owner decisions of 2026-12-03 (Part D evidence) |

**Review records** (`.alveara/reviews/ALV-N027/`, committed unchanged):

| Review | Decision | SHA-256 prefix |
|---|---|---|
| Addendum 05 R01 | CHANGES REQUIRED | `3b49a3eb8d85` |
| Addendum 05 R02 | CHANGES REQUIRED | `32d71c5fb430` |
| Addendum 05 R03 | CHANGES REQUIRED | `2b34d83d1673` |
| Addendum 05 R04 | APPROVED FOR IMPLEMENTATION | `b1d435f45dfc` |

## 5. Final verification

Two segments under two immutable manifests. Durable copies, checked for secrets, are in `docs/design/evidence/ALV-N027_S6_FINAL_VERIFICATION/`, committed in `a7a548f`. The primary value is the SHA-256 of the committed blob, the value a fresh checkout's `git show HEAD:<path>` gives.

| File | Committed blob SHA-256 (primary) | Original / working copy SHA-256 |
|---|---|---|
| `segment1-summary.txt` | `ac53c346d330d270be3433bb25824f5fd2b1901e1f185cd7c702f9530d2ea066` | `c4d4fe7ad6be…` (CRLF, as written by the runner) |
| `segment1-B21-StaffInactivationServiceTests.txt` (UTF-16, as written by `dotnet test`) | `4dc805bfef4a008df134742705c0d2d06d0c742ecbe37f7ae5da2762ee812d5e` | identical |
| `segment2-summary.txt` | `c05e2e614a153df8080f9e5b403d41a6707734bfc23954f0581641e79c02660d` | `adb2c4f87b19…` (CRLF, as written by the runner) |
| `segment2-K2-vitest.txt` (with ANSI colour codes, as written) | `63103539638855d146d5c8d977ca23ccf5cd76eda0640d496750983084c19f86` | identical |

The two summaries were normalised from CRLF to LF on commit (`core.autocrlf`); their text is otherwise identical (§9).

### 5.1 Segment 1: frozen manifest `e1c0ce87…fcb5c8`, tree `feda166`, STOPPED at B21

- **Start:** 2026-12-04 07:22:35 −06:00.
- **Stop:** at 1,538 s, under stop rule 1 (an unknown failure).
- **Build:** ok, 17 s.

| # | Class | Result | Time |
|---|---|---|---|
| B1 | `UnscheduledTreatmentJobTests` | 28/28 | 139 s |
| B2 | `SpecialtyCatalogueV1Tests` | 174/174 | 2 s |
| B3 | `CodeProviderSpecialtiesMigrationTests` | 25/25 | 114 s |
| B4 | `TransactionRollbackTests` | 2/2 | 22 s |
| B5 | `RealMigrationInventoryTests` | 5/5 | 3 s |
| B6 | `ProviderSpecialtyApiTests` | 4/4 | 36 s |
| B7 | `ProviderEligibilityTests` | 8/8 | 52 s |
| B8 | `StaffProviderServiceTests` | 18/18 | 83 s |
| B9 | `ConfigurationApiTests` | 10/10 | 60 s |
| B10 | `SchedulingConfigurationTests` | 7/7 | 46 s |
| B11 | `AvailabilityConcurrencyTests` | 5/5 | 38 s |
| B12 | `StaffMemberAndOwnerTests` | 11/11 | 63 s |
| B13 | `CompletedProcedureServiceTests` | 19/19 | 106 s |
| B14 | `CalendarBlockedTimeApiTests` (the U proof for N27-S6-03) | 23/23 | 113 s |
| B15 | `ProcedureCatalogApiTests` | 24/24 | 118 s |
| B16 | `ProcedureCatalogRulesTests` | 35/35 | 150 s |
| B17 | `PatientMergeServiceTests` (the U proof for N27-S6-10) | 20/20 | 128 s |
| B18 | `BillingDocumentServiceTests` | 19/19 | 111 s |
| B19 | `PracticeOwnerInvariantTests` | 14/14 | 77 s |
| B20 | `InactivateIdentifierPinTests` | 4/4 | 3 s |
| **B21** | **`StaffInactivationServiceTests`** | **7/9: FAILED, campaign stopped** | 53 s |

**The B21 failures:**
- `When_the_login_is_the_last_administrator_nothing_changes_a_failure_is_recorded_and_the_alert_is_attempted` (line 164);
- `A_failing_alert_does_not_change_the_outcome_or_hide_the_failure_record` (line 194).

Both failed with: expected `staff_login_last_admin`, actual `staff_login_not_allowed`.
- **Diagnosis (U-092):** stale since ALV-N027 slice 1 (U-053, `091770c`). The self-disable refusal is checked first, which is intended. Not slice 6.
- **Owner-ruled, test-only repair** `718078b`: the four tests expect the current refusal; a second-account setup was rejected.
- **Pre-segment runs:** 9/9, 4/4 and `AccountSafetyTests` 27/27.
- **Resume manifest:** `d5a37b63…9fa97d6`, frozen in `6eb6d96`.

### 5.2 Segment 2: resume manifest `d5a37b63…9fa97d6`, tree `6eb6d96`

- **Start:** 2026-12-04 08:30:33 −06:00. **End:** 08:56:17. That is 25.7 minutes against the 35-minute cap. No stop rule was triggered apart from the K2 matching step below.
- **Pre-run checks:** `HEAD` was `6eb6d96`; `git diff --name-only 718078b HEAD` listed only the resume manifest and PROGRESS.md; the working tree showed only the two never-committed files.

**Backend** (build ok, 28 s):

| # | Class | Result | Time |
|---|---|---|---|
| B21 | `StaffInactivationServiceTests` | 9/9 | 55 s |
| B21a | `StaffInactivationAlertTests` | 4/4 | 34 s |
| B22 | `PracticeConfigurationServiceTests` | 21/21 | 93 s (estimated ~130 s) |
| B23 | `PatientEditTests` | 14/14 | 72 s (estimated ~90 s) |
| B24 | `ProcedureCatalogLifecycleTests` | 18/18 | 87 s (estimated ~110 s) |

**Backend total over both segments: 521/521 on the final classes.** That is B1–B20, 455 tests in segment 1, plus B21, B21a and B22–B24, 66 tests in segment 2. The failed segment-1 B21 attempt (7/9) stays on the record above and is not counted as a pass.

**Walkthroughs and chain:** W1–W8 used no injected clock; the unfiltered chain used its default injected clock (`-ClockMode injected`, as frozen). None used a trace or an API log. Presentation rule: (a) every test passed; (b) the evidence-file values were checked.

| # | Config | Result | Presentation | Time |
|---|---|---|---|---|
| W1 | `treatment-plans-complete` | 12/12 | (a) | 73 s |
| W2 | `provider-specialty` | 7/7 (presentation assertions hard) | (a) | 53 s |
| W3 | `auth` | 16/16 (Part C soft checks all met) | (a) | 64 s |
| W4 | `procedures` | 11/11 | (a); (b) `partE` and `partF` all met | 47 s |
| W5 | `patient-merge` | 11/11 | (a); (b) `partD` all met | 57 s |
| W6 | `documents` | 14/14 | (a) | 48 s |
| W7 | `documents-library` | 14/14 | (a) | 58 s |
| W8 | `workspace` | 16/16 | (a) | 78 s |
| CH | chain, unfiltered | run `49e594e1fb0c400badd931dc1bc868fc`: PASS 44, FAIL 0, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 0; exit 0 | — | 406 s |

**Walkthrough total:** 101/101. Unmet presentation checks: 0.

**Client:**

| # | Check | Result | Time |
|---|---|---|---|
| K1 | `tsc --noEmit -p tsconfig.app.json` | clean (no output) | 10 s |
| K2 | Full client unit suite | **2763/2765. Not a green suite.** 203 of 204 files passed. The two failures are the known U-054 signatures (below). | 226 s |
| K3 | Build | ok | 12 s |
| K4 | Mocked Playwright | 191 passed, 33 skipped (as expected) | 26 s |
| R | Leftover test databases | `AlveraTest_` 1 (the 2026-11-16 leftover), `AlveraWalk_` 0, `AlveraChain` 0: the baseline | — |

**K2's two failures**, matched to the frozen manifest §8 before K3 started. Each matches its own test, error text and line:
- **U-054, line-68 signature:** "a gated user lands on the enrolment page with the notice, from the dashboard or a deep link, and sees no app page". `TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Set up an authenticator app"` at `MfaEnrollmentRequired.test.tsx:68`.
- **U-054, line-89 signature:** "after confirming, the notice is gone and Continue opens the app". The same error text, at `MfaEnrollmentRequired.test.tsx:89`.
- **U-072:** passed in this run.

**Not part of this verification:**
- the once-only full frontend regression (BR-7, after slice 8);
- the broad backend regression (ALV-N028).

## 6. Retained evidence of process faults and corrections

These stay on the record as they happened. None is rewritten as a clean result.

| # | Part | What happened | Correction | Where |
|---|---|---|---|---|
| E-1 | F | **The wording guard's first version missed negative control NC1.** It found the old word by extracting quoted text, and quote pairing in JSX threw it off, so "Inactivate patient" put back into `PatientStatusSection.tsx` passed. | The guard was rewritten to scan standalone words. The first rewrite also flagged a `console.warn` line, an end-of-line comment, the function name `inactivate` and the call `inactivate()`, so it was narrowed. The final guard caught NC1b–e (four forms) and passes 11/11. It was finalised after A1 and before the commit; the committed file is the final one. | Part F evidence §4 |
| E-2 | F | The first adapted client run, using a phrase list, failed 20 of 224 tests on names such as "Inactivate Ann Lee?". | A second wording rule for name-based labels; 224/224. Business assertions unchanged. | Part F evidence §3 |
| E-3 | F | B1 took 221 s against a 60 s estimate. | Disclosed; under the 5-minute rule. | Part F evidence §3 |
| E-4 | B | **Process deviation:** the remaining baseline classes ran on a short "go" that the owner had not given as that approval. | The owner accepted the results (read-only, all passed, no residue). | Part B evidence §1 |
| E-5 | B | Estimate miss: `PatientMergeHostileInputTests` expands to 67 cases (484 s); the guard stopped before `ReadableRecordLoaderTests`. | That class ran under its own Go, 8/8. | Part B evidence §5 |
| E-6 | B | Client negative control C3 was not caught at first (the fake fetch rejected on abort). | An owner-approved, test-only repair; C3 and C4 were then caught. | Part B evidence §7 |
| E-7 | B | The `gen` code was accepted by the first CHECK constraint (collation). | The implementation correction in §4. | Part B evidence §3 |
| E-8 | D | NC2 was invalid: the JSX no longer parsed. | Not counted; redone as NC2b (caught). | Part D evidence §5 |
| E-9 | E | No server negative control for the fee sentence. | The exact-sentence server test pins the text instead. | Part E evidence §5 |
| E-10 | C | The B4 soft check `bannerHidesInternalName` passed only because its regex was broken. | Corrected before the after-run (A4: true). | Part C evidence §4 |

## 7. Review R01 rulings (2026-12-04)

| # | Point | Ruling |
|---|---|---|
| R-1 | N27-S6-10 "C + U" without a new server test | Accepted: the existing named merge service test plus the exact-request component test (§2) |
| R-2 | N27-S6-03 "U + C" without a new server test | Accepted: the existing `CalendarBlockedTimeApiTests`, added to the final campaign |
| R-3 | Manifest scope | One representative `CompletionTestBase` class; the full, unfiltered chain kept |
| R-4 | U-091 | Not a slice 6 item; carried forward (§8) |

**R01 corrections applied:**
- `origin/main` corrected to `0c849dc` and the ahead count to 21 (the first draft said `a55c3f8` and 30).
- Zero unmet slice 6 presentation checks are now required in the final walkthroughs (manifest §7).
- The working-tree rule is resolved by the freeze commit (manifest header and stop rule 7).
- `CalendarBlockedTimeApiTests` is added with an estimate and a stop rule; the total is recalculated to about 52 minutes with the chain, under the unchanged 60-minute cap.
- The U proofs are named in §2.

## 8. Findings carried out of slice 6

| Id | What | Status |
|---|---|---|
| U-087 | Configuration panel reload race (pre-existing) | FIXED (`f4abc05`) |
| U-088 | Stale chain stage 1 setup (pre-existing, ALV-N030) | FIXED, test-only (`8074e56`) |
| U-089 | Stale chain selectors 3.09, 3.10 and 3.12 (pre-existing, A4) | FIXED, test-only (`b94c872`, `ec0ded7`); chain 40/40 (`c55f3e27`) |
| U-090 | A stale auth-walkthrough Specialty step left by Part B | FIXED, test-only (`d25af34`) |
| U-091 | The sidebar "AD" mark next to "DentalKeep" | OPEN, unassigned |
| U-025, U-026, U-027 | Merge review | U-025 FIXED earlier (A4); U-026 and U-027 FIXED (`2b8069c`) |
| U-054 | Flaky MFA client test | Unchanged. A second signature (line 68) was accepted by the owner in Part B. |
| U-072 | Flaky notification test | Unchanged |

## 9. Cross-checks (done 2026-12-04, for closure review)

- **Migration inventory:**
  - The `CodeProviderSpecialties` migration class is in the clone group, and its pin moved from 42 to 43 (Part B, `39fcf85`).
  - `RealMigrationInventoryTests` passed 5/5 in the final campaign (segment 1, B5).
  - Slice 6 has no other migration.
- **Form inventory:** slice 6 adds no form and changes no form's presentation pattern. Notes were added to `ALV-N027_FORM_INVENTORY.md`:
  - row 17 (merge review: one table, Part D);
  - row 48 (provider form: catalogue select and custom text, Part B);
  - rows 49, 50 and 58 (user-facing wording "Deactivate", Part F);
  - row 57 (F-027 done in A4, pinned in Part C).
  - The availability Save rule (Part C) is a rule inside the existing weekly-hours editor, not a form, so it has no row.
- **Commits:** all 17 slice 6 commits that touch `src/` or `scripts/` (from `192b273` to `718078b`) have a PROGRESS.md entry tagged `CC-20261123-q4vn`.
  - 16 of them change PROGRESS.md in the same commit.
  - The exception is `ec0ded7` (U-089 part 2, test-only): its entry, which names the 3.10 change and run `c55f3e27`, was added in the next commit, `aa2916c`. Disclosed; not rewritten.
- **Review records:** the four Addendum 05 records were each committed once and never changed, and their current SHA-256 values match §4.
  - The wrap-up and resume reviews (R01–R03 and resume R01) are the reviewer's files. Their hashes were checked on receipt and are cited in the manifests and PROGRESS.md.
- **Survey:** `ALV-N027_FINDING_SURVEY.md` now carries each slice 6 outcome, with its part and commit, in rows F-023, F-024, F-025/O-E6a/O-E6b, F-026, F-027, F-028 and PD-34. The O-E row (Part E) gains its commit.
- **Evidence copies (§5):**
  - The repository normalises line endings on commit (`core.autocrlf` true). The committed blobs of `segment1-summary.txt` and `segment2-summary.txt` therefore have LF line endings, where the runner wrote CRLF. Their text is otherwise identical.
  - §5 gives the committed blob hashes as the primary values and labels the original (working-copy) hashes separately.
  - The B21 and K2 log blobs are byte-identical to the originals.

## 10. Closure record

**Decision:** closure review R03, APPROVED FOR SLICE 6 CLOSURE (2026-12-04), on local commit `5c49f7e`. `origin/main` was `0c849dc`. This does not close ALV-N027.

**Independent review records** (`.alveara/reviews/ALV-N027/`, committed byte-unchanged; full SHA-256):

| Review | Decision | SHA-256 |
|---|---|---|
| Wrap-up R01 | CHANGES REQUIRED | `db4fdb7db789a875562fcfc9b5e5e870e1bd8999529173a1d38fb2a4984442da` |
| Wrap-up R02 | CHANGES REQUIRED | `7547a4f872fd7447e09873e587eab7026356a9cca6977fc8c7ead41e70453b17` |
| Wrap-up R03 | APPROVED FOR FREEZE | `0a51497273775b7d8a719b0f5612269d4c87b5c02006ea40246c3145d33d9858` |
| Resume R01 | APPROVED FOR FREEZE | `aed5444e2a27b921de6923d8051106400265010a475a83b561388d11594d57e2` |
| Closure R01 | CHANGES REQUIRED | `e66d696dc145b293f15b8f695b0ab54139a6b4301b438d12940c8225bcd55931` |
| Closure R02 | APPROVED FOR DOCUMENTS-ONLY COMMIT | `a7879f9b7353e33b8be00172988af86b366b5b1b589243ea06cb5ecbf41a8033` |
| Closure R03 | APPROVED FOR SLICE 6 CLOSURE | `8719f1233c3d777858678567cb396fd61ce52402e73496c7313cb8169b05bf8c` |

**Unchanged by closure:** the frozen manifests, the campaign results and evidence, the product code and the tests.

**Not done:** `main` is not pushed, and no checkpoint was made. Each needs a separate decision.
