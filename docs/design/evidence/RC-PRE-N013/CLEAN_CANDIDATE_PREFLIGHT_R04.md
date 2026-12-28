Written for: the independent reviewer of the RC-PRE-N013 R04 freeze.

# RC-PRE-N013 R04 clean-candidate preflight

This record is kept outside the candidate, so the candidate worktree stays clean. A private copy is in `<private-evidence-root>\RC-PRE-N013\r04-preflight\`.

| Item | Value |
|---|---|
| Candidate | **`77a17a55d36fcc3b56549ff54b9fdf0a8b1d991e`** on branch `rc/pre-n013-freeze-r04` (local only) |
| Direct parent | R03 `1dc6a8b0adfb865d4acc5894bd24357864926b80` |
| Preflight worktree | `<r04-worktree>`, detached, byte-exact |
| Freeze record | `docs/design/evidence/RC-PRE-N013/FREEZE_RECORD_R04.md` (in the candidate) |
| `main` / `origin/main` | `8361b154`, unchanged |
| Plan | `f819a42dc085e08180286ce42b82d59b4e7185dc4ba85a0a3e32c57ae1b83685`, unchanged |
| Runner | non-elevated Windows PowerShell 5.1, with a session-only Python PATH prefix |
| Authority | owner order of 2026-12-21: carry U-149 in R04; Vitest for C-5; builds, listings and preflight only |

**Changes from R03 (exactly 7 paths):**

- `src/alveara-client/src/pages/followups/FollowUpForm.tsx`
- `src/alveara-client/src/pages/followups/FollowUpScreens.test.tsx`
- `docs/stabilization/UNASSIGNED_FINDINGS.md`
- `docs/design/evidence/RC-PRE-N013/expectations/C-5.json`
- `docs/design/evidence/RC-PRE-N013/expectations/environment.json`
- `docs/design/evidence/RC-PRE-N013/FREEZE_RECORD_R04.md`
- `PROGRESS.md`

**Pinned product exceptions.** Each hash was taken from the staged blob and matches the committed blob in R04.

| File | SHA-256 |
|---|---|
| `FollowUpForm.tsx` | `440ce76a642ebb4f68ff2215f845487d9762f82ec1df4e4bd58c446fd728637d` |
| `FollowUpScreens.test.tsx` | `e54209b8d402befa74e297cc0582ef462d1de11f2f9f1bb25cb9949fc6b05974` |

Every other product path is byte-identical to `8361b154`. This was checked with `git diff --quiet` over the pinned `productPaths`, excluding only these two files, first on the staged tree and then by the environment gate on R04.

## Before the freeze

- The diagnostic worktree held only the 3 reviewed U-149 edits, and its diff was byte-identical to the reviewed private diff (`proposed.diff`, SHA-256 prefix `69934b36…`). After review, the U-149 row's status cell was reworded to the R04 state, as this order requires.
- **C-5 Vitest run.** The frozen command was run in `src/alveara-client` with a private output path: `npx vitest run --reporter=default --reporter=json --outputFile=<private>\C-5.json`.
  - Result: **239 files and 3,123 tests passed**, in 221 s.
  - Report SHA-256: `a4140298a4b1ff3b896405efd4ebae9297e2d29e965f4ba5b02539782a591cf5`.
- **C-5 expectation.** `BuildStage2Expectations.mjs vitest <report> <private out> --source-note …` produced the new file, which was then copied into place. (The builder refused to overwrite the existing file, because expectations are written once.)
  - Against R03: the file set is unchanged at 239; **+6 tests, all `U-149 …` in `FollowUpScreens.test.tsx`; 0 removed**. The `note` is the only other change. The line diff is larger because the test order differs; the content is the same.
  - The Stage 2 evaluator returned `PASS C-5: … 3123 tests in 239 files (expected 3123 in 239)`.
  - Expectation SHA-256 is `dbcdddc598ab72b0018dcc725b45b649855b8f33f57e200c502359e4fc64cb33` (R03's was `ee7f2194…`).
- **Staged diff review:** 7 paths; `git diff --cached --check` clean; no private paths, user names or `.alvera-data` references; no CR bytes. One commit, with no attribution line.

## Preflight on R04

| Check | Result |
|---|---|
| Identity and bytes | HEAD `77a17a55…`, clean index and worktree. The filename-safe sweep checked 11,373 tracked files (R03's 11,372 plus the freeze record) with **0 mismatches**. `git diff --name-only 1dc6a8b0 HEAD` lists exactly the 7 paths. **PASS** |
| Runner and builds | `npm ci` from the committed lockfile passed. `vite build`, the Debug API, ChainHost and Tests builds all passed. `RecordBuildIdentity.mjs --candidate 77a17a55…` reported "PASS build identity: chain host 3 assemblies, test 4, dist 11 files"; the identity file is kept private (SHA-256 `b00117cd…`). Both Debug DLLs needed by R-2 are present: `src/Alveara.Api/bin/Debug/net10.0/Alveara.Api.dll` and `src/Alveara.Api.ChainHost/bin/Debug/net10.0/Alveara.Api.ChainHost.dll`. **PASS** |
| P2 environment | **PASS environment: 32 of 32 checks** (R03's 30 plus the two exception checks). "product paths identical to 8361b154… (except 2 authorized file(s))"; both "authorized exception …" checks match their pinned hashes; "changes since the approved implementation are tests, tooling and records only: 128 files, all allowed". Python 3.14.6, Edge 159.0.4402.72, Chrome 159.0.8154.112. `allowedChangedPrefixes` and the checker are unchanged. **PASS** |
| P3 plan | Both `BuildStage2Plan.mjs --check` forms reported "PASS plan current: 135 steps"; the plan hash is unchanged. **PASS** |
| P4 coverage and chain manifest | `build_coverage.py --check` reported "coverage map current"; `ChainManifest.mjs --check-specs` reported "manifest check: clean". The chain manifest and `X.json` are unchanged from R03 (`git diff --quiet` exit 0). **PASS** |
| P5 backend inventory | Build and list only: `dotnet test … --no-build --list-tests`. The evaluator reported "PASS B-list: … 7665 discovered cases = the frozen inventory". Multiset: 7,665 listed, 7,664 distinct, every one in the frozen inventory; the frozen file's only other lines are its 2 header lines. `BuildBackendBatches.mjs check` reported "partition sound: every case in exactly one batch; every filter selects exactly its batch". **PASS** |
| P6 browser listings | `ListWalkthroughExpectations.mjs` reported "PASS 88 walkthrough runs listed", and **88 of 88 are byte-identical** to the frozen expectations, including `F-firefox-W46.json`. `walkthrough-skips.json` is unchanged. Mocked runs with `--list` only: M 262 = 262 (219 + 43 planned skips); F-firefox 131 = 131 (126 + 5); F-msedge 131 = 131 (129 + 2); F-chrome 131 = 131 (129 + 2); 0 identities missing or extra. **PASS** |
| P9 Window 1 dry run | Run `20261221-215916-w1-70a3bca8`, exit 0, nothing ran. `window.json` shows candidate `77a17a55…`, dryRun true and planSha256 `f819a42d…`. **34 steps**, and no command names another worktree, the main checkout, private evidence or the R26 plan. The Window 2 dry run is held until a real R04 Window 1 passes. **PASS** |
| P10 leak baseline | 9 files, 17 folders, 218 run folders, 33 test databases, 0 logins. This is identical to the R03 baseline in every field except the timestamp; the retained diagnostic chain-output folders are counted as before. Ports 5072, 5173, 4173 and 4174 are free. No dotnet, test-host, Alveara, Firefox, Chrome or Playwright process is running. C: has 310.9 GB free. **PASS** |

## Not run under this order

- Backend batches
- Real walkthroughs, beyond the U-149 diagnostic evidence already recorded
- The accumulated chain
- Either official window

The official Window 2 on R03 failed and still stands as failed. Its run folder has no S2 secret scan, because the window stopped before S2. R03's Window 1 pass is evidence for R03 only.

## Verdict

**R04 is ready for a separate Window 1 Go.** The launch would be:

`-Window 1 -Candidate 77a17a55d36fcc3b56549ff54b9fdf0a8b1d991e -Plan <r04-worktree>\docs\design\evidence\RC-PRE-N013\stage2-plan.json -OutRoot <test-data-root>\Temp\rc-pre-n013-stage2`

It runs from `<r04-worktree>` with the session Python PATH prefix.
