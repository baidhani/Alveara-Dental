# ALV-N028 Stage 1 freeze record, revision 23 (two-window order with backend class batches)

**The candidate is the commit that adds this file.** Its parent is `549dd73` (the freeze-readiness record `FREEZE_READINESS_BACKEND_BATCHES.md`). Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

## Replaces

- **Replaces as candidate:** the R22 candidate (`FREEZE_RECORD_R22.md`, kept unchanged) and the three-window order it ran under.
- Its Window 3 run `20261216-081951-w3-767047fc` stopped at backend step B (INCOMPLETE at its cap); the causes were fixed as U-140..U-145 (`567e757`, `f29a4e0`, pins `1a7d56a`). The R22 folders are kept unchanged and are not evidence for this candidate.
- `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R22.md` are kept.

## Authority

Owner order of 2026-12-16, given in chat (no separate review file; the readiness record at the parent is approved by this order):

> "Freeze the two-window candidate. Once the clean candidate passes the environment, plan and inventory checks, Go for Window 1. Run the seven official backend batches with the 90-minute caps and retain each completed TRX. Require the union to reconcile all 7,663 cases.
> If Window 1 passes completely, proceed directly to Window 2 on the same candidate and plan. If a batch fails or reaches its cap, preserve the reports and diagnose that batch before another official attempt. Keep progress records outside Git until both windows finish. The push remains on hold."

No conditions were attached; nothing changed between the readiness record and this freeze.

## Plan

Two windows, 135 steps (`stage2-plan.json`):

| Window | Steps | Estimate | Caps (sum) |
|---|---|---|---|
| 1 | 34 | 291 min | 749 min |
| 2 | 101 | 192 min | 1,043 min |

The single serial backend step B is replaced by seven class batches (`expectations/backend-partition.json`), each run by `scripts/stage2/Invoke-BackendBatch.mjs`, followed by B-union:

| Batch | Classes | Cases | Estimate | Cap |
|---|---|---|---|---|
| B01 | 95 | 1,163 | 39 min | 90 min |
| B02 | 63 | 1,017 | 40 min | 90 min |
| B03 | 51 | 1,044 | 38 min | 90 min |
| B04 | 104 | 1,121 | 40 min | 90 min |
| B05 | 89 | 1,478 | 38 min | 90 min |
| B06 | 65 | 871 | 39 min | 90 min |
| B07 | 53 | 969 | 37 min | 90 min |
| **Total** | **520** | **7,663** | | |

Every completed batch TRX is kept under `<window>\reports\trx\B0n.trx` with its identity file. B-union must reconcile all 7,663 cases of `expectations/B-list.txt` (4,753 methods, 520 classes).

## Hashes (committed blobs at the parent)

| File | sha256 |
|---|---|
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `867b43270c3fb35a9e9d526ae0faebf479a4990f704df3754c2b50a32e4e47e3` |
| `docs/design/evidence/ALV-N028/stage1/expectations/backend-partition.json` | `d90199b3d418bf72dd53f7f7663676361e7eb031fa4f61255ea619fc3758f619` |
| `docs/design/evidence/ALV-N028/stage1/expectations/B-list.txt` | `01789450ce78f0588c30e7f10b0d30809bc12c7db046a2190c34a2d48c776d46` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `72701f533c9f0aaf415819f906ec30ebe6c861fcb37c4f7ab241cbfe077cafeb` |
| `docs/design/evidence/ALV-N028/stage1/expectations/C-5.json` | `8290d845e5d7fcace84e88c1280a33144a12dc0ca1c6721e0c94fa49e6ecf2e9` |

Frozen inventories: 135 steps; B 7,663 cases (+21/-0 against 7,642); C-5 3,025 / 235; R-2 194.

## Candidate checks (before Window 1; outputs outside the repo)

On a clean tree with `HEAD` = this candidate, all must pass, else Window 1 does not start and this record is spent:

1. `node scripts/stage2/CheckEnvironment.mjs --candidate <sha> --pins docs/design/evidence/ALV-N028/stage1/expectations/environment.json --out <f3-proof>\freeze-r23\environment.json`
2. `node scripts/stage2/BuildStage2Plan.mjs --check`; `python -I docs/design/evidence/ALV-N028/stage1/build_stage1_coverage.py --check`; `node scripts/stage2/BuildBackendBatches.mjs check ...B-list.txt ...backend-partition.json` ("partition sound").
3. Backend build, `--list-tests`, and `checkListed` against the partition: "7663 discovered cases = the frozen inventory".

`<f3-proof>` = `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof`.

## Execution

- **Window 1:** from E1 on this candidate, straight after the checks pass.
- **Window 2:** same candidate and plan, only after a complete Window 1 PASS (34/34) and an unchanged environment, with the Window 1 folder as `-FirstWindowFolder`.
- On any failure, a cap or browser drift: stop, keep every report, diagnose; another official attempt needs a fix, a new freeze record and a fresh Window 1.
- Progress is recorded outside git until both windows finish. Nothing is pushed.
