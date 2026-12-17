# PREFLIGHT-R01 test results

Results of record are the G8 exit-gate runs on the final preflight tree (`9e580f1`, client gates) and `50c8e33` (backend groups; the later commit changed one client test only). Each group's own runs are in its evidence file; failed attempts there are history, not results.

## G8 exit gate (final tree)

| Check | Command | Duration | Result | Log (docs/design/evidence/ALV-N028/g8/) |
|---|---|---|---|---|
| Client build type-check | `npx tsc -b` | 13 s | exit 0 | G8_final_tsc_build.log |
| Production build | `npx vite build` | 2 s | exit 0 (chunk-size warning) | G8_final_vite_build.log |
| Lint | `npx oxlint` | 2 s | 0 errors, 115 warnings | G8_final_lint.log |
| Repository checks | `node --test tests/*.test.mjs` | 2 s | 58/58 | G8_repository_checks.log (first run, 3 failures, fixed) |
| Stabilization checks | `node --test tests/stabilization/*.mjs` | 137 s | 128 pass, 0 fail, 1 skipped (DISPOSITION_RAW_LOG case) | G8_stabilization_checks.log |
| Full vitest | `npx vitest run` | 222 s | **232 files, 3006 tests, all passed** | G8_final_vitest_full_2.log (G8_final_vitest_full.log: 3005/3006 before the race fix) |
| Backend group 1, migrations/schema (11 classes) | `dotnet test --no-build --filter <classes>` | 6 m 49 s | 81/84; 3 failures fixed; rerun of the two classes 8/8 | G8_backend_G1.log, G8_backend_G1_rerun.log |
| Backend group 2, export/package/readable record (14) | same | 10 m 46 s | 129/129 | G8_backend_G2.log |
| Backend group 3, other G2/G5 classes (16) | same | 10 m 46 s | 175/175 | G8_backend_G3.log |
| Backend group 4, G9 backend changes (10) | same | 10 m 45 s | 146/146 | G8_backend_G4.log |
| U-103 390 px, light + dark | `npx playwright test e2e/u103-narrow-tables.spec.ts --project desktop` | 3.6 s | 4/4; negative control fails all five tables in both themes | G8_EXIT_CHECKS.md |

## Chain (G9)

- Qualifying run 2 `273329a3499746bcb375f433ffeb1d06` on `ef5568e`: FRESH, FULL, non-strict; **PASS 209, FAIL 0, TRACKED_EXCEPTION 0, SKIPPED_BLOCKED 0**; Playwright 193/193; SCRIPTS 9/9; 14.e and 14.f pass on all 193 steps; manifest sha256 `79963a7b...d250`, no problems; independently reviewed APPROVED. Hashes of the raw evidence: `g7/G7_CLOSURE_EVIDENCE_INVENTORY.md`.
- History, not results: qualifying run 1 `2c6da8e7` (FAILED, U-096), the corrected-command launch failure, development runs 69-75.

## Group results (headline; details in each file)

- G2: U-111/U-112 tests pass, rest of their classes green (`g2/G2_TEST_RESULTS.md`).
- G3: each repaired file 20/20 alone (`g3/G3_TEST_RESULTS.md`).
- G4: guards 0 failures; affected tests 67/67; U-080 negative control caught (`g4/G4_TEST_RESULTS.md`).
- G5: per item happy/failure tests and negative controls (`g5/*.md`).
- G6: mocked listing 252 -> 248 (no real-backend spec); billing walkthrough 12 passed (`g6/G6_TEST_RESULTS.md`).
- G7: strict/register cases (a)-(d) pass, negative controls exit non-zero (`g7/G7_TEST_RESULTS.md`); after closure the register tests 28/28.
- G10: Firefox 155, Edge 159, branded Chrome; mocked and walkthrough sets green after fixes (`g10/G10_BROWSER_EVIDENCE.md`).
