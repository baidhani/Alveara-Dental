# Pre-N013 release candidate: freeze-readiness record R01 (draft for independent review)

**Status:** draft. **Not a freeze record.** No candidate has been frozen, no window has run, no expectation, plan, contract or historical evidence file has been changed, and the accumulated chain and the integrated regression have not been run.
**Proposed candidate source:** `8361b154b5b1ee1fe8830821619e2f7193ce0487` (`origin/main` = local `main`, the PR #6 merge; verified after `git fetch` on 2026-12-20; the remote has not moved).
**Date:** 2026-12-20 · **Session:** CC-20261219-usk5
**Convention followed:** `docs/design/evidence/ALV-N028/stage1/FREEZE_READINESS_BACKEND_BATCHES.md` and `FREEZE_RECORD_R26.md` (readiness first, then a freeze record whose commit is the candidate). This record sits in its own folder so that every ALV-N028 / R26 file stays untouched.

---

## 1. Owner decisions recorded (owner order of 2026-12-20)

- **Selected pre-N013 scope:** ALV-N038, ALV-N042, ALV-N037, ALV-N039 Phase A and ALV-N039 Phase B.
  - **Deferred:** Patient Summary and the Clinical notes count.
  - **Outside scope:** the Billing balance badge and a new summary endpoint.
- **O-1:** a full R26-style integrated regression, **including the entire accumulated chain**.
- **O-2:** the owner's final manual E2E runs **after** the automated regression passes, **on the same candidate**.
- **Release-entry sequence** (EP-REL, plan line 3717; owner release order, ledger line 404):
  1. freeze;
  2. Window 1 PASS;
  3. Window 2 PASS (it includes the chain);
  4. independent review of the run;
  5. the owner's final manual E2E on the same candidate;
  6. the owner's explicit release-transition clearance;
  7. only then ALV-N013 implementation.

  ALV-N013's own high-risk, two-stage regression is a separate, later obligation (`.alveara/reviews/ALV-N013-BRIEF/REVIEW-REQUEST-R02.md` section 3) and is not discharged by this run.

## 2. The candidate

- `8361b154` contains exactly the five merged pre-release changes on top of `f3800c07` (PR #1, the published R26 snapshot): PR #2 N038, #3 N042, #4 N037, #5 N039 A, #6 N039 B.
- **Changed since `f3800c07`** (checked in Git): `src/alveara-client/src/**` (62 files), `src/alveara-client/e2e/**` (21 files incl. `support/shellMenu.ts`), `src/alveara-client/chain/stage-08.spec.ts` and `stage-13.spec.ts`, plus `.alveara/`, `docs/` and `PROGRESS.md`.
- **Not changed:** `src/Alveara.Api`, `src/Alveara.Api.Tests`, `src/Alveara.Api.TestSupport`, `src/Alveara.Api.ChainHost`, `scripts/`, `tests/`, migrations, `build/`, `package.json`/lock. No Playwright config was added or removed.
- **R26 lineage caveat:** R26's candidate `72161ecd…` and its approved implementation `9e580f1` are **not in this repository**. The public history is the sanitized snapshot `d94de42f` (PR #1); the originals are in the private archive, which stays untouched. Per the publication map (`docs/publication/ALV-N028_R26_PUBLICATION_MAP.json`), the snapshot differs from the private tree only in sanitized docs, one reduced TRX test fixture and two help lines of `Invoke-Stage2Window.ps1`. This matters for the environment pins (section 5, finding E-a).
- **What will actually be frozen:** as in R26, the candidate is the commit that adds the freeze record. Its parent will carry the regenerated expectations (section 5). The product paths of the frozen candidate must be byte-identical to `8361b154`, and E1 will prove it. The frozen SHA is therefore **not** `8361b154` itself. **Decision FR-1:** accept this, or require a different arrangement.

## 3. Coverage map: the owed rows → the plan → the ledger

The plan is `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` (135 steps; W1 34, W2 101). The owed rows are in `.alveara/PROGRAM_REGRESSION_LEDGER.md` lines 402-436.

| Ledger row | Plan steps that discharge it | Notes |
|---|---|---|
| N38-1, N42-1, N37-1, N39-1, N39-4 (client: full Vitest, `tsc -b`, oxlint, production build, mocked Playwright) | W1: C-1..C-5, BUILD-1, BUILD-2; W2: M (mocked, 262), F-firefox/F-msedge/F-chrome, V-1 | C-5's expectation is stale (section 5) |
| N38-2 (`treatment-plans-complete`, `treatment-plan-integrity`, `treatment-plans`, neighbours) | W2: W60, W59, W61 and the neighbours `completion*`, `finalized-encounter`, `diagnoses*`, `billing*`, `patient-export-package` (W36); V-2 `slice2-matrix` | W60's expectation is stale (12 → 13 tests) |
| N42-2 (`prescription-workflow`, `prescriptions`, `a3-display`; chain stages 8 and 13) | W2: W47, W48, W01; **X** (the full chain) | W47 15 → 20; W48 10 → 8 with renamed titles; W01 unchanged |
| N37-2 (`safety`, `encounter-chart`; chain stages 5 and 11) | W2: W53, the `encounter-chart` W step; **X** | W53 11 → 16 |
| N39-2 (`patient-workspace`, `patient-registration`, **every walkthrough that opens a sidebar group**) | W2: W63, W39, and all of W01-W63 (the whole set runs) | W63 16 → 20; W39 unchanged |
| N39-5 (`patient-workspace`, `prescription-workflow`, `follow-ups`, `prescriptions`, `safety`, billing) | W2: W63, W47, the follow-ups step, W48, W53, the billing steps | as above |
| "the accumulated chain" (N38-2, N42-2, N37-2, N39-2, N39-5) | **W2 step X**: `scripts\Invoke-AccumulatedChain.ps1 -RequireNoBlocking`, all 209 records S00-S… in one uninterrupted run | X runs after G and before `build-identity-end` |
| Backend (no backend change; owed as part of "the integrated regression") | W1: B-list, B01-B07, B-union | inventory expected unchanged at 7,665 (section 5) |
| N38-3, N42-3, N37-3, N39-3, N39-6 (manual) | not in the plan: the owner's final manual E2E (section 8) | |

**Stages 8 and 13** (N42-2):
- They are covered only by **X**, in Window 2.
- Their step identities are unchanged: stage 8 has 5 ids (`S08.0010`-`S08.0050`) and stage 13 has 19, which equal X.json's 5 and 19 records. The edits change only the URL and tab assertions (4+5 lines).
- They have never been run since the change. They are run here for the first time, inside the uninterrupted chain.
- Stages 5 and 11 (N37-2) are unchanged and run in the same X step.

## 4. Order, timing and caps

The backend-first, two-window order is kept unchanged: **Window 1** runs environment, repository, client, build and backend B01-B07; **Window 2** runs the mocked suites, walkthroughs, G and X. Window 2 starts only after Window 1 PASS on the same candidate and plan, with `-FirstWindowFolder`.

| | Plan estimate (generated) | Plan cap | R26 actual | Proposed planning figure for this candidate |
|---|---|---|---|---|
| Window 1 (34 steps) | 291 min | 749 min; each B batch 90 min | 158 min (07:18-09:56) | **about 2 h 40 min - 2 h 55 min** |
| Window 2 (101 steps) | 192 min | 1,043 min; each W 10 min; X 60 min | 90 min (09:56-11:26) | **about 1 h 35 min - 1 h 50 min** |
| Total | 483 min | | **4 h 8 min** | **about 4 h 15 min - 4 h 45 min**, plus about 30-45 min of preflight on the day |

- The planning figure is **R26 plus increments, not measured on this candidate.** The backend is unchanged. The client and walkthroughs gained about 90 Vitest tests and 15 walkthrough tests; the walkthrough tests are a few seconds each.
- **The caps are proposed unchanged:** the 90-minute backend batch caps, 10 minutes per walkthrough and 60 minutes for X. R26's largest batch was B05 at 1,519 s, against a 90-minute cap.
- Machine conditions as for R26: an idle machine, no other runs on port 5072, and progress reported every 10 minutes.

## 5. Expectations, pins and inventories against the candidate

**Method:**
- **Checked-in comparison:** Git diffs and hashes.
- **Read-only listing**, run this session with no test executed:
  - `npx playwright test --config <cfg> --list --reporter=json` for the 19 walkthroughs whose spec changed;
  - the mocked listing;
  - `npx vitest list`.
- The listings were written only to the session scratchpad. **Still needs a fresh build or run:** marked as such below.

| Item | Status | Basis | Action before freezing |
|---|---|---|---|
| **E-a. `environment.json` `approvedImplementation` = `9e580f1`** | **will FAIL** | the commit does not exist in this repository (`git cat-file`). `CheckEnvironment.mjs` lines 39-43 diff the product paths from it | re-pin to `8361b154` as the approved implementation, so the product-path diff must be empty and the 27 R26 `authorizedProductExceptions` become unnecessary. This requires a new pins file (section 6) |
| E-b. `committedSha256` | ledger **DIFF**; the other 3 OK | hashes at `8361b154`: `TRACKED_EXCEPTIONS.json`, the G9 chain manifest and `build/pdf-engine.manifest.json` equal the pins; `.alveara/PROGRAM_REGRESSION_LEDGER.md` differs (N38-N39 rows) | pin the ledger hash at the candidate, computed after the last ledger edit before the freeze |
| E-c. Tool versions | **Edge and Chrome DRIFTED** | pinned Edge 159.0.4402.55 → installed 159.0.4402.72; Chrome 159.0.8154.107 → 159.0.8154.112. Matching: .NET SDK 11.0.101, dotnet-ef 10.0.12, Node v24.19.0, npm 11.17.0, Playwright 1.63.0 (browsers chromium-1243, headless-1243, firefox-1543), Vitest 5.0.2, SQL Server 17.0.1165.4 Express, Windows 11 Pro 10.0.26300 | re-pin to the installed versions, and hold browser updates from the pin until Window 2 ends (**decision FR-3**) |
| E-d. `registerCounts` (`CLOSED: 22`) | unchanged | `TRACKED_EXCEPTIONS.json` hash equal | none |
| **C-5** Vitest (235 files / 3,025 tests) | **STALE** | `vitest list` shows 239 files; the N039 PB-R01 full run was 3,116/3,116 before the review fix added tests. `vitest list` (2,496) under-counts expanded cases, so it is not an inventory | regenerate from one **green full Vitest run** on the candidate (`BuildStage2Expectations.mjs vitest`); the count is unmeasured until then |
| **W47** prescription-workflow | **STALE** 15 → 20 (+5) | listing | regenerate (`ListWalkthroughExpectations.mjs --only W47`, which refuses to overwrite, so section 6 applies) |
| **W48** prescriptions | **STALE** 10 → 8 (+5 / −7 titles) | listing | regenerate |
| **W53** safety | **STALE** 11 → 16 (+5) | listing | regenerate |
| **W60** treatment-plans-complete | **STALE** 12 → 13 (+1) | listing | regenerate |
| **W63** patient-workspace | **STALE** 16 → 20 (+4) | listing | regenerate |
| W01, W04, W06, W09, W10, W11, W36, W37, W38, W39, W49, W54, W59, W61 (spec changed) | identities **equal** | listing: same counts, no title added or removed | none; re-listed in preflight P6 |
| Other W steps, V-2, F-*-Wnn | no spec change | Git | re-listed in preflight P6 |
| M mocked (262) | identities **equal** | listing 262; no title added or removed (`system-status.spec.ts` changed in body only) | none (M is a run-kind expectation; its pass is proven in the window) |
| F-firefox/F-msedge/F-chrome, V-1, R-5 | no source change to their specs except `system-status.spec.ts` (body only) | Git, the M listing | none |
| R-1 (58), R-2 (194) | no change under `tests/` | Git; repository checks 251 pass / 1 skip at `8361b154` (Phase B closure) | none |
| B-list (7,665), B.json, `backend-partition.json` (B01-B07) | expected **unchanged** | no change under the backend or test projects since `f3800c07` | **needs a fresh build + `dotnet test --list-tests`** in preflight P4 to prove 7,665 and the partition |
| X chain (209 records, manifest `79963a7b…`) | identities **equal**; manifest hash equal | Git: step ids in stages 8 and 13 unchanged; manifest pin OK | none; X proves the run |
| G-rehearsal | unchanged | no migration or rehearsal file changed | none |
| `walkthrough-skips.json` (W02/W03/W55/W56) | specs unchanged | Git | each named title re-checked by the listing in P6 |
| `stage2-plan.json` | contract-generated; no 64-hex pins inside | `BuildStage2Plan.mjs` reads `ALV-N028_STAGE1_CONTRACT.md` section 3.9 | unchanged step list; only the expectation paths move (section 6) |

## 6. Keeping R26 untouched while regenerating

The tooling hard-codes `docs/design/evidence/ALV-N028/stage1/expectations` in:
- `BuildStage2Plan.mjs` line 14, and hence every `expect` path in the plan;
- `CheckEnvironment.mjs` line 78;
- `ListWalkthroughExpectations.mjs`, which also refuses to overwrite.

There are two ways to proceed. **Decision FR-2:**

- **(A) Regenerate in place** in the ALV-N028 folder. R26's versions survive in Git history (`f3800c07`) and in `FREEZE_RECORD_R26.md`'s hash table. There is no script change, but the R26 files would no longer be the files on `main`.
- **(B, recommended) A new expectations folder** `docs/design/evidence/RC-PRE-N013/expectations/`:
  - seeded by copying the R26 files and then regenerating only the stale ones (C-5, W47, W48, W53, W60, W63, `environment.json`);
  - plus a small, reviewed tooling change: an `--expectations <dir>` / `--plan <path>` option in `BuildStage2Plan.mjs`, `ListWalkthroughExpectations.mjs` and `CheckEnvironment.mjs`, defaulting to today's paths so that R26 behaviour is unchanged;
  - the selftests to prove both;
  - the plan written to `docs/design/evidence/RC-PRE-N013/stage2-plan.json` and passed to the driver with `-Plan`, which already exists;
  - an `-OutRoot` of its own (for example `…\Temp\rc-pre-n013-stage2`).

  `scripts/` is an allowed changed prefix, so E1 accepts it.

## 7. Preflight checks before any official window

All must pass on the clean candidate commit. Each is under 10 minutes unless stated.

| # | Check | Pass condition |
|---|---|---|
| P0 | `git status`, `git rev-parse HEAD`, `git fetch` | clean tree; HEAD = candidate; `origin/main` unchanged since the readiness review |
| P1 | product-path identity: `git diff --quiet 8361b154 <candidate> -- <productPaths>` | exit 0 |
| P2 | `CheckEnvironment.mjs` with the new pins | all checks pass (R26 had 55) |
| P3 | `BuildStage2Plan.mjs --check` (with the FR-2 paths) and `build_stage1_coverage.py --check` | plan equals the contract generation; coverage current |
| P4 | `dotnet build`, then `dotnet test --no-build --list-tests`, and `Evaluate-Stage2` step B-list; `BuildBackendBatches.mjs check` on the partition | 7,665 cases = frozen inventory; partition sound (about 3-5 min) |
| P5 | a full green Vitest run → C-5 regenerated; `tsc -b`, oxlint, production build | no failure, flake or unexpected skip (the generator refuses a red source; about 3-4 min) |
| P6 | `ListWalkthroughExpectations.mjs` for every W step, V-2 and the F-*-Wnn runs into the new folder; diff against R26 | only W47, W48, W53, W60 and W63 differ; every `walkthrough-skips.json` title still exists (about 5-8 min) |
| P7 | the evaluator self-tests (`scripts/stage2/selftest`) and `node --test tests/*.test.mjs tests/stabilization/*.test.mjs` | all pass (about 2.5 min); includes R-1/R-2 identity |
| P8 | `Evaluate-Stage2` against the regenerated expectations, offline, using the P5 Vitest JSON and the P6 listings as reports | C-5 and the five W expectations evaluate as PASS on their own sources, so a mismatch shows before a window starts |
| P9 | `Invoke-Stage2Window.ps1 -Window 1 -Candidate <sha> -Plan <plan> -DryRun`, and the same for Window 2 | the steps resolve, the paths exist and the tokens fill |
| P10 | browser updates held (FR-3), port 5072 free, no other test run, enough disk under Test-Data | recorded in the freeze record |

**Failures:**
- **Before a window:** a failed preflight check is fixed and re-checked; no official run starts until all pass.
- **In a window:**
  1. The driver stops at the first step that does not pass; the window folder, its TRX and JSON reports and the verdict are kept.
  2. The failure is diagnosed with a focused run of that test class or spec on the same candidate (10 minutes or less, no permission needed), plus the leak and cleanup checks.
  3. The cause is classified as product, test, expectation or environment.
  4. A product or test fix is a new commit, which means a new candidate and a new freeze record. It is proven first by the focused check and, for a backend batch, by a diagnostic run of the affected batches with the official runner (the R26 U-148 pattern).
  5. An environment-only failure re-runs the unchanged contract.
  6. Every official retry needs the owner's Go. A failure in Window 2 after a candidate change means Window 1 runs again, because both windows must be on one candidate.

## 8. Final manual E2E (the owner's; carried forward unchanged, not executed here)

**Source script:** `docs/design/MANUAL_E2E_STABILIZATION_PLAN_R05.md` (N37-3's "step 4.06" is that plan's numbering), plus the reworded rows below.

| Row | Steps (ledger wording, summarised; the ledger text is authoritative) |
|---|---|
| **N38-3** | treatment plan: Versions and Activity tabs; Patient copy in the plan header returns to the previous tab; Plan details; all plan actions in the header; **phone-width arrow-key tabs, Enter, focused tab visible**; a failed Activity/Versions load retries on re-selection |
| **N42-3** | Prescriptions → New prescription / Continue draft; the quick-entry message; draft URL `/drafts/...` survives reload; the old `/prescription-composer` bookmark lands on the list; Hygienist draft link → list; another patient's draft → refusal message; focus on the new record after Finalize; **390 px keyboard pass** (nothing focused hidden; reach "I have read the changes" and the own-words box); Amend then navigate away |
| **N37-3** | step 4.06 split into Alerts / Clearances; tab counts match the strip and follow a resolve; refresh keeps Clearances; Back leaves Safety; "Open safety details" → Alerts; **arrow keys and Enter/Space**; **390 px pass** with no sideways scroll and focus never under the status line |
| **N39-3** | **the actual 200 % browser zoom on patient Details and the sidebar**; the Details layout; focus after Save; Reactivate focus by keyboard; sidebar groups, toggle and current-page marker |
| **N39-6** | **the actual 200 % browser zoom on the sub-tab strip and count pills**; Grouped and All tabs at 1440 and 390 px, light and dark; counts update without a reload after completing a follow-up and finalizing a prescription, **with tab names read unchanged by a screen reader**; a multi-digit count on one line; Hygienist sees Prescriptions with no count, FrontDesk has none |

**What the owner will need once the automated candidate passes:**
- **A build:** the candidate's own published build. The window's `build-identity` records which build was tested; the E2E uses a build with the same identity.
- **A data set:** a fresh run-owned synthetic database at the candidate (never AlveraDev), seeded with the R05 roles: Dentist, Hygienist, FrontDesk, OfficeManager, Billing and an Administrator. **Decision FR-4:** which seed: the dev seed script, or a database left by a chain-style seed.
- **Browsers** at the pinned versions; a desktop window at 1440 px and a 390 px viewport; light and dark themes; the **browser's real zoom set to 200 %**; a screen reader (Narrator or NVDA).
- A printed or on-screen copy of the R05 steps with the reworded rows above.
- A place to record results.

## 9. What must be resolved before the freeze can be authorized

1. Independent review of this readiness record.
2. **FR-1:** the frozen SHA is a commit on top of `8361b154` (expectations plus freeze record), with the product paths proven identical.
3. **FR-2:** in-place regeneration (A) or a new folder plus a tooling option (B, recommended; B is a small script change that needs its own review before the freeze).
4. **FR-3:** re-pin Edge/Chrome to the installed versions and hold browser updates until Window 2 ends.
5. **FR-4:** the manual-E2E data set (needed after the run, not before the freeze).
6. Preflight P0-P10 all pass on the candidate. This is owed and not run in this pass, except the read-only listings in section 5.
7. The owner's explicit Go for the freeze and for Window 1, and Window 2 only after Window 1 PASS. Estimated at about 4 h 15 min - 4 h 45 min of machine time.

Raw listings from this pass are in the session scratchpad only, and nothing from it is committed. `.colaberry/`, the private archive and the backup are untouched.
