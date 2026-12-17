# ALV-N028 preflight proposal (revision 2, for independent review)

- **Story:** ALV-N028, plan item 65: complete automated accumulated-state chain and stabilization exit evidence. Status `PLANNED`.
- **What this document is:** the preflight that plan item 65 requires before Stage 1. It lists every obligation and finding owed to ALV-N028, classifies each one, and proposes a resolution, an order, acceptance requirements and durations.
- **What this document is not:** a Stage 1 contract, a Stage 2 manifest, or a fix. No code, test or record was changed to prepare it, and no test was run. Only project records and source were read.
- **Revision 2** answers review `.alveara/reviews/ALV-N028/PREFLIGHT-R01.md` (CHANGES_REQUIRED, three findings); see section 12. **Owner decisions recorded 2026-12-11** (`docs/design/ALV-N028_OWNER_DECISION_RECORD.md`): OD-1 to OD-8 accepted, with Firefox added to OD-1. This revision is updated for them before review: OD-1 now reads Chrome, Edge and Firefox, and group G10 and Stage 2 component S2-F are added. Story ids ALV-N046 to ALV-N050 are approved through OD-6 and OD-7.
- **Session:** CC-20261123-q4vn. Revision 1 prepared on 2026-12-11 at `main` `77f2e5c` (proposal commit `64fa408`). `origin/main` is `71107bd`; local `main` is 42 commits ahead. The push is on hold.

## 0. Summary

| Count | What |
|---|---|
| 121 | Regression-ledger table rows (Appendix A, every row mapped; 0 unmapped) plus 11 obligations recorded only in ledger section text (Appendix B) |
| 9 | Plan-item-65 preflight items (section 3), all addressed |
| 22 | OPEN release-blocking tracked exceptions (section 6) |
| 12 | Findings assigned to ALV-N028 or its preflight: U-018, U-019, U-041, U-110, U-111, U-112, U-113, U-054, U-065, U-072 (investigations), U-003 (reproduction), U-103 (five tables) |
| 26 | Findings in the owner triage before the freeze: the retained 16 (U-056 and U-057 already have later-story ids), reconciliation section 5 (U-001 to U-007, U-055, U-058, U-069, U-094, U-095; the three that are also in the 16 counted once), and U-108, found after the reconciliation |
| 5 | Backend tests known to fail on the current tree: U-111 (2) and U-112 (3) |
| 2 | Client tests known to fail: U-110 and U-113, one guard test each |
| 6 | Flaky client tests by root cause (8 finding ids): U-018 = U-059, U-054, U-065 = U-072, U-070, U-077, and the ClinicalNotes stale-tab test (U-003) |
| 7 | Intermittent or watch items in real-backend runs: U-060, U-061, U-064, U-073, U-074, U-096, U-104 |

**New in revision 2 - the largest item in ALV-N028.** The accumulated chain has only stages 0, 1, 3 and 4 (`src/alveara-client/chain/`, 886 lines). Plan item 65 requires stages 0 to 14. Stages 2 and 5 to 14 do not exist anywhere in the repository or its history, although `MANUAL_E2E_STABILIZATION_PLAN_R05.md` says each package would build its stage. Only 3 of the 22 blocking exceptions (F-021, F-037, F-155, all in stage 1) are tagged to any chain step. So the 22 cannot close, and the strict chain cannot pass, until the missing stages are built and tagged. Section 6 and group G9 set out that work and its estimate. It is ALV-N028 implementation work, not preflight bookkeeping, and the revision-1 estimate did not include it.

**Three findings need an owner decision before any fix starts** (section 5, decisions OD-2 to OD-4):
- U-019, a privacy finding;
- U-108, an idempotency defect;
- U-003, a possible clinical-note text mix-up.

**Proposed preflight:** nine execution groups (G0 to G8, plus G9 for the missing chain stages), each with its own commit and evidence. G0 to G8 go to review together in **one preflight handoff**, after the owner has answered the decision packet. G9 needs its own brief and review because it is new test code across eleven stages (section 9). Machine time for G0 to G8 is about **50 to 80 minutes**, with every single run at 10 minutes or less. G9 adds diagnostic chain runs that each need approval (section 6).

## 1. Sources checked

- `.alveara/PROGRAM_REGRESSION_LEDGER.md`: 121 table rows and every story section.
- `docs/stabilization/UNASSIGNED_FINDINGS.md`: U-001 to U-114, every status cell.
- `docs/stabilization/BACKLOG_RECONCILIATION_2026-12-10.md`: revision 4, sections 1 to 11 and Appendix B.
- `docs/stabilization/TRACKED_EXCEPTIONS.json`: 22 entries, all `OPEN` and `blocking: true`.
- `GPT Docs/Alveara_Dental_Execution_Plan_v4.md`: item 65 (ALV-N028), the 2026-11-11 exception and the 2026-12-10 amendment, and the table of later stories ALV-N037 to ALV-N045.
- `.alveara/EXECUTION_STATUS.json`: the ALV-N028 record and its 18 dependencies, all COMPLETE.
- Owner decision records: `docs/design/ALV-N021` to `ALV-N027_OWNER_DECISION_RECORD.md`, and the combined brief `docs/design/PRE_ALV-N028_COMBINED_BRIEF.md` section 9.
- Reviews named by the ledger rows, especially ALV-N027 R02, ALV-N029 R02, ALV-N030 R02, ALV-N033 R01, ALV-N036 R01 and ALV-N032 R02.
- Source checked directly:
  - `src/alveara-client/playwright.config.ts` line 12: `server-states-real-backend.spec.ts` is still missing from `REAL_BACKEND_SPECS`.
  - `scripts/chain/Build-ChainEvidence.mjs` line 76 supports `--require-no-blocking`, but `scripts/Invoke-AccumulatedChain.ps1` never passes it.

## 2. Classification used

| Code | Meaning |
|---|---|
| **P** | Product defect: shipped behaviour is wrong, or may be. Needs a product fix with a test, or an owner-recorded limitation. |
| **T** | Test defect: the product is right and the test, guard, harness or configuration is wrong or unreliable. Fix the test; never loosen an assertion without a diagnosis. |
| **D** | Documentation or records discrepancy: a record disagrees with the evidence or with another record. Correct it in the records; no code changes. |
| **W** | Watch item: the cause is unknown. Record whether it recurs; do not fix without evidence. |
| **O** | Owner decision needed before any work. |

## 3. Plan item 65 preflight items, one by one

