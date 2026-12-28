# RC-PRE-N013: regression tooling and preflight preparation, R01

Date: 2026-12-20. Session: CC-20261219-usk5. Status: DRAFT for independent review. Everything here is **unstaged and uncommitted**.

Not done, and not authorized: freezing the candidate or creating a freeze record or freeze commit, either official window, the accumulated chain, the integrated regression, a full product suite, the owner's manual E2E, provisioning a VM, installing Inno or adding a dependency, N013 code, a push or a PR. N014, N008, Gate F and release work remain on hold.

Related records, all preserved unchanged:

- `FREEZE_READINESS_R01.md` (this folder): the coverage map, timing and the first stale list.
- `.alveara/reviews/ALV-N013-BRIEF/REVIEW-REQUEST-R02.md`, `REVIEW-ADDENDUM-R02-A1.md`.
- **New:** `.alveara/reviews/ALV-N013-BRIEF/REVIEW-ADDENDUM-R02-A2.md`, the owner decisions D-1 to D-7, L-1, L-2 and the estimate.
- The R26 records under `docs/design/evidence/ALV-N028/stage1/`, including the plan, expectations and freeze records. `git diff -- docs/design/evidence/ALV-N028` is empty.

## 1. Baseline

`git fetch` on 2026-12-20: local `main` = `origin/main` = **`8361b154b5b1ee1fe8830821619e2f7193ce0487`**, unchanged since the readiness record. The untracked brief and readiness folders are preserved.

## 2. Owner decisions recorded (2026-12-20)

| Decision | Owner direction | Where it takes effect |
|---|---|---|
| **FR-1 frozen candidate** | Approved. `8361b154` is the product baseline. The freeze commit may descend from it and carry the reviewed tooling, expectations and freeze records. Product files must be byte-identical to `8361b154`, and the tooling diff is reviewed separately. **The freeze still needs its own Go.** | The draft pins (section 5) name `8361b154` with **no** authorized exceptions, so E1/E2 prove full byte-identity of every product path. Tooling diff: section 3. |
| **FR-2 expectations** | **Option B approved.** Separate RC-PRE-N013 expectations, plan and output; R26's files and the default tooling behavior preserved. | Section 3 (tooling), section 4 (expectations). |
| **FR-3 browsers** | Approved: re-pin Edge and Chrome to the versions verified at preflight and keep them stable through both windows. Browser and update settings untouched in this pass. | Section 5. |
| **FR-4 manual E2E data** | **Still open.** | Requirements and inputs: section 9. |
| Scope, **O-1**, **O-2** | Unchanged: N038, N042, N037, N039 Phases A and B, with Patient Summary, the Clinical notes count, the Billing balance badge and a summary endpoint outside scope. O-1 = the full R26-style two-window regression including the whole accumulated chain, run only after authorization. O-2 = after both windows pass and their evidence is reviewed, the owner runs the final manual E2E on the same candidate. N013 then needs the owner's explicit release-transition clearance. | Sections 7 and 8. |

## 3. FR-2 tooling change (unstaged; review separately from the product)

| File | Change | Default behavior |
|---|---|---|
| `scripts/stage2/BuildStage2Plan.mjs` | New options `--out`, `--expectations`, `--coverage`, `--window-root-name` (repo-relative, forward slashes, no `..`). Every non-default option is repeated in R-7, so R-7 checks the same plan; E1/E2 pass `--coverage` only when non-default. The leak allow-list uses the window root name. A non-default plan carries `expectations`, `coverage`, `windowRootName` fields. **Refuses** a non-default plan without its own `--out`, so it can never overwrite the R26 plan. | No option = byte-identical R26 plan (`--check` passes against the committed file). |
| `scripts/stage2/CheckEnvironment.mjs` | New `--coverage <repo-relative script.py>`; validated, exit 2 if absent or not repo-relative. The check is named with the script when non-default. | No option = the ALV-N028 generator, the same check name. |
| `scripts/stage2/ListWalkthroughExpectations.mjs` | New `--plan` and `--expectations` (relative to the repository, or absolute). Still refuses to overwrite. | No option = the R26 plan and folder. |

