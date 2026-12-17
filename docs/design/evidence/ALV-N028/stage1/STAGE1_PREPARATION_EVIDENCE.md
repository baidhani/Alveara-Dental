# ALV-N028 Stage 1 preparation evidence (session CC-20261123-q4vn, 2026-12-13)

Tree: `55d184c` (product identical to `9e580f1`). These are calibration and listing runs that inform the contract. They are not Stage 2 results.

## Listings (no tests executed)

- Backend: `dotnet test --no-build --list-tests` (src/Alveara.Api.Tests) gives 7,614 entries in 31 s. No backend test declares `Skip =`.
- Vitest: `npx vitest list --json` gives 2,396 declarations in 232 files. The G8 run of record executed 3,006 tests in 232 files (`g8/G8_final_vitest_full_2.log`).
- Mocked Playwright: `npx playwright test --list` gives 262 (Chromium: desktop 119, tablet 119, desktop-dev 12, tablet-dev 12), and 131 each with `ALV_E2E_BROWSER` firefox, msedge and chrome.
- Other configs: slice2-matrix 10, scan-selftest 5, chain 193.
- Walkthroughs: `npx playwright test --config=<config> --list` for each of the 61 single-spec configs (`calibration/walkthrough_listing.txt`). The two database-state specs (account-bootstrap, server-states) are each run twice in the contract.
- Side effect, disclosed: listing the chain config wrote `src/alveara-client/chain-output/playwright-report.json`, because the config's JSON reporter writes even on `--list`. That file, made by this session, was removed. Nothing else was created.

## Mocked calibration (one run per browser, serial, under the 10-minute rule)

Command: `ALV_E2E_BROWSER=<b> npx playwright test --reporter=json,line` (src/alveara-client). The `dist` served was the HEAD build from the G8R02 U-103 step.

| Browser | Duration | Discovered | Passed | Skipped | Not passed | Log |
|---|---|---|---|---|---|---|
| Chromium | 28 s | 262 | 219 | 43 | 0 | `calibration/mocked_chromium.log` |
| Firefox | 41 s | 131 | 126 | 5 | 0 | `calibration/mocked_firefox.log` |
| branded Edge | 49 s | 131 | 128 | 2 | 1 timed out | `calibration/mocked_msedge.log` |
| branded Chrome | 47 s | 131 | 128 | 2 | 1 timed out | `calibration/mocked_chrome.log` |

- The skipped and not-passed tests are listed by name in `calibration/mocked_calibration.json`.
- The saved logs omit the `[WebServer]` proxy-error lines: unmocked background calls reach for an API on port 5072 that is not running.

## Defect found: dashboard-loading "after Back" in branded Edge and Chrome (contract F-1)

- **Alone, 5 repeats in branded Edge:** 5/5 timed out, each at `page.goBack()` with "waiting for navigation until load / navigated to http://localhost:4173/".
- **Trace (network):** after Back there is no new request for the page document. Then `auth/permissions` 200 and `messages` 200: the page was restored from the back/forward cache and the widget reloaded its data. A restore fires `pageshow`, not `load`, so `goBack()` waited for an event that never comes. The app behaved correctly.
- **Chromium and Firefox:** they load the page fresh ("not restored" annotation), so `load` fires and they pass.
- **Not explained:** why G10 passed this test in Edge 159.0.4402.55, the same version, with the same Playwright. Disclosed, not assumed.
- **Experiment (reverted):** with `page.goBack({ waitUntil: "commit" })` and no other change, the spec ran 5 times per browser:
  - Edge: 10/10, all "restored";
  - Chrome: 10/10, all "restored";
  - Firefox: 10/10, all "fresh load";
  - Chromium (two projects): 20/20.

  Stats: `calibration/dashboard_loading_commit_experiment_stats.txt`. The spec was then restored with `git checkout`, and `git status` was clean.
