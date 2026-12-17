# ALV-N028 Stage 1: integrated frozen regression contract, revision 2 with the pre-freeze corrections C1-C3 (approved for freeze)

- **Story:** ALV-N028 (plan item 65, post-Gate-E stabilization exit). Status stays PLANNED; this contract claims no acceptance.
- **Authority:** preflight approved (review `.alveara/reviews/ALV-N028/PREFLIGHT-HANDOFF-R02.md`). Revision 1 (b4601e9) was reviewed CHANGES_REQUIRED FOR FINAL FREEZE; the owner approved D1-D4 and the pre-freeze work on the review's terms (`.alveara/reviews/ALV-N028/STAGE1-CONTRACT-R01.md`). This revision answers that review: F-1, F-2 and F-3 are built, committed and proven (section 2); every component is now a step of a generated, checked plan run by a driver and judged by an evaluator. Revision 2 was reviewed APPROVED FOR FREEZE subject to C1-C3 (`.alveara/reviews/ALV-N028/STAGE1-CONTRACT-R02.md`); the corrections are in this text and recorded in `docs/design/evidence/ALV-N028/stage1/R02_CORRECTIONS.md`. No further review is required.
- **What this is:** the contract for the one Stage 2 run. It fixes the candidate, the pinned inputs, every component with its exact command, expected discovery and outcome, the order, the windows, the cleanup controls, the stop rules and the evidence. It maps every obligation to a component.
- **What this is not:** a Stage 2 run, a release certification, or authority to push. No test in this contract has run as a Stage 2 component; the representative driver window and the rehearsal acceptance runs are tool validation only. Stage 2 starts only after this revision is approved and the freeze record (section 1.3) is committed, and then only on the owner's Go for each window (section 5).
- **Session:** CC-20261123-q4vn. **Prepared on:** tools commit `877917a` plus this revision's records commit; product code identical to implementation `9e580f1` (proven by S2-E on every window).

## 0. Decisions

| # | Decision | Status |
|---|---|---|
| D1 | Scope, serial windows and order | Approved in principle by the owner (R01 review); final approval is this revision's review |
| D2 | F-1 `goBack({ waitUntil: "commit" })` | Done, 7c8ca07 (section 2) |
| D3 | Option A, real populated rehearsal | Done, F-2 (section 3.11); the 45-minute allowance was not needed (each complete run took 90 to 97 s) |
| D4 | Driver, evaluator and leak tooling | Done, F-3 (sections 3 and 6) |
| **R02** | **Approve this revision for the freeze** | Requested from the independent reviewer |
| **W1-W3** | **Owner Go per window** (section 5): one approval per window, not per component | Requested after R02 approval and the freeze record |

## 1. Candidate and pinned inputs

### 1.1 The candidate rule

The candidate is one commit for both windows: one integrated attempt on the same frozen source, not two unrelated runs (two-window order, owner approval in principle 2026-12-16; the earlier three-window order is superseded). Checked mechanically at the start of each window (S2-E, environment check) and by every backend batch (Invoke-BackendBatch.mjs refuses unless HEAD is the candidate).
1. `HEAD` equals the candidate passed to the driver, and `git status --porcelain` is empty (only `Test-Data/` is excluded, locally).
2. `git diff --quiet 9e580f1 <candidate> -- <productPaths>` exits 0. The product paths are those in `environment.json`: `src/Alveara.Api`, `src/Alveara.slnx`, the client `src`, `public`, `index.html`, `package.json`, `package-lock.json`, `vite.config.ts`, the three `tsconfig` files, `.oxlintrc.json`, and `build`. **Authorized exception (owner Option A, 2026-12-14):** the client `package.json` and `package-lock.json` (react-router and react-router-dom 7.18.4 to 7.18.7, which fixes GHSA-2rq8-3rm6-2w8f and GHSA-qhgm-jj2j-75wj) are excluded from this diff. Each must instead equal the committed sha256 pinned in `environment.json` `authorizedProductExceptions`. Every other product path stays byte-equal to `9e580f1`. See `evidence/ALV-N028/stage1/RR_UPGRADE_RECORD.md`. **Authorized exception (owner approval 2026-12-15, U-135 Option A, commit `e881bc7`):** the completion readiness and performed-time default change, eight files (`CompletedProcedureService.Readiness.cs`, `CompletionViews.cs`, `completionApi.ts`, `TreatmentPlanReviewComplete.tsx`, the new `performedDefault.ts`, and three client test files), each pinned by committed sha256 in `authorizedProductExceptions`; see `evidence/ALV-N028/stage2/A-H1_U135_FIX_RECORD.md`. **Authorized exception (owner approval 2026-12-15, U-137, commit `9e2a36a`):** the chain scanner harness `chain/harness.ts` and its control `chain/selftest/drain-deadline.selftest.ts`; see `evidence/ALV-N028/stage1/FREEZE_RECORD_R19.md`. **Authorized exception (owner approval 2026-12-16, U-139 Option A, commit `acdcb1e`):** the reversal dialog's Reload guard, four files (`BillingPanel.tsx`, `BillingAccountSection.tsx`, `BillingReverseForm.tsx` and the new `BillingReverseReload.test.tsx`); see `evidence/ALV-N028/stage1/FREEZE_RECORD_R22.md`. Each is pinned by committed sha256 in `authorizedProductExceptions`.
3. Every file changed since `9e580f1` lies under an allowed prefix (`.alveara/`, `PROGRESS.md`, `docs/`, `scripts/`, `tests/`, `src/alveara-client/e2e/`, `src/Alveara.Api.Tests/`, `src/alveara-client/playwright.` for the Playwright harness configs, added for the U-096 walkthrough mitigation of 2026-12-14), or is one of the authorized exception files: tests, tooling and records only. The backend test project was added by the C2 corrections (new and corrected migration tests); it is not a product path.

**Candidate versus evidence (R01 review item 3): resolved by deferring every evidence commit.**
- Nothing is committed from the freeze until window 2 has finished. `HEAD` therefore equals the candidate, and the tree is clean, at the start of every window.
- Each window's evidence stays in its own run folder `<S>` outside git (section 3). Its integrity is held by the window record (`window.json`: candidate, plan path and plan sha256, step list) and the per-step verdicts.
- The next window refuses to start unless the window-1 folder records a PASS on the same candidate and the same plan sha256 (`-FirstWindowFolder`; the driver checks `window-verdict.json` and `window.json`). With two windows `-PreviousWindowFolder` is not used; the driver refuses a window the plan does not contain.
- After window 2, the integrated check `node scripts/stage2/Evaluate-Stage2.mjs stage2 --plan <frozen plan> --windows <S1>,<S2>` must PASS before the evidence commit. It also refuses a plan whose backend batches and union are not planned together (`checkBatchPlan`).
- After window 2, one evidence commit copies the sanitised evidence (section 9). That commit is never a candidate.

### 1.2 Pinned inputs (values at preparation; the freeze record repeats them on the candidate)

| Input | Value |
|---|---|
| Register `docs/stabilization/TRACKED_EXCEPTIONS.json` | 22 entries, 22 CLOSED, 0 OPEN; committed sha256 `144ec783a14510668ed17987c78c894d1ace735c79fbf4c4995ebd5e472d5ce7` |
| Chain manifest `docs/design/evidence/ALV-N028/g9/ALV-N028_G9_CHAIN_MANIFEST.json` | 197 steps; sha256 `79963a7ba201987123c5bc0841ba92baf46cb11a95b3aafed9f914df09ead250` |
| Regression ledger `.alveara/PROGRAM_REGRESSION_LEDGER.md` | 121 table rows (L001-L121); the freeze record pins its sha256 |
| Coverage map | `docs/design/ALV-N028_STAGE1_COVERAGE.md` (generated; `--check` must pass) |
| PDF engine manifest `build/pdf-engine.manifest.json` | sha256 `b9dfe4b0c34837abb1500b13087281aa2ddf466238fa93d668721e4344100fa3` |
| .NET SDK / dotnet-ef | 11.0.101 / 10.0.12 |
| Node / npm | v24.19.0 / 11.17.0 |
| Playwright / Vitest | 1.63.0 / 5.0.2 |
| Browsers | Playwright Chromium and Firefox builds of 1.63.0 (Firefox 155.0); branded Microsoft Edge 159.0.4402.55; branded Google Chrome 159.0.8154.107 (was 158.0.8127.108 until the browser updated itself on 2026-12-14 16:08, owner Option 1, R7; then 159.0.8154.59 until it updated itself again on 2026-12-15 17:13, owner Option A, R16) |
| SQL Server | 17.0.1165.4 Express Edition (64-bit), instance `.\SQLEXPRESS` |
| OS | Windows 11 Pro 10.0.26300 |
| Migration baseline | `115821d` (ALV-N019 R04 frozen Stage 2 candidate): 61 migrations, last `20261029043602_AddReportBaselines`; none modified since; the candidate adds 45 (`20261112140957` .. `20261213204153`) |

