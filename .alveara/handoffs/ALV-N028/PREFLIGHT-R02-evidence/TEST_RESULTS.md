# PREFLIGHT-R02 test results

The results of record are the **completed** G8 runs listed below. Aborted and failed attempts are kept as history and are listed separately; none of them counts as a result. Full record, with commands and the SHA-256 of every committed log: `docs/design/evidence/ALV-N028/g8/G8R02_EXIT_CHECKS.md`. No product or test code changed after implementation `9e580f1`.

## G8 exit gate: completed runs (results of record)

| Check | Command | Duration | Result | Log (docs/design/evidence/ALV-N028/g8/) |
|---|---|---|---|---|
| Client build type-check | `npx tsc -b` | 13 s | exit 0 (no output) | G8_final_tsc_build.log (empty) |
| App type-check | `npx tsc -p tsconfig.app.json --noEmit` | 11 s | exit 0 (no output) | G8_tsc_app.log (empty) |
| Production build | `npx vite build` | 2 s | exit 0 (chunk-size warning) | G8_final_vite_build.log |
| Lint | `npx oxlint` | 2 s | 0 errors, 115 warnings | G8_final_lint.log |
| Repository checks (R02 run) | `node --test tests/*.test.mjs` | 1 s | **58/58, exit 0** | G8R02_repository_checks.log |
| Stabilization checks | `node --test tests/stabilization/*.mjs` | 137 s | 128 pass, 0 fail, 1 skipped | G8_stabilization_checks.log |
| Full vitest | `npx vitest run` | 222 s | **232 files, 3006 tests, all passed** | G8_final_vitest_full_2.log |
| Backend group 1 (11 classes) | `dotnet test --no-build --filter <classes>` | 6 m 49 s | 81/84 completed (3 failures fixed); rerun of the two classes 8/8 | G8_backend_G1.log, G8_backend_G1_rerun.log |
| Backend group 2 (14 classes), R02 | `timeout 1200 dotnet test --no-build --filter <G8R02_backend_G2_filter.txt>` | 674 s | **discovered 121 methods, executed 134 passed, 0 failed, 0 skipped, exit 0, no abort** | G8R02_backend_G2.log, trx/G8R02_backend_G2.trx |
| Backend group 3 (15 classes matched), R02 | same, G3 filter | 1131 s | **discovered 251, executed 283 passed, 0/0, exit 0, no abort** | G8R02_backend_G3.log, trx/G8R02_backend_G3.trx |
| Backend group 3b (TreatmentPlanCompleteAccepted classes, corrected name), R02 | same, G3b filter | 110 s | **discovered 16, executed 16 passed, 0/0, exit 0, no abort** | G8R02_backend_G3b.log, trx/G8R02_backend_G3b.trx |
| Backend group 4 (10 classes), R02 | same, G4 filter | 705 s | **discovered 149, executed 157 passed, 0/0, exit 0, no abort** | G8R02_backend_G4.log, trx/G8R02_backend_G4.trx |
| U-103 at 390 px, light and dark (R02 run) | `npx vite build`, then `npx playwright test e2e/u103-narrow-tables.spec.ts --project desktop --reporter=line` | 4.3 s | **4 passed, exit 0** | G8R02_u103.log |

"Discovered" is the `--list-tests` count, one per test method. "Executed" counts each data row of a theory, so it can be higher.

U-103 negative control: as described in `G8_EXIT_CHECKS.md`, the spec failed every table in both themes when the fix was removed. No transcript of that run was saved, and none is claimed.

Leftovers: the R02 runs left no test database, template backup or login behind. The inventory before and after the reruns is the same 42 items (`G8R02_leftovers_*.md`). Only the six items left by the R01 kills were removed.

## History (not results)

- `G8_backend_G2.log`, `G8_backend_G3.log`, `G8_backend_G4.log` (R01): **ABORTED.** The 11-minute timeout guard killed the test host, and each log says "Test Run Aborted". R01 wrongly reported them as PASS 129, 175 and 146.
- `G8_repository_checks.log`: the first run, 55/58, with three failures that were then fixed. The final 58/58 run cited in R01 was not saved; `G8R02_repository_checks.log` replaces it.
- `G8_final_vitest_full.log`: 3005/3006, before the MfaRecoveryVerifyPage race fix.
- Chain: qualifying run 1 `2c6da8e7` (FAILED, U-096), the corrected-command launch failure, development runs 69-75.

## Chain (G9)

- Qualifying run 2 `273329a3499746bcb375f433ffeb1d06` on `ef5568e`: FRESH, FULL, non-strict. **PASS 209, FAIL 0, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 0.** Playwright 193/193; SCRIPTS 9/9; 14.e and 14.f pass on all 193 steps; manifest sha256 `79963a7ba201987123c5bc0841ba92baf46cb11a95b3aafed9f914df09ead250`. Independently reviewed: APPROVED.
- Raw qualifying evidence inventory, unchanged: `g7/G7_CLOSURE_EVIDENCE_INVENTORY.md` (committed SHA-256 `3c39f81b3b947d9152cade5511b084aa7aa207b3144764132d94575219ec1433`, hashes of 13 raw evidence files).

## Group results (headline; details in each file)

- G2: the U-111/U-112 tests pass, and the rest of their classes are green (`g2/G2_TEST_RESULTS.md`).
- G3: each repaired file passed 20/20 alone (`g3/G3_TEST_RESULTS.md`).
- G4: guards 0 failures; affected tests 67/67; the U-080 negative control was caught (`g4/G4_TEST_RESULTS.md`).
- G5: per-item happy-path and failure-path tests and negative controls (`g5/*.md`).
- G6: mocked listing 252 -> 248 (no real-backend spec); billing walkthrough 12 passed (`g6/G6_TEST_RESULTS.md`).
- G7: strict/register cases (a)-(d) pass, and the negative controls exit non-zero (`g7/G7_TEST_RESULTS.md`); after closure the register tests pass 28/28.
- G10: Firefox 155, Edge 159, branded Chrome; mocked and walkthrough sets green after the fixes (`g10/G10_BROWSER_EVIDENCE.md`).