| # | Plan item 65 text (short) | Class | Proposed resolution | Group | Acceptance |
|---|---|---|---|---|---|
| 1 | Records reconciliation: 19 stale rows, U-018/U-019 rows, unclosed assignments | D | Section 7 lists each row with the evidence to cite. | G0 | Every listed row cites its closing evidence (story, commit, review) or is reopened with a reason; nothing is closed on "story COMPLETE" alone |
| 2 | U-019 readable-export policy and focused tests | P + O | The owner records the policy (OD-2). Then filter the "Documents" section of the readable record by the PD-24 read rule, or by whatever rule the owner chooses. | G5 | Authorization tests: exporter without `ViewClinicalDocumentation` sees no clinical document name, exporter with it sees them. Output test on the rendered record. Negative control: the filter removed, the test fails |
| 3 | Map the 22 OPEN blocking exceptions to story evidence and tagged chain proof | D, then new chain steps | Section 6: map, build or tag the missing steps (G9), get qualifying proof in an approved diagnostic chain run, then close with `closedEvidence` **before** the freeze | G7, G9 | Every entry has its approved story evidence and exact chain step ids. An entry closes only after its tagged steps passed in a diagnostic chain run with no `TRACKED_EXCEPTION`. The frozen register holds 0 OPEN blocking entries; the frozen strict chain proves the tagged steps again on its own |
| 4 | Chain with `--require-no-blocking` plus a register-agreement check, proven by a negative control | T (harness) | `Invoke-AccumulatedChain.ps1` forwards `--require-no-blocking` behind a `-RequireNoBlocking` switch, which the frozen run uses. Add a register-agreement check: every register id is in the disposition register, and every F-id a chain step names is either in the register or explicitly listed as having no exception. | G7 | `node --test` cases: (a) every step PASS plus an unrelated OPEN blocking entry: strict exit 1, non-strict exit 0; (b) a register entry whose id is unknown to the disposition register: refused; (c) a chain step naming an id that is in neither the register nor the no-exception list: refused; (d) clean register with every step PASS: exit 0. A runner check proves the switch reaches `Build-ChainEvidence.mjs` (dry-run or test of the built command line) |
| 5 | C01-4: exclude `server-states-real-backend.spec.ts` from the mocked suite and prove the listing | T (config) | Add it to `REAL_BACKEND_SPECS`. This also closes U-109. | G6 | `playwright test --list` shows neither real-backend spec. The dedicated real-backend run still lists it |
| 6 | Dispositions for U-018 and U-041; investigate U-054, U-065, U-072 | T | Section 8, groups G3 and G6. | G3, G6 | Each has a recorded root cause and either a test fix with repeated-run proof or a written disposition. "Raised the timeout" is not acceptable without a diagnosis |
| 7 | Reproduce U-003 with synthetic data; fix before the freeze if typed text can mix with a saved note | P? + T | Reproduce at component level with a delayed load. If it reproduces, make the editor read-only until its text has loaded (OD-4), and fix the test so it waits for the note text. | G5 (product), G3 (test) | A test that types before the load completes fails before the fix and passes after; the stale-tab test passes 20 of 20 alone and in the full run |
| 8 | Owner triage of the ALV-N027 R02 retained 16 and U-100 to U-102 | O | U-100 to U-102 are already placed in ALV-N039 (plan, 2026-12-10). The retained 16 go into the decision packet (section 5, OD-5) with a recommendation for each. | G1 | A recorded owner ruling per finding: fix before the freeze, later story id, record only, or dropped |
| 9 | The five U-103 tables at 390 px stay under the existing obligation | T/visual | No new row. Checked in the Stage 2 visual run (S2-V) at 390 px, light and dark. | S2-V | Overflow 0 px for `ArchivePanel`, both `BackupLists`, `AvailabilityTab` and `BlockOverlapNotice` |

## 4. Every finding assigned to ALV-N028 or its preflight

| Finding | What | Class | Root cause known? | Proposed resolution | Group |
|---|---|---|---|---|---|
| U-018 | `BillingStatementsPanel.test.tsx` intermittent "View receipt 1" | T | Yes, shared with U-059: a synchronous `getByRole` before the statements list has loaded | Await the list (`findByRole`). The record keeps U-018 and U-059 as one root cause, counted once | G3 |
| U-019 | Readable export lists clinical document names to exporters without the clinical read permission | P (privacy) | Yes, from reading the source: the loader does not filter | OD-2, then the fix with tests (item 2 above) | G5 |
| U-041 | Billing walkthrough expects no form before billing and finds one | T (probably) | Partly: a form was added by ALV-N024 or ALV-N026; not diagnosed | Diagnose which form and confirm it is intended. If it is intended, correct the spec expectation. If not, it becomes P and goes to the owner | G6 |
| U-054 | `MfaEnrollmentRequired.test.tsx` flaky | T | No | Find the slow read; await the request or state, not a longer timeout | G3 |
| U-065 = U-072 | `BackupRecoveryPage.test.tsx` "notification delivery" | T | Yes (U-072): two elements carry the same text (status line and toast) | Scope the query to the status line. U-065 closes as the same root cause | G3 |
| U-103 (five tables) | 390 px overflow | P (layout), verified in the visual run | Staff fixed; five open | No new row; S2-V checks them. If one fails, it is a product fix before the freeze | S2-V |
| U-110 | `formPresentationGuard`: `ThemeScheduleFields.tsx`, `MfaRecoveryVerifyPage.tsx` | T or P per form | Yes: new forms neither in a surface nor classified | Classify each form under the existing rule (as ALV-N032 did for row 47c) or put it in a surface. Each classification goes to the owner in the packet | G4 |
| U-111 | Two treatment-plan tests use a plain revise on a closed plan with completed care | T | Yes: the tests predate the PD-14 locked-plan rule | Use "Revise anyway" as the rule requires. Product unchanged | G2 |
| U-112 | Three migration tests assume their migration is the newest | T | Yes | Roll back to the migration directly before the one under test, with the later migrations accounted for, and restore. Product unchanged | G2 |
| U-113 (date-format part) | `PracticeCalendarPanel.tsx`, `ReplaceStep.tsx`, `ReplacementLink.tsx` show dates without `useDateFormat()` | **P** | Yes | Use the practice date format. These are display defects: a user's chosen date format is ignored | G4 |
| U-113 (form part) | Forms from ALV-N031 and ALV-N036 neither in a surface nor classified | T or P per form | Yes | As U-110 | G4 |
| U-003 | Note editor accepts typing before its text loads | P? + T | Test side yes; product not yet reproduced | Item 7 above | G3, G5 |
| U-054/U-065/U-072 investigation | Required by ALV-N027 R02 | T | See the rows above | See the rows above | G3 |

**Already fixed in ALV-N028 Step 0 (2026-12-10, local):** U-105 (`0094490`), U-106 (`17f8697`), U-107 (`f8cf523`) and C01-7 (`68e0b42`). Stage 2 shows they hold; no preflight work.

## 5. Owner decision packet (G1): decisions needed before the fixes that depend on them

Each line has a recommendation. The owner may answer differently; nothing in G5 starts without the answer.

| Id | Item | Class | Recommendation |
|---|---|---|---|
| OD-1 | Supported browsers (F-068 / ledger row L028) | O | **Decided 2026-12-11: Chrome, Edge and Firefox** (owner added Firefox); Safari and other browsers recorded as unverified. Firefox coverage is group G10 and Stage 2 component S2-F |
| OD-2 | U-019 readable-export policy | P | Apply the PD-24 clinical read rule to document names in the readable record. Same rule as the library, so no new policy |
| OD-3 | **U-108** (found 2026-12-10, after the reconciliation): `POST /api/config/staff-members` replays by Idempotency-Key without comparing the body, so a second submission with different details answers "already added" | **P** (idempotency) | Fix before the freeze: compare the request hash and answer 409 on a mismatch (the replace-appointment pattern). It is small, and the project rule treats idempotency defects as production defects |
| OD-4 | U-003, if it reproduces | P | Editor read-only until loaded, with a "Loading note…" status |
| OD-5 | The retained 16 (ALV-N027 R02) | mixed | Per finding, below |
| OD-6 | Reconciliation section 5 (no ruling yet) | mixed | Per finding, below |
| OD-7 | Recorded limits (reconciliation section 4) | O | Keep the medication-reference limitation and its warning, without any clinical sign-off implied. Each item gets an owner: F-105/PD-12 medication reference checking -> proposed **ALV-N048**; F-091/PD-09d clinical meaning of a missing tooth -> proposed **ALV-N049** (the display part stays in ALV-N043); PD-06/OD-37 hygienist edits to allergies and medications -> proposed **ALV-N050**. All three stay explicitly unresolved at the release gate (ALV-N008) until you confirm the intended policy |
| OD-8 | U-086: cancelled requests (499) logged as `SqlError` | P (observability) | Fix before the freeze: classify a cancellation-caused `SqlException` as `ClientAborted`. Small; it keeps Stage 2 logs readable |

**Retained 16 and section 5, one recommendation each.** No finding is left as "later" without a named existing or proposed story id. "Record only" appears only where you have already ruled it (U-084, U-085). The proposed ids ALV-N046 to ALV-N050 are the next free ones after ALV-N045. They enter the plan, status file and ledger only after your approval, through the same route as ALV-N037 to ALV-N045 (agent writes, reviewer checks).

