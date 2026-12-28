Written for: the independent reviewer of RC-PRE-N013, deciding whether to approve Option A (Window 1 carry-forward plus `-SkipBuild` on X) before any successor freeze.

# RC-PRE-N013: Option A carry-forward preparation (R02)

Prepared 2026-12-22, session CC-20261219-usk5, on the owner's order of the same day. R02 builds on [CARRY_FORWARD_PREP_R01.md](CARRY_FORWARD_PREP_R01.md), which still holds the Chrome .113 smoke, the rebuild experiment and the reasoning behind Option A. This record is untracked. The proposal is **unstaged and uncommitted** in `<r05-prep-worktree>`.

Nothing official ran: no window, no dry run of an official window, no Window 1 step and no chain. Nothing was frozen, committed in the repository, or pushed. Raw evidence is private in `<private-evidence-root>\RC-PRE-N013\r04-carryforward\optionA\`.

## Verdict

**Option A is ready for review and approval.**
- Every check this pass could do without running X passed.
- What remains is proven only by the official Window 2 itself: X running on the copied R04 build and passing. Its checks are already in the frozen plan: `build-identity` before, the chain's own checks, and `build-identity-end` after.

## 1. R04 preserved (checked at the start and the end)

| Item | Start | End |
|---|---|---|
| R04 worktree HEAD / status | `77a17a55d36fcc3b56549ff54b9fdf0a8b1d991e` / clean | same / clean |
| Original plan SHA-256 | `f819a42dc085e08180286ce42b82d59b4e7185dc4ba85a0a3e32c57ae1b83685` | same |
| Window 1 `20261221-225159-w1-fdc1f361` | PASS, not a dry run, not stopped, "34 of 34 steps recorded", on `77a17a55…` with plan `f819a42d…` | same |
| The 8 Window 1 records the carry-forward pins (`window.json`, `window-verdict.json`, `steps.jsonl`, `reports/environment.json`, `build-identity(-end).json`, `leak-start/end.json`) | every SHA-256 matches the record | matches |
| Whole Window 1 folder vs the R01 manifest | 208 files, identical | identical |
| `RecordBuildIdentity --compare <W1>\reports\build-identity.json` | PASS (chain host 3, test 4, dist 11) | PASS |
| Full R04 output manifest: `bin\Debug\net10.0` of Api, ChainHost, TestSupport and Tests, plus `src\alveara-client\dist` | 1,094 files recorded | 0 differences |
| Leak inventory vs Window 1 `leak-start.json` | n/a | equal in every section (9 / 17 / 218 / 33 / 0) |
| Ports 5072, 5173, 4173 and 4174; test processes | n/a | free; none running |

No mismatch and no missing artifact. Nothing was rebuilt in R04.

## 2. The one plan difference

- **Original:** `docs/design/evidence/RC-PRE-N013/stage2-plan.json`, untouched. SHA-256 `f819a42dc085e08180286ce42b82d59b4e7185dc4ba85a0a3e32c57ae1b83685`.
- **Successor (Window 2 only):** `docs/design/evidence/RC-PRE-N013/stage2-plan-R05-w2.json`, a new file. SHA-256 `d164c0c30a7a774a6f9c42f8bf7f25bab9b37c8e3936785e6c5a81a8f371eb4b`.
- **The complete diff** between the two files:

```diff
@@ -5004,7 +5004,8 @@
    "kind": "ps",
    "script": "scripts\\Invoke-AccumulatedChain.ps1",
    "args": [
-    "-RequireNoBlocking"
+    "-RequireNoBlocking",
+    "-SkipBuild"
    ],
    "check": {
     "type": "chain",
```

- **What stays the same in X:** `script`, `-RequireNoBlocking`, the check (`chain`, `expectations/X.json`, `clientIdentity {W1}\reports\build-identity.json`), `logForbid`, the 27-minute estimate and the 60-minute cap. `X.json` and the chain manifest are unchanged.
- **Step lists:** the Window 1 and Window 2 step ids are identical in both plans, with 101 Window 2 steps.
- **Validator** (`planDifference` in `carryForward.mjs`): it confirms the successor is the original plus exactly this switch, checked both ways:
  - **content:** X appears once; `-SkipBuild` appears exactly once and is X's last argument; removing it gives the original's parsed content;
  - **bytes:** the successor is the original's X `args` block with the one line inserted, and no reformatting.
- **Result on the real plans:** "none: the successor plan is the original with -SkipBuild appended to X, as bytes and as content".
- **What the record pins:** both hashes. The original plan's hash must equal the source commit's plan and Window 1's `window.json`, and that plan must be byte-identical in both commits. The successor plan's hash must equal the file committed in the successor and the plan Window 2 runs with. The successor plan must not exist in the source.
- **Not changed:** the plan generator and R-7, which checks the original plan in Window 1. R-7 would not regenerate the successor plan, so the successor plan is a reviewed hand-derived file, pinned and validated as above.

## 3. The proposed diff (prep worktree, unstaged)

- **Size:** 4 files modified (+66/−9) and 4 new: the successor plan (5,086 lines), the record (50), `carryForward.mjs` (193) and the self-test (271).
- **Private copy:** `proposed-optionA.diff`, SHA-256 `5bcbe6c5…`.

| File | Change |
|---|---|
| `expectations/environment.json` | `versions.chrome` `159.0.8154.112` → `159.0.8154.113`, nothing else |
| `stage2-plan-R05-w2.json` (new) | the original plan plus `-SkipBuild` on X (section 2) |
| `carry-forward/W1-R04-chrome-113.json` (new) | R01 record plus `successorPlan {path, sha256 d164c0c3…, step X, appendArg -SkipBuild, reason}`; the successor plan added to `allowedChangedPaths` |
| `scripts/stage2/carryForward.mjs` (new) | R01 verifier plus the fixed `SUCCESSOR_PLAN_PATH` and `PLAN_CHANGE` (in code, not taken from the record); `planDifference`; the plan in use must be the successor plan; git stderr captured, so a deliberate absence check prints nothing |
| `Invoke-Stage2Window.ps1` | `-CarryForward` (R01). With it, Window 1's plan hash is compared with the record's original plan, and `window.json` also records `firstWindowPlanSha256` and `successorPlan`. Without it, unchanged. The PowerShell 5.1 parser reports 0 errors. |
| `Evaluate-Stage2.mjs` | `carry-forward` mode and `stage2 --carry-forward` (R01); passes `firstWindowPlanSha256` |
| `stage2Checks.mjs` | with `carry`: window 1 must carry the original plan's hash and later windows the successor plan's. With `carry = null`, unchanged. |

The rules from R01 still apply:
- changed product files, tests, expectations or build artifacts are refused;
- unrelated environment settings are refused;
- the browser change is limited to Chrome .112 → .113;
- the normal same-candidate path is unchanged;
- X's provenance still uses the actual successor commit (`--candidate`).

## 4. Build behaviour (runner code, `scripts\Invoke-AccumulatedChain.ps1` at R04)

- **What `-SkipBuild` skips:** lines 179–182, `if (-not $SkipBuild) { dotnet build …ChainHost.csproj }`. That is the only build it skips.
- **What X does next:**
  - line 183: `dotnet ef database update --no-build`;
  - lines 193–198: start `src\Alveara.Api.ChainHost\bin\Debug\net10.0\Alveara.Api.ChainHost.dll` from the worktree, throwing if it is missing. Its dependencies, `Alveara.Api.dll` and `Alveara.Api.TestSupport.dll`, are in the same folder.
- **Provenance:** line 117, `$sha = Get-ChainImplementationSha $RepoRoot`, which is the worktree HEAD. It goes into `meta.json` and `client-build.json`, so the chain evidence names the successor commit. `checkChain(…, candidate)` checks this against `--candidate`.
- **Client:** lines 257–271. X still runs `npx vite build --outDir <runRoot>\client-dist --emptyOutDir` and records `client-build.json`. The plan's `clientIdentity` check requires its `buildSha256` to equal Window 1's `parts.clientDist.buildSha256`.
- **How the artifacts are located and verified around X:**
  - X reads the copied R04 build from the successor worktree's `bin`.
  - The frozen Window 2 step `build-identity` (before M) compares it with Window 1's identity.
  - `build-identity-end` (after X) compares it again.
  - Window 1's records keep their own provenance, `candidate 77a17a55…`.
- **Not covered by those checks:** NuGet DLLs in `bin` and the API project's own `bin`. The prerequisite below covers them with a full manifest compare.

## 5. Scratch-only checks (SYNTHETIC; scratch clone `<r05-preview-worktree>`; tags `preview-r01`, `preview-r02` and `preview-r03` kept)

`preview-r03` = `4f379ace053a1a6dab0377fb8c44612d32eb16b5`. It is R04 plus the 8 proposal files and placeholder `FREEZE_RECORD_R05.md` and `PROGRESS.md` lines, 10 paths in all. It is a commit in a scratch clone, not a freeze.

| Check | Result |
|---|---|
| Carry-forward check, successor plan, real Window 1 folder | `PASS carry-forward: Window 1 accepted from R04 (run 20261221-225159-w1-fdc1f361 on 77a17a55…)` |
| Same, but with the original plan as the plan in use | refused: "the plan in use hashes to f819a42d…, the record pins the successor plan d164c0c3…" |
| Environment gate `CheckEnvironment.mjs` on `preview-r03` | **32 of 32 PASS**: Chrome 159.0.8154.113, Edge 159.0.4402.72, 136 changed files all allowed. Python 3.14.6 via the session PATH prefix. |
| Temporary client build, as X runs it (`npm ci` in the clone, then `npx vite build --outDir <scratchpad>\x-client-dist --emptyOutDir`, then `ClientBuildIdentity.mjs`) | `buildSha256 108b01293149e19c20029a7def2e32d5cf1fe2fad81475951a186e51f01b23ad`, 11 files, vite 8.3.1. **Equals Window 1's recorded client identity.** All 11 files are byte-identical to R04's `dist`, which was only read. |
| R04 outputs copied into the clone (robocopy of the four projects' `bin`/`obj` and `dist`) | `RecordBuildIdentity --compare <W1>` PASS. Full manifest: 1,094 files, 0 differences. |
| `dotnet ef migrations list --no-build --no-connect` from the copy | exit 0; lists the migrations. The copied `obj` works from another folder, and the outputs were still identical afterwards. |

## 6. Focused tests

| Suite | Result |
|---|---|
| `scripts/stage2/selftest/carry-forward.test.mjs` (SYNTHETIC scratch git repos and folders; outside R-2's pattern) | **42/42 pass** |
| The 7 existing `tests/stabilization` files that exercise the driver, evaluator and checks, run on `preview-r03` | **56/56 pass**, 0 skipped |
| All 34 Window 1 steps re-evaluated read-only (no `--write`) with the changed evaluator | 33 give an identical evaluator line. C-5 differs only because the evaluator resolves the report's absolute R04 paths against its own folder (as in R01). The changed `checkVitest` at the R04 root gives "PASS 3123 tests in 239 files". `window` mode gives "PASS window 1: 34 of 34". |

New Option A controls in the self-test:
- **Accepted:** the exact `-SkipBuild` change.
- **Refused**, each with its named reason:
  - a different flag (`-SkipTests`);
  - a duplicate `-SkipBuild`;
  - `-SkipBuild` not last;
  - a changed X cap;
  - a changed X expectation;
  - a change to another step;
  - the same content reformatted;
  - no change at all;
  - a successor plan hash not matching the record;
  - a record naming another change;
  - Window 2 run with the original plan;
  - a mismatched original plan hash;
  - in the integrated check, Window 1 not carrying the original plan's hash.

The R01 controls still pass:
- **refused:** a changed product file, test, expectation or plan; the environment changed beyond the Chrome pin; an unapproved version or key; a failed, dry-run, other-candidate, other-plan, failed-step, edited or other-run Window 1; an uncommitted record;
- **integrated check:** a changed build artifact, a refused carry-forward and a third candidate are refused;
- **driver:** a mixed candidate without `-CarryForward` is refused before any folder is made; the normal same-candidate path still works.

## 7. Proposed Window 2-only command (text for review; do not run before approval, freeze and preflight)

```powershell
Set-Location -LiteralPath '<r05-worktree>'
$env:PATH = "<python-3.14-folder>;" + $env:PATH
$env:PYTHONIOENCODING = 'utf-8'
$window2Args = @{
    Window = 2
    Candidate = '<R05 sha>'
    Plan = '<r05-worktree>\docs\design\evidence\RC-PRE-N013\stage2-plan-R05-w2.json'
    OutRoot = '<test-data-root>\Temp\rc-pre-n013-stage2'
    FirstWindowFolder = '<test-data-root>\Temp\rc-pre-n013-stage2\20261221-225159-w1-fdc1f361'
    CarryForward = 'docs/design/evidence/RC-PRE-N013/carry-forward/W1-R04-chrome-113.json'
}
.\scripts\stage2\Invoke-Stage2Window.ps1 @window2Args -DryRun
.\scripts\stage2\Invoke-Stage2Window.ps1 @window2Args
```

Integrated check afterwards:

```powershell
node scripts\stage2\Evaluate-Stage2.mjs stage2 --plan <r05-worktree>\docs\design\evidence\RC-PRE-N013\stage2-plan-R05-w2.json --windows <W1 folder>,<W2 folder> --carry-forward docs/design/evidence/RC-PRE-N013/carry-forward/W1-R04-chrome-113.json
```

## 8. Prerequisites still open (each needs the owner's Go)

1. **Review and approval** of this proposal.
2. **Freeze R05.** Commit the 8 files plus `FREEZE_RECORD_R05.md` and a `PROGRESS.md` entry, exactly the record's `allowedChangedPaths`, on R04. Use `-c core.autocrlf=false`, then create a byte-exact worktree `<r05-worktree>`.
3. **Put the R04 build into that worktree without rebuilding.**
   - Copy `bin` and `obj` of the four projects and `dist` from R04, as in §5.
   - Run `npm ci` for `node_modules`.
   - Require the full-manifest compare (1,094 files, 0 differences) and `RecordBuildIdentity --compare <W1>` PASS.
   - Do not run any `dotnet build`, `vite build` or `npm run build` in that worktree.
4. **Clean preflight on R05:**
   - the environment gate 32/32 with Chrome .113;
   - the carry-forward check PASS;
   - the leak inventory equal to Window 1's start;
   - ports free and no test processes;
   - Chrome rechecked immediately before launch, with automatic updates noted as a drift risk.
5. **The command in §7.** The official dry run comes first, then the official Window 2, then the integrated check.

## 9. Left untouched

Left as they were:
- local `main`, `.colaberry/` and the R26 records;
- the earlier attempts and the private archive;
- every official run folder (the only one with today's date is the Window 1 run itself, last written at 01:33:07 when it ended);
- the R04 worktree, commit, plan, pins, expectations and caps;
- the machine's browser installation and settings;
- the 33 databases.

The scratch folders kept for review:
- `<r05-prep-worktree>`: the proposal. Its R01 intent-to-add index entries were removed, so nothing is staged.
- `<r05-preview-worktree>`: a scratch clone holding the preview tags, its own `npm ci`, and the copied R04 build (in its gitignored folders). Never pushed.