A version change of any row between the freeze and a window is a stop condition (section 6, S-1). Browser auto-update must be paused for the duration, or the version re-recorded and approved before the window.

### 1.3 The freeze record

The freeze is one records-only commit that adds `docs/design/evidence/ALV-N028/stage1/FREEZE_RECORD.md`. **That commit is the candidate.**
- The record cannot name its own hash. It names its parent commit, and says the candidate is the commit that adds this file.
- The tested commit is identified unambiguously by every window record: `window.json` and the `E<n>` report both carry the full 40-hex candidate, read from `HEAD`.
- It holds:
  - the candidate rule's output (`git diff --name-status 9e580f1 <parent>`);
  - every pinned value of 1.2, re-measured;
  - the coverage `--check` and plan `--check` results;
  - the sha256 of `stage2-plan.json` and of every expectation file.

From the freeze on, nothing in sections 3 to 7 may change (section 8).

## 2. Pre-freeze items (owner Go 2026-12-13; none changes product code)

| # | Item | Commit | Acceptance (done) |
|---|---|---|---|
| F-1 | `dashboard-loading` Back navigation waits for `commit` (D2) | 7c8ca07 | Mocked suites re-run after the fix: Chromium 219 passed + 43 skipped, Firefox 126 + 5, branded Edge 129 + 2, branded Chrome 129 + 2. Each skip set equals the calibration by name, and these are the frozen M and F expectations. |
| F-2 | Populated upgrade and rollback rehearsal (D3), section 3.11 | 877917a + this revision | Acceptance run 3: `REHEARSAL PASS (Full)`, 92 s, exit 0. Two harness negative controls fail as they must. 6 self-tests. Record: `docs/design/evidence/ALV-N028/stage1/f2/F2_REHEARSAL_DERIVATION.md` and `f2/run-3/`. |
| F-3 | Stage 2 driver, evaluator, leak, environment, build identity and secret-scan tooling (D4), sections 3 and 6 | 877917a + this revision | 15 evaluator and driver self-tests (including the frozen serving-mode test) (negative controls listed in 3.0). Driver self-plan: true exit, thrown step, missing report, cap → INCOMPLETE. A representative real window passed (below). |
| F-4 | Freeze record (1.3) | after approval | records only |

**Representative execution (R01 review item 2).** Real window-1 steps, unchanged except the window number, run by the driver on committed tools `877917a`:
- Steps: E1, L1-start, R-1, R-2, BUILD-1, build-identity, F-msedge-W46, G, build-identity-end, L1-end and S1.
- Result: window PASS, driver exit 0, 301 s.
  - Environment: 30 checks.
  - R-1 58/58 and R-2 149/149 against their frozen identities.
  - W46 in branded Edge: 2/2, with its run-flags line checked.
  - Rehearsal: 97 s.
  - Build identity: equal at start and end.
  - Leak: 33 databases and 9 files before and after, equal by identity.
  - Secret scan: clean.
- BUILD-2 was left out only to keep the run within the 10-minute routine limit.
- This is tool validation, not Stage 2 evidence.

## 3. Components

### 3.0 Driver, plan, evaluator (common rules)

- **The plan:** `docs/design/evidence/ALV-N028/stage1/stage2-plan.json`.
  - It is generated by `scripts/stage2/BuildStage2Plan.mjs` from this contract: the W table of 3.9 is parsed, so the plan cannot drift from it. Step R-7 runs `--check`.
  - It has 135 steps: window 1 has 34, window 2 has 101. The backend batches are read from `expectations/backend-partition.json` (3.12).
  - Each step has an id, a component, an exact command (or script and arguments), a working folder, an environment, a check, an estimate and a cap.