| Finding | Class | Recommendation |
|---|---|---|
| U-001 link-type label | P (wording) | Fix now in G5 (one label change with a test) |
| U-002 save/status line stuck at the top hides chart content | P (UX) | Fix before the freeze in G5 if a narrow change works: the status line no longer covers content (scrolls with the page or collapses when idle); browser check on the clinical screens |
| U-004 free-text links for plan, encounter and history | P (integrity / UX) | Proposed **ALV-N046** "Clinical-record links: validated pickers and clickable links", together with U-005. If G5 finds a link that points to a record the patient does not own, that part is fixed before the freeze |
| U-005 linked records do not open | P (navigation) | Proposed **ALV-N046** (with U-004) |
| U-006 condition-type catalogue | O (two questions) | (a) Who may edit: keep the current grantable permission (a dentist can edit now) and record your decision. (b) Where it is edited: move catalogue management to a practice-level configuration page in proposed **ALV-N047**. The two answers are recorded separately |
| U-007 Retire/Reactivate wording | P (wording) | Fix now in G5 (wording with a test) |
| U-055 health check details when unauthenticated | P (security posture) | Review before the freeze: list what `GET /api/systemstatus` returns unauthenticated. If any configuration or version detail appears, move it behind authentication. Belongs to ALV-N014 if the owner prefers |
| U-056 document filters behind a Filters button | P (UX) | Already placed: ALV-N044 (later story, placement pending); no preflight work |
| U-057 confirmations for four immediate actions | P (UX) | Already placed: ALV-N045 (later story, placement pending); no preflight work |
| U-058 Outside parties overflow at 375 px | P (layout) | Fix in G5 with the U-103 pattern; check at 375 px |
| U-059 = U-018 | T | G3 (same fix) |
| U-060, U-061, U-064, U-073, U-074 intermittent real-backend | W | Watch in S2-W. Record each recurrence with the approved diagnostic (U-085 rule) |
| U-065 = U-072 | T | G3 |
| U-069 duplicate React keys in the calendar week view | **P** | Fix in G5: key the bands by day, provider and hours. Small, with a vitest and the calendar walkthrough |
| U-070 AuthContext revalidation test | T | G3 |
| U-077 AppShell menu fallback test | T | G3 |
| U-080 form guard counts any surface in a consumer file | T (guard) | Fix in G4 together with U-110/U-113, so the guard checks the surface around the piece itself; negative control |
| U-086 | P (observability) | OD-8 |
| U-094, U-095 ISO dates in server-built sentences | P (display) | Fix in G5: the server sends the date as a structured field and the client formats it with the practice date format (no parsing of prose) |

## 6. The 22 OPEN release-blocking tracked exceptions

| Owner | Ids | Tagged chain steps today |
|---|---|---|
| ALV-N020 | F-021, F-037, F-155, F-014 | F-021, F-037, F-155 in `stage-1.spec.ts`; F-014 none |
| ALV-N021 | F-107, F-118, F-053, F-061, F-071, F-059, F-063, F-065 | none |
| ALV-N022 | F-103, F-078, F-086, F-084, F-085, F-111 | none |
| ALV-N023 | F-185, F-188, F-221 | none |
| ALV-N024 | F-114 | none |

**Why the revision-1 sequence could not work.** `runExitCode` in `scripts/stabilization/trackedExceptions.mjs` fails a strict run whenever any OPEN blocking entry remains (line 90), even if every step passed. Leaving the 22 OPEN until Stage 2 would therefore make the frozen strict run fail by construction.

**Revised sequence (closure happens before the freeze, and the frozen run proves it again):**
1. **Map (G7, documents only).** For each id, record the owning story's approved review and handoff evidence, and the exact chain step ids that test it. Today 19 ids have no step.
2. **Build and tag (G9).** Build the missing chain stages from the R05 source map (stages 2 and 5 to 14) and tag a step for each of the 19 untagged ids. Each tagged step asserts the approved behaviour, not just page load. F-014 also needs a stage-1 step.
3. **Qualifying proof (G9, diagnostic chain runs).** Run the chain non-strict from empty on the preflight tree, with the 22 entries still OPEN.
   - A tagged step that passes is reported `PASS` with the entry named in `staleEntries`. That is the qualifying proof.
   - A tagged step that fails shows `TRACKED_EXCEPTION`. Its entry stays OPEN, and the cause is fixed before the freeze, or brought to you if it is a product decision.

   These runs are diagnostic evidence and are never reused as final evidence.
4. **Close (G7, records).** Set each qualifying entry to `CLOSED` with `closedEvidence` naming:
   - the story's approved evidence;
   - the diagnostic run id;
   - the passing step ids.

   This is one reviewed commit, made before the freeze. No blanket close: an entry without both halves of its exit condition stays OPEN, which blocks the freeze.
5. **Freeze and prove again (Stage 1 and Stage 2).**
   - The Stage 1 contract freezes the register with 0 OPEN blocking entries and its file hash.
   - The frozen Stage 2 chain runs strict, uninterrupted, from empty, and must pass every tagged step on its own: with an entry closed, a failing tagged step shows `FAIL` and the run is red.
   - The register is not changed during or after the frozen run.

**Approval gates and time:**
- Each diagnostic chain run is over 10 minutes, so each needs your approval. The first full run is estimated at 45 to 90 minutes (low confidence; the 0-1-3-4 chain took about 7 minutes per stage pair).
- Plan for **2 to 3 diagnostic runs**: one after the stages are built, one or two after fixes, with only the failing stages rerun through `-OnlyStage`.
- A resumed or `-OnlyStage` run is diagnostic only, as plan item 65 says.

## 7. Records reconciliation (G0, class D, no code changes)

| Set | Rows | Proposed correction |
|---|---|---|
| "FIXED in ALV-N027 (code, not yet story-approved)" although ALV-N027 R02 is approved | U-013, U-014, U-023, U-024, U-028, U-029, U-030, U-031, U-034, U-035, U-043, U-044, U-047, U-052, U-053, U-097, U-098, U-099, U-103 (19) | Each row cites the ALV-N027 R02 approval and its fixing commit. U-103 is FIXED for Staff only, with the five tables open under the ledger obligation |
| Assigned to a COMPLETE story but never closed | U-008 (ALV-N026), U-011, U-015, U-016, U-017 (ALV-N025), U-045, U-046 (ALV-N027 / ALV-N030-C01), U-050 (ALV-N030-C02) (8) | Close each with the commit and test that fixed it, after checking the story's evidence. A row that evidence does not support is reported and left open |
| Rows that still say UNASSIGNED or PROPOSAL although they have story ids since 2026-12-10 | U-009 (N037), U-012 (N038), U-032 (N040), U-033 (N041), U-056 (N044), U-057 (N045), U-100, U-101, U-102 (N039) (9) | Set to `ASSIGNED -> ALV-N0xx (later story, placement pending)` |
| Wording drift | U-110 says "OPEN - ALV-N028 preflight"; U-111/U-112 say ASSIGNED; U-109 says COVERED | Use one form: `ASSIGNED -> ALV-N028 preflight` |
| U-018 / U-019 rows | Already corrected on 2026-12-10 | Verify only |
| Ledger hygiene | The "Accumulated obligations" heading has no content (the table sits above it). ALV-N021 A1 has a duplicate "Not release-certified". ALV-N022 A2 still says "Stage 2: contract to be defined" after its Stage 2 was approved | Fix the heading and remove the duplicate. Annotate the stale A2 line as historical; no deletions |
| Reconciliation document | Revision 4 shows `origin/main` 0b3bcf9 and Step 0 as local, and lists U-001 to U-107 | Add a revision 5 note: findings U-108 to U-114 handled here; the five stories closed; the owner decisions taken since |

**Acceptance:** one commit, records only. A table in the evidence lists each row before and after with its cited evidence; the review can check every line.

## 8. Known failing, flaky, stale and deferred tests

