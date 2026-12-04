# ALV-N027 slice 6 (configuration, procedures, merge review and wording): closure reconciliation (DRAFT)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-04 (draft)
- **Status:** DRAFT, revision 2 after wrap-up review R01 (CHANGES REQUIRED, 2026-12-04; review file SHA-256 `db4fdb7d…442da`). It is not a closure, and nothing here marks ALV-N027 complete.
  - Part A was reported earlier.
  - Parts B–F remain open for closure review.
  - §5 is filled only by the frozen final verification campaign.
- **Product tree to verify:** local `main` at `5dd675f`, which is 21 commits ahead of `origin/main` (`0c849dc`), checked on 2026-12-04 and checked again at the freeze. Nothing is pushed.
- **Final verification manifest:** `docs/design/ALV-N027_S6_FINAL_VERIFICATION_MANIFEST.md`, revision 2. It is frozen once the owner confirms its SHA-256. It is committed unchanged, together with this draft, in one documents-only freeze commit before the first run (R01 working-tree ruling); this file is changed again only in the closure commit.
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

**Finding survey:** the closure commit adds each item's outcome, with its part and commit, to the slice 6 rows of `ALV-N027_FINDING_SURVEY.md` (rows F-023 to F-028, the O-E rows, and PD-34). None of these rows has an outcome yet.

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
| Addendum 05 R03 | CHANGES REQUIRED | `2b34d83d1676` |
| Addendum 05 R04 | APPROVED FOR IMPLEMENTATION | `b1d435f45dfc` |

## 5. Final verification

**Not yet run.** It is filled in from the frozen manifest, one run each, in the manifest's order and format: the backend table, the walkthrough table, the client table, residue, and the K2 known-failure matching.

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

## 9. Cross-checks to complete in the closure commit

- **Migration inventory:** the `CodeProviderSpecialties` class is in the clone group, and its pin moved from 42 to 43. `RealMigrationInventoryTests` is manifest row 5.
- **Form inventory:** check `ALV-N027_FORM_INVENTORY.md` for the provider form (catalogue select, custom text), the availability Save rule, and the merge review single table. Add or update rows as found, and list them here.
- **Commits:** check that every slice 6 code commit has a PROGRESS.md entry tagged `CC-20261123-q4vn`, and that every review record is committed unchanged.
- **Survey:** add the outcomes listed in §2.
