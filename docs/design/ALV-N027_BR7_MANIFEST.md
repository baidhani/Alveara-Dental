# ALV-N027 BR-7 (frontend breadth): run manifest (DRAFT for review)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-05
- **Status:** **DRAFT revision 2, not frozen.** Revision 1 (`b2d32719…414f`) was reviewed in R07 (SHA-256 `a10163eacd93c2c073f7ffa6b6c1034bcbaa8257bdf3699bcc088f99b27dd898`). R07 required:
  - port 5173 free before X;
  - "no tracked file changes", where ignored build and test output is allowed;
  - the read-only checks separated from P8, with the T-check run from the repository root;
  - the six Add location axe entries required.
  - Drafted under commit review R06 (SHA-256 `31268511b432e733709457264b020441af52b81be62fa2efffdab71edcd1f0bc`).
  - **Freeze:** after review, the owner confirms this file's SHA-256, and it is committed unchanged in a documents-only freeze commit with PROGRESS.md (P2).
  - **After the freeze:** nothing below changes.
  - **The run needs its own Go.** Results go into a separate result record, never into this file.
- **Scope:** brief BR-7. The complete mocked Playwright UI suite once on the final tree, plus the real-browser visual matrix. It is frontend regression only (proposal `ALV-N027_BR7_VERIFY_FIRST_PROPOSAL.md` revision 3).
- **Tree under test:** `0e73e8a` (`0e73e8a96905f3d460ff46edd24ce958924ffc54`; P2 checks the freeze diff from it).
  - Its only `src/` or `scripts/` difference from the slice 8 closure tree `4c971ad` is `src/alveara-client/e2e/slice2-matrix-real-backend.spec.ts`, the test-5 repair approved in R02 and R03 (committed blob `a42a63c06618834e729cab1a0335123d134aabec544f43524ce946b31fc505da`).
  - `origin/main` is `4c971ad`; nothing is pushed by this run.
- **Untouched:** the OneDrive checkpoint folder `20261205-4c971ad` (its sync check is deferred), its `MANIFEST.md` and `checkpoint.sha256`, and the 72 `Test-Data/` artifacts. No command here reads or writes them, except the read-only T-check.

## 1. Paths and the wrapper

- **`<S>`:** `C:\Users\firas\AppData\Local\Temp\claude\dfe629a69afb811c\afb95fc1-46b3-41b8-895f-3a50adaec3d9\scratchpad\br7-run`.
  - It must not exist before P1, and is created empty at the start.
  - All logs go to `<S>\logs\<id>.log`; the matrix artifacts go to `<S>\X-matrix`.
  - **No tracked repository file may change** during the run.
    - The build writes the git-ignored `src/alveara-client/dist/`.
    - Playwright may write the git-ignored `src/alveara-client/test-results/` and `playwright-report/`.
    - Those ignored outputs are expected and allowed. Any change to a **tracked** file, or any new **non-ignored** untracked path, is a failure (P3, checked between runs).
- **Client commands** (B, M) run from `/C/Users/firas/Documents/AI-Project-[Alveara-Dental]/src/alveara-client`, the upper-case path.
  - Each log has a header (command, cwd, HEAD taken with `git -C "C:/Users/firas/Documents/AI-Project-[Alveara-Dental]"`, start time) and a footer (end time, wall-clock seconds, exit code).
- **The matrix (X)** runs through the exit-code-preserving wrapper of the slice 8 manifests, started from Git Bash:

  ```
  ( powershell -NoProfile -Command 'Set-Location -LiteralPath "C:\Users\firas\Documents\AI-Project-[Alveara-Dental]"; & .\scripts\Invoke-RealBackendWalkthrough.ps1 -Config playwright.slice2-matrix.config.ts -OutputVariable SLICE2_MATRIX_E2E_OUT -OutputDir "<S>\X-matrix"; exit $LASTEXITCODE' > "<S>/logs/X.log" 2>&1; rc=$?; echo "exit code: $rc" >> "<S>/logs/X.log"; exit $rc )
  ```

  - `<S>` is written out in full.
  - No `-SkipBuild`: the runner builds the chain host from the tree under test.
  - No `-InjectedClockUtc`: the real clock.
  - The run uses a throwaway database, never AlveraDev.
