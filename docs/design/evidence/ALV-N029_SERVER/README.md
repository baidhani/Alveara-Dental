# ALV-N029 server slice: test evidence

Session CC-20261123-q4vn, 2026-12-09. Each log is the full output of one run (`dotnet test src/Alveara.Api.Tests --filter ...`), kept unchanged. The SHA-256 values are those of the working files as written by the runs (UTF-8 with BOM, CRLF).

| File | Run | Result | SHA-256 |
|---|---|---|---|
| `G1_output.txt` | G1 `LoginThemeScheduleTests` (pure resolver). Run **before** the concurrency changes (shared catalog lock on runtime reads, `LoginThemeRotationRaceTests`) and before the two test-only fixes; copied from the session temp file `g1.txt`, byte-identical | 28/28, exit 0, 5.7 s wall | `2f9921eb2b387e3963a46d4518067f21252438279cc40ffd990748f17be84239` |
| `G2_output.txt` | G2 first run (rotation API, grace, migration, restore drill, race tests) | 19/26, exit 1, 2 min 14 s; 6 failures = test images 64 x 48 refused (`background_dimensions`), 1 = rollback assertion expected `True` where SQL `CONCAT` gives `1` | `6d3fc50c65a7f4681238e5bae21c8a974d2574768732e8ac1631dd015b52b0eb` |
| `G2_run2_output.txt` | G2 rerun after the two test-only fixes (320 x 256 test images; assertion expects `Bundled|neon-doodle|Fill|1`) | 26/26, exit 0, 2 min 50 s | `5419f3e14bdc39e4d8048d855f2ebc792108c1a491530e5a1000ac14c07477fa` |
| `G3_output.txt` | G3 kept-green group (login presentation, catalog, concurrency, schema, export catalog and filters, migration inventory) | 33/35, exit 1, 1 min 36 s; both failures reproduce on the baseline (U-106, U-107) | `885f69d522d105b612d88860fe6de171054f3e948f770caa51911fa571696136` |
| `baseline/BASELINE-G3-two-tests-9c552b6.txt` | The two failing G3 tests on the unchanged baseline `9c552b6`, clean detached worktree (since removed) | 0/2, exit 1, 28 s; same assertions and reasons as in G3 | `32ef69571bca5fe0384c1fb1ccfedbf5ce144ef79343f7b5c4204f6b148e2d50` |

Not run: the full backend suite, client tests, walkthroughs (owed to ALV-N028 and the later ALV-N029 slices).