| Kind | Test | Class | Group |
|---|---|---|---|
| Failing (backend) | `TreatmentPlanCompleteAcceptedTests…revised_or_withdrawn`, `TreatmentPlanCompleteAcceptedApiTests…end_to_end` (U-111) | T | G2 |
| Failing (backend) | `AppointmentReplacementMigrationTests.Rolling_back_is_refused…`, `VisitCheckoutMigrationTests.M1_refuses…`, `MigrationUpgradeTests.Upgrading…` (U-112) | T | G2 |
| Failing (client) | `formPresentationGuard` (U-110, U-113 form part); `dateFormatGuard` (U-113 date part) | T / **P** | G4 |
| Flaky (client) | `BillingStatementsPanel` (U-018/U-059); `MfaEnrollmentRequired` (U-054); `BackupRecoveryPage` (U-065/U-072); `AuthContext` revalidation (U-070); `AppShell.menuGroups` fallback (U-077); `ClinicalNotes` stale tab (U-003 test side, ledger "test debt") | T | G3 |
| Failing (walkthrough) | `billing-real-backend` acceptance 1 (U-041) | T? | G6 |
| Intermittent (walkthrough) | U-060, U-061, U-064, U-073, U-074 | W | S2-W watch |
| Watch | U-096 (calendar NO-SHOW load), U-104 (390 px dark workspace load) | W | S2-W, S2-V watch |
| Config | `server-states-real-backend.spec.ts` would run in the mocked suite (C01-4, U-109) | T | G6 |
| Stale (changed in source, not run since) | `treatment-plans-complete` (N023), `billing-ledger`, `billing-statements` (N024), `patient-registration`, `patient-workspace`, `patient-merge`, `patient-portability` (N025), the 14 specs of N35-4, `auth` (stopped at a removed route in ALV-N030 slice 5c) | T risk | S2-W. Each runs in Stage 2. A failure is diagnosed and corrected with targeted evidence, never by an automatic broad rerun (plan line 148) |
| Deferred (never broad-run since the change) | Every row in Appendix A | – | Stage 2 |

## 9. Execution groups, order, acceptance and durations

The order puts the owner's decisions first, records second, then test-only work, then product fixes, then a single exit check. This way no test group runs twice because of a later decision.

| Order | Group | Content | Class | Depends on | Acceptance | Machine time (estimate) |
|---|---|---|---|---|---|---|
| 1 | **G1 Owner decision packet** | OD-1 to OD-8 and the per-finding table in section 5 | O | this review | Rulings recorded in an owner decision record (new section in `ALV-N027_OWNER_DECISION_RECORD.md` or a new `ALV-N028_OWNER_DECISION_RECORD.md`) | 0 |
| 2 | **G0 Records** | Section 7 | D | G1 (for rows the rulings change) | One records-only commit with the before/after table | 0 |
| 3 | **G2 Backend test-only** | U-111, U-112 | T | none | 5 failing tests pass; the product is untouched (diff shows tests only); the rest of their classes stays green | about 8 min: treatment-plan classes about 3 min, migration classes about 5 min |
| 4 | **G3 Client reliability** | U-018/U-059, U-054, U-065/U-072, U-070, U-077, ClinicalNotes test | T | none | Root cause written per test. Each file passes 20 of 20 alone. The full-suite check is the G8 full run (after G4/G5 change the tree), with an optional second separate full run only if a G3 test failed under load during development | single-file repeats about 3 min; each full vitest run is a separate run of about 3.7 min (within the 10-minute rule) |
| 5 | **G4 Guards** | U-110, U-113 (date-format fixes are P), U-080 guard correction, N32-5 rerun | T + P | G1 (classifications) | `dateFormatGuard` and `formPresentationGuard` 0 failures; U-080 negative control caught; affected component tests pass | about 2 min |
| 6 | **G5 Product fixes** (only those the owner selects) | U-019, U-003 (if reproduced), U-108, U-069, U-086 (after reproduction; a genuine SQL fault still reports as a fault), U-001, U-002, U-007, U-058, U-094/U-095, the U-055 review (anonymous disclosure corrected if found), any clinical-link integrity defect found under U-004 | P | G1 | Each fix has a happy-path and failure-path test and a negative control; the affected walkthrough runs once (calendar for U-069) | about 20 to 35 min in total, in separate runs: U-019 export classes about 4 min, U-108 staff-member API about 3 min, U-069 vitest and calendar walkthrough about 3 min, U-086 middleware tests about 2 min, U-003 component tests under 1 min |
| 7 | **G6 Configuration and walkthrough** | C01-4 listing; U-041 diagnosis and fix | T | none | Listing proof; billing walkthrough passes | about 3 min (listing 30 s, billing walkthrough with build about 2 min) |
| 8 | **G7 Chain harness and register** | Strict switch forwarded by the runner, register-agreement check, the four `node --test` cases (section 3 item 4), mapping of the 22; after G9, the closure commit | T + D | G9 for the closure | Cases pass; negative controls exit non-zero; mapping complete; each closed entry has both halves of its exit condition | about 2 min (plus the G9 runs) |
| 9 | **G8 Preflight exit gate** | `tsc`, `vite build`, lint, repository checks, the focused backend groups touched by G2/G5, one full vitest on the final preflight tree, and an early targeted 390 px check of the five U-103 tables | - | G2 to G7, G9 | **No known release blocker and no applicable failing test passes into Stage 1.** Current failures are fixed, or formally dispositioned under the plan as an explicit non-blocking limit with your written ruling. Historical failed attempts stay in the evidence but are kept apart from current results. The register holds 0 OPEN blocking entries. A U-103 table that overflows in the early check is fixed before the freeze; Stage 2 repeats the visual proof | about 12 min in separate runs, each of 10 minutes or less |
| 10 | **G9 Chain completion** (own brief and review) | Stages 2 and 5 to 14 from the R05 source map; tags for the 19 untagged exceptions and F-014; the diagnostic chain runs of section 6 | T (new chain code) | G1, G5 (the chain must see the fixed product), G7 harness | Each stage asserts its source-map steps. Every exception has a tagged step. Diagnostic runs give qualifying proof per entry. Negative control: a deliberately failing tagged step turns the run red | runs: 2-3 diagnostic chain runs of about 45-90 min each, each approved separately |
| 11 | **G10 Firefox support** (OD-1) | Install the Playwright Firefox browser (a browser download for the test tool, not an application dependency; done only with your Go). Add `firefox-desktop` projects (mocked and real-backend). Run the mocked suite and a Firefox set of real-backend walkthroughs: time and date fields (F-068), sign-in and MFA, calendar and booking, forms in surfaces, billing and payments, document upload and print or PDF open, and the notification centre. Fix Firefox-specific defects | P/T | G4, G5 | Firefox mocked suite green. Firefox walkthrough set green. Each Firefox defect fixed with a test that fails before the fix. The browser version recorded in the evidence | Firefox mocked suite about 6 to 8 min. Walkthrough set about 30 to 45 min, run in parts of 10 minutes or less or as one approved run. Work about 1 to 2 days, plus fixes (unknown until the first run; Firefox handles native date and time inputs differently) |
| | **Total** | | | | | **G0 to G8: about 50 to 80 min of machine time**, every run 10 minutes or less; about 2 to 3 working days of work. **G10 (Firefox): about 1 to 2 working days plus fixes, and about 40 to 55 min of runs.** **G9: about 6 to 10 working days** of work (low confidence: 11 stages, compared with 886 lines for the existing 4) **plus 2 to 4.5 h** of approved diagnostic chain runs. Review turnaround is not included |

**Review rounds:**
- G9 brief: a short chain-completion brief (stage list, steps per stage from the R05 source map, tags, run plan), reviewed before its code.
- One preflight handoff after G0 to G9, with one ZIP.
- G1 needs only your answers, not a review round.
- Then the separate Stage 1 contract approval, and one uninterrupted frozen Stage 2 run, as plan item 65 requires.

**Order:** G1 -> G0 -> (G2, G3, G4, G6, G7 harness, in any order) -> G5 -> G10 (Firefox) -> G9 (build, then diagnostic runs) -> G7 closure -> G8 exit gate.

## 10. After the preflight: the Stage 1 contract and Stage 2 run (for planning; each needs its own approval)

After the preflight is approved, I propose a **Stage 1 contract** that freezes:
- the release-candidate SHA;
- the manifest of suites S2-B to S2-P below;
- the order of the suites;
- the stop rules.

Stage 2 is then **one frozen run**, as plan item 65 requires. A resumed chain is diagnostic only.