- **The driver:** `scripts/stage2/Invoke-Stage2Window.ps1 -Window <n> -Candidate <40-hex> [-FirstWindowFolder <w1 folder>] [-PreviousWindowFolder <w(n-1) folder>]`.
  - **Provenance (C3, R02 review):** a window after the first refuses to start unless window 1's run passed, was not a dry run, is a window-1 run, and recorded the same candidate and the same plan sha256; a window after the second also needs the run of the window just before it with the same four facts. Every refusal happens before the window folder exists (12 negative controls, `tests/stabilization/stage2-driver-chaining.test.mjs`).
  - It runs the window's steps serially, each as its own process, and records each step's command, its log (stdout and stderr through the process handles) and its **true exit code**. A thrown PowerShell step is exit 1 with `STEP-THREW`.
  - It enforces each step's cap; past the cap it stops only that step's own process tree and records INCOMPLETE.
  - It stops at the first step whose verdict is not PASS.
  - `<S>` = `C:\.alvera-data\Test-Data\Temp\alv-n028-stage2\<yyyyMMdd-HHmmss>-w<n>-<8 hex>`, which must not exist beforehand.
  - **Separate output roots** per component: `<S>\logs\<id>.log`, `<S>\reports\<id>.*` (JSON, junit, trx, inventories, identities), `<S>\out\<id>\` (each walkthrough's or tool's own output folder), and `<S>\steps\<id>.cmd.txt`.
- **The evaluator:** `scripts/stage2/Evaluate-Stage2.mjs` (pure checks in `stage2Checks.mjs`) judges every step from its files and writes `<S>\verdicts\<id>.json`. The expectations are frozen in `docs/design/evidence/ALV-N028/stage1/expectations/`, one file per suite step, built by `BuildStage2Expectations.mjs` from green calibration reports and written once. The checks by type:
  - **Playwright (M, F, R-5, V-1, V-2, W, F-walkthroughs):** each run's own JSON report (`-JsonReport` on the walkthrough runner, `PLAYWRIGHT_JSON_OUTPUT_NAME` otherwise). Every test identity (file › title, project) must be present exactly once, with its frozen status; skips are compared by name. Any extra, missing, failed, flaky, timed-out or interrupted test, a missing report, or zero tests fails the step.
  - **Vitest (C-5):** the JSON report. The 3,025 test identities (3,006 + 17 U-135 Option A tests in `performedDefault.test.ts` and `TreatmentPlanReviewComplete.performedTime.test.tsx` + 2 U-139 tests in `BillingReverseReload.test.tsx`) (file, full name) are each passed exactly once, 0 skipped or todo.
  - **Node (R-1, R-2):** junit. Identities and statuses equal the frozen set (R-1 58; R-2 181 = 180 passed + 1 skipped, the environment-gated DISPOSITION_RAW_LOG case; re-frozen for C1/C3, which added 5 self-tests, for R4, which adds the 4 tests in `stage2-c4-abort-scope.test.mjs`, and for R7, which adds the 4 tests in `stage2-secret-scan-exception.test.mjs`, and for Amendment A-H1, which adds the 9 serving-check controls in `client-serving-check.test.mjs` and renames the C1 inventory test for the new backend counts (renamed again at the A-H1 addendum for 7,641 cases / 4,746 methods, and for U-135 Option A for 7,642 / 4,747), plus the 5 audit-privacy proofs of the W47 correction and the 2 U-134 proofs of the A-H1 addendum in `audit-privacy-check.test.mjs`, and the 2 U-135 form-default proofs in `completion-form-default.test.mjs`, which bundle the real client module so the frozen client source tree is untouched).
  - **Backend (B):** trx. Every frozen METHOD identity and every discovered CASE is executed: 4,747 methods and 7,642 cases from the 7,642 `--list-tests` entries (C1, R02 review; +6 U-132 regression tests at R14; +11 cases / 8 methods of `ChainRequestDiagnosticsTests`, Amendment A-H1; +1 U-135 boundary test in `CompletedProcedureServiceTests`, A-H1 addendum; +1 U-135 Option A readiness/default test there). Cases are compared as a multiset: a case listed with its arguments must have exactly as many results as it was listed (one InlineData pair truncates to the same display name, `StaffPhotoTests.A_refused_file_writes_nothing_and_leaves_the_current_photo(code: "photo_dimensions", …)`, and is listed and expected twice); a case listed only by its bare name must appear as often as listed, unless its theory rows expand at run time, in which case the bare and expanded results together are a lower bound. The check fails on:
    - a method missing behind a passing total;
    - a theory case missing while a sibling case of the same method passed;
    - a result for a case that was not discovered;
    - an unexpected method;
    - a duplicate non-theory result;
    - any outcome other than Passed (a flaky retry or not-executed counts);
    - an outcome other than Completed;
    - a missing trx.
  - **Chain (X):** the evidence of the run named in the log.
    - mode FULL, no resume, no `-OnlyStage`, the frozen manifest sha;
    - PASS 209 with the frozen 209 record identities, FAIL / TRACKED_EXCEPTION / SKIPPED_BLOCKED 0;
    - SCRIPTS 9/9;
    - the client build identity (`client-build.json` buildSha256) equal to window 1's recorded client dist.
  - **Stage 2 as a whole (C3):** `Evaluate-Stage2.mjs stage2` reads the three window folders and passes only if windows 1, 2 and 3 each have exactly one passed, non-dry, unstopped run, in that order and in time order, all on the same full candidate sha and on the frozen plan's sha256; each holds exactly its 56 / 70 / 7 planned step records in plan order, all PASS; and every window's build identity is non-empty in its chain host, test assemblies and client build and equal to window 1's. Negative controls: a dry run, a missing or swapped window, another plan or candidate, a missing or reordered step, a non-PASS step, an empty or changed build identity, overlapping windows.
  - **Log rules for every step:** a non-zero exit fails it; `Aborted` and `Test Run Aborted` are forbidden; step-specific required and forbidden lines, each with a minimum count, as listed per component.
- **Negative controls proven** (`tests/stabilization/stage2-evaluator.test.mjs`, `migration-rehearsal.test.mjs`, the driver self-plan):
  - zero matched tests;
  - a missing or an extra test;
  - one backend method missing behind a passing class and total;
  - a missing report;
  - abort;
  - a changed skip name;
  - a missing component or walkthrough run;
  - a lowered count;
  - flaky;
  - a NuGet `NU1900` or unreachable source;
  - a thrown step;
  - an exceeded cap;
  - an unexpected leak;
  - every secret pattern.
- **Builds first, identities pinned.** Window 1 builds the candidate before the first `-SkipBuild`:
  - C-3 `vite build`;
  - BUILD-1, the ChainHost (which references the API);
  - BUILD-2, the backend tests (Debug).
  
  Then `RecordBuildIdentity.mjs` records the sha256 of every `Alveara*.dll` of the ChainHost and test outputs and the client dist identity; rebuilding the same tree was verified to reproduce these hashes. Every later window compares its identity with window 1's at its start and end, and any difference fails the window. No step relies on binaries from before the window.
- **No blanket retry, no timeout increase.** Nothing is retried; caps are the plan's.
- Every command runs serially; nothing else runs on the machine during a window.

### 3.1 S2-E environment and candidate checks (each window start, read-only, about 10 s)

Step `E<n>` (`CheckEnvironment.mjs`, 30 checks; any failure is S-1):
1. The candidate rule (1.1).
2. Every version in 1.2.
3. PDF engine sha256 against `build/pdf-engine.manifest.json` (L057 environment part).
4. Committed sha256 of the register, chain manifest, PDF manifest and ledger; register 22 CLOSED, 0 OPEN; coverage `--check`.
5. No `Alveara*`, `vite`, `playwright`, `vitest` or `testhost` process; ports 5072, 5173, 4173 and 4174 free.
6. `npm ping` succeeds. The NuGet and npm audits need the network; an unreachable source fails P-1/P-2 (`NU1900` and "Unable to load the service index" are forbidden): **an unavailable audit is not a pass.**

### 3.2 S2-L leak accounting (start and end of every window, about 1 s each)

- **Inventory:** `scripts/stage2/LeakInventory.ps1 -Out <S>\reports\leak-<start|end>.json`. Read-only, concrete identities:
  - databases `AlveraTest_%`, `AlveraTemplate_%`, `AlveraWalk_%`, `AlveraChain_%`, `AlveraRehearsal_%`, with creation times;
  - test logins;
  - the files and folders under `C:\.alvera-data\Test-Data\Temp`, by name.
- **Baseline:** window 1's start inventory. At preparation it was 33 databases and 9 files: the 42 retained items of `G8R02_leftovers_after_reruns.md`. They are existing items, never removed by Stage 2.
- **Pass:**
  - at every window's end, the end inventory equals that window's start inventory by identity;
  - from window 2 on, the start inventory also equals window 1's start inventory.
  
  The only allowed additions are the Stage 2 run folders (`alv-n028-stage2\…`) and the chain's run folder under `chain-output/`. Anything else, including a new database, login, backup or file, fails the step (S-7), naming the item. Nothing is deleted.

### 3.3 S2-R repository and stabilization checks (window 1, about 3 min)

| Step | Command (from `<repo>`) | Expected |
|---|---|---|
| R-1 | `node --test tests/*.test.mjs` | 58 tests, 58 pass, exit 0 |
| R-2 | `node --test tests/stabilization/*.mjs` (junit) | 181 identities: 180 passed, 1 skipped (DISPOSITION_RAW_LOG, environment-gated), exit 0 (150 at R02; growth listed in section 3.0); includes the F-2/F-3 self-tests, the frozen serving-mode test and the A-H1 serving controls |
| R-3 | `node scripts/chain/ChainManifest.mjs --check-specs` | exit 0, no problems |
| R-4 | `node scripts/AuditCodeCatalogue.mjs --check` | exit 0, no drift |
| R-5 | `npx playwright test --config=playwright.scan-selftest.config.ts` (src/alveara-client) | 5 passed, 0 skipped |
| R-6 | `python -I docs/design/evidence/ALV-N028/stage1/build_stage1_coverage.py --check` | "coverage map current", exit 0 |
| R-7 | `node scripts/stage2/BuildStage2Plan.mjs --check` | "PASS plan current": the plan equals what this contract generates |

### 3.4 S2-P packages and publish (window 1, about 3 min)

| Step | Command | Expected |
|---|---|---|
| P-1 | `dotnet list src/Alveara.Api/Alveara.Api.csproj package --vulnerable --include-transitive` and the same for `src/Alveara.Api.Tests` | "has no vulnerable packages" for every framework; any finding stops for the owner (C02-4, L074) |
| P-2 | `npm audit --omit=dev --audit-level=high` (src/alveara-client) | exit 0 and the line "found 0 vulnerabilities"; no fix during Stage 2 |
| P-3 | `dotnet publish src\Alveara.Api -c Release -o <S>\out\publish`, then `RecordBuildIdentity.mjs --inventory` | publish exit 0; the inventory (relative path, length, sha256) is recorded for ALV-N013 (P05). The publish folder stays inside `<S>` and is never committed |

### 3.5 S2-C client (window 1, about 6 min)

| Step | Command (src/alveara-client) | Expected |
|---|---|---|
| C-1 | `npx tsc -b` | exit 0, no output |
| C-2 | `npx tsc -p tsconfig.app.json --noEmit` | exit 0, no output |
| C-3 | `npx vite build` (into `dist`, used by S2-M and S2-F) | exit 0; the sha256 list of `dist` recorded (the mocked suites serve exactly this build) |
| C-4 | `npx oxlint --format default` (owner Option (c), 2026-12-14: the explicit format keeps the summary line, which oxlint 1.85 leaves out when it detects AI-agent environment variables; see `evidence/ALV-N028/stage1/RR_UPGRADE_RECORD.md` section 6). Owner Option (c2): because this format prints source snippets, for C-4 only the abort check is narrowed to `Test Run Aborted` or a line that starts with `Aborted`. Every other step keeps `\bAborted\b`. | exit 0; the `Found N warnings and 0 errors` line is required; 0 errors; 115 warnings, of which the one new since G9 (`planNamed`, `chain/stage-07.spec.ts`) is accepted as non-blocking; any other new warning is recorded, not a failure |
| C-5 | `npx vitest run --reporter=default --reporter=json --outputFile=<S>\vitest.json` | 235 files; 3025 tests executed, all passed, 0 skipped, 0 todo. Discovery: `npx vitest list` gives 2414 declarations in 235 files (parameterised tests expand at run time) |

### 3.6 S2-M mocked Playwright, Chromium (window 1, about 1 min)

- Command: `npx playwright test --reporter=line,json` (`PLAYWRIGHT_JSON_OUTPUT_NAME=<S>\mocked-chromium.json`), with `ALV_E2E_BROWSER` unset.
- Expected:
  - 262 discovered: projects desktop 119, tablet 119, desktop-dev 12 and tablet-dev 12;
  - 219 passed, 43 skipped, 0 other;
  - the skipped set equal by name to `docs/design/evidence/ALV-N028/stage1/calibration/mocked_calibration.json` → `chromium.skipped`.
- The skips are by design:
  - 41 tablet-project skips of desktop-only tests: login-presentation 12, login-layout-polish 8, login-presentation-access 6, mfa-recovery 6, login-theme-schedule 4, mfa-page-spacing 4 (P01) and architecture-map 1;
  - 2 desktop skips: architecture-map 1 (no planned portal story left to start) and the login-layout-polish capture test, which runs only when `POLISH_SHOTS_OUT` is set.
- The run includes `u103-narrow-tables.spec.ts` (P02), `dashboard-loading.spec.ts` (P18), `form-presentation-F1.spec.ts` (P15) and `architecture-map.spec.ts` (P19).
- The calibration run (2026-12-13, before F-1) had exactly this result in Chromium.

### 3.7 S2-V visual (window 1, about 4 min)

| Step | Command | Expected |
|---|---|---|
| V-1 | `npx playwright test e2e/u103-narrow-tables.spec.ts --project desktop --reporter=line` (src/alveara-client) | 4 passed: the five U-103 tables contained at 390 px, light and dark (P02) |
| V-2 | Walkthrough runner `-Config playwright.slice2-matrix.config.ts -OutputVariable SLICE2_MATRIX_E2E_OUT -OutputDir "<S>\V2" -SkipBuild` | 10 passed, 0 skipped. Watch U-104 (matrix test 7, 390 px dark): a failure there is still a failure; it is recorded as the watch recurrence and diagnosed afterwards (no retry) |

### 3.8 S2-F Firefox, branded Edge, branded Chrome (window 1, about 35 min)

- **Mocked suites:** `ALV_E2E_BROWSER=<b> npx playwright test --reporter=line,json` for b = firefox, msedge, chrome. 131 discovered each. Expected after F-1:
  - Firefox: 126 passed, 5 skipped. The skipped set is the calibration set: the forced-colours tests login-layout-polish 1 and login-presentation-access 2 (Chromium-only in Playwright), the opt-in capture test, and architecture-map 1.
  - Edge: 129 passed, 2 skipped.
  - Chrome: 129 passed, 2 skipped. In both branded browsers the 2 skips are the opt-in capture test and architecture-map 1. Before F-1 the calibration showed 128 + 1 timed out; these counts were re-established after F-1 (section 2) and are frozen by identity.
  - `dashboard-loading.spec.ts` records its back-forward-cache annotation in every browser (P18).
- **Walkthroughs:** runner with `ALV_E2E_BROWSER` in the step's environment, the same arguments as the Chromium rows in 3.9, each with its own JSON report and run-flags check:
  - Firefox and Edge: practice-time (W46), calendar (W11), schedule (W54), auth (W04), mfa-qr (W31), mfa-admin-reset (W30), forms (W26), billing (W08), documents (W20) and notifications (W32): 10 runs each.
  - Chrome: auth, calendar, forms and notifications: 4 runs.
  - The expected passes are the listed counts in 3.9 for each spec.
  - Each run records the browser's version from the Playwright report.

### 3.9 S2-W real-backend walkthroughs, Chromium (window 2, about 80 to 100 min)

- **Wrapper:** the established in-process call, one run at a time.
  - Each run: `Set-Location -LiteralPath '<repo>'; & ([WildcardPattern]::Escape('<repo>\scripts\Invoke-RealBackendWalkthrough.ps1')) <ARGS>`. The log captures stdout and stderr, and the runner's own exit code is recorded.
  - The first run builds; all later runs pass `-SkipBuild`.
  - Each run creates its own `AlveraWalk_*` database and drops it.
  - `-OutputDir` folders must not exist beforehand.
  - Clock control only where listed.
- **Serving mode (frozen; Amendment A-H1, owner approval 2026-12-15, replacing the R01 item 2 dev-server mode):** every walkthrough run (W, F walkthroughs, V-2) is served the **production client build** by the isolated application host itself: the runner passes `-Serving host -ClientIdentity {S}\reports\build-identity.json`, sets `ClientBuildPath` to `src/alveara-client/dist` on the chain host (loopback, 127.0.0.1:5072) and opens the browser there. The build is the one window 1 makes once (C-3, `npx vite build`) and records (`build-identity`, after BUILD-2, before any walkthrough); no step builds it again, and window 2 proves it unchanged (`build-identity --compare {W1}`).
  - Before the walkthrough starts, and again after every setup restart (exit code 75), `scripts/stage2/ClientServingCheck.mjs` proves the host serves exactly that build: the tree hash equals the recorded `clientDist`; `/`, `/index.html` and a client route answer the build's `index.html`; every file of the build is served byte for byte; nothing of the development server answers. It prints `PASS client serving <when>: <n> of <n> files match build <hash16> at http://127.0.0.1:5072 (recorded identity)`, or `FAIL client serving …` and the run stops before any test.
  - The runner refuses (nothing runs): a missing build; a recorded identity that is missing or does not match; port 5173 in use beside host serving; an inherited `ALV_WALKTHROUGH_SERVING` that disagrees with `-Serving`; `-ClientIdentity` with dev serving. The plan generator refuses any runner step without `-Serving host`.
  - The Vite dev server (`-Serving dev`, port 5173) stays a developer-only option. The plan never selects it and nothing falls back to it. With host serving the development CORS policy (`LocalClientCorsPolicy`, origin localhost:5173) is no longer exercised by the walkthroughs, because every request is same-origin.
  - The walkthrough configurations take their base URL and server from `playwright.browsers.ts` (`walkthroughBaseURL()`, `walkthroughWebServer()`): host mode starts no server of its own. Only the chain serves its built client through `vite preview` (unchanged). The mocked suites are unchanged. An R-2 test freezes all of this for every runner step and every walkthrough configuration; `tests/stabilization/client-serving-check.test.mjs` holds the serving check's controls.
- **Failure-only diagnostics (A-H1, review condition 2):** a failing walkthrough test prints, and attaches, its browser lines: start, headers, body completion or failure (before or after headers) of each request; the requests still pending; alerts and console resource errors (caught failures); uncaught page errors. Every browser and API request carries `X-Alv-Diag: <run>.<context>`. The chain host records each `/api` request's route template, status, duration, abort and exception class (`RequestDiagnostics.cs`, test host only), and the runner keeps that record (`server-requests.jsonl` plus a `SERVER DIAGNOSTICS` summary) only for a failed run. A passing run prints nothing and leaves no file. Redaction is fail-closed: no path value, query string, header, cookie, token, body or free text outside a strict allowlist. Controls: `e2e/controls/diagnostics.ctl.ts` with `checkDiagnosticsControl.mjs`, and `ChainRequestDiagnosticsTests`.
- **Flags logged and checked:** each run's log must contain the runner's line `Run flags: config <c>; browser <b>; database state <d>; clock <injected or real>; clock control <on|off>; serving host; JSON report …`, with exactly the values the step asks for, and the `PASS client serving at start-up: …` line; a `FAIL client serving` line fails the step.
- **Expected:** 63 runs; the passes and skips below, frozen per run by identity. The database-state skips of W02/W03 and W55/W56 are frozen by name in `expectations/walkthrough-skips.json`. The listed totals come from `npx playwright test --config=<config> --list` on the preparation tree (`docs/design/evidence/ALV-N028/stage1/calibration/walkthrough_listing.txt`). The only skips are the database-state skips of W02/W03 and W55/W56.

| # | `<ARGS>` | Passed | Skipped | Note |
|---|---|---|---|---|
| W01 | `-Config playwright.a3-display.config.ts -OutputVariable A3_DISPLAY_E2E_OUT -OutputDir "<S>\W01"` | 3 | 0 |  |
| W02 | `-Config playwright.account-bootstrap.config.ts -OutputVariable ACCOUNT_BOOTSTRAP_E2E_OUT -OutputDir "<S>\W02" -SkipBuild -DatabaseState SetUp` | 1 | 4 | upgraded-practice case; 4 Fresh-only skips |
| W03 | `-Config playwright.account-bootstrap.config.ts -OutputVariable ACCOUNT_BOOTSTRAP_E2E_OUT -OutputDir "<S>\W03" -SkipBuild -DatabaseState Fresh` | 4 | 1 | first-run setup; 1 SetUp-only skip |
| W04 | `-Config playwright.auth.config.ts -OutputDir "<S>\W04" -SkipBuild` | 16 | 0 |  |
| W05 | `-Config playwright.billing-integrity.config.ts -OutputVariable BILLING_INTEGRITY_E2E_OUT -OutputDir "<S>\W05" -SkipBuild` | 7 | 0 |  |
| W06 | `-Config playwright.billing-ledger.config.ts -OutputVariable BILLING_LEDGER_E2E_OUT -OutputDir "<S>\W06" -SkipBuild` | 11 | 0 |  |
| W07 | `-Config playwright.billing-statements.config.ts -OutputVariable BILLING_STATEMENTS_E2E_OUT -OutputDir "<S>\W07" -SkipBuild` | 9 | 0 |  |
| W08 | `-Config playwright.billing.config.ts -OutputVariable BILLING_E2E_OUT -OutputDir "<S>\W08" -SkipBuild` | 12 | 0 |  |
| W09 | `-Config playwright.board.config.ts -OutputVariable BOARD_E2E_OUT -OutputDir "<S>\W09" -SkipBuild -InjectedClockUtc 2030-01-14T13:30:00Z` | 18 | 0 |  |
| W10 | `-Config playwright.bulk-import.config.ts -OutputVariable BULK_IMPORT_E2E_OUT -OutputDir "<S>\W10" -SkipBuild` | 14 | 0 |  |
| W11 | `-Config playwright.calendar.config.ts -OutputVariable CALENDAR_E2E_OUT -OutputDir "<S>\W11" -SkipBuild` | 13 | 0 |  |
| W12 | `-Config playwright.clinical-companion.config.ts -OutputVariable COMPANION_E2E_OUT -OutputDir "<S>\W12" -SkipBuild` | 9 | 0 |  |
| W13 | `-Config playwright.clinical.config.ts -OutputVariable CLINICAL_E2E_OUT -OutputDir "<S>\W13" -SkipBuild` | 9 | 0 |  |
| W14 | `-Config playwright.completion-adoption.config.ts -OutputVariable COMPLETION_ADOPTION_E2E_OUT -OutputDir "<S>\W14" -SkipBuild` | 8 | 0 |  |
| W15 | `-Config playwright.completion.config.ts -OutputVariable COMPLETION_E2E_OUT -OutputDir "<S>\W15" -SkipBuild` | 11 | 0 |  |
| W16 | `-Config playwright.confirmation-reminders.config.ts -OutputVariable CONFIRM_E2E_OUT -OutputDir "<S>\W16" -SkipBuild -ClockControl -ConfirmationReminderPollSeconds 3 -InjectedClockUtc 2030-01-14T13:30:00Z` | 5 | 0 |  |
| W17 | `-Config playwright.diagnoses-structure.config.ts -OutputVariable DIAGNOSES_STRUCTURE_E2E_OUT -OutputDir "<S>\W17" -SkipBuild` | 12 | 0 |  |
| W18 | `-Config playwright.diagnoses.config.ts -OutputVariable DIAGNOSES_E2E_OUT -OutputDir "<S>\W18" -SkipBuild` | 12 | 0 |  |
| W19 | `-Config playwright.documents-library.config.ts -OutputVariable DOCUMENTS_LIBRARY_E2E_OUT -OutputDir "<S>\W19" -SkipBuild` | 14 | 0 |  |
| W20 | `-Config playwright.documents.config.ts -OutputVariable DOCUMENTS_E2E_OUT -OutputDir "<S>\W20" -SkipBuild` | 14 | 0 |  |
| W21 | `-Config playwright.encounter-chart.config.ts -OutputVariable ENCOUNTER_CHART_E2E_OUT -OutputDir "<S>\W21" -SkipBuild` | 2 | 0 |  |
| W22 | `-Config playwright.external-cases.config.ts -OutputVariable EXTERNAL_CASES_E2E_OUT -OutputDir "<S>\W22" -SkipBuild` | 10 | 0 |  |
| W23 | `-Config playwright.finalized-encounter.config.ts -OutputVariable FINALIZED_ENCOUNTER_E2E_OUT -OutputDir "<S>\W23" -SkipBuild` | 1 | 0 |  |
| W24 | `-Config playwright.flow.config.ts -OutputVariable FLOW_E2E_OUT -OutputDir "<S>\W24" -SkipBuild -InjectedClockUtc 2030-01-14T13:30:00Z` | 12 | 0 |  |
| W25 | `-Config playwright.follow-ups.config.ts -OutputVariable FOLLOW_UPS_E2E_OUT -OutputDir "<S>\W25" -SkipBuild` | 10 | 0 |  |
| W26 | `-Config playwright.forms.config.ts -OutputVariable FORMS_E2E_OUT -OutputDir "<S>\W26" -SkipBuild` | 12 | 0 |  |
| W27 | `-Config playwright.identity-audit.config.ts -OutputVariable IDENTITY_AUDIT_E2E_OUT -OutputDir "<S>\W27" -SkipBuild` | 6 | 0 |  |
| W28 | `-Config playwright.late-no-show.config.ts -OutputVariable LATE_E2E_OUT -OutputDir "<S>\W28" -SkipBuild -ClockControl -InjectedClockUtc 2030-01-14T13:30:00Z -LateNoShowPollSeconds 3` | 5 | 0 |  |
| W29 | `-Config playwright.login-theme.config.ts -OutputVariable LOGIN_THEME_E2E_OUT -OutputDir "<S>\W29" -SkipBuild -InjectedClockUtc 2030-01-15T18:00:00Z` | 11 | 0 |  |
| W30 | `-Config playwright.mfa-admin-reset.config.ts -OutputVariable MFA_ADMIN_RESET_E2E_OUT -OutputDir "<S>\W30" -SkipBuild` | 8 | 0 |  |
| W31 | `-Config playwright.mfa-qr.config.ts -OutputVariable MFA_QR_E2E_OUT -OutputDir "<S>\W31" -SkipBuild` | 1 | 0 |  |
| W32 | `-Config playwright.notifications.config.ts -OutputVariable NOTIFICATIONS_E2E_OUT -OutputDir "<S>\W32" -SkipBuild` | 13 | 0 |  |
| W33 | `-Config playwright.odontogram-longitudinal.config.ts -OutputVariable ODONTOGRAM_LONGITUDINAL_E2E_OUT -OutputDir "<S>\W33" -SkipBuild` | 12 | 0 |  |
| W34 | `-Config playwright.odontogram.config.ts -OutputVariable ODONTOGRAM_E2E_OUT -OutputDir "<S>\W34" -SkipBuild` | 11 | 0 |  |
| W35 | `-Config playwright.owner-transfer.config.ts -OutputVariable OWNER_TRANSFER_E2E_OUT -OutputDir "<S>\W35" -SkipBuild` | 4 | 0 |  |
| W36 | `-Config playwright.patient-export-package.config.ts -OutputVariable PATIENT_EXPORT_PACKAGE_E2E_OUT -OutputDir "<S>\W36" -SkipBuild` | 11 | 0 |  |
| W37 | `-Config playwright.patient-merge.config.ts -OutputVariable PATIENT_MERGE_E2E_OUT -OutputDir "<S>\W37" -SkipBuild` | 11 | 0 |  |
| W38 | `-Config playwright.patient-portability.config.ts -OutputVariable PATIENT_PORTABILITY_E2E_OUT -OutputDir "<S>\W38" -SkipBuild` | 7 | 0 |  |
| W39 | `-Config playwright.patients.config.ts -OutputVariable PATIENT_E2E_OUT -OutputDir "<S>\W39" -SkipBuild` | 7 | 0 |  |
| W40 | `-Config playwright.perio-sessions.config.ts -OutputVariable PERIO_SESSIONS_E2E_OUT -OutputDir "<S>\W40" -SkipBuild` | 13 | 0 |  |
| W41 | `-Config playwright.perio.config.ts -OutputVariable PERIO_E2E_OUT -OutputDir "<S>\W41" -SkipBuild` | 10 | 0 |  |
| W42 | `-Config playwright.permission-policy-admin.config.ts -OutputVariable PERMISSION_POLICY_ADMIN_E2E_OUT -OutputDir "<S>\W42" -SkipBuild` | 9 | 0 |  |
| W43 | `-Config playwright.permission-policy.config.ts -OutputVariable PERMISSION_POLICY_E2E_OUT -OutputDir "<S>\W43" -SkipBuild` | 7 | 0 |  |
| W44 | `-Config playwright.practice-setup-wizard-resume.config.ts -OutputVariable PRACTICE_SETUP_E2E_OUT -OutputDir "<S>\W44" -SkipBuild -DatabaseState Fresh` | 3 | 0 |  |
| W45 | `-Config playwright.practice-setup-wizard.config.ts -OutputVariable PRACTICE_SETUP_E2E_OUT -OutputDir "<S>\W45" -SkipBuild -DatabaseState Fresh` | 10 | 0 |  |
| W46 | `-Config playwright.practice-time.config.ts -OutputVariable PRACTICE_TIME_E2E_OUT -OutputDir "<S>\W46" -SkipBuild` | 2 | 0 |  |
| W47 | `-Config playwright.prescription-workflow.config.ts -OutputVariable PRESCRIPTION_WORKFLOW_E2E_OUT -OutputDir "<S>\W47" -SkipBuild` | 15 | 0 |  |
| W48 | `-Config playwright.prescriptions.config.ts -OutputVariable PRESCRIPTIONS_E2E_OUT -OutputDir "<S>\W48" -SkipBuild` | 10 | 0 |  |
| W49 | `-Config playwright.procedures.config.ts -OutputVariable PROCEDURES_E2E_OUT -OutputDir "<S>\W49" -SkipBuild` | 11 | 0 |  |
| W50 | `-Config playwright.provider-specialty.config.ts -OutputVariable PROVIDER_SPECIALTY_E2E_OUT -OutputDir "<S>\W50" -SkipBuild` | 7 | 0 |  |
| W51 | `-Config playwright.replace-appointment.config.ts -OutputVariable REPLACE_E2E_OUT -OutputDir "<S>\W51" -SkipBuild` | 5 | 0 |  |
| W52 | `-Config playwright.reports.config.ts -OutputVariable REPORTS_E2E_OUT -OutputDir "<S>\W52" -SkipBuild` | 8 | 0 |  |
| W53 | `-Config playwright.safety.config.ts -OutputVariable SAFETY_E2E_OUT -OutputDir "<S>\W53" -SkipBuild` | 11 | 0 |  |
| W54 | `-Config playwright.schedule.config.ts -OutputVariable SCHEDULE_E2E_OUT -OutputDir "<S>\W54" -SkipBuild` | 10 | 0 |  |
| W55 | `-Config playwright.server-states.config.ts -OutputDir "<S>\W55" -SkipBuild -DatabaseState NotInstalled` | 1 | 1 | 1 UpgradeRequired-only skip |
| W56 | `-Config playwright.server-states.config.ts -OutputDir "<S>\W56" -SkipBuild -DatabaseState UpgradeRequired` | 1 | 1 | 1 NotInstalled-only skip |
| W57 | `-Config playwright.staff-profile-followup.config.ts -OutputVariable STAFF_PROFILE_FU_E2E_OUT -OutputDir "<S>\W57" -SkipBuild` | 2 | 0 |  |
| W58 | `-Config playwright.staff-profile.config.ts -OutputVariable STAFF_PROFILE_E2E_OUT -OutputDir "<S>\W58" -SkipBuild` | 7 | 0 |  |
| W59 | `-Config playwright.treatment-plan-integrity.config.ts -OutputVariable TREATMENT_PLAN_INTEGRITY_E2E_OUT -OutputDir "<S>\W59" -SkipBuild` | 9 | 0 |  |
| W60 | `-Config playwright.treatment-plans-complete.config.ts -OutputVariable TREATMENT_PLANS_COMPLETE_E2E_OUT -OutputDir "<S>\W60" -SkipBuild` | 12 | 0 |  |
| W61 | `-Config playwright.treatment-plans.config.ts -OutputVariable TREATMENT_PLANS_E2E_OUT -OutputDir "<S>\W61" -SkipBuild` | 11 | 0 |  |
| W62 | `-Config playwright.work-queue.config.ts -OutputVariable WORK_QUEUE_E2E_OUT -OutputDir "<S>\W62" -SkipBuild` | 8 | 0 |  |
| W63 | `-Config playwright.workspace.config.ts -OutputVariable WORKSPACE_E2E_OUT -OutputDir "<S>\W63" -SkipBuild` | 16 | 0 |  |

- **Totals:** 63 runs, 554 passed, 7 skipped.
- **What these runs discharge:** every walkthrough row of the ledger (S2-W in the coverage map), including:
  - the stale specs (proposal section 7: treatment-plans-complete, billing-ledger, billing-statements, patient-registration, patient-workspace, patient-merge, patient-portability, auth and the N35-4 set);
  - PDF opening and missing-file coverage: documents W20, prescriptions W48, prescription-workflow W47, billing-statements W07 and treatment-plans W61 (L056, P33);
  - the OD-10 browser refusals in patient-export-package W36 (P20).

### 3.10 S2-X strict accumulated chain (window 2, about 27 min, cap 60 min)

- **Command (in-process, the corrected launch; no `-OnlyStage`, no resume, no `-RunId`, no `-InjectFault`, no `-SkipBuild`):**
  ```
  Set-Location -LiteralPath '<repo>'
  & ([WildcardPattern]::Escape('<repo>\scripts\Invoke-AccumulatedChain.ps1')) -RequireNoBlocking
  ```
- **What it runs:** from an empty `AlveraChain_*` database, against a production build of the client (`vite preview`, identity in `client-build.json`), with the injected clock. It runs stages 0 to 14 uninterrupted, including the stage 9 COPY_ONLY checkpoint and the one stage 14 restore (owner Option A, 2026-12-13). An API restart passes the injected clock (owner order).
- **Expected:**
  - mode FULL, manifest sha `79963a7b...d250`, problems [];
  - **PASS 209, FAIL 0, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 0**;
  - Playwright 193 passed; SCRIPTS 9 of 9;
  - 14.e and 14.f pass on all 193 step records;
  - E10, CHECKPOINT, RESTORE and CLEAN pass;
  - the strict register check passes with 22 CLOSED and 0 OPEN. A failing tagged step of a closed entry turns the run red by construction.
- **Re-proves:** the 22 closed entries; the U-103 and F-1 changes in the pages the chain visits (backup, Availability, dashboard); P23 to P27.
- **Watch items:** U-096 (client-load timeouts) and U-128 (S13.0190 transient). On recurrence the run is red. Diagnostics are captured from the evidence the run already keeps; nothing is enabled beforehand.

### 3.11 S2-G populated upgrade and rollback rehearsal (window 1, about 2 min, cap 10 min; Option A, built in F-2)

`scripts/stage2/Invoke-MigrationRehearsal.ps1 -Out <S>\out\G -Expectations …/G-rehearsal.json`. The step passes only on exit 0 and the line `REHEARSAL PASS (Full)`. Derivation of every expected value: `docs/design/evidence/ALV-N028/stage1/f2/F2_REHEARSAL_DERIVATION.md`.

1. **Preconditions.** The 61 baseline migration files are unchanged since `115821d` (`git diff`). Three run-owned databases, `AlveraRehearsal_<8 hex>`, `_fresh` and `_rb`:
   - every call validates the name against `^AlveraRehearsal_[0-9a-f]{8}(_fresh|_rb)?$`;
   - files are under `Test-Data\Database`, on the pinned instance;
   - Dev-Data, the development database and production are never touched.
2. **Phased synthetic data**, with fixed run-owned Ids (`A0000000-` phase A, `B0000000-` phase B, `C0000000-` later use); no guard disabled.
   - **Phase A, at the baseline `20261029043602_AddReportBaselines` (61):**
     - the practice, accounts (one profile-less Administrator), staff and provider;
     - 3 patients with distinct creation seconds and Sex/State values to normalise;
     - appointments, a blocked time, an open manual follow-up with history, and notifications (unread, read, hidden);
     - audit rows and billing with two receipts for one payment;
     - a legacy Scheduled treatment-plan item with its closed old-format unscheduled task (L042).
   - **Phase B, at `20261211161237_AddLateArrivalAndNoShow` (103):** a staff member created by the ALV-N035 flow before U-108.
   - **Field snapshot:** every phase row is hashed over every baseline column (28 groups, 49 rows) and must stay identical at every later stage. Only RowVersion, `Patients.Sex/State` and `ProviderProfiles.Specialty` are left out, and each of those has a postcondition instead.
3. **Upgrade to head** (106). History before and after proves every migration applied exactly once.
4. **Verify:**
   - the snapshot is unchanged;
   - **39 postconditions** derived from the migrations (MRN, normalisation and history, AccountKind, specialty codes, audit column types, setup progress, display-name index, reminder and late/no-show defaults, opening days, receipts, L042, notification visibility, P29 fingerprint, P24 sequence, P25 merge-guard repair);
   - the schema equals a fresh head database, by `schema-dump.sql` (3,200 canonical lines).
5. **The application starts** on the upgraded database: the ChainHost build, real clock, no test support; `/api/setup/status` mode Normal and `/api/health` 200. Its key ring is deleted at cleanup.
6. **COPY_ONLY backup** with CHECKSUM, RESTORE VERIFYONLY, the backup set id recorded, restored as `_rb`. On the restored copy:
   - **(a)** the three preflight migrations down to `AddLateArrivalAndNoShow` (8 postconditions of their Downs), then up again: schema equals fresh head, snapshot unchanged;
   - **(b)** one real use after the upgrade (`head-use.sql`: a ManageLoginPresentation grant and its audit row, as the product writes them), then a rollback to the baseline;
   - **(c)** reapply to head: schema equals fresh head, snapshot unchanged, the grant kept (3 postconditions).
   
   **Expected result of (b), derived from the migration contract:** none of the 20 guarded Downs after the baseline has data of its own feature in the copy except `AddLoginPresentation`. So every later migration rolls back, and the rollback stops with **51276** at `20261112210440_AddLoginPresentation`, with history at 63 and the snapshot unchanged. The pass requires a non-zero exit and exactly one SQL error number, 51276.
   
   The 20 guards are 51324 LateNoShow, 51323 ConfirmationReminders, 51321 AppointmentReplacement, 51320 StaffProfileFields, 51310 ClinicalRecordCopyIssues, 51308 TreatmentPlanCopyIssues, 51306 prescriptions, 51304 BackupAlerts, 51302 AddPatientMrn (archive mismatch), 51300 PatientAccessAudit, 51296 receipt replacement, 51293 plan-item links, 51290 typed links, 51286 calendar label, 51285 move destination, 51284 checkout outcomes, 51281 provider_reassigned, 51280 cancel category, 51276 AddLoginPresentation and 51275 staff.inactivation_failed.
   
   Each of the 20 refusals is also proven on its own data in S2-B by an exact test method, listed per row in the coverage map section C. Until C2 four of them (51304, 51306, 51308, 51310) had no test; `N026MigrationRollbackGuardTests` now proves each (with both conditions of 51304 and 51306), and that all six L054 migrations roll back and reapply without their data.
7. **Cleanup:** only the databases the run created are dropped, and the run then proves none is left. S2-L confirms it.

**Proven to fail when it should:** two real harness controls, a wrong guard number and no later use (where the rollback then succeeds), both fail. 6 self-tests cover history, snapshot, schema, invariants, refusal and the consistency between the SQL files and the expectations.

**Discharges**, in part, L013, L020, L027, L037, L042, L046, L050, L054, L059, L065, L078, L079, L084, L087, L092, L097, L101, L106, L111 and L116, and P24, P25, P29 and P34 (C2, R02 review). What the rehearsal proves is not claimed for the whole row. The coverage map, section C, splits every row into its parts and gives for each part:
- the rehearsal steps and exact postcondition names that prove it (step 3: all 45 migrations applied exactly once with every snapshot row unchanged; step 4: the named postconditions and the schema equal to a fresh head; step 6: the preflight Downs, the rollback of every later Down on the populated copy, the reapply);
- the exact populated migration test methods in S2-B that complement it: the conditions one database cannot hold at once (0 and 2+ profile-less administrators for L059, an invalid owner for L065, an account in recovery for L087, shared names for L101) and each guard's refusal over its own data;
- for L020, the byte-for-byte restore of an added `loginBackgrounds` image is proven by `LoginBackgroundBackupRestoreTests.An_added_background_survives_a_backup_and_a_restore_byte_for_byte`; the rehearsal's own backup and restore covers the database only.

**Residual parts (flagged before the freeze, not claimed):**
- "the dev database `AlveraDev`" (L042, L046, L050, L054, L059, L065, L084): Stage 2 never touches the development database; the populated rehearsal copy stands in for it (D3, Option A).
- L079 "on a populated production-sized database, recording the duration and lock time": no production-sized copy exists in Stage 2; carried to ALV-N013 (section 7).
- The installer paths named in L037, L042, L046, L050, L054, L065 and L084 stay carried to ALV-N013 (section 7).

### 3.12 S2-B backend suite in sequential class batches (window 1, after the build; about 4 h 45 min estimated, cap 90 min per batch)

- **Inventory (owner approval 2026-12-16):** `dotnet test --no-build --list-tests` = **7,665** cases, 4,755 methods, 521 classes (`expectations/B-list.txt`, `expectations/B.json`): the 7,642 of R22 plus 21 added (`VisitDayClockTests` 2, U-140; `FixtureOwnerConvertedClassesTests` 16, U-142; `CultureEquivalenceTests` 3, U-145), then 2 more (`AuditReversalRefusalFilterTests` 2, U-146, owner approval 2026-12-16 for R24), and none removed. The freeze record verifies +2/-0 against 7,663 on the final candidate.
- **Partition:** `expectations/backend-partition.json`, built by `scripts/stage2/BuildBackendBatches.mjs` from that list: 7 batches B01..B07 of whole classes in name order. Each batch's filter is `FullyQualifiedName~Alveara.Api.Tests.<Class>.` per class. `BuildBackendBatches.mjs check` proves every case is in exactly one batch, and that each filter, applied to every inventory case as vstest applies `~`, selects exactly its own batch.
- **Steps, in order after build-identity:**
  - `B-list`: the build's discovered tests = the frozen inventory, exactly (a new class would otherwise escape every filter).
  - `B01`..`B07`: `node scripts\stage2\Invoke-BackendBatch.mjs --partition <partition> --batch <id> --candidate <sha> --identity <S>\reports\build-identity.json --results <S>\reports\trx`. The runner refuses (exit 3, nothing runs) unless HEAD is the candidate and the test assemblies equal the window's recorded build identity. It runs `dotnet test --no-build` with the batch filter, keeps `<id>.trx`, hashes the test assemblies again afterwards, and writes `<id>.identity.json`.
  - `B-union`: the partition re-proved against `B-list.txt`; every batch report present and Completed, every inventory case exactly once across them.
- **Checks per batch** (`trx-batch` with `batch-identity`):
  - trx outcome Completed, zero failure counters, every result Passed;
  - the exact multiset of the batch's cases and its methods: a missing, duplicated or unexpected case fails;
  - the identity record: candidate, HEAD before and after, test build before and after = the window's build identity;
  - no "Aborted".
- **Caps:** 90 min per batch (owner's provisional ceiling, 2026-12-16).
  - Each batch's estimate is 36 to 40 min, from measured class times where available (65 classes: today's runs and the heavy-class pilot) and otherwise from the measured per-case rate of the class's kind.
  - The builder refuses a batch whose estimate exceeds half its cap.
  - Rationale and evidence: `docs/design/evidence/ALV-N028/stage1/FREEZE_READINESS_BACKEND_BATCHES.md`.
- No backend test declares a skip.
- Last full broad results for scale: 5,612 tests in 83 min (ALV-N006) and 5,715 (ALV-N019 R04).
- Discharges every "Full backend" row and the named classes in the coverage map, including `RealMigrationInventoryTests` and every guarded-`Down` test.
- The suite runs last, on the final tree (owner rule: long run last). Then S2-L after.

## 4. Coverage

`docs/design/ALV-N028_STAGE1_COVERAGE.md` (generated, committed with this contract) maps:
- **(A)** all 121 ledger table rows: the component per row comes from the approved proposal's Appendix A. Seven rows changed by preflight decisions are shown with the reason: L028 OD-1, L040, L067, L070, L081, L102, L119.
- **(B)** 35 section-text and preflight obligations (P01-P35), with the ledger line or source of each. Every class, file and spec they name is checked to exist.
- **(C)** for each of the 24 obligations discharged in S2-G (C2, R02 review): which parts the rehearsal proves (its steps and exact postcondition names) and which parts complementary populated migration tests in S2-B prove (exact method identities). The generator fails if a cited postcondition is not in the rehearsal SQL, a cited method is not in `expectations/B.json`, or a part has no proof, no carrier and no residual flag. Source: `docs/design/evidence/ALV-N028/stage1/s2g_proof.json`.

No row is unassigned. Rows owed elsewhere are listed in section 7.

## 5. Order and windows (serial; each window starts only on the owner's Go)

Estimates are recalibrated from the implemented tooling: the plan's per-step estimates, measured in calibration, the rehearsal acceptance runs and the representative window. Caps are per step (section 3.0).

| Window | Steps, in order | Estimate |
|---|---|---|
| 1 | E1, L1-start, R-1..R-7, P-1a..P-3b, C-1..C-5, BUILD-1, BUILD-2, build-identity, B-list, B01..B07, B-union, build-identity-end, L1-end, S1 (34 steps) | about 4 h 50 min (cap 12 h 29 min) |
| 2 | E2, L2-start, build-identity (= window 1), M, V-1, V-2, F-firefox, F-msedge, F-chrome, 24 F walkthroughs, W01..W63, G, X, build-identity-end, L2-end, S2 (101 steps) | about 3 h 10 min |
| **Total** | | **about 8 h** of machine time |

- **One owner approval per window.** Each window exceeds the 10-minute routine limit, so each starts only on the owner's Go. Routine components inside a window need no separate approval.
- The candidate is the same for both windows (1.1). Nothing is committed between windows. Window 2 is run with `-FirstWindowFolder` naming window 1's passed folder, and is not authorised until window 1 has passed on the same candidate and plan.
- The windows may run on different days; a gap does not reset anything. A pinned version that changes in between is S-1.

## 6. Stop rules

- **S-1 Precondition.** Any S2-E check fails: the window does not start. Report to the owner.
- **S-2 Component failure.** A component misses any outcome rule:
  - finish the current step if it is still running within its cap;
  - do not start the next component;
  - preserve everything under `<S>`;
  - diagnose from the evidence and report. **No automatic retry, no rerun of a passed component, no partial chain.**
  - The owner then decides between a targeted fix under section 8, which re-establishes the affected components on a new candidate, and a written non-blocking ruling.
- **S-3 Chain.** The chain is never resumed, never run with `-OnlyStage` and never re-run inside the same window. A red chain is a Stage 2 failure, handled under S-2.
- **S-4 Cap.**
  - Each step has its own cap. Past it (plus its grace: 15 min for B, 0 otherwise) the driver stops that step's own process tree.
  - The result is recorded as INCOMPLETE, never as a pass.
  - The estimate overrun is reported with actual and expected durations (owner test-run rule).
- **S-5 Machine.**
  - Any other heavy process found running (another test run, a build, a browser session started outside the driver) stops the window at the next safe boundary.
  - The driver stops only processes it started.
- **S-6 Environment drift.** A pinned version changes inside a window: stop at the next safe boundary.
- **S-7 Leak.** A leak is found at the window's end (or at the next window's start) and fails that leak step, naming the item, before the next window can start. That way a leak cannot contaminate a later component unnoticed. Nothing is deleted; removal needs the owner's word.
- **S-8 Secrets.** Step `S<n>` (`SecretScan.mjs`) scans every file of `<S>` for JWTs, private keys, password assignments, the clock-control header and token, bearer and cookie headers, ASP.NET cookies, otpauth secrets and Data Protection key files. One exception only (owner ruling 2026-12-14, after Window 1 R6 stopped at S1): in a `.js` file the exact minified strict comparison of `mustChangePassword` with `!0` (from `ChangePasswordPage.tsx`; the literal form is in `stage2-secret-scan-exception.test.mjs`) is blanked before scanning; every pattern still runs over the rest of the file, and `stage2-secret-scan-exception.test.mjs` proves that a connection-string password, a password starting with `=`, and a genuine secret elsewhere in the same bundle are still hits.
  - A hit fails the step: quarantine the file, never commit it, report.
  - Compressed files (traces) cannot be scanned as text; they are listed as UNSCANNED and never committed.

## 7. Expected skips, non-blocking limitations, watch items and carried obligations

- **Expected skips** (by name, frozen):
  - mocked Chromium 43;
  - Firefox 5;
  - Edge 2;
  - Chrome 2;
  - walkthroughs 7 (database-state);
  - stabilization 1 (DISPOSITION_RAW_LOG);
  - backend 0;
  - vitest 0.
- **Accepted before Stage 2 (known, not failures):**
  - the frozen skips above;
  - the lint warning `planNamed` (PREFLIGHT-HANDOFF-R01/R02), where C-4 requires 0 errors and warnings do not fail;
  - ALV-N029 AC-6 (recorded at its approval).
- **Anything else is new.** A failure, an extra skip, a new error or a missing identity is a newly discovered failure (S-2). It is reported as new, never folded into the accepted list.
- **Watch items (no root cause; never retried automatically):** U-096 (client-load timeouts; mitigated by the built client), U-104 (matrix test 7) and U-128 (S13.0190).
- **Unverified browsers:** Safari and others (OD-1).
- **Carried, not dropped (owed elsewhere):**
  - **ALV-N013:**
    - installed-supervisor exit 75;
    - SkiaSharp native assets on deployment targets (L021);
    - production PDF engine provisioning (L057);
    - installer inventory of `runtimes/` (L074, P05);
    - the installer upgrade path for guarded migrations;
    - the MFA-recovery rollback rule;
    - L079's duration and lock time on a production-sized database (C2 residual).
  - **ALV-N014:** U-122, U-126 and N014-I1.
  - **ALV-N046:** U-004 class, U-005.
  - **ALV-N047:** U-006(b).
  - **ALV-N048 to ALV-N050:** recorded clinical limits, unresolved at the ALV-N008 gate.
  - **ALV-N037 to ALV-N045:** the later stories.
- **Not covered by Stage 2 (by design):** release certification, the owner's final manual E2E, production deployment and the push. Each needs its own authority.

## 8. Change control after the freeze

- Any change to a product, test or tooling path after the freeze makes a new candidate.
- The change needs:
  - a contract revision naming the change;
  - the components it affects, which must be re-established on the new candidate (a product change re-establishes everything except components that provably cannot reach the changed files; that exception needs the reviewer's agreement);
  - the evidence of the earlier candidate kept as history.
- No evidence from a different candidate is counted for the final run.

## 9. Evidence and package

- **During Stage 2:** everything stays in `<S>`, outside git. Raw logs, trx, JSON reports, traces, screenshots and the rehearsal's backup are **private**.
- **After window 2, one evidence commit** (never a candidate) copies to `docs/design/evidence/ALV-N028/stage2/window-<n>/`:
  - `window.json`, `window-verdict.json`, `steps.jsonl` and the per-step verdicts;
  - the expectation-checked summaries;
  - the environment, build-identity, leak and secret-scan reports;
  - each with a sha256 list of the full private folder.
- **Sanitisation:** a file is copied only after the secret scan passes on it. Paths are reduced to run-relative form, and user or machine names are removed.
- **Screenshots are inspected visually** before any is copied, especially the account-bootstrap, owner, MFA, temporary-password and setup-token paths. A text scan of an image is not relied on. Uninspected images stay private and are listed by hash only.
- **After the evidence commit:** the Stage 2 handoff `.alveara/handoffs/ALV-N028/STAGE2-R01.md` and a ZIP built from committed blobs only, with generated MANIFEST.json and GIT_STATE.md, for independent review.
- ALV-N028 stays PLANNED until that review; no push; the Colaberry records are not changed.
