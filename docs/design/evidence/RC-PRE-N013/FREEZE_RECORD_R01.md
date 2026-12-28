# RC-PRE-N013 freeze record, revision 01

**The candidate is the commit that adds this file.** A commit can't contain its own SHA, so the full 40-character candidate is read from `HEAD` by each window (`window.json`) and by the environment check, and is reported outside the commit. Its parent is the reviewed product baseline **`8361b154b5b1ee1fe8830821619e2f7193ce0487`**. Branch: `rc/pre-n013-freeze` (local only).

## Authority

The owner's order of 2026-12-20 authorizes the local freeze and the clean-candidate preflight. **Neither official window is authorized by it**; Window 1 needs a separate Go after independent review.

Earlier owner decisions this record applies:
- FR-1: `8361b154` is the product baseline; the freeze commit descends from it.
- FR-2, option B: a separate plan, expectations folder and output root.
- FR-3: Edge and Chrome re-pinned and held stable.
- FR-5, option B: a separate coverage generator.
- The selected scope, O-1 and O-2.

These are recorded in `PREFLIGHT_PREPARATION_R01.md` (sections 2, A1 and A2) and `FREEZE_READINESS_R01.md`.

## Scope

- **Product:** identical to `8361b154`, which contains ALV-N038, ALV-N042, ALV-N037 and ALV-N039 Phases A and B. Patient Summary, the Clinical notes count, the Billing balance badge and a summary endpoint are outside scope.
- **This commit** changes only:
  - the three reviewed tooling scripts;
  - `docs/design/evidence/RC-PRE-N013/` (the plan, expectations, coverage generator and outputs, readiness and preparation records, this file);
  - `PROGRESS.md`.
- **O-1:** the full R26-style two-window regression, including the whole accumulated chain.
- **O-2:** the owner's final manual E2E on this same candidate, after both windows pass and their evidence is reviewed. N013 needs the owner's release-transition clearance after that.

## Reviewed tooling (defaults unchanged)

| File | Change |
|---|---|
| `scripts/stage2/BuildStage2Plan.mjs` | `--out`, `--expectations`, `--coverage`, `--window-root-name`; R-7 repeats every non-default option; a non-default plan can't be written over the R26 plan |
| `scripts/stage2/CheckEnvironment.mjs` | `--coverage <repo-relative script>` |
| `scripts/stage2/ListWalkthroughExpectations.mjs` | `--plan`, `--expectations` |

## Hashes (committed blobs in this commit)

| File | sha256 |
|---|---|
| `docs/design/evidence/RC-PRE-N013/stage2-plan.json` | `f819a42dc085e08180286ce42b82d59b4e7185dc4ba85a0a3e32c57ae1b83685` |
| `docs/design/evidence/RC-PRE-N013/build_coverage.py` | `14e50aa6c97125cf307226a0e0ef994ca7ea0309783d9859cd1f7f00a43d9bb6` |
| `docs/design/evidence/RC-PRE-N013/coverage.json` | `44a925c5877faf6a8859c956fa44a0a953183db66b9ab7fe7db24180acca18a8` |
| `docs/design/evidence/RC-PRE-N013/COVERAGE.md` | `bfcb59ba6ca9f34bf867e77d0b8f782506c1b004682e33f5452a041fe6347c52` |
| `…/expectations/environment.json` | `dfb68057543699d2eb7d46da11048996e679dc19e8a2d4e14912acfda1f8c301` |
| `…/expectations/C-5.json` | `ee7f2194bcc8d5e4b28db207fcc610f546885cbb0a04152df55722c0486fdd19` |
| `…/expectations/B-list.txt` | `ee4b5da446f9e487116144079c095e1212c2c68b25880490926480c18820a74d` |
| `…/expectations/B.json` | `94099506bdf1e315fa94119cdc4a53d1f30249a129f7ef0692ce3b49f0a173af` |
| `…/expectations/backend-partition.json` | `8dc1e43500bebbc6feb6b7b932ca7ea5c387220627adcb940d1b161e5caf4e47` |
| `…/expectations/R-2.json` | `5ff60ff12a34ec7feabe85e8897c26b627720bcb6bb4cec190d0984c6774cf80` |
| `…/expectations/X.json` | `57408b955693d4ab3f6089a2262a209155463ed6de8c224c307981a380241551` |
| `…/expectations/W47.json` | `ec447afac8d19113896fa2cf79b8a9c4c610d970ae536a3d420f29948e0814b5` |
| `…/expectations/W48.json` | `47b92631cbc55be41609258c994ab5b2ccd2d1aacfa9f07694ada4aa70292197` |
| `…/expectations/W53.json` | `b686ce1815f7c6a6dde0f52548d50a0a61f20023583eeab38b6b367f21dcefa4` |
| `…/expectations/W60.json` | `062f7e6c682967923637302f789ede60136a6b52509931038dd2acc4680ab4a4` |
| `…/expectations/W63.json` | `3a0a618e163f30657b370b14fd02d742296902b26c6a76ec1056ba92fa2e4ab0` |
| `scripts/stage2/BuildStage2Plan.mjs` | `d896d27d72c00b2115b4751853e5be970662e1f44c11f0a0529f56f406e925d4` |
| `scripts/stage2/CheckEnvironment.mjs` | `a47e9656bae0b89a7ad058ce8464ed070d794c1ab41d6d34de724f655a1c9cc0` |
| `scripts/stage2/ListWalkthroughExpectations.mjs` | `7fc9dc7372285534df42ac3df65ea31a4e513c886f0348b1a60306ae1ebc4f26` |

