# ALV-N028 Stage 2 evidence, candidate R26

**Aggregate verdict: PASS.** `Evaluate-Stage2.mjs stage2 --plan <frozen plan> --windows <W1>,<W2>` reports: `PASS stage 2: 2 windows, 135 of 135 steps (34/101) on 72161ecd93098a9dab7180203066e2957b3a9b36`.

This is the single evidence commit of contract section 9. It is never a candidate. ALV-N028 stays **open (PLANNED)** until the final independent handoff review (`.alveara/handoffs/ALV-N028/STAGE2-R01.md` and its committed-blob ZIP follow this commit). Nothing is pushed, and the Colaberry records are unchanged.

## Candidate and plan

| Item | Value |
|---|---|
| Candidate | `72161ecd93098a9dab7180203066e2957b3a9b36` (`FREEZE_RECORD_R26.md`; parent `6b96c1f`, U-148) |
| Plan | `docs/design/evidence/ALV-N028/stage1/stage2-plan.json`, sha256 `867b43270c3fb35a9e9d526ae0faebf479a4990f704df3754c2b50a32e4e47e3` (recorded in both `window.json`) |
| Steps | 135 (window 1: 34, window 2: 101) |
| Window 1 | run `20261217-071815-w1-fd2d7036`, 2026-12-17 13:18:15Z to 15:56:45Z, **PASS 34/34** |
| Window 2 | run `20261217-095655-w2-42186a50`, 2026-12-17 15:56:55Z to 17:26:38Z, **PASS 101/101**, first-window folder = window 1 |

## Build identity

Recorded at `build-identity` and re-measured at `build-identity-end` in each window; all four records agree (window 2 compares against window 1).

| Part | sha256 |
|---|---|
| `Alveara.Api.dll` | `b34feed3593d02dde94dc3987a66f8dc96528cd13fb64405441d4bfe9afc772a` |
| `Alveara.Api.Tests.dll` | `f411c7f5006adec83700d6503fd240c2877131251e27cc7fdc7db65634ee452b` |
| `Alveara.Api.TestSupport.dll` | `1fb5b90587c805a4891df1169b73f3cbfd49a6b6e5813716b87160a5cce1a058` |
| `Alveara.Api.ChainHost.dll` | `e30b3b3563a79526c89f893117b5939b78d9f2d75a56c811476a8a51222f1385` |
| Client dist (11 files) | `c9ec4625ebfe76a0405cadc9159fcb73cf1139074905e46fbf6c03680b8685ad` |

## Backend (window 1)

**7,665 frozen cases and 7,719 execution results, reconciled by the evaluator.** `B-list`: 7,665 discovered cases = the frozen inventory. `B-union`: `trx-union 7 batches, 7719 results = the 7665-case inventory`. Every batch: TRX Completed, 0 not passed, the test build equal to the window's recorded identity before and after.

| Batch | Results | Methods | Cases checked |
|---|---|---|---|
| B01 | 1,165 | 855 | 1,165 |
| B02 | 1,031 | 620 | 1,017 |
| B03 | 1,055 | 604 | 1,044 |
| B04 | 1,130 | 803 | 1,121 |
| B05 | 1,486 | 860 | 1,478 |
| B06 | 871 | 513 | 871 |
| B07 | 981 | 500 | 969 |
| **Total** | **7,719** | **4,755** | **7,665** |

The 54 results beyond the case count are reconciled to the frozen inventory by the evaluator's union check (every discovered case accounted for, none not passed). Six parameterized methods appeared once each in discovery and expanded to 60 results at runtime; replacing those six discovery entries with 60 results accounts for all 54 additional results, from 7,665 to 7,719 (owner reconciliation against the private TRX reports, 2026-12-17).

Other window 1 components: R-1 58 node tests, R-2 194, R-5 11 Playwright tests, R-3/R-4/R-6/R-7 PASS; P-1a to P-3b PASS; C-1 to C-4 PASS; C-5 Vitest 3,025 tests in 235 files; BUILD-1/2 PASS.

## Strict chain (window 2, step X)

`chain FRESH {"PASS":209,"FAIL":0,"TRACKED_EXCEPTION":0,"SKIPPED_BLOCKED":0} mode FULL`; the chain's client build equals the window 1 dist. **PASS.**

## Browser (window 2)

| Group | Steps | Tests | Passed | Skipped (expected) |
|---|---|---|---|---|
| M | 1 | 262 | 219 | 43 |
| V-1, V-2 | 2 | 14 | 14 | 0 |
| F (Firefox, Edge, Chrome; full suites and per-walkthrough runs) | 27 | 649 | 640 | 9 |
| W01 to W63 walkthroughs | 63 | 561 | 554 | 7 |
| **Total** | **93** | **1,486** | **1,427** | **59** |

Every count equals its frozen expectation; 0 failed. G PASS.

## Leak

| Check | Before | After |
|---|---|---|
| L1-start / L1-end (window 1) | 33 databases, 9 files | 33 databases, 9 files |
| L2-start (window 2 against the window 1 baseline) | 33 / 9 | 33 / 9 |
| L2-end (window and baseline) | 33 / 9 | 33 / 9 |

No test-owned resource was left behind.

## Secret scan

| Scan | Files scanned | Hits | Not scanned |
|---|---|---|---|
| S1, window 1 private folder | 205 | 0 | 0 |
| S2, window 2 private folder | 1,438 | 0 | 2 export ZIPs (`out/W36/all-patients-package.zip`, `out/W36/one-patient-package.zip`), kept private |
| Sanitised copy `window-1/` (before staging) | 52 | 0 | 0 |
| Sanitised copy `window-2/` (before staging) | 111 | 0 | 0 |

## What is committed and what stays private

- `window-1/` and `window-2/`: `window.json`, `window-verdict.json`, `steps.jsonl`, the per-step verdicts, the environment, build-identity, leak, secret-scan and (window 1) publish-inventory reports, and the backend batch identity records. Absolute paths are reduced to `<S>`, `<W1>`, `<repo>`, `<data>`, `<home>`; user and machine names to `<user>`, `<machine>`; the copier refuses if either name survives.
- `window-<n>/private-sha256.txt`: sha256, size and run-relative path of every file in the private folder (window 1: 208 files; window 2: 1,443).
- **Private, outside git** (`<data>\Test-Data\Temp\alv-n028-stage2\<run>`): raw logs, TRX, JUnit, Playwright and Vitest JSON, traces, screenshots, videos and export packages. No image was copied, so none needed visual inspection for this commit; all are listed by hash only.

## History kept

R25 (`3cb60df`, window 1 FAIL at B05, U-148), R24 (`45beb49`, FAIL at R-2) and R23 (`1bfa1ac`, FAIL at B01) and their run folders are unchanged. The U-148 diagnostic B06/B07 runs are in `<data>\Test-Data\Temp\alv-n028-f3-proof\u148-diag-b06-b07\` (private).