| Component | Discharges (Appendix A codes) | Estimate | Confidence |
|---|---|---|---|
| S2-B full backend suite, serial | every "Full backend" row | about 2.5 to 3 h (about 5,140 test attributes, with theory rows on top; the last full run was 5,715 tests) | medium |
| S2-C client: full vitest, `tsc`, build, lint | client rows | about 6 min | high |
| S2-M mocked Playwright, desktop and tablet, incl. `mfa-page-spacing` | mocked rows | about 5 min | medium |
| S2-V visual matrix at 390 px, light and dark: U-103 five tables, watch U-104 | U-103 obligation | about 5 min | medium |
| S2-R repository checks | repository rows | about 1 min | high |
| S2-P `dotnet list package --vulnerable --include-transitive` and the publish inventory | C02-4 | about 3 min | high |
| S2-W every real-backend walkthrough (61 specs, own configs where required, clock control only where specified, absolute `-OutputDir`, secrets masked) | walkthrough rows | about 75 to 100 min | medium-low |
| S2-X uninterrupted accumulated chain, stages 0 to 14, from empty, strict (`-RequireNoBlocking`), frozen register with 0 OPEN blocking | chain rows; re-proves the 22 | about 45 to 90 min (calibrated by the G9 diagnostic runs) | low until G9 |
| S2-G migration upgrade rehearsal: last approved baseline schema -> release candidate on a populated synthetic copy; each guarded `Down` refusal; `RealMigrationInventory` | migration rows | about 20 to 30 min | low |
| S2-F Firefox: mocked suite and the G10 walkthrough set under Firefox | OD-1 | about 40 to 55 min | medium-low |
| S2-L leak accounting before and after (databases, logins, files, template backups) | leak rows | about 5 min | high |
| **Total Stage 2** | | **about 5.7 to 7.5 h of machine time** (S2-F included), in owner-approved windows, with the long backend suite last on the final tree | |

**Kept out of ALV-N028 and owed elsewhere, not dropped:**
- **ALV-N013:**
  - the installed supervisor's exit code 75 (ALV-N030 R02);
  - SkiaSharp native assets on deployment targets (L021);
  - PDF engine provisioning in production (L057);
  - the `runtimes/` inventory in the installer (C02-4);
  - the installer upgrade path for the guarded migrations (ALV-N022 A2-R02);
  - the MFA-recovery rollback rule (ALV-N033 brief 4.7).
- **ALV-N008:** the recorded clinical limits (OD-7) stay explicitly unresolved at its gate, with follow-up owners ALV-N048, ALV-N049 and ALV-N050 (proposed).
- **ALV-N046 and ALV-N047 (proposed):** clinical-record links (U-004, U-005); condition-type catalogue page (U-006 part b).
- **ALV-N037 to ALV-N045:** the later stories in the plan table.

## 12. Changes in revision 2 (answers to review PREFLIGHT-R01)

| Finding | Change |
|---|---|
| 1. Blocking-register exit sequence | Section 6 rewritten: map, build and tag, diagnostic proof, close before the freeze with `closedEvidence`, then the frozen register (0 OPEN) and the strict frozen run proving the tags again. The four strict-mode test cases and the runner-forwarding check are in section 3 item 4. **Found while answering:** 19 of the 22 have no chain step, and the chain has only stages 0, 1, 3 and 4; group G9 added with its estimate and approval gates |
| 2. Deferred work trackable | Every retained product request has a named existing or proposed story id (ALV-N046 to ALV-N050), or a fix in G5. "Record only" only where you already ruled it. U-002 and U-004/U-005 reclassified (chart content, clinical-link integrity). U-006's two questions kept separate. The OD-7 limits get owners and stay explicitly unresolved, with no clinical sign-off implied |
| Owner decisions (2026-12-11) | OD-1 to OD-8 recorded; OD-1 extended to Firefox: group G10, component S2-F and the estimates updated |
| 3. Exit gate and timing | G8 is now a gate: no known release blocker or applicable failing test enters Stage 1; current and historical failures are kept apart; non-blocking limits need your written ruling. G3 no longer asks for a 12-minute block: each full run is separate and within the 10-minute rule, and the full-suite check moved to G8 after the guard and product changes. U-103 gets an early targeted check, fixed before the freeze if it overflows. The estimate now includes G9 and its diagnostic chain runs |

## 11. What the reviewer is asked to confirm

1. The classification (P / T / D / W / O) of each item, especially:
   - U-113's date-format part as a product defect;
   - U-041 as a probable test defect;
   - U-108 and U-069 as product defects proposed for this release.
2. The execution order and the one-handoff review plan.
3. That Appendix A maps every ledger row and Appendix B every obligation recorded only in section text.
4. The proposed acceptance for each group, the G8 exit gate, and the G9 approach (a separate brief before its code).
5. That nothing is deferred without a named owner: everything not done in ALV-N028 is named in section 10 with its owner.

---

## Appendix B. Obligations recorded only in ledger section text (not table rows)

| # | Source | Obligation | Discharged in |
|---|---|---|---|
| B01 | ALV-N020-C01 R02 | `LoginBackgroundCatalogConcurrencyTests` (3) and `e2e/login-presentation-access.spec.ts` (6) in the broad runs | S2-B, S2-M |
| B02 | ALV-N022 A2-R02 | `MigrationTests` from an empty database; the installer upgrade path with the guard migration | S2-B (empty database), ALV-N013 (installer) |
| B03 | ALV-N026 R06 | The targeted proofs (F-107 PDF date of birth, real-browser server-PDF print, missing or damaged files, signed forms follow ViewSignedForms) inside the broad walkthrough run, with the runner passing the PDF engine | S2-W |
| B04 | ALV-N027 R02 | Mocked baseline gains `mfa-page-spacing` (4 desktop tests, 4 tablet skips) | S2-M |
| B05 | ALV-N027 R02 | U-103 five tables at 390 px | S2-V |
| B06 | ALV-N027 R02 | Investigate U-054, U-065, U-072; watch U-096 and U-104 | G3; S2-W/S2-V watch |
| B07 | ALV-N029 R02 / ALV-N033 R01 | U-105, U-106, U-107 corrected and verified before the backend candidate is frozen | Done in Step 0; verified in S2-B |
| B08 | ALV-N035 R02 | N35-4 also covers `staff-profile-followup` in the accumulated chain | S2-X |
| B09 | ALV-N036 R01 | Plan-edit regression result of record 489/491 (U-111) | G2, then S2-B |
| B10 | ALV-N031 R02 | Every default-path walkthrough with clock control disabled (404) | S2-W |
| B11 | ALV-N032 R02 | Full client result of record 2,951/2; guard rerun expecting 0 failures (N32-5); U-114 closed | G4, S2-C |

## Appendix A. Every regression-ledger table row and where it is discharged

Generated from `.alveara/PROGRAM_REGRESSION_LEDGER.md` at `77f2e5c` in ledger order (L001 is the first table row); the row text is cut at 150 characters. Codes: S2-B backend, S2-C client, S2-M mocked, S2-V visual, S2-R repository, S2-P packages, S2-W walkthroughs, S2-X chain, S2-G migration rehearsal, S2-L leak accounting; G0 to G8 preflight groups; OD-n owner decisions.