B.json, backend-partition.json and R-2.json equal R26's values. B-list.txt is byte-identical to R26's committed blob; R26's record lists a different value for that file, `9cb8…`, which does not match the committed blob. The plan's SHA-256 as the driver hashes it is recorded per window in `window.json`.

**Frozen inventories:**
- 135 steps: Window 1 34, Window 2 101.
- Backend: 7,665 cases in B01-B07.
- C-5: 3,117 tests in 239 files.
- Walkthrough runs: 88. Coverage: 121 ALV-N028 rows plus 15 new rows (10 automated, 5 manual).

## Environment pins (`expectations/environment.json`)

- `approvedImplementation` = `8361b154b5b1ee1fe8830821619e2f7193ce0487`, with no authorized product exceptions: full byte-identity.
- Edge **159.0.4402.72** and Chrome **159.0.8154.112**, re-read on the freeze day: both match.
- Ledger committed sha256 `c9707b45…` (this commit doesn't change the ledger).
- The other pins are unchanged from R26: .NET SDK 11.0.101, ef 10.0.12, Node v24.19.0, npm 11.17.0, Playwright 1.63.0 and its browsers, Vitest 5.0.2, SQL Server 17.0.1165.4 Express, Windows 11 Pro 10.0.26300.

## Preflight evidence carried into the freeze (draft, product identical to `8361b154`)

- **P5:** backend build and `--list-tests` = 7,665 cases, a multiset identical to `B-list.txt` including multiplicities; partition sound (A1.3). No backend test was run.
- **P7:** C-5 written by `BuildStage2Expectations.mjs vitest` from a full green Vitest run: **3,117 passed in 239 files**, none failed or skipped (A1.2).
- **P8:** the evaluator self-tests pass 24/24. Offline acceptance passed for C-5 and B-list, and **offline evaluator checks** passed for W47 (20), W48 (8), W53 (16), W60 (13) and W63 (20), using simulated reports built from `--list`, with negative controls (A2.1). **Their real execution is owed in Window 2.**
- **FR-5 coverage:** four negative controls were rejected (A1.1).

The clean-candidate checks on this commit (P1, P2, P3, P4, P6, P9, P10) are recorded outside this commit, in the post-freeze record.

## Order, caps and launch procedure

- **Window 1** (34 steps; estimate 291 min, cap 749): E1, L1, R-1 to R-7, P, C-1 to C-5, BUILD-1/2, build identity, B-list, B01-B07 (90 min caps), B-union, S1.
- **Window 2** (101 steps; estimate 192 min, cap 1,043), **only after Window 1 PASS** on this candidate and plan: E2, M, V-1, V-2, the F-browser runs, W01-W63 (10 min caps), G, **X: the whole accumulated chain, including stages 8 and 13 (60 min cap)**, S2.
- Planning figure: about 4 h 15 min to 4 h 45 min in total; R26 took 4 h 8 min.

**Launch** (both windows): an ordinary, **non-elevated** Windows PowerShell, as the owner's user, in the candidate worktree. Approved session-only Python override; no machine PATH or alias change:

```
Set-Location -LiteralPath '<candidate worktree>'
$env:Path = '<python-install-dir>;' + $env:Path
python -c "import sys; print(sys.executable, sys.version)"   # record privately
& ([WildcardPattern]::Escape('<candidate worktree>\scripts\stage2\Invoke-Stage2Window.ps1')) -Window 1 -Candidate <frozen sha> -Plan '<candidate worktree>\docs\design\evidence\RC-PRE-N013\stage2-plan.json' -OutRoot '<test-data-root>\Temp\rc-pre-n013-stage2'
```

For Window 2, the same line with `-Window 2 -FirstWindowFolder <passed Window 1 folder>`.

On any failure, cap or drift: stop, keep the evidence, and diagnose that step. A further official attempt needs the owner. Nothing is pushed.
