Written for: the owner and the independent reviewer of RC-PRE-N013.

# RC-PRE-N013 R05: Window 2 diagnostics after the W41 failure (R01)

**These are diagnostics only.** They are not an official window and give no integrated verdict. The official R05 Window 2 run `20261222-105620-w2-a4e74819` stays **FAILED at W41**, exactly as recorded. Nothing here reruns Window 1 or Window 2, changes code, tests, plans, expectations or caps, or commits anything.

Session CC-20261219-usk5, 2026-12-22.

## Setup

| Item | Value |
|---|---|
| Candidate | R05 `bd413ad54dc17ff3fe9a3fbad1d36f0bbc7f9feb`, worktree clean before and after |
| Plan | `stage2-plan-R05-w2.json`, sha256 `d164c0c3…1eb4b` (unchanged) |
| Build | R04 artifacts copied into R05, not rebuilt; R04 and R05 identical (1,094 files) before the run, after G, before X and after X; build identity matches the genuine R04 Window 1 record `6580c76f…` |
| Environment | 32/32 checks: Chrome 159.0.8154.113, Edge 159.0.4402.72, Python 3.14.6 (session-only PATH override); ports 5072/5173/4173/4174 free; 300 GB free; no test processes |
| Leak baseline | Fresh before the run, equal to Window 1's start: 9 files, 17 folders, 218 run folders, 33 databases, 0 logins |
| Official folders | Hashed before and after the diagnostics: the Window 1 folder (208 files) and the Window 2 folder (1,073 files, 74 records, 73 PASS) are byte-unchanged |
| Diagnostic run | `20261222-121452-diag-w2-e9c6096b`, 12:14:52–12:55:50 local (41 min), in a private folder outside Git and outside the official run folders |

## Differences from the official runner

1. **The steps ran under a private copy of the diagnostic runner, not the official window driver.** The step commands, working folders, environment, caps and step evaluator are the frozen ones. The runner keeps going after a failure. It checks cleanup after any failure, after G, before X and after X, and stops if that check fails. `{W1}` points to a stand-in folder that holds a copy of the genuine R04 identity and the fresh leak baseline.
2. **W41 only:** a private copy of `Invoke-RealBackendWalkthrough.ps1` with two changed lines:
   - it loads the repo's `DevEnvironment.ps1` from R05;
   - it adds `--trace on --output=<private folder>` to the Playwright command.

   The config, browser (Playwright Chromium), 30 s test timeout and expectations were unchanged. Because of `--output`, Playwright wrote nothing into the repo.
3. **The diagnostic plan copy differs from the frozen plan** only in W41's script path and one trace-output variable.
4. **Before running anything, I preserved the official W41 failure context.** It was in the ignored `test-results` folder, which the next walkthrough would have cleared.

## Results (30 steps, all PASS)

| Step | Result | Seconds |
|---|---|---|
| L2-start, build-identity | PASS | 0.5, 0.2 |
| W41 (traced) | PASS 10/10 | 59.4 |
| W42 | PASS 9/9 | 65.3 |
| W43 | PASS 7/7 | 41.8 |
| W44 | PASS 3/3 | 39.5 |
| W45 | PASS 10/10 | 44.6 |
| W46 | PASS 2/2 | 27.2 |
| W47 | PASS 20/20 | 63.0 |
| W48 | PASS 8/8 | 31.4 |
| W49 | PASS 11/11 | 38.2 |
| W50 | PASS 7/7 | 40.9 |
| W51 | PASS 5/5 | 34.7 |
| W52 | PASS 8/8 | 37.8 |
| W53 | PASS 16/16 | 62.7 |
| W54 | PASS 10/10 | 38.6 |
| W55 | PASS 1 passed + 1 skipped (as expected) | 32.0 |
| W56 | PASS 1 passed + 1 skipped (as expected) | 23.8 |
| W57 | PASS 2/2 | 30.3 |
| W58 | PASS 7/7 | 29.4 |
| W59 | PASS 9/9 | 35.2 |
| W60 | PASS 13/13 | 77.4 |
| W61 | PASS 11/11 | 37.0 |
| W62 | PASS 8/8 | 55.5 |
| W63 | PASS 20/20 | 101.4 |
| G | PASS (`REHEARSAL PASS (Full)`) | 109.5 |
| X | PASS: chain FRESH, mode FULL, **209 PASS / 0 FAIL / 0 tracked exceptions / 0 blocked** | 1,286.2 (cap 3,600) |
| build-identity-end | PASS | 0.2 |
| L2-end | PASS: 33 databases and 9 files, before and after | 0.6 |
| S2 | PASS: 441 files scanned, 0 hits | 0.4 |

