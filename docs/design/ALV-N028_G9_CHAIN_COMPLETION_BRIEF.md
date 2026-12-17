# ALV-N028 preflight G9: chain completion brief, revision 2 (for owner recheck before any chain code)

Session CC-20261123-q4vn, 2026-12-12. Status: **R02 for targeted recheck.** No chain code is written until this revision is approved. The push stays on hold.

**Answers to review R01.** The owner accepted the four recommended answers:
1. Approve subject to the corrections in this revision.
2. Option A: development runs of up to 45 minutes.
3. Reuse stage 3/4 steps where their assertions prove the obligation.
4. Later owner decisions win, and every difference is listed.

Section 9 lists what changed from R01.

Sources:
- `ALV-N028_PREFLIGHT_PROPOSAL.md` (section 6, group G9)
- `MANUAL_E2E_STABILIZATION_PLAN_R05.md` (section 6: the source map)
- `ALV-N028_BLOCKING_EXCEPTION_MAP.md`
- `docs/stabilization/TRACKED_EXCEPTIONS.json`
- the owner decision records cited per step in the manifest

## 1. What G9 delivers

1. Chain stages **2 and 5 to 14**. Stages 0, 1, 3 and 4 exist; they are checked again against the current product (section 5).
2. **A tagged step for every one of the 22 release-blocking findings.**
   - 3 are already tagged: F-021, F-037 and F-155, all in stage 1.
   - **19 are not yet tagged, F-014 included.** R01's "19 plus F-014" was wrong.
3. **An expected-step manifest**, and a runner that refuses any run that does not match it (section 3).
4. **Diagnostic runs**, each approved separately, giving the qualifying proof per entry. They are never final evidence.

G9 closes no register entry. That remains the separate G7 closure commit.

## 2. The expected-step manifest (the test contract)

**Files**, in `docs/design/evidence/ALV-N028/g9/`:

| File | What it is |
|---|---|
| `ALV-N028_G9_CHAIN_MANIFEST.json` | The contract. 356 R05 rows; 184 steps. sha256 `345c401b54a7437c41c484ab99555b5cb5ee479e31d4b6a61ad0e16c99844720` |
| `build_chain_manifest.py` | The deterministic generator. Three builds gave the same bytes |
| `manifest_overrides.json` | The hand decisions: tags, superseded rows, approved additions, planned steps |

The manifest records the R05 file hash and the overrides hash it was built from.

**What each step carries:**
- a stable unique `stepId`, `S<stage>.<nnnn>`;
- its numeric `stage`;
- `sourceId`: the R05 case or raw-log line, which the test title starts with;
- `sourceRows`: every R05 row the step proves, consolidated rows included;
- `assertion`: the R05 assertion, or the revised one with its `decisionRefs`;
- `findingIds`, with a per-finding assertion and acceptance reference;
- `status`: `EXISTS_VERIFY` (an existing test, checked again) or `TO_BUILD`.

**Every one of the 356 R05 section-6 rows has exactly one disposition:**