- **The P8 probe:** the same wrapper with `& cmd.exe /c "exit /b 7"` in place of the runner, logged to `<S>/logs/P8.log`. Both the log's last line and the wrapper status must be 7.

## 2. Pre-run checks

### 2.1 Read-only checks (run from the repository root, `/c/Users/firas/Documents/AI-Project-[Alveara-Dental]`)

| # | Check | Required |
|---|---|---|
| P1 | `git rev-parse HEAD` | the freeze commit |
| P2 | `git diff --name-only 0e73e8a HEAD` | exactly this manifest and PROGRESS.md |
| P2a | `git diff --name-only 4c971ad HEAD -- src scripts` | exactly `src/alveara-client/e2e/slice2-matrix-real-backend.spec.ts`; its blob `git show HEAD:<path>` has SHA-256 `a42a63c06618834e729cab1a0335123d134aabec544f43524ce946b31fc505da` |
| P2b | the frozen skip list: committed blob of `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/K4_EXPECTED_SKIPS.txt` | SHA-256 `d1a82b4ac311094fc34aed50937611cd9889e4cc10efca21692107b9dfb467d3`, unchanged since `ab6ae04` |
| P3 | `git status --porcelain` (shows tracked changes and non-ignored untracked paths only) | exactly ` M "GPT Docs/Alveara_Dental_Execution_Plan_v4.md"`, `?? Test-Data/`, `?? docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md` |
| P4 | T-check, **from the repository root:** `find Test-Data -type f \| sort` equals the sorted paths of `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/TEST_DATA_INVENTORY.txt`, then `sha256sum --check --strict --quiet` on that file (its paths are relative to the root) | all 72 paths and hashes match |
| P5 | residue (`AlveraTest_`, `AlveraWalk_`, `AlveraChain` counts) | `1 0 0` |
| P6 | `<S>` | does not exist |
| P7 | port **5173** (`Get-NetTCPConnection -LocalPort 5173 -State Listen`) | **nothing listening**. The matrix config sets `reuseExistingServer: true` for 5173, so an existing Vite server there would be reused instead of one started from this tree. Ports 4173 and 4174 need no check, because the mocked config sets `reuseExistingServer: false` and fails if they are busy. Port 5072 is checked by the runner itself |

### 2.2 The writing check (after 2.1 passes)

| # | Check | Required |
|---|---|---|
| P8 | create `<S>` and `<S>\logs`, then the wrapper probe (§1). It writes only `<S>/logs/P8.log` in the scratchpad, nothing in the repository | the log's last line and the wrapper status both 7 |

## 3. Runs (in this order; one attempt each)

| # | Run | Required | Estimate | Cap |
|---|---|---|---|---|
| **B** | `npm run build` (client) | exit 0. The mocked suite serves this fresh `dist/` (`npm run preview`) | 12–14 s | 120 s |
| **M** | `npx playwright test` (the complete mocked suite: projects `desktop`, `tablet`, `desktop-dev`, `tablet-dev`) | exit 0; Playwright's summary shows exactly **`191 passed`** and **`33 skipped`**, and no `failed`, `flaky` or `did not run` line | 24–26 s | 120 s |
| **X** | the matrix, through the wrapper (§1) | wrapper status 0; log ends `exit code: 0`; Playwright's summary exactly **`10 passed`**, nothing else; plus the evidence checks of §4 | 104–118 s plus the chain-host build (about 10 s) | 300 s |