**X:**
- It ran with both `-RequireNoBlocking` and `-SkipBuild` and was evaluated against `X.json`.
- Stages 8 and 13, SCAN-14E and TIMING-14F are among the 209 passes.
- The evaluator reported "chain client build = window 1 dist", so the temporary client build matches the R04 client hashes.
- The chain's `meta.json`, `evidence.json` and `client-build.json` name R05 `bd413ad5…`.

**No independent failures were found.** Nothing was blocked.

## W41: what the trace shows

**Per-test timings, official vs traced (ms):**

| Test | Official | Traced |
|---|---|---|
| setup | 337 | 238 |
| empty chart | 604 | 502 |
| acceptance 1 | 1,228 | 987 |
| acceptance 2 | 943 | 670 |
| retries | 162 | 96 |
| failure | 1,059 | 846 |
| corrections | 870 | 562 |
| trust | 92 | 38 |
| roles | 702 | 410 |
| **accessibility** | **31,012 (timed out)** | **22,943** |

The accessibility test's 30 s timeout was unchanged.

**Where the time goes in the traced accessibility test:**
- Six axe scans: about 20 s. They are in-page evaluation and do no network waits.
- Seven fixed 300 ms waits after theme switches: about 2.2 s.
- Navigation, one screenshot (188 ms) and clicks: under 1 s.
- The test body ends at 22.95 s, and the trace-saving hooks take 1.16 s.

**What was in progress at the official timeout:**
- The official failure context points to `setTheme`'s `waitForTimeout(300)` (spec line 57).
- The official `perio-e2e.json` holds all six axe results, and `07-tablet.png` exists.
- So all six scans and the screenshot had finished. The test was in its final switch back to light theme, about 0.3 s from its end.
- No assertion, scan, screenshot or request was in progress.

**Tracing overhead:** not measured separately. The traced 22.9 s compares with 19.5–21.6 s in earlier untraced runs, which suggests up to about 10%.

**Interpretation:**
- The official failure is a timing margin, not a functional defect. Every assertion that ran passed, and the same test passes with 7 s to spare here.
- The 30 s limit leaves about 9–10 s over a typical run. In the official run, every W41 test was 1.2–2.4 times slower than here, which used that margin up.
- Machine load (CPU contention during in-browser axe work) is still a hypothesis. It fits the evidence (a uniform slowdown, and the W37+ trend in the official run), but nothing here proves it.
- A passing rerun does not by itself explain the first timeout.

## Final state

- **Ports:** 5072/5173/4173/4174 free.
- **Processes:** no test processes left.
- **Leak:** equal to the baseline (33 databases kept; no new temp files, folders or logins).
- **Worktrees:** R05 and R04 clean; local `main` still at `8361b154`.
- **Build:** artifacts identical and identity matches.
- **Secret scan:**
  - The run folder had 0 hits.
  - The 10 W41 trace zips are archives, which the scanner skips. I extracted and scanned them separately: 102 hits, all session cookies from the disposable test server. Playwright records these in traces by design.
  - The traces stay private and must not be shared.

## Decisions for the owner (none taken)

1. Whether to schedule a new official Window 2 on R05. Unchanged, it would carry Window 1 forward.
2. Whether to record the W41 accessibility-test timing margin as a U-finding.
