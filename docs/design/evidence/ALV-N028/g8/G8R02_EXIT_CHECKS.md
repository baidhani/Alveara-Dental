# ALV-N028 preflight G8 exit checks - R02 corrections (review PREFLIGHT-HANDOFF-R01, CHANGES_REQUIRED)

Session CC-20261123-q4vn, 2026-12-13. Tree: `9307c51` (the R01 evidence commit; no product or test code changed since `9e580f1`). `G8_EXIT_CHECKS.md` and every R01 log stay unchanged as history. This file records the final G8 outcomes. Each file hash below is the SHA-256 of the **committed** bytes. Git stores these text files with LF line endings, so a CRLF working copy hashes differently.

## 1. Backend groups 2-4: R01 runs reclassified as ABORTED

The R01 G8 record and handoff reported groups 2, 3 and 4 as PASS 129/129, 175/175 and 146/146. That was wrong. My 11-minute `timeout` guard killed each test host during the run. Each log says "Test host process crashed" and "Test Run Aborted" (`aborted=1` below). The "Passed!" totals in those logs count only the tests that had finished before the kill; they are not the size of the groups. **These three runs are ABORTED history, not results.** Each kill also left one template backup and one in-flight `AlveraTest_` database. Before the reruns I removed exactly those six items and nothing else (section 3).

| R01 log (history) | Lines with "Aborted" | Partial "Passed!" line |
|---|---|---|
| `G8_backend_G2.log` | 1 | 129 of 129 finished before the kill |
| `G8_backend_G3.log` | 1 | 175 of 175 finished before the kill |
| `G8_backend_G4.log` | 1 | 146 of 146 finished before the kill |
| `G8_backend_G1.log` / `G8_backend_G1_rerun.log` | 0 / 0 | complete runs: 81/84 with 3 fixed failures, then 8/8 (unchanged result) |

## 2. R02 reruns (owner allowance: up to 20 min each, serial, no concurrent browser or client work)

Command per group, from `src/Alveara.Api.Tests` after one `dotnet build` (0 errors):
`timeout 1200 dotnet test --no-build --filter "$(cat <group>_filter.txt)" --logger "trx;LogFileName=G8R02_backend_<group>.trx" --results-directory <g8>/trx`

The filter for each group is saved exactly as used (`G8R02_backend_<group>_filter.txt`). "Discovered" is the count from `dotnet test --list-tests` with the same filter, which lists one entry per test method. "Executed" is the trx count, which counts each data row of a theory as a separate test. That is why executed can be higher than discovered.

| Group | Classes | Discovered | Executed | Failed / skipped | Exit | Aborted | Duration |
|---|---|---|---|---|---|---|---|
| G2 export, package, readable record | 14 | 121 | **134 passed** | 0 / 0 | 0 | 0 | 674 s |
| G3 other G2/G5 classes | 15 matched (16 listed, see below) | 251 | **283 passed** | 0 / 0 | 0 | 0 | 1131 s |
| G3b supplement: the 16th class name, corrected | 2 | 16 | **16 passed** | 0 / 0 | 0 | 0 | 110 s |
| G4 G9 backend changes | 10 | 149 | **157 passed** | 0 / 0 | 0 | 0 | 705 s |

The trx files confirm that every listed class ran, and the per-class counts are in the trx. **One discrepancy was found and corrected.** The G3 filter (also used in R01) named `TreatmentPlanCompleteAccepted`, which is not a class, so that entry matched 0 tests. The real classes are `TreatmentPlanCompleteAcceptedTests` and `TreatmentPlanCompleteAcceptedApiTests`. I ran them once as the G3b supplement with the corrected names. G3b is not a retry: no group failed, and no group was rerun. It took under 2 minutes, within the 10-minute rule. All runs were serial, and nothing else ran on the machine meanwhile.

## 3. Test-owned databases, logins, files and template backups