| Disposition | Rows | Meaning |
|---|---|---|
| STEP | 153 | the row has its own step(s) in each stage it names |
| CONSOLIDATED | 170 | a raw-log segment row whose "Covers" cites built case steps; it is listed in those steps' `sourceRows`, with ranges such as "Step 125-127" and "E1 to E9" resolved |
| SUPERSEDED_BY_DECISION | 12 | the R05 expectation was replaced by a later owner decision; the row keeps a step or consolidation with the revised assertion and the decision reference (section 4) |
| REGRESSION_OWED | 12 | R05 type REGRESSION (6.2 14.a-d, Step 147, L105, L1071, and four REGRESSION + BROWSER cases). They are owed by the regression suites, not the chain. Where a chain step also exists (1.10), it is kept |
| CROSS_CUTTING_HARNESS | 2 | 14.e (no stack trace, SQL error, raw code or patient name in a URL) and 14.f (timing budget): checked by the harness on every step, not by one step |
| MANUAL_ONLY | 1 | 14.g "reads or looks right" (R05 6.5) |
| NOT_APPLICABLE | 6 | analysis notes, headings and an empty placeholder in the raw log (R05's own N/A rows) |

**Lower-level substitutions** (R05 6.7) are attached to their step as `substitution`, saying what the lower level cannot observe and which browser step covers it. Nothing is claimed without its browser half.

**Steps by stage:**

| Stage | Steps |
|---|---|
| 0 | 9 |
| 1 | 16 |
| 2 | 23 |
| 3 | 14 |
| 4 | 7 |
| 5 | 14 |
| 6 | 9 |
| 7 | 18 |
| 8 | 5 |
| 9 | 16 |
| 10 | 14 |
| 11 | 12 |
| 12 | 4 |
| 13 | 19 |
| 14 | 4 |

The 10 existing steps that have no R05 row of their own are kept as `approval`-referenced additions:
- S-09a to S-09d (ALV-N034);
- C-01 (PD-32);
- B-01 and B-02 (ALV-N029);
- F-021 and F-037;
- the 3.00 setup step.

Two planned steps are added the same way: F-014 (stage 1) and F-103-dx (stage 6).

**The generator refuses to write a manifest when:**
- a row has no disposition;
- a CHAIN row has no step;
- a consolidation target has no step;
- a superseded row has no decision reference;
- a step id is duplicated;
- stages are out of numeric order;
- a blocking finding has no tagged step.

**How the manifest changes.** Each stage commit replaces its `TO_BUILD` steps with the built ones in the same diff. The ids stay; the order of its own steps may change; the change is listed. A stage may never move steps across stages, drop a source row, or weaken an assertion. Any of those needs a reviewed brief change.

## 3. Runner enforcement (built first in G9, before any new stage)

**File naming and discovery.**
- Spec files become zero-padded: `stage-00.spec.ts` to `stage-14.spec.ts`. A long stage is split into `stage-07a.spec.ts`, `stage-07b.spec.ts` and so on. Lexical order then equals numeric order: `stage-10` can no longer run before `stage-02`.
- The existing four files are renamed in one commit with no content change.
- `-OnlyStage 7` filters `stage-07[a-z]?\.spec\.ts`, so it includes every substage.
- The config keeps `workers: 1` and `fullyParallel: false`.

**A new check, `Assert-ChainManifest`**, part of `Build-ChainEvidence.mjs`. It compares the Playwright JSON report with the manifest, by the source id at the start of each title plus the stage file. Each of the following makes the run red, with the cause named:
- a manifest step missing from the report;
- a duplicate step;
- an extra step not in the manifest;
- a step out of manifest order;
- a skipped, failed, interrupted or not-run step;
- a `test.fail()` (expected failure) or any "expected" status other than passed;
- an empty report, a partial report, or no report.

A tagged step that fails is reported as `TRACKED_EXCEPTION` while its entry is OPEN, and as `FAIL` once its entry is closed. The existing G7 rule is unchanged.

**Certification rule.**
- A run counts as uninterrupted, full and certifiable only when all of these hold:
  - `onlyStage` is empty;
  - `resumed` is false;
  - every manifest stage from 0 to 14 ran in one process;
  - the run used one database, one document store, one configuration, one injected clock and one evidence folder;
  - the manifest hash in the evidence equals the committed manifest's hash.
- Strict mode (`-RequireNoBlocking`) refuses any other run.
- An `-OnlyStage` run is labelled `PARTIAL` in its evidence and is never qualifying.

**Negative controls.** These are fast `node --test` cases on recorded or synthetic reports, so they need no chain run. Each case must turn the result red:
- a missing step;
- a duplicated step;
- two steps swapped;
- `stage-10` reported before `stage-02`;
- a skipped step;
- a `test.fail()` step;
- an empty or partial report;
- an unknown finding id in a title;
- a tagged step that fails, both with its entry open and with its entry closed;
- an `-OnlyStage` or resumed run offered as strict certification;
- a manifest hash mismatch.

## 4. Corrected acceptance (later owner decisions win)

Each item below is in `manifest_overrides.json` with its decision reference. The R05 text it replaces is kept beside it.

| Item | R05 / R01 wording | Contract now (decision) |
|---|---|---|
| **F-103** (6.04, L508, L526; new step F-103-dx in stage 6) | completion against a finalized encounter is refused | **Two parts.** (1) Stage 7, 6.04: completion, adoption and append-only completion amendment attributed to the same patient's **finalized** encounter are **accepted**; the encounter's narrative, sections and provenance read back unchanged; another patient's encounter is refused. (2) Stage 6, F-103-dx: creating or re-linking a diagnosis to the finalized encounter returns 409 `encounter_finalized` and writes nothing; the picker lists only non-finalized encounters. (ALV-N022 OD-06 amended 2026-11-17; ALV-008-C01 D6.) The G7 map's short scope-matrix wording is reconciled to this before F-103 closes |
| **PD-24 / Q-5cl** (stages 13 and 10) | (B) expected value from the fixture; PD-24 open | PD-24 is decided. manager1 has the Office Manager defaults: ViewDocuments, ManageDocuments and ViewSignedForms, but **not** ViewClinicalDocumentation. So manager1 lists, opens, downloads and manages **non-clinical** documents. **Clinical** documents, and documents in an unclassified category (default clinical), are not listed, and their content is 403 through the API. ManageDocuments gives no way round this. Reads are audited, and signed forms keep their own rules. (A) the read-only matrix and the delegation scenario are as in R05. (PD-24; ALV-N026 OD-2, OD-9, OD-10.) No new permission rule |
| **F-221** (Step 159, L1328) | warns or is refused | A past target date is saved **only after the confirmation**; without it nothing is saved. Once saved, the item shows **Overdue**, is visibly unlike a booked appointment, and the unscheduled follow-up **stays open**. (ALV-N023 PD-15) |
| **F-185 / F-188** (L1175; Step 125-127) | planned date does not book | A target date never books and never closes the follow-up. Only a live linked appointment does. A blank date is "no target date". Clearing a date and unlinking need a reason and are recorded. (ALV-N023 DR-1, PD-15) |
| **F-014** (new stage-1 step after 13.05) | sign-in with the API down | With the runner's API stopped, sign-in shows the unreachable message, never "Invalid username or password.", and signs nothing in; after the restart the sign-in works. The live 500 versus unreachable distinction is a mapped lower-level substitution (`loginOutcome.test` 500 proxy, 500 API, network and abort cases; `LoginPage.test` F-014 cases), because a live 500 would need a product fault hook. (ALV-N020 acceptance) |
| **F-111** (L612) | medication order | The encounter's medication change appends a chart version or event carrying that encounter's id and its own recorded time. The finalized encounter's provenance shows it and never changes afterwards. (ALV-N022 OD-02) |
| **F-114** (7.08) | receipt issued once | A second receipt for the same payment is refused with `receipt_exists`, naming the receipt, and creates nothing. A replacement names the latest receipt, needs a reason, gets the next number, supersedes the first and is audited. A replaced receipt cannot be replaced again. Statements are never replacements. (PD-17; ALV-N024 acceptance) |
| S-09 (stage 0) | admin created once | Covered by the existing S-09a to S-09d fixture steps: sign-up and the old bootstrap were removed by ALV-N034 |

Every other tag's per-finding assertion and acceptance file is in the manifest:
- F-053 is tagged on two existing 3.12 steps;
- F-059 and F-063 on the role step;
- F-065 on the checkout step;
- F-061 on the reassignment step;
- F-071 on 3.11;
- F-078, F-084, F-085, F-086, F-107 and F-118 on their own source rows.

Where an existing step asserts only part of an obligation, the manifest says ADD. The missing assertion is added to that step; a title tag alone never closes a finding. If a decision conflicts and no approved rule settles it, it comes back to you, and approval is not inferred.

## 5. Build and run order

1. **Harness first:** the zero-padded rename, `Assert-ChainManifest`, the certification rule and its negative controls. Fast checks only.
2. **Re-verify stages 0 to 4** against the current product (ALV-N034 account bootstrap, scheduling and visit changes), and add the stage 0/1/3/4 manifest gaps: F-014, the D and E rows, and the F-061 and F-071 ADDs. One development run: 0-4.
3. **Stage 2**, before anything later runs on an accumulated prefix. Development run: 0-2.
4. **Stages 5 to 14, in numeric order.** Helpers can be prepared in groups (for example 5-6-7 together), but each development run covers the full prefix 0..N in order.
5. Between development runs, use the fast checks: `tsc`, the manifest generator, `node --test` harness cases and the static list of titles against the manifest. Related edits are grouped, so a run is not repeated for a trivial edit.

## 6. Runs and estimates

| Kind | Rule | Estimate |
|---|---|---|
| Development runs (owner answer 2) | Up to 45 minutes each, without asking. Each records the selected stages, the source SHA, the expected and actual duration and the result. Each has a timeout and is stopped and cleaned up at a safe boundary if it overruns. A run expected to exceed 45 minutes is asked for first. Labelled PARTIAL; never qualifying | About 12 to 18 runs, roughly 6 to 9 hours of machine time in total (prefixes grow from about 15 to about 45 minutes) |
| Qualifying diagnostic runs | Full stages 0-14 from empty, non-strict, with the 22 entries OPEN. **Each approved separately** | 45 to 90 minutes each; 2 to 3 runs; 2 to 4.5 hours |
| Final certification | Stage 2 of the release protocol (strict, frozen) | Not in G9 |

Work estimate: 6 to 10 working days (low confidence, unchanged). The approved file rule applies: 600 lines at most. Long stages are split into substages, which the manifest and runner support (section 3).

## 7. What stays the same

- G9 changes no product code. A defect a new step finds is logged and brought to you.
- No walkthrough file changes.
- No database seeding: each stage builds its data through the product.
- The G7 closure, the G8 exit gate and the Stage 1/2 protocol follow G9 unchanged.

## 8. Decision requested

Approve R02 (the manifest contract, the enforcement in section 3, the corrected acceptance in section 4, and the order and run plan in sections 5 and 6) so that G9 can start with the harness step.

## 9. Changes from R01

| R01 finding | Where answered |
|---|---|
| 1. Completeness and order | Sections 2 and 3: a machine-checkable manifest of all 356 R05 rows; zero-padded discovery; `Assert-ChainManifest`; the certification rule; 13 negative controls |
| 2. Outdated criteria | Section 4: F-103 (OD-06 amended), PD-24 decided, F-221 (PD-15), F-014 (500 distinction mapped), F-111 (OD-02), F-114 (PD-17), S-09 (ALV-N034) |
| 3. Scope, order and estimates | Section 1: 19 untagged including F-014. Section 5: harness, then stages 0-4 re-verified, then stage 2, then 5-14 in order. Section 6: development and qualifying runs estimated separately; the 600-line rule |