| # | Ledger row (start) | Owed by | Discharged in |
|---|---|---|---|
| L001 | Full backend suite (`dotnet test src/Alveara.Api.Tests`, serial) | ALV-N019 | S2-B |
| L002 | Client: vitest, build, lint, `tsc -b` | ALV-N019 | S2-C |
| L003 | Mocked Playwright suite | ALV-N019 | S2-M |
| L004 | Repository checks (`node --test tests/*.test.mjs`) | ALV-N019 | S2-R |
| L005 | Real-backend walkthroughs (auth 12, patient portability 7, export package 10, merge 9, bulk import 13) | ALV-N019 | S2-W |
| L006 | Stage-0 accumulated chain, injected clock (9 PASS records) | ALV-N019 | S2-X |
| L007 | Leak accounting (databases, logins, files, template backups identical before and after) | ALV-N019 | S2-L |
| L008 | Full backend suite: also the new ALV-N020 classes `StaffInactivationServiceTests`, `StaffInactivationAlertTests`, `StaffInactivationNotificationSchema… | ALV-N020 | S2-B |
| L009 | Client vitest/build/lint/`tsc -b` over the changed session, sign-in, patient-context, configuration and notification files | ALV-N020 | S2-C |
| L010 | Mocked Playwright: the whole suite (ALV-N020 changed `e2e/auth-real-backend.spec.ts` and the shell/login behavior) | ALV-N020 | S2-M |
| L011 | Real-backend walkthroughs: auth 12, workspace 14, permission-policy-admin 8, plus notifications (new notification kind) | ALV-N020 | S2-W |
| L012 | Accumulated chain now includes stage 1 + minimal stage 2 (`chain/stage-1.spec.ts`, about 6-7 min, real 5-minute session in 1.12) and step 13.05 with a… | ALV-N020 | S2-X |
| L013 | Migration `20261112140957_AddStaffInactivationFailedNotification`: upgrade from the pre-ALV-N020 schema on a copy of a populated database; the empty-t… | ALV-N020 | S2-G (populated-copy upgrade rehearsal) |
| L014 | Full backend suite: also the new ALV-N020-C01 classes `LoginBackgroundPipelineTests`, `LoginNoticeRulesTests`, `LoginPresentationApiTests`, `LoginPres… | ALV-N020-C01 | S2-B |
| L015 | Client vitest/build/lint/`tsc -b`: new `LoginLayout.test`, `SignInScreenTab.test`, `accountPermissionGating.test`; changed `App.tsx`, `AuthContext`, `… | ALV-N020-C01 | S2-C |
| L016 | Mocked Playwright: the whole suite, now including `e2e/login-presentation.spec.ts` (every sign-in page renders inside `LoginLayout`) | ALV-N020-C01 | S2-M |
| L017 | Mocked Playwright: the whole suite, now including `e2e/login-layout-polish.spec.ts` (equal-width column, logo spacing, 12 px notice, SVG logo ratio); … | ALV-N020-C02 | S2-M |
| L018 | Real-backend walkthroughs: auth 12 (backup history now lists "Sign-in backgrounds"), workspace, permission-policy-admin, plus every walkthrough that s… | ALV-N020-C01 | S2-W |
| L019 | Accumulated chain stage 0 + stage 1 on the new sign-in page | ALV-N020-C01 | S2-X |
| L020 | Migration `20261112210440_AddLoginPresentation`: upgrade from the post-ALV-N020 schema on a copy of a populated database; triggers 51276-51279; the do… | ALV-N020-C01 | S2-G (populated-copy upgrade rehearsal) |
| L021 | SkiaSharp 4.156.0 native assets on the deployment targets (Windows installer, ALV-N013) | ALV-N020-C01 | ALV-N013 (deployment targets); N028 records the carry |
| L022 | Full backend suite: also the new ALV-N021 A1 classes `FinancialDocumentTemplateVersionTests`, `BillingDocumentTemplateVersionServiceTests` and the add… | ALV-N021 | S2-B |
| L023 | Client vitest/build/lint/`tsc`: `dateOnly` (new), `PatientFieldsForm`, `PrintPreview`, `documentText`, `TreatmentPlanItemStateLine`, `treatmentPlansAp… | ALV-N021 | S2-C |
| L024 | Real-backend walkthroughs that print a prescription, show billing documents/timeline or treatment-plan answers; statement reprint of documents issued … | ALV-N021 | S2-W |
| L025 | Full backend suite: also every ALV-N021 A2 class (42 changed or new, incl. `VisitMovePolicyTests`, `VisitPathTableTests`, `VisitActionsTests`, `Checko… | ALV-N021 | S2-B |
| L026 | Real-backend walkthroughs other than board, flow, calendar, schedule, reports (35 of 40), especially those that book, cancel, take payments or read ap… | ALV-N021 | S2-W |
| L027 | Migrations M1-M6 (`20261114162213` .. `20261116145816`): upgrade from the post-A1 schema on a copy of a populated database; rollback guards 51280, 512… | ALV-N021 | S2-G (populated-copy upgrade rehearsal) |
| L028 | Browsers other than Chromium for the time fields (F-068) | ALV-N021 | OD-1 owner decision (limitation or extra browser run) |
| L029 | Full backend suite: also the ALV-N021 A3 classes `PracticeTimeZoneSessionTests`, `PracticeLocalInputTests`, `PracticeLocalInputApiTests` and every cla… | ALV-N021 | S2-B |
| L030 | Every real-backend walkthrough and the chain after A3 (every screen now renders instants in the session zone; four forms send `...Local`): especially … | ALV-N021 | S2-W; S2-X |
| L031 | Full backend suite: also the ALV-N022 A1 classes `EncounterChartRoutingTests`, `EncounterChartApiTests` and the rewritten `EncounterServiceTests`, `En… | ALV-N022 | S2-B |
| L032 | Client vitest/build/lint/`tsc -b` and the mocked Playwright suite over the changed encounter screen, `ChartSectionPanel`, `clinicalApi`, `clinicalReco… | ALV-N022 | S2-C; S2-M |
| L033 | Real-backend walkthroughs that open an encounter or read the clinical record or the banner (clinical, clinical-companion, safety, encounter-chart run;… | ALV-N022 | S2-W |
| L034 | Full backend suite: also the ALV-N022 A2 changes (`DiagnosisServiceTests` refusal/replay cases, adoption Draft/Finalized theory, amendment Draft case)… | ALV-N022 | S2-B |
| L035 | Real-backend walkthroughs that record a diagnosis (diagnoses, completion, completion-adoption, the chain): a diagnosis on a finalized encounter is now… | ALV-N022 | S2-W; S2-X |
| L036 | Full backend suite: also the ALV-N022 A3 classes (`TypedLinkGuardMigrationTests`, changed `ClearanceServiceTests`, `PerioSessionServiceTests`, `Safety… | ALV-N022 | S2-B |
| L037 | Migration `20261117180509_AddTypedClearanceDocumentAndPerioDiagnosisLinks`: upgrade from the post-A2 schema on a copy of a populated database (legacy … | ALV-N022 | S2-G (populated-copy upgrade rehearsal) |
| L038 | Client vitest/build/lint/`tsc -b` and the full mocked Playwright suite over the A3 screens (odontogram, perio, diagnoses, safety clearances, prescript… | ALV-N022 | S2-C; S2-M |
| L039 | Every other real-backend walkthrough and the chain after A3 (typed links, `/clinical/templates` route, odontogram/perio display text) | ALV-N022 | S2-W; S2-X |
| L040 | Test debt: `ClinicalNotes.test.tsx` "shows the conflict banner for a stale tab..." is timing-sensitive under load (waits for the heading, not the note… | ALV-005-C01 (owner work) | G3 (U-003 test side) |
| L041 | Full backend suite: also the ALV-N023 classes (new `TreatmentPlanAppointmentLinkTests`, `TreatmentPlanAppointmentLinkMigrationTests`, `TreatmentPlanSt… | ALV-N023 | S2-B |
| L042 | Migration `20261118143203_AddTreatmentPlanItemAppointmentLinks`: upgrade from the post-N022 schema on a copy of a populated database (legacy scheduled… | ALV-N023 | S2-G (populated-copy upgrade rehearsal) |
| L043 | Client vitest/build/lint/`tsc -b` and the full mocked Playwright suite over the N023 screens (treatment plan, calendar booking form, appointment view,… | ALV-N023 | S2-C; S2-M |
| L044 | Every other real-backend walkthrough and the chain after N023, including `treatment-plans-complete-real-backend` (updated in source to DR-4, PD-15 wor… | ALV-N023 | S2-W; S2-X |
| L045 | Full backend suite: also the ALV-N024 classes (new `BillingDocumentReplacementMigrationTests`, `BillingDocumentReplacementTests`, `BillingReceiptConcu… | ALV-N024 | S2-B |
| L046 | Migration `20261119034014_AddReceiptReplacementAndPayerEligibility`: upgrade on a copy of a populated database (existing duplicate receipts left uncha… | ALV-N024 | S2-G (populated-copy upgrade rehearsal) |
| L047 | Client vitest/build/lint/`tsc -b` and the full mocked Playwright suite over the N024 screens (billing panel, forms, documents, statement view, respons… | ALV-N024 | S2-C; S2-M |
| L048 | Every other real-backend walkthrough and the chain after N024, including `billing-ledger-real-backend` and `billing-statements-real-backend` (updated … | ALV-N024 | S2-W; S2-X |
| L049 | Full backend suite: also the ALV-N025 classes (the 32 classes of its focused sweep, incl. `MrnTests`, `MrnMigrationTests`, `MergeTriggerIntegrityTests… | ALV-N025 | S2-B |
| L050 | Migrations `20261119222212_RestoreAppointmentRetiredRecordGuard` (U-015), `20261120011518_AddPatientMrn`, `20261120022648_AddMergeTriggerIntegrityRepa… | ALV-N025 | S2-G (populated-copy upgrade rehearsal) |
| L051 | Client vitest/build/lint/`tsc` (`-p tsconfig.app.json` and `tsconfig.node.json`; the root `tsconfig.json` checks nothing) and the full mocked Playwrig… | ALV-N025 | S2-C; S2-M |
| L052 | Every other real-backend walkthrough and the chain after N025, including `patient-registration`, `patient-workspace`, `patient-merge` and `patient-por… | ALV-N025 | S2-W; S2-X |
| L053 | Full backend suite: also the ALV-N026 classes (the 45 classes of its focused sweep, incl. `DocumentClassificationAccessApiTests`, `BackupAlertTests`, … | ALV-N026 | S2-B |
| L054 | Migrations `20261121172403_AddDocumentClassificationAndManageDocuments`, `20261121191310_AddBackupAlerts`, `20261121235742_AddPrescriptionIssuesAndPre… | ALV-N026 | S2-G (populated-copy upgrade rehearsal) |
| L055 | Client vitest/build/lint/`tsc` and the full mocked Playwright suite over the N026 screens (documents panel and library, document settings, backup and … | ALV-N026 | S2-C; S2-M |
| L056 | Real-browser print and missing-file coverage required by plan item 63 (open a statement, receipt, prescription, plan copy and record copy as a PDF; a … | ALV-N026 | S2-W; S2-X |
| L057 | PDF engine provisioned and ready in every environment (`scripts/Install-PdfEngine.ps1`; Dev-Data not provisioned; production via ALV-N013) | ALV-N026 | Environment check in the S2 manifest (Test-Data engine present); production provisioning -> ALV-N013 |
| L058 | N30-1. Full backend suite after ALV-N030: its new classes `StartupModeTests` (S18-S21: setup mode, readiness probe, unreachable-server bound), `Deploy… | ALV-N030 | S2-B |
| L059 | N30-2. Migration `20261124070258_AddAccountKindSetupTokensAndPracticeOwner`: upgrade on a copy of a populated database (profile-less administrators: 0… | ALV-N030 | S2-G (populated-copy upgrade rehearsal) |
| L060 | N30-3. Client: full vitest, build, lint and `tsc`, and the full mocked Playwright suite, over `StartupGate`, `SetupPage`, `ChangePasswordPage`, `Accou… | ALV-N030 | S2-C; S2-M |
| L061 | N30-4. Real-backend walkthroughs on the test-support ChainHost path in the consolidated run: `account-bootstrap-real-backend` (S14 Fresh and SetUp) an… | ALV-N030 | S2-W; S2-X |
| L062 | N30-5. Scripts: `scripts/RestartLoop.ps1` (new), `Invoke-AccumulatedChain.ps1`, `Invoke-RealBackendWalkthrough.ps1`, `New-DevAdmin.ps1`, `Start-DevApi… | ALV-N030 | S2-W; S2-X (scripts exercised); installed-supervisor exit 75 -> ALV-N013 (review R02 limit) |
| L063 | N30-6. Repository checks (`node --test tests/*.test.mjs`) and leak accounting after ALV-N030 (test-support host, test databases) | ALV-N030 | S2-R; S2-L |
| L064 | C01-1. Full backend suite: also the ALV-N030-C01 classes (new `PracticeOwnerInvariantTests`, `PracticeOwnerCreationTests`, `PracticeOwnerTransferTests… | ALV-N030-C01 | S2-B |
| L065 | C01-2. Migrations `20261125183354_AddSetupTokenPurpose` and `20261125184749_RecordPracticeOwnerInvariantViolations` (records, never repairs, an invali… | ALV-N030-C01 | S2-G (populated-copy upgrade rehearsal) |
| L066 | C01-3. Client vitest/build/lint/`tsc` and the full mocked Playwright suite over the C01 screens (`OwnerAdministration.test.tsx`, `AccountBootstrap`, `… | ALV-N030-C01 | S2-C; S2-M |
| L067 | C01-4. Mocked Playwright configuration: add the pre-existing `account-bootstrap-real-backend.spec.ts` and `server-states-real-backend.spec.ts` to `REA… | ALV-N030-C01 | S2-M; G6 (config + listing) |
| L068 | C01-5. Real-backend walkthroughs: `owner-transfer-recovery-real-backend` and S14 (`account-bootstrap-real-backend`, Fresh and SetUp) in the consolidat… | ALV-N030-C01 | S2-W; S2-X |
| L069 | C01-6. Repository checks (`node --test tests/*.test.mjs`) and leak accounting after C01 | ALV-N030-C01 | S2-R; S2-L |
| L070 | C01-7. **ALV-N028 Step-0 / preflight (before the regression contract is frozen):** add the parent **ALV-N030** section and obligation rows to this led… | ALV-N030 (recorded at ALV-N030-C01 closure, review R02) | DONE (Step 0, 68e0b42) |
| L071 | C02-1. Full backend suite after C02: also `MfaProvisioningTests`, `MfaEnrollmentQrApiTests` (new) and every class that enrols, confirms, replaces or v… | ALV-N030-C02 | S2-B |
| L072 | C02-2. Client: full vitest, build, lint and `tsc`, and the full mocked Playwright suite, over `MfaSettingsPage` (QR, Copy key, first-screen guidance),… | ALV-N030-C02 | S2-C; S2-M |
| L073 | C02-3. Real-backend walkthroughs: `mfa-qr-enrolment-real-backend` (S48) in the consolidated run, and every walkthrough that enrols or signs in with MF… | ALV-N030-C02 | S2-W |
| L074 | C02-4. Package and publish checks on the release build: `dotnet list package --vulnerable --include-transitive` (QRCoder 1.9.0, ZXing.Net 0.16.11 test… | ALV-N030-C02 | S2-P (vulnerable-package check, publish inventory); S2-R |
| L075 | C02-5. Full backend suite after Stage 2: `MfaEnrollmentGateTests`, `MustEnrollMfaMigrationTests` (new), the migration inventory (38), and every class … | ALV-N030-C02 (Stage 2) | S2-B |
| L076 | C02-6. Client after Stage 2: full vitest, build, lint, `tsc` and the full mocked Playwright suite over `RouteGuards`, `App` routes (`/enroll-mfa`), `A… | ALV-N030-C02 (Stage 2) | S2-C; S2-M |
| L077 | C02-7. Real-backend walkthroughs after Stage 2: S48/S52, S14 (Fresh and SetUp) and owner-transfer/recovery in the consolidated run (they now enrol thr… | ALV-N030-C02 (Stage 2) | S2-W; S2-X |
| L078 | N27-S5B-1. Migration `20261202124524_ReversibleNotificationVisibility` (trigger body only: `TR_Notifications_Guard` allows hide and show-again, refuse… | ALV-N027 slice 5 Part B | S2-B; S2-W; S2-G (populated-copy upgrade rehearsal) |
| L079 | N27-S5D-1. Migration `20261202171401_IndexRecallPlanAudit` (AuditLogEntries.EntityType/EventType nvarchar(max) -> nvarchar(100) keeping each column co… | ALV-N027 slice 5 Part D2 | S2-B; S2-W; S2-G (populated-copy upgrade rehearsal) |
| L080 | N27-1. Full backend suite on the final tree `35f475b`: also every ALV-N027 class (accounts and safety, patient appointments, report providers, message… | ALV-N027 | S2-B |
| L081 | N27-2. Client: full vitest, build, lint and `tsc` after `35f475b`; diagnose U-054, U-065 and U-072 before the run | ALV-N027 | S2-C; G3 first |
| L082 | N27-3. Mocked Playwright suite and the slice 2 visual matrix in the consolidated run; watch U-104 (matrix test 7, 390 px dark) | ALV-N027 | S2-M; watch U-104; U-103 five tables in the visual run |
| L083 | N27-4. Real-backend walkthroughs and the accumulated chain on the final tree; watch U-096 (W1 calendar load) | ALV-N027 | S2-W; S2-X; watch U-096 |
| L084 | N27-5. Migrations `AddTemporaryPasswordExpiry`, `AddUserPreferences`, `CodeProviderSpecialties`, `BaselineNameKeyUnique`, `PracticeDateFormat`, `Print… | ALV-N027 | S2-G (populated-copy upgrade rehearsal) |
| L085 | N27-6. Repository checks and leak accounting after ALV-N027 | ALV-N027 | S2-R; S2-L |
| L086 | N33-1. Full backend suite after ALV-N033: also its new classes and every class that signs in, enrols, confirms, verifies or resets MFA, or passes the … | ALV-N033 | S2-B |
| L087 | N33-2. ALV-N033 migration (handoff table, `MfaRecoveryRequired`, guarded `Down`): upgrade on a copy of a populated database; `Down` refused with an ac… | ALV-N033 | S2-G (populated-copy upgrade rehearsal) |
| L088 | N33-3. Client: full vitest, build, lint and `tsc`, and the full mocked Playwright suite over the reset and reissue dialogs, the account list MFA state… | ALV-N033 | S2-C; S2-M |
| L089 | N33-4. Real-backend walkthroughs: `mfa-admin-reset-real-backend` (new) in the consolidated run, with every walkthrough and chain stage that signs in o… | ALV-N033 | S2-W; S2-X |
| L090 | N33-5. Repository checks and leak accounting after ALV-N033 | ALV-N033 | S2-R; S2-L |
| L091 | N29-1. Full backend suite after ALV-N029: also its new classes `LoginThemeScheduleTests`, `LoginThemeRotationApiTests`, `LoginThemeRotationGraceApiTes… | ALV-N029 | S2-B |
| L092 | N29-2. Migration `20261209220618_AddLoginThemeRotation`: upgrade on a copy of a populated database; down path; `RealMigrationInventory` count 48 | ALV-N029 | S2-G (populated-copy upgrade rehearsal) |
| L093 | N29-3. Client: full vitest, build, lint and `tsc`, and the full mocked Playwright suite including the theme schedule editor spec and `e2e/login-presen… | ALV-N029 | S2-C; S2-M |
| L094 | N29-4. Real-backend walkthroughs: `login-theme-rotation-real-backend` (new, own config `playwright.login-theme.config.ts`) in the consolidated run on … | ALV-N029 | S2-W |
| L095 | N29-5. Repository checks and leak accounting after ALV-N029 | ALV-N029 | S2-R; S2-L |
| L096 | N34-1. Full backend suite after ALV-N034: also `PracticeSetupRulesTests`, `PracticeSetupWizardApiTests`, `ExportDomainCatalogTests`, the practice-owne… | ALV-N034 | S2-B |
| L097 | N34-2. Migration `20261210181828_AddPracticeSetupProgress`: upgrade on a copy of a populated database (state NotStarted for an existing practice); dow… | ALV-N034 | S2-G (populated-copy upgrade rehearsal) |
| L098 | N34-3. Client: full vitest, build, lint and `tsc`, and the full mocked Playwright suite over Practice Configuration, the dashboard and the wizard | ALV-N034 | S2-C; S2-M |
| L099 | N34-4. Real-backend walkthroughs: `practice-setup-wizard-real-backend` and `practice-setup-wizard-resume-real-backend` (R02; each new, own config, `-D… | ALV-N034 | S2-R; S2-W; S2-L |
| L100 | N35-1. Full backend suite after ALV-N035: also `StaffProfileInputTests`, `StaffProfileApiTests`, `StaffPhotoTests`, `StaffProfileMigrationTests`, the … | ALV-N035 | S2-B |
| L101 | N35-2. Migration `20261210213811_AddStaffProfileFields`: upgrade on a copy of a populated database (legacy names unchanged, index non-unique); down pa… | ALV-N035 | S2-G (populated-copy upgrade rehearsal) |
| L102 | N35-3. Client: full vitest (after U-110 preflight), build, lint and `tsc`, and the full mocked Playwright suite over Practice Configuration, the owner… | ALV-N035 | S2-C; S2-M; G4 first |
| L103 | N35-4. Real-backend walkthroughs changed but not run: `auth`, `completion`, `patient-flow`, `visit-board`, `calendar`, `schedule`, `owner-transfer-rec… | ALV-N035 | S2-W |
| L104 | N35-5. Repository checks and leak accounting after ALV-N035 | ALV-N035 | S2-R; S2-L |
| L105 | N36-1. Full backend suite after ALV-N036: also its new classes (`AppointmentReplacementTests`, `AppointmentReplacementApiTests`, `AppointmentReplaceme… | ALV-N036 | S2-B |
| L106 | N36-2. Migration `20261211041321_AddAppointmentReplacement`: upgrade on a copy of a populated database (no existing row changed; widened checks accept… | ALV-N036 | S2-G (populated-copy upgrade rehearsal) |
| L107 | N36-3. Client: full vitest, build, lint and `tsc`, and the full mocked Playwright suite over the calendar drawer (replace step, link display, Replaced… | ALV-N036 | S2-C; S2-M |
| L108 | N36-4. Real-backend walkthroughs: `replace-appointment-real-backend` (new, own config `playwright.replace-appointment.config.ts`, `-DatabaseState SetU… | ALV-N036 | S2-W; S2-X |
| L109 | N36-5. Repository checks and leak accounting after ALV-N036 | ALV-N036 | S2-R; S2-L |
| L110 | N31-1. Full backend suite after ALV-N031: also its new classes (`PracticeCalendarTests`, `ConfirmationReminderSettingsTests`, `ConfirmationReminderSch… | ALV-N031 | S2-B |
| L111 | N31-2. Migration `20261211124856_AddConfirmationReminders`: upgrade on a copy of a populated database (settings defaults, seeded opening days, guard t… | ALV-N031 | S2-G (populated-copy upgrade rehearsal) |
| L112 | N31-3. Client: full vitest, build, lint and `tsc`, and the full mocked Playwright suite over Practice Configuration, the notification centre and the n… | ALV-N031 | S2-C; S2-M |
| L113 | N31-4. Real-backend walkthroughs: `confirmation-reminders-real-backend` (new, own config `playwright.confirmation-reminders.config.ts`, `-InjectedCloc… | ALV-N031 | S2-W |
| L114 | N31-5. Repository checks and leak accounting after ALV-N031 | ALV-N031 | S2-R; S2-L |
| L115 | N32-1. Full backend suite after ALV-N032: also its new classes (`LateNoShowSchemaTests`, `LateNoShowSettingsTests`, `LateNoShowJobTests`, `LateNoShowJ… | ALV-N032 | S2-B; G2 first |
| L116 | N32-2. Migration `20261211161237_AddLateArrivalAndNoShow`: upgrade on a copy of a populated database (automatic no-show and fee off, no cutoff; existi… | ALV-N032 | S2-G (populated-copy upgrade rehearsal) |
| L117 | N32-3. Client: full vitest, build, lint and `tsc`, and the full mocked Playwright suite over billing, reports, calendar, visit board, notifications an… | ALV-N032 | S2-C; S2-M |
| L118 | N32-4. Real-backend walkthroughs: `late-no-show-real-backend` (new, own config `playwright.late-no-show.config.ts`, `-InjectedClockUtc 2030-01-14T13:3… | ALV-N032 | S2-W |
| L119 | N32-5. Client guard items: rerun `dateFormatGuard` and `formPresentationGuard` after the preflight resolves U-110 and U-113, expecting 0 failures | ALV-N032 | G4, then S2-C; G4 first |
| L120 | N32-6. Repository checks and leak accounting after ALV-N032 | ALV-N032 | S2-R; S2-L |
| L121 | N32-7. ALV-N032 R02: board-link route (`GET /api/notifications/{id}/board-link`), the board's `?date=` entry and the late-notice time text in the broa… | ALV-N032 | S2-B; S2-C; S2-M |