- `G8R02_leftovers_before.md`: 48 items before cleanup.
- Removed (mine only, identified by the R01 build and kill times): databases `AlveraTest_6fb89d4c...`, `AlveraTest_3907c589...` and `AlveraTest_6e5327d3...`, and backups `AlveraTemplate_17e98f96...`, `AlveraTemplate_d7d65936...` and `AlveraTemplate_113fe853...`. Nothing else was deleted. Older leftovers from earlier work are kept unchanged.
- `G8R02_leftovers_after_cleanup.md`: 42 items, before the reruns.
- `G8R02_leftovers_after_reruns.md`: 42 items, the same set as before the reruns (compared by name). The four R02 runs left no database, backup or login behind. No test logins exist in either inventory.

## 4. Final exit evidence saved (run once each, this tree)

| Check | Command | Result | Exit | Log |
|---|---|---|---|---|
| Repository checks | `node --test tests/*.test.mjs` (repo root) | 58 tests, 58 pass, 0 fail | 0 | `G8R02_repository_checks.log` |
| Client build for the U-103 check | `npx vite build` (src/alveara-client) | built | 0 | `G8R02_u103.log` |
| U-103 390 px, light and dark | `npx playwright test e2e/u103-narrow-tables.spec.ts --project desktop --reporter=line` | 4 passed | 0 | `G8R02_u103.log` (raw output; the `[WebServer] http proxy error ... :5072` lines come from the app's background alert poll, which has no API to reach, while the spec mocks its own API calls) |

**U-103 negative control.** This is referenced as `G8_EXIT_CHECKS.md` describes it: with the fix removed, the spec failed every table in both themes. That run's raw transcript was not saved, so none is claimed. It was not repeated here because the owner did not ask for it.

The R01 handoff cited `G8_final_*.log` for a final repository-checks run, but that file was never committed. `G8R02_repository_checks.log` is the saved run of record.

## 5. Final G8 outcomes of record

| Check | Result | Evidence |
|---|---|---|
| `tsc -b`, `tsc -p tsconfig.app.json --noEmit` | exit 0 (no output) | `G8_final_tsc_build.log`, `G8_tsc_app.log` (empty files) |
| `vite build` | exit 0 | `G8_final_vite_build.log` |
| Lint `npx oxlint` | 0 errors, 115 warnings (`planNamed` warning accepted as non-blocking) | `G8_final_lint.log` |
| Repository checks | 58/58, exit 0 | `G8R02_repository_checks.log` |
| Stabilization checks | 128 pass, 0 fail, 1 skipped | `G8_stabilization_checks.log` |
| Full vitest | 232 files, 3006/3006 (accepted) | `G8_final_vitest_full_2.log` |
| Backend group 1 | 81/84 with 3 failures fixed; rerun of the two classes 8/8 (accepted) | `G8_backend_G1.log`, `G8_backend_G1_rerun.log` |
| Backend groups 2, 3, 3b, 4 | 134, 283, 16, 157 passed; exit 0; no abort | `G8R02_backend_*.log`, `trx/G8R02_backend_*.trx` |
| U-103 | 4/4, exit 0 | `G8R02_u103.log` |

## 6. Committed file hashes (SHA-256 of the committed bytes)

| File | SHA-256 |
|---|---|
| `G8R02_backend_G2.log` | cd3c69a508a0aae58147bd4575d52476921cd542d91f57a533c62e59aa7bb024 |
| `G8R02_backend_G2_filter.txt` | edaca61343e8b17950dbfb1b8112ad18fb96a5b2ae420c665af342d68ab47a4c |
| `G8R02_backend_G3.log` | 6839f04c0231bb118d64d0f87222db9291c5b851265c9dc431d226760b1d25d4 |
| `G8R02_backend_G3_filter.txt` | f3021dded20cf6583e950941bf8c7aa3d840aa6ffa8ef498a6c73752fd414bcd |
| `G8R02_backend_G3b.log` | 402ddb95df187b458972eee5b16d0f14409d7c42f2347953067cb70c1fad8d54 |
| `G8R02_backend_G3b_filter.txt` | 652ba1bc8fa2087b7c8323c2d7d4e1912c0f54751cf3269caec77f80d2e87f47 |
| `G8R02_backend_G4.log` | f1dec4b78f5a6f3eb4da70a374ad65a5325004af46a0a372a6ca9549b0c9e37d |
| `G8R02_backend_G4_filter.txt` | 50ad90f4ab2531d69f468c280ab1d87b5c6a67f25ae2eb115fdfea14d7dc13a2 |
| `G8R02_leftovers_after_cleanup.md` | 8771b96b126344d7793747b25ea3161a1288334ecec2613f05f0b4ba92bdfd23 |
| `G8R02_leftovers_after_reruns.md` | af51a2abae1dbdabb575a2349cb166768513253fc56ab34cff0d445792d55c8a |
| `G8R02_leftovers_before.md` | f3008c337fa045f8c4223d0d2a0340ea75f8b484542ab669d3c2d306c5a87cd5 |
| `G8R02_repository_checks.log` | 1f2f4d928ffef021eb38f63b6b9c5266a46629bc95b72c4356d0d8df51afdba7 |
| `G8R02_u103.log` | 5e141e0419a15062057bb383eaa24f341bd767b0273fb189e80539ea94f97ade |
| `G8R02_backend_G2.trx` | 4df123ebdc9ea0934575cc982650083716ec17ebce54cc36663ef7c5cddc263a |
| `G8R02_backend_G3.trx` | e4f4ca6a8cf52340fe5898bc9d34e7a903f9ddff3241f4d2a9fd6191388828e5 |
| `G8R02_backend_G3b.trx` | 711e88a705fcd023b31d26ef67c1871e10324189246a55ec59ff662f9ae83867 |
| `G8R02_backend_G4.trx` | 8e57c3d69ad0cc5722baa6eb594f0392a605b3ba6dd34138eff77e317253502b |
| `G8_backend_G1.log` (R01) | 80c701ad9dc2c8b81b2b794b8efd21a495aff296cd9075a46894f327b3338cbc |
| `G8_backend_G1_rerun.log` (R01) | 5d1f97d6c3b37a2f0aa97f6964e3d9b76e8f4d300c164ca5b5db3a02e5cbd891 |
| `G8_backend_G2.log` (R01) | aaaf99744f480595d08a69130f968148af8529aa447a40688866e444c85ecd6d |
| `G8_backend_G3.log` (R01) | 85394489f46362109eee8cea92d74305a769bf6cfbcecf5df4c6e45280c9c3ce |
| `G8_backend_G4.log` (R01) | b526d563236fe3f649df2301b934d089f2e2740b55af9d5e63e4eb213057446b |
| `G8_final_tsc_build.log` (R01, unchanged) | e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 |
| `G8_tsc_app.log` (R01, unchanged) | e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 |
| `G8_final_vite_build.log` (R01, unchanged) | 91fb45ab163abad62ab06dc7265275d5f63364524618609c22361c975fa5517e |
| `G8_final_lint.log` (R01, unchanged) | a2e1f8db222da6641bf527bdfd5286f6cdd58eea169c9c80513ed1af34cb1342 |
| `G8_stabilization_checks.log` (R01, unchanged) | 6876ec78fda19f5f4dd91504f56fd6a28e5d64defde281174bc64b5e00de151b |
| `G8_final_vitest_full.log` (R01, unchanged) | f2c3cb859bf7c773e4b89e5476e8432c73dd37b362b8a2d89a0c491becf7c1e6 |
| `G8_final_vitest_full_2.log` (R01, unchanged) | 9a6742fffa23a82b71043e2f9bab6d1b66cd1e38943a5c08f512f4bd3e70cd02 |
| `G8_repository_checks.log` (R01, unchanged) | 48f92de6c5aa4128467afb60eae2ef639ccbece91f066f7ce8a54b5ffc630b7f |
| `G8_EXIT_CHECKS.md` (R01, unchanged) | 77f5c8b76d7726e66be4846e34b25d5cc002f918f9fadffcc9d986decc104a1f |