- **Total cap:** 10 minutes, including the checks.
- **Between each pair of runs, and after X:** P3, P4 (from the repository root) and P5 again. Before X also P7 again, because port 5173 must still be free; B and M use no server on 5173. Anything other than their required results stops the run.

### 3.1 M: the 33 skips by identity

- **How:** take every skipped line of M's list-reporter output (a line starting with `-` and an index); remove the `-` and the index; strip carriage returns and trailing spaces; sort.
- **Required:** the result equals `K4_EXPECTED_SKIPS.txt` (P2b) **line for line**.
- **What the 33 are:**
  - `architecture-map` 2;
  - `login-layout-polish` 9;
  - `login-presentation-access` 6;
  - `login-presentation` 12;
  - **`server-states-real-backend` 4**: two tests in `desktop` and `tablet`. That spec is the one real-backend spec the mocked config does not exclude (R01), and it skips itself there.
- **The rule:** any missing, extra or changed entry stops the run, even with the count at 33.
- **Total collected:** 224 = 191 + 33 (`desktop` 100, `tablet` 100, `desktop-dev` 12, `tablet-dev` 12).

## 4. X: the matrix evidence checks

The runner keeps `<S>\X-matrix\slice2-matrix-evidence.json`, written by the spec's `afterAll`. After X passes, these checks are made on it:

1. **It exists and parses.**
2. **The six test-5 form-position measurements (R06):** `measurements["05-configuration/<vp>/<theme>/form-top-px"]` must be present, a number, and within `-1 ≤ value < viewport height`, for **all six** combinations:

   | `<vp>` | viewport height | `<theme>` |
   |---|---|---|
   | `1280` | 800 | `light`, `dark` |
   | `390` | 844 | `light`, `dark` |
   | `zoom200` | 400 | `light`, `dark` |

3. **No skipped-branch key:** no `05-configuration/*/*/add-location` key exists. The removed branch's "not offered on this tab" record must not appear.
4. **The six Add location axe entries (R07):** `axe["05-configuration-add-location/<vp>/<theme>"]` must **exist** for all six combinations of §4.2, each with `blocking = 0`. They are written by the `check()` on the open Add location form, so their presence proves the required branch ran in every viewport and theme.
5. **All other axe entries:** every `axe[*].blocking` is 0.

A missing, extra-branch or out-of-range value is a failure (stop rule 1), even if Playwright reported 10 passed.

## 5. Known failures

**None in BR-7's scope.** U-054 and U-072 are client unit-suite (K2) findings, and K2 is not part of BR-7. U-096 is in a real-backend walkthrough, also not part of BR-7. Any failure here is unknown.

## 6. Stop rules

1. **Any failure:**
   - a non-zero exit;
   - a count other than the pinned one;
   - a skip-identity difference;
   - a missing or failed evidence check (§4);
   - a missing summary line, which counts as a failure;
   - any failed pre-run or between-run check.

   Stop at once and report with the saved output. **No rerun, fix or loosening** without a new owner decision.
2. **A run over its cap,** or the total over 10 minutes: let the current run finish, then stop and report.
3. **No diagnostic capture:** no trace, API log, extra reporter or `--retries` beyond what the configs already set. The matrix config sets no retries.
4. **Residue:** anything other than `1 0 0` is reported, not deleted.
5. **Untouched:** AlveraDev, the OneDrive checkpoint folder and the 72 `Test-Data/` artifacts.

## 7. After the run

- **The evidence record:** the logs, `slice2-matrix-evidence.json` and the matrix screenshots stay in `<S>` until reviewed.
- **The result record:** the logs and the evidence JSON are proposed for a separate evidence commit (`docs/design/evidence/ALV-N027_BR7/`), with a note. The screenshots stay outside the repository unless the owner decides otherwise.
- **BR-7's result is reviewed on its own record.** The owner walkthrough, the final ALV-N027 review, the `DEFERRED_TO_ALV-N028` record, the handoff, the status files and the ZIP remain separate.
