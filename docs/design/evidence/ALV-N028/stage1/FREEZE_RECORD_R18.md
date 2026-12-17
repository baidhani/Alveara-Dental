# ALV-N028 Stage 1 freeze record, revision 18 (U-137 chain scanner fix)

> **SUPERSEDED by `FREEZE_RECORD_R19.md` (2026-12-15).** The environment check on this candidate (`1be018eed30834ad17dd9ff219c770abb0a8fc03`) failed 40 of 41: the two U-137 files under `src/alveara-client/chain/` were not authorized exceptions in `environment.json`. No window ran on R18. The record below is kept unchanged.

**The candidate is the commit that adds this file.** Its parent is `9e2a36a2a48c30a2774d444f9772465b8c03e068`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

## Replaces

- **Replaces as candidate:** `41a3840426c63bf889d849adaac4ca3db290e114` (`FREEZE_RECORD_R17.md`).
- **Its Window 1 run** `20261215-180913-w1-55d0770a`: PASS, 56/56.
- **Its Window 2 run** `20261215-184147-w2-f04d7729`: stopped at X (chain run `fa4630a9b57b4aceafd7f7ca1966e071`, PASS 204, FAIL 3, SKIPPED_BLOCKED 2). S06.0070 passed every assertion; 14.e reported one unexplained unread body (`200 GET /api/auth/permissions`, a background poll). Nothing was retried.
- **Failure evidence kept:** the window folder and the chain-output folder `fa4630a9…`, both unchanged.
- `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R17.md` are kept unchanged.

**Authority:** owner approval of 2026-12-15: commit the U-137 fix; run one standalone strict chain on that commit (all 209 checks, SCAN-14E and TIMING-14F included); if it and the freeze checks pass, create R18, run Window 1 from E1, then Window 2 on the same candidate only after a complete Window 1 pass, with X run again inside Window 2. Window 3 needs separate approval.

## Cause (U-137)

The chain scanner's end-of-step drain waited for every pending read in the browser, including background polls from about 24 open pages. The set never emptied, so the 10 s limit expired. A poll whose headers arrived at the deadline was still being read and was classified as "unexplained". A focused control reproduced this against the scanner at `41a3840`.

## Change (chain harness only, test code)

Commit `9e2a36a2a48c30a2774d444f9772465b8c03e068` (`src/alveara-client/chain/harness.ts`, new `chain/selftest/drain-deadline.selftest.ts`):

- Each step's reads are closed when `end()` starts. Later responses, and their timings, belong to the next step.
- A step drains only its own pending work, so an unresolved read of an earlier step cannot use up another step's drain.
- `close()` has an explicit teardown cutoff. Every request underway at the cutoff, whichever step sent it, is drained into the final record.
- The 10 s limit and the unread-body classifier are unchanged. No product path changed; the 11 authorized product pins are unchanged from R16.

## Verification before the freeze

| Check | Result |
|---|---|
| U-137 controls + existing scanner self-tests (`playwright.scan-selftest.config.ts`) | **11/11 PASS**; each new control fails against the version before it (negative checks) |
| Standalone strict chain on `9e2a36a2a48c30a2774d444f9772465b8c03e068` (`Invoke-AccumulatedChain.ps1 -RequireNoBlocking`, manifest sha `79963a7b…`) | **run `7ae3495ab0c94029965227fab48243d8`: PASS 209, FAIL 0, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 0; exit 0; 1,289 s** |
| SCAN-14E | PASS: 194 step records; 6,517 responses and 5,549 page texts scanned; 149 unread bodies (request_failed 130, discarded_by_navigation 19, unexplained 0); 0 steps without a record |
| TIMING-14F | PASS: 6,637 interactive requests timed; slowest 926 ms; 0 over budget |
| Leak inventory after the chain | equal to the R2 baseline except the two kept chain-output evidence folders (`fa4630a9…`, `7ae3495a…`) |
| Strict tsc and oxlint on the two changed files | 0 errors |

Evidence: `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\u137\` (before/after controls, R1–R3 diffs, `standalone-9e2a36a\X.log`, `scanner-comparison.txt`, `leak-after.json`).

Frozen inventories are unchanged from R17: 133 steps; B 7,642 / 4,747; C-5 3,023 / 234; R-1 58; R-2 181.

## Hashes (committed blobs at the parent)

| File | sha256 |
|---|---|
| `src/alveara-client/chain/harness.ts` | `01c3f2c2262c986fdb1e2e9e02d8446f7715ac2ee0dd49b293bf25bfc5c08fe5` |
| `src/alveara-client/chain/selftest/drain-deadline.selftest.ts` | `c58d94e494eddf470bdd2c2a1a8536aba9a1b5f8433993f4dbc0cb78f3baca06` |
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `a5097e9711759f23a38327d34928dbeae92d27a8f376be70a35fc7c9f8894caf` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `7e232876f4a7e267e6dae3c0cc9bd673429dfc655b34051ee92421430a9a76e6` |

Leak baseline: `leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`.

## Execution

- **Window 1:** from E1 on this candidate.
- **Window 2:** on the same candidate and plan, only after a complete Window 1 PASS with passing post-window browser and leak checks, using the Window 1 folder as `-FirstWindowFolder`. X runs again inside Window 2.
- **Window 3:** needs a separate Go.
- Stop on any failure or browser drift. Nothing is pushed.