Unchanged, and shown to follow the plan end to end: `Evaluate-Stage2.mjs` (reads every expectation from the plan's paths) and `Invoke-Stage2Window.ps1` (takes `-Plan`; hashes it; `-OutRoot` names the window folder). Official runs must pass both:

```
-Plan '<main-checkout>\docs\design\evidence\RC-PRE-N013\stage2-plan.json' -OutRoot '<test-data-root>\Temp\rc-pre-n013-stage2'
```

The `-OutRoot` leaf must equal the plan's `windowRootName` (`rc-pre-n013-stage2`). Otherwise the leak check flags the window folder. The driver has no automatic default from the plan; that is deliberate, to keep the change minimal, and the dry runs in P9 prove the argument.

No test file was added: a new file under `tests/stabilization/` would change the frozen R-2 identities. The focused checks below are recorded instead; a permanent test is an option for review.

### Focused checks run (2026-12-20, repo root, all read-only for the product)

| # | Command | Result |
|---|---|---|
| T1 | `node scripts/stage2/BuildStage2Plan.mjs --check` | `PASS plan current: 135 steps` (R26 default) |
| T2 | `node scripts/stage2/BuildStage2Plan.mjs --out docs/design/evidence/RC-PRE-N013/stage2-plan.json --expectations docs/design/evidence/RC-PRE-N013/expectations --window-root-name rc-pre-n013-stage2` | wrote 135 steps; W1 34 steps (est 291, cap 749 min), W2 101 (est 192, cap 1,043) |
| T3 | T2 with `--check` | `PASS plan current: 135 steps` |
| T4 | `... --expectations docs/design/evidence/RC-PRE-N013/expectations` (no `--out`) | refused, exit 1: "must name its own --out" |
| T5 | `--out docs/design/evidence/ALV-N028/stage1/stage2-plan.json --window-root-name x` | refused (R26 plan protected) |
| T6 | `--out C:/x.json` / `--expectations docs/nope` | refused (not repo-relative / folder missing) |
| T7 | Step-by-step comparison of the new plan with R26's after replacing the two paths | 135 = 135 steps; only **R-7** differs (carries the options) plus the three profile fields |
| T8 | `node scripts/stage2/Evaluate-Stage2.mjs step --plan docs/design/evidence/RC-PRE-N013/stage2-plan.json --step <id> --out <empty scratch> --exit 0 --candidate 8361b154…` for W01, W47, C-5, B01, X | W01 and B01 find their expectation in the new folder (they fail only on the absent report); C-5 reports "the expectation file docs/design/evidence/RC-PRE-N013/expectations/C-5.json is missing" (pending detection works) |
| T9 | `node scripts/stage2/ListWalkthroughExpectations.mjs --plan docs/design/evidence/RC-PRE-N013/stage2-plan.json --expectations <scratch folder holding only walkthrough-skips.json>` | `PASS 88 walkthrough runs listed`, 102 s |
| T10 | `node scripts/stage2/ListWalkthroughExpectations.mjs --only W47` (default) | `skip W47: W47.json exists` (R26 file not overwritten) |
| T11 | `node scripts/stage2/CheckEnvironment.mjs --candidate 8361b154… --pins docs/design/evidence/RC-PRE-N013/expectations/environment.json --out <scratch>` | **28 of 30**: FAIL working tree clean (expected during preparation), FAIL coverage (FR-5); everything else ok (identity, versions incl. the re-pinned browsers, PDF engine, committed hashes, processes, ports, npm) |
| T12 | the same with the R26 pins | 48 of 55: `9e580f1` unknown (exit 128), Edge, Chrome, ledger hash, coverage, clean tree |
| T13 | `CheckEnvironment.mjs … --coverage ../x.py` | refused, exit 2 |
| T14 | `Invoke-Stage2Window.ps1 -Window 1 -Candidate 8361b154… -Plan <new plan> -OutRoot <scratch>\dryrun-rc-pre-n013-stage2 -DryRun` | 34 commands written; E1 uses the new pins, B01-B07 and B-union the new partition and B-list, R-7 the new options; `window.json` planSha256 = `02e26494…b4b3a6` = the file's hash. Window 2 can't be dry-run: the driver requires a passed Window 1 folder. |
| T15 | `node --test tests/stabilization/stage2-evaluator.test.mjs tests/stabilization/stage2-driver-chaining.test.mjs tests/stabilization/stage2-c4-abort-scope.test.mjs` | 24/24 pass, 5 s |

Raw outputs are kept only in the session scratchpad, outside Git.

## 4. Expectations: `docs/design/evidence/RC-PRE-N013/expectations/`

- **Copied byte-for-byte from R26 (97 files):** all except the seven below; `cmp` confirmed each.
- **Reconciled by read-only listings on `8361b154`:**
  - all 88 walkthrough runs (W01-W63, every F-browser variant, V-2) relisted: **83 identical** to R26 byte-for-byte;
  - the mocked suite M (262) and F-firefox, F-msedge, F-chrome (131 each) and V-1 (4): identities equal.

| File | Status | Basis |
|---|---|---|
| `W47.json` prescription-workflow | **draft, regenerated** 15 → 20 tests | listing (T9 / lister write) |
| `W48.json` prescriptions | **draft, regenerated** 10 → 8 (+5 / -7 titles) | listing |
| `W53.json` safety | **draft, regenerated** 11 → 16 | listing |
| `W60.json` treatment-plans-complete | **draft, regenerated** 12 → 13 | listing |
| `W63.json` patient-workspace | **draft, regenerated** 16 → 20 | listing |
| `environment.json` | **draft** (section 5) | Git, installed versions |
| `C-5.json` | **PENDING; deliberately absent.** Its totals come only from an authorized full green `npx vitest run` with the JSON reporter on the final tree, passed through `BuildStage2Expectations.mjs vitest` (which refuses a red run). Not from a listing or an earlier count. Until then the evaluator refuses C-5. | |
| `B-list.txt`, `B.json`, `backend-partition.json` | copied; **verification owed** (7,665 expected unchanged: no backend or test change since `f3800c07`) | needs P5 |
| `X.json` | copied; stage 8 (5) and stage 13 (19) step ids match; outcomes proven only by Window 2's X | readiness R01 |
| `R-1`, `R-2`, `R-5`, `G-rehearsal` | copied; no `tests/`, scripts-under-test, or migration change since R26 | Git |

The five drafts must be relisted on the final clean candidate (P6). If any byte differs, it is replaced before the freeze.

## 5. Draft environment pins (`expectations/environment.json`)

Differences from the R26 pins (everything else identical in value):

| Field | R26 | Draft | Still to verify on the final clean candidate |
|---|---|---|---|
| `approvedImplementation` | `9e580f1` (private history only) | `8361b154b5b1ee1fe8830821619e2f7193ce0487` | P1 |
| `authorizedProductExceptions` | 25 files | none (all 25 already equal at `8361b154`; FR-1 asks for full identity) | P1 |
| `versions.edge` | 159.0.4402.55 | **159.0.4402.72** | P2: re-read at the final preflight; pins confirmed or updated **before** the freeze |
| `versions.chrome` | 159.0.8154.107 | **159.0.8154.112** | P2 |
| ledger `committedSha256` | `902efd56…` | `c9707b45dce97c7f70d3c590339088434802e248d8cfe87d0bb8044d6af1d689` (at `8361b154`) | recompute if the freeze commit edits the ledger |
| `note` | R26 text | draft text | finalized at freeze |

**FR-3 stability:**

- E1 and E2 each check both versions against the pins, so a change between windows stops Window 2 at E2.
- On top of that, record the two `ProductVersion` values in the freeze record. Before each window, the operator confirms no browser update is pending (`edge://settings/help` and `chrome://settings/help` show the pinned versions).
- Browser update policy is left as it is; changing it would need its own decision.

## 6. Coverage gap found during preparation: decision FR-5 (new)

`python -I docs/design/evidence/ALV-N028/stage1/build_stage1_coverage.py --check` now fails: **"ledger has 137 table rows, proposal Appendix A has 121"**. The ledger gained a new table for N038, N042, N037 and N039 (N38-1 to N39-6, plus its header row) after the R26 snapshot. This check runs in **E1, E2 and R-6**, so both windows would stop at their first step. The readiness record R01 did not list it.

Options:

- **(A)** Edit the N028 generator to stop at the ledger's "Pre-release stories after ALV-N028" heading. This changes an R26 evidence file.
- **(B, recommended)** A new RC-PRE-N013 generator in this folder. It reproduces the N028 rows 1-121 unchanged (it reads the ledger only up to that heading), maps the 15 new rows N38-1 to N39-6 to plan steps (the mapping is readiness R01 section 4), and writes its own coverage outputs here. The plan is then rebuilt with `--coverage docs/design/evidence/RC-PRE-N013/<script>.py`; the tooling above already supports it.

Either way, the work needs approval and review. **Not written in this pass.**

## 7. Preflight checklist P0-P10

Run from `<main-checkout>` (no brackets). `C` = `8361b154b5b1ee1fe8830821619e2f7193ce0487` until the freeze commit exists; then `C` = the freeze SHA. `NEW` = `docs/design/evidence/RC-PRE-N013`.

| # | Check | Exact command | Inputs → outputs | Expected | Status |
|---|---|---|---|---|---|
| P0 | Baseline | `git fetch; git rev-parse main origin/main` | → console | both `8361b154…` | **PASSED** 2026-12-20 |
| P1 | Candidate identity | `git diff --quiet 8361b154 <freeze SHA> -- <productPaths>` and E1's own identity checks | pins → console | exit 0; changed files only under allowed prefixes | **partly passed** (T11 on `8361b154`); **OWED** on the freeze SHA |
| P2 | Environment | `node scripts/stage2/CheckEnvironment.mjs --candidate <C> --pins NEW/expectations/environment.json [--coverage <FR-5 script>] --out <private>\env.json` | pins → private JSON | `PASS environment` | **OWED** (28/30 now; clean tree and FR-5 outstanding) |
| P3 | Plan current | `node scripts/stage2/BuildStage2Plan.mjs --check --out NEW/stage2-plan.json --expectations NEW/expectations --window-root-name rc-pre-n013-stage2 [--coverage …]`; and the default `--check` | contract, partition → console | both `PASS plan current: 135 steps` | **PASSED** on the draft (T1, T3); **OWED** after FR-5 and the freeze edits |
| P4 | Coverage | `python -I <coverage script> --check` | ledger → console | `coverage map current` | **BLOCKED** on FR-5 |
| P5 | Backend build and listing | `dotnet build src\Alveara.Api.Tests\Alveara.Api.Tests.csproj -c Debug --nologo -v q -nr:false` then `dotnet test … --no-build --list-tests > <private>\B-list.txt` then `node scripts/stage2/BuildBackendBatches.mjs check <private>\B-list.txt NEW/expectations/backend-partition.json` | build → private list | 7,665 entries; `partition sound`; equal to `NEW/expectations/B-list.txt` | **OWED** (about 3 min; ≤ 10 min, no Go needed) |
| P6 | Walkthrough relisting on the final tree | `node scripts/stage2/ListWalkthroughExpectations.mjs --plan NEW/stage2-plan.json --expectations <private empty folder + walkthrough-skips.json>` then byte-compare with `NEW/expectations` | → private | 88 identical | **PASSED on `8361b154`** (T9); **OWED** on the freeze tree |
| P7 | Full green Vitest for C-5 | (in `src/alveara-client`) `npx vitest run --reporter=default --reporter=json --outputFile=<private>\C-5.json` then `node scripts/stage2/BuildStage2Expectations.mjs vitest <private>\C-5.json NEW/expectations/C-5.json` | → `C-5.json` | green; expectation written once | **OWED; needs authorization** (full client suite; R26's C-5 estimate 4 min, cap 12) |
| P8 | Evaluator self-tests and offline evaluation | `node --test tests/stabilization/stage2-*.test.mjs`; then `Evaluate-Stage2.mjs step --plan NEW/stage2-plan.json` against **report inputs regenerated by their own source** (P5's list for B-list, P7's JSON for C-5, a W47/W48/W53/W60/W63 listing turned into a synthetic all-pass Playwright report) | private → console | PASS for every regenerated expectation | **self-tests PASSED** (T15); **offline evaluation OWED** |
| P9 | Dry runs | `Invoke-Stage2Window.ps1 -Window 1 -Candidate <C> -Plan <NEW plan> -OutRoot <test-data-root>\Temp\rc-pre-n013-stage2 -DryRun`; Window 2 likewise with `-FirstWindowFolder` | → private | every command shows NEW paths | **W1 PASSED on the draft** (T14, scratch root); **OWED** on the freeze SHA. Window 2 can only be dry-run after Window 1 passes (the driver refuses otherwise): state this in the freeze record, and accept or not |
| P10 | Machine state and leak baseline | `LeakInventory.ps1 -Out <private>\leak-pre.json`; no stray `AlveraTest_%`, `AlveraWalk_%`, `AlveraChain_%`; ports free | → private | known residue only, recorded | **OWED** (ports and processes free in T11) |

Failure diagnosis is unchanged from readiness R01 section 7: stop at the first failure, diagnose from the private logs, fix in a reviewed change, prove the fix with a focused run, and retry an official window only on a new Go.

## 8. Order, duration, manual E2E (unchanged)

- **Window 1 (backend first):** E1, L1, R-1 to R-7, P, C-1 to C-5, builds, B-list, B01-B07, B-union, S1.
- **Window 2:** E2, M, V, F-browser runs, W01-W63, G, **X (the whole chain, including changed stages 8 and 13)**, S2.
- **Planning figures:** about 4 h 15 min to 4 h 45 min in total, plus 30-45 min of preflight; not measured on this candidate. Caps as in the plan.
- **Owner's manual E2E (O-2):** after both windows pass and their evidence is reviewed, on the same candidate. Carry N38-3, N42-3, N37-3 and N39-3/N39-6, including the **actual 200 % browser zoom** for both N039 phases and the outstanding accessibility checks (readiness R01 section 8).

## 9. FR-4: requirements for the manual-E2E dataset (decision still open)

Requirements:

- A **fresh, dedicated** synthetic database, not AlveraDev, not a test template and not a walkthrough or chain database.
- Created at the frozen candidate by its own migrations.
- Seeded only with synthetic data.
- Named for this run, for example `AlveraE2E_RCPREN013`, and removed or kept by a recorded owner decision afterwards.

The seed must cover the reworded steps:

- patients with active and resolved alerts and open clearances (N37-3);
- a treatment plan with several versions and activity (N38-3);
- prescriptions including a draft and an older quick entry (N42-3);
- a patient with full Details for the Personal, Contact and status cards, plus enough records for the sub-tab counts (N39-3/N39-6);
- billing and follow-up data for the billing and follow-up tabs.

Inputs needed to choose the seed after the automated run:

1. Which seeding route exists at the candidate: the walkthrough `SetUp` state, a seeding script, or manual entry through the UI. To be inventoried; nothing assumed.
2. The final manual-E2E script (MANUAL_E2E_STABILIZATION_PLAN_R05 plus the reworded N-rows) and the counts it expects.
3. The clock the owner wants: real or injected.
4. The users and roles, including MFA, the owner will sign in with.
5. The retention and cleanup decision for the dataset after the E2E.

## 10. Unresolved before the freeze can be authorized

1. Independent review of this record, the tooling diff (section 3) and the draft expectations and pins.
2. **FR-5:** the coverage-generator decision, then its implementation and review.
3. **P7:** authorization for the full Vitest run that sets C-5.
4. Preflight P1, P2, P4, P5, P6, P8 (offline), P9 and P10 on the final clean tree, with confirmation of the browser pins (FR-3).
5. Acceptance that Window 2 can only be dry-run after Window 1 passes.
6. The owner's Go for the freeze, then Window 1; Window 2 only after Window 1 passes.

After the run: FR-4 (the dataset choice), then the owner's manual E2E, then the release-transition clearance for N013. The N013 items still open (D-3, the D-5 channel, the Inno licence check) are in addendum A2.

---

## Addendum A1 (2026-12-20): FR-5, C-5 and the backend inventory

Session CC-20261219-usk5. Authorized by the owner's order of 2026-12-20: implement FR-5 option B, run the full client Vitest for C-5, and build and list (not run) the backend tests. Still unstaged and uncommitted. Raw reports and logs stay in the session scratchpad, outside Git.

**Baseline:** after `git fetch`, local `main` = `origin/main` = `8361b154b5b1ee1fe8830821619e2f7193ce0487`, unchanged.

### A1.1 FR-5 option B: coverage

New files:
- `build_coverage.py`: the generator.
- `COVERAGE.md` and `coverage.json`: its generated outputs.

The ALV-N028 generator and its outputs are unchanged (`git diff` is empty).

- **Part A (L001-L121):** the ALV-N028 generator runs **unchanged** in its own `--check` mode over the ledger rows above "## Pre-release stories after ALV-N028". It must report its committed outputs current, which proves the R26 mapping is preserved byte for byte. Its output is captured, not printed, so R-6's `coverage map current` pattern can only be met by the new script's final line.
- **Part B:** the 16 extra table rows are 1 table header plus **15 obligations**, each confirmed individually: N38-1, N38-2, N38-3, N42-1, N42-2, N42-3, N37-1, N37-2, N37-3, N39-1, N39-2, N39-3, N39-4, N39-5, N39-6. Each is mapped once, and the generator enforces all of these:
  - every ledger row is mapped and every mapping names a ledger row;
  - the story matches;
  - automated rows name plan steps that exist;
  - a "Final manual E2E" row can only map to the manual E2E, and the reverse;
  - a row naming the accumulated chain must include X;
  - X is the Window 2 `scripts\Invoke-AccumulatedChain.ps1` step checked against this folder's `X.json`, which must contain stages 8 and 13.

| Obligation | Evidence | Plan steps (window) or manual step |
|---|---|---|
| N38-1, N42-1, N37-1, N39-1, N39-4 | automated | C-1, C-2, C-3, C-4, C-5, M (W1/W2) |
| N38-2 | automated | W60, W59, W61, W15, W14, W23, W18, W17, W05-W08, V-2, W36, X (W2) |
| N42-2 | automated | W47, W48, W01, X (W2) |
| N37-2 | automated | W53, W21, X (W2) |
| N39-2 | automated | W01-W63 (`patient-registration` runs in W39, `patient-workspace` in W63; every walkthrough opens sidebar groups), X (W2) |
| N39-5 | automated | W63, W47, W25, W48, W53, W05-W08, X (W2) |
| N38-3, N42-3, N37-3, N39-3, N39-6 | **manual E2E (O-2)** | the owner's final manual E2E, including the actual 200 % browser zoom (N39-3, N39-6) and the screen-reader check (N39-6) |

**Chain:** X stays in **Window 2** against `RC-PRE-N013/expectations/X.json`: 209 manifest steps, stage 8 with 5 and stage 13 with 19.

| Check | Command (repository root) | Result |
|---|---|---|
| Generate | `python -I docs/design/evidence/RC-PRE-N013/build_coverage.py` | wrote 121 ALV-N028 rows (checked) and 15 new rows (10 automated, 5 manual) |
| Check | the same with `--check` | `coverage map current`, exit 0 |
| Negative control NC1: mapping omitted | scratch copy without the `N37-2` entry | exit 1: "N37-2: ledger obligation not mapped" |
| NC2: unmapped new obligation | scratch copy reading a scratch ledger with an extra `N39-7` row | exit 1: "N39-7: ledger obligation not mapped" |
| NC3: chain dropped | scratch copy with N42-2 without X | exit 1: "N42-2: the row names the accumulated chain but the mapping omits X" |
| NC4: manual row as automated | scratch copy mapping N38-3 to W60 | exit 1: "N38-3: a manual E2E obligation cannot be discharged by plan steps" |

After the controls, the real draft passes again and the ledger is unchanged. The controls' scripts and logs are kept privately.

**Plan regenerated:**

```
node scripts/stage2/BuildStage2Plan.mjs --out docs/design/evidence/RC-PRE-N013/stage2-plan.json --expectations docs/design/evidence/RC-PRE-N013/expectations --coverage docs/design/evidence/RC-PRE-N013/build_coverage.py --window-root-name rc-pre-n013-stage2
```

- 135 steps: W1 34, W2 101, the same estimates and caps.
- Step ids, windows and order are identical to R26.
- After the two path substitutions, only four steps differ from R26:
  - **E1, E2**: add `--coverage docs/design/evidence/RC-PRE-N013/build_coverage.py`;
  - **R-6**: `python -I docs/design/evidence/RC-PRE-N013/build_coverage.py --check`;
  - **R-7**: `--check` with the same four options.
- The `--check` with those options passes, and the default `--check` passes, so the R26 plan is byte-identical.
- The Stage 2 tooling self-tests still pass, 24/24.

### A1.2 C-5 from a full green Vitest run

- **Command:** in `src/alveara-client`, `npx vitest run --reporter=default --reporter=json --outputFile=<private>\C-5.json`, the plan's own C-5 reporters.
- **Run:** exit 0 in 224 s, against R26's estimate of 4 min (cap 12).
- **Result:** **Test Files 239 passed (239); Tests 3117 passed (3117)**. JSON `success: true`, 0 failed, 0 pending, 0 todo, so no skips.
- **Raw report** SHA-256: `38b0ce42fb0799f56a5dbf5f27f4c3af40f82b0bc734fd49eef4b038dd806127` (private).
- **Expectation:**

  ```
  node scripts/stage2/BuildStage2Expectations.mjs vitest <private>\C-5.json docs/design/evidence/RC-PRE-N013/expectations/C-5.json --source-note "RC-PRE-N013 preflight 2026-12-20: full green vitest on the 8361b154 product tree"
  ```

  This wrote 239 files and 3,117 tests; R26 had 235 and 3,025.
- **Evaluator:**
  - `Evaluate-Stage2.mjs step --plan <RC-PRE-N013 plan> --step C-5` over that report and log: **PASS**, "3117 tests in 239 files (expected 3117 in 239)".
  - Control: R26's plan over the same report: FAIL, "expected 3025 in 235".

The run was on the working tree, whose product files are identical to `8361b154`. On the final clean candidate it is re-proven by Window 1's own C-5.

### A1.3 Backend inventory (built and listed; no backend test or batch was run)

| Step | Command | Result |
|---|---|---|
| BUILD-1 | `dotnet build src\Alveara.Api.ChainHost\Alveara.Api.ChainHost.csproj --nologo -v q -nr:false` | exit 0, 22 s, 0 errors |
| BUILD-2 | `dotnet build src\Alveara.Api.Tests\Alveara.Api.Tests.csproj -c Debug --nologo -v q -nr:false` | exit 0, 14 s, 0 errors |
| B-list | `dotnet test src\Alveara.Api.Tests\Alveara.Api.Tests.csproj --no-build --list-tests` | exit 0, 34 s |
| Evaluator | `Evaluate-Stage2.mjs step --plan <RC-PRE-N013 plan> --step B-list` | **PASS: 7665 discovered cases = the frozen inventory** |
| Multiset | sorted listed cases, fresh vs `expectations/B-list.txt` | **identical**: 7,665 entries, 7,664 distinct; the one repeated display name (a `StaffPhotoTests` case whose truncated arguments collide) has the same multiplicity in both |
| Partition | `node scripts/stage2/BuildBackendBatches.mjs check <fresh list> RC-PRE-N013/expectations/backend-partition.json`, and the same over the frozen list | both: "partition sound: every case in exactly one batch; every filter selects exactly its batch" |
| Build identity | `node scripts/stage2/RecordBuildIdentity.mjs --candidate 8361b154… --out <private>` | PASS. `Alveara.Api.dll` `da447c97…`, `Alveara.Api.Tests.dll` `d35aa9c7…`, ChainHost `9c182e6e…`, TestSupport `d5fdef34…`. The client dist on disk is `219813a9f048a9dc…`, an existing build; it was not rebuilt here. |

No inventory difference, so `B-list.txt`, `B.json` and `backend-partition.json` stay as copied.

### A1.4 Other checks in this pass

- **Environment check** with the new pins and `--coverage`: **29 of 30**. The only failure is the working tree, which isn't clean during preparation. The coverage check now passes.
- **Window 2, offline:** all 101 steps. The 97 repository paths they name all exist, none points into ALV-N028, and every script exists. The leak allow-list is `rc-pre-n013-stage2` plus `chain-output/`. X checks `RC-PRE-N013/expectations/X.json` against `{W1}\reports\build-identity.json`. The driver's requirement for a real passed Window 1 before any Window 2 run is kept.
- **Product diff:** `git diff 8361b154 -- <productPaths>` is empty, and there are no untracked files under `src/` or `build/`. `.colaberry/`, the R26 records and the ALV-N028 coverage outputs are untouched. The private archive was not accessed.

### A1.5 P0-P10 status after this pass

"Draft" means passed on the working tree, whose product files equal `8361b154`. Every check marked "clean candidate" must pass again on the freeze SHA.

| # | Status |
|---|---|
| P0 baseline | PASSED |
| P1 candidate identity | draft PASSED (product diff empty); **owed on the clean candidate** |
| P2 environment | draft 29/30 (tree not clean only); **owed on the clean candidate (30/30)**, with the browser pins re-read (FR-3) |
| P3 plan current | PASSED on the draft (new and default); **owed again on the freeze commit** |
| P4 coverage | **PASSED** on the draft; **owed on the clean candidate** (also run as R-6 and in E1/E2) |
| P5 backend build and listing | **PASSED**: 7,665, multiset identical, partition sound. The listing is re-proven by B-list in Window 1 |
| P6 walkthrough relisting | PASSED on `8361b154` (88 runs); **owed on the freeze tree** |
| P7 C-5 | **PASSED**: 239 files, 3,117 tests, expectation written and accepted |
| P8 evaluator | self-tests PASSED (24/24); offline acceptance PASSED for C-5 and B-list. **Owed:** offline acceptance of the five redrafted walkthrough expectations (W47, W48, W53, W60, W63) against a synthetic all-pass report built from their listing |
| P9 dry runs | Window 1 PASSED on the earlier draft plan; **owed on the freeze SHA with the regenerated plan**. Window 2 only after a real Window 1 pass |
| P10 leak baseline | **owed** (on the day; ports and processes free in the draft environment check) |

### A1.6 Readiness

**The draft is ready for independent freeze review.** Every expectation now exists; none is pending. FR-5, C-5 and the backend inventory are resolved on the draft.

What still blocks authorizing the freeze:

1. Review of the tooling diff (three scripts), `build_coverage.py` and its outputs, the draft expectations and the draft pins.
2. The P8 offline acceptance of the five walkthrough drafts.
3. On the final clean candidate, which is the freeze commit on top of `8361b154`: P1, P2 (30/30, with the browser pins confirmed), P3, P4, P6, P9 Window 1, and P10.
4. The owner's Go for the freeze, then Window 1; Window 2 only after Window 1 passes.

FR-4 (the manual-E2E dataset) is needed only after the automated run. A draft check never substitutes for a check that must pass on the clean candidate.

Changed paths in this pass:
- `docs/design/evidence/RC-PRE-N013/build_coverage.py`, `COVERAGE.md`, `coverage.json` (new);
- `stage2-plan.json` (regenerated);
- `expectations/C-5.json` (new);
- this addendum.

---

## Follow-up A2 (2026-12-20): P8 offline evaluator checks and Python resolution

Session CC-20261219-usk5. Authorized by the owner's order of 2026-12-20: offline checks and read-only test listings only. A1 above is unchanged. Still unstaged and uncommitted. Raw listings, simulated reports and logs stay in the session scratchpad, outside Git.

**Baseline:** after `git fetch`, local `main` = `origin/main` = `8361b154b5b1ee1fe8830821619e2f7193ce0487`. The working tree shows only the known drafts: three modified tooling scripts and the two untracked folders. The product paths are identical to `8361b154`, with no untracked files under `src/` or `build/`.

### A2.1 P8: offline evaluator checks for W47, W48, W53, W60, W63

These are **offline evaluator checks, not walkthrough runs.** Each walkthrough's real execution is still owed in Window 2.

**Method:**

1. **Listing.** For each step, fresh `--list` JSON came from the step's own plan config. All five steps are Window 2 Chromium runs with no step environment, so `ALV_E2E_BROWSER` and `PLAYWRIGHT_JSON_OUTPUT_NAME` were removed, as the driver does. In `src/alveara-client`:

   ```
   npx playwright test --config=<config> --list --reporter=json
   ```

   The configs: W47 `playwright.prescription-workflow.config.ts`, W48 `playwright.prescriptions.config.ts`, W53 `playwright.safety.config.ts`, W60 `playwright.treatment-plans-complete.config.ts`, W63 `playwright.workspace.config.ts`. All exited 0.
2. **Simulated report.** A scratch converter (`simulate.mjs`) reads only the listing and the planned skip rule (`expectations/walkthrough-skips.json`, which names skips only for W02, W03, W55 and W56). It never reads an expectation file. It keeps the listing's suites, specs, projects and every test entry, so the multiplicities are preserved. It gives each test one result, `passed` or the planned `skipped`, and sets `stats` to unexpected 0 and flaky 0.
3. **Evaluator.** The real evaluator, with the step's own report path `{S}\reports\<id>.json`:

   ```
   node scripts/stage2/Evaluate-Stage2.mjs step --plan docs/design/evidence/RC-PRE-N013/stage2-plan.json --step <id> --out <scratch S> --exit 0 --candidate 8361b154… --write <verdict>
   ```

   - **Pass 1:** the log holds only "OFFLINE SIMULATED REPORT". This shows the Playwright part on its own; the step fails only on the runner log lines that a real run writes.
   - **Pass 2:** a synthetic log with the two lines the plan requires, built from the plan's own patterns and marked simulated. This shows nothing else stops the step.

| Step | Walkthrough | Listing sha256 (first 16) | Simulated | Pass 1: Playwright part | Pass 1: overall | Pass 2: overall |
|---|---|---|---|---|---|---|
| W47 | prescription workflow | `a778e4ec29f5b279` | 20 passed | **PASS** 20 (expected 20) | FAIL, log-content only | **PASS** |
| W48 | prescriptions | `2c616e4daa9fc0d7` | 8 passed | **PASS** 8 (expected 8) | FAIL, log-content only | **PASS** |
| W53 | safety | `3ea12b250aa5c75f` | 16 passed | **PASS** 16 (expected 16) | FAIL, log-content only | **PASS** |
| W60 | treatment plans complete | `8a4fbe7ab3b7d3e1` | 13 passed | **PASS** 13 (expected 13) | FAIL, log-content only | **PASS** |
| W63 | patient workspace | `b3c8507548c10a76` | 20 passed | **PASS** 20 (expected 20) | FAIL, log-content only | **PASS** |

The evaluator resolved each step's new expectation `docs/design/evidence/RC-PRE-N013/expectations/<id>.json` and matched the exact multiset of project, file, full title and outcome.

**Negative controls** (temporary copies of the W48 report; the passing inputs were not changed and still pass afterwards):

| Control | Result |
|---|---|
| One test renamed | exit 1: `missing: [chromium] prescriptions-real-backend.spec.ts > SETUP: Ann has her allergies reviewed …` and `unexpected: … (renamed)` |
| One test removed | exit 1: the same `missing:` line; "playwright 7 tests (expected 8)" |
| R26 plan against the passing W47 report | FAIL: "20 tests (expected 15)". So the RC-PRE-N013 plan, not R26's, supplied the expectation above |

No failure was found in the listings, the conversion, the expectations or the evaluator. No correction is proposed. The five draft expectation files stay as written.

### A2.2 Python resolution in the runner shell

**How the runner calls Python:**
- The driver runs "exe" steps, including R-6 (`python -I docs/design/evidence/RC-PRE-N013/build_coverage.py --check`), through `cmd.exe /d /s /c` from the repository root, with the environment of the PowerShell that launched it.
- E1 and E2 call bare `python` through Node's `spawnSync`, without a shell.

**What bare `python` resolves to here:** the checks ran in Windows PowerShell 5.1.26100 as the owner's user account, not elevated.

- First hit on PATH: `<user-windowsapps-dir>\python.exe`. This is an **app execution alias** (reparse tag `0x8000001b`) of the Python install manager (package `PythonSoftwareFoundation.PythonManager` 26.5.240.0). It forwards to `<python-install-dir>\python.exe`, **Python 3.14.6**.
- Second hit: `<python-manager-bin-dir>\python.exe`, an ordinary file that resolves to the same 3.14.6.

| Route | Result |
|---|---|
| `cmd.exe /d /s /c "python --version"` | `Python 3.14.6`, exit 0 |
| `cmd.exe /d /s /c "python -I docs/design/evidence/RC-PRE-N013/build_coverage.py --check"`, the plan's exact command | `coverage map current`, exit 0 |
| A child `powershell.exe -NoProfile -NonInteractive`, then the same command through `cmd` | `coverage map current`, exit 0 |
| `CheckEnvironment.mjs … --coverage …` (A1.4) | coverage ok |

**Finding:** in this user's interactive, non-elevated shell, bare `python` works through the alias. The review shell's failure fits how app execution aliases behave: they can't be opened from some contexts, such as a different or sandboxed process context. That is not a missing installation. Nothing here proves the official runner shell will be this one.

**Proposed reproducible fix, for review only; nothing changed:**

1. Launch both windows from an ordinary, non-elevated Windows PowerShell as the same user.
2. In that window only, before calling the driver, prefix the real interpreter folder to PATH:

   ```
   $env:Path = '<python-install-dir>;' + $env:Path
   ```

   This changes no machine-wide PATH or alias setting. Verified here: `where python` then lists `<python-install-dir>\python.exe` first, and the plan's exact R-6 command passes through `cmd`.
3. Put that line and a check `python -c "import sys; print(sys.executable, sys.version)"` in the freeze record's launch commands, and record its output in the private preflight evidence.
4. E1 already fails at once if bare `python` can't run, because its coverage check uses it. That is a stop before any test, not a false pass.
5. Optional tooling follow-up: pin `versions.python` (3.14.6) in the environment pins, with a matching CheckEnvironment read. This is a tooling change, so it would need its own review.

### A2.3 Status and readiness

| # | Status after A2 |
|---|---|
| P0 | PASSED |
| P1 candidate identity | draft PASSED; **owed on the clean candidate** |
| P2 environment | draft 29/30 (tree not clean only); **owed on the clean candidate, 30/30**, with browser pins re-read and the Python launch line in place |
| P3 plan current | draft PASSED; **owed on the freeze commit** |
| P4 coverage | draft PASSED, including through `cmd` with bare `python`; **owed on the clean candidate** |
| P5 backend list | PASSED (A1.3) |
| P6 walkthrough relisting | PASSED on `8361b154`; **owed on the freeze tree** |
| P7 C-5 | PASSED (A1.2) |
| P8 evaluator | **PASSED offline**: self-tests 24/24; C-5 and B-list (A1); W47, W48, W53, W60, W63 (A2.1) with negative controls. Real execution of these walkthroughs is owed in Window 2 |
| P9 dry runs | **owed on the freeze SHA**; Window 2 only after a real Window 1 pass |
| P10 leak baseline | **owed** on the day |

**Readiness:** the draft is **ready for independent freeze review**. Every preparation-phase check has now passed on the draft, and no expectation is pending.

Still needed before the windows can run:

1. Independent freeze review: the tooling diff, the coverage generator and outputs, the expectations, the pins, this record, and the proposed Python launch line (A2.2).
2. The owner's separate approval for the freeze.
3. On the clean freeze commit: P1, P2, P3, P4, P6, P9 Window 1, and P10.
4. The owner's Go for Window 1, then Window 2 only after Window 1 passes.

A draft check never substitutes for a check that must pass on the clean candidate.


_Redaction note (freeze copy, 2026-12-20): user-specific paths and the account name in A2.2 are replaced by placeholders (`<python-install-dir>` and similar). The unredacted text is kept in private evidence, outside Git._
