# ALV-N028 Stage 2: walkthrough hosting proposal and diagnostic findings (for one consolidated review)

**Status:** proposal; nothing in it is implemented except the shared diagnostics (section 1.3) and a read-only feasibility probe (section 2.3). No product change. R16 is not created; no regression window is restarted. Session CC-20261123-q4vn, 2026-12-15. Nothing is pushed.

**Decision sought:** replace the Vite development-server serving mode of the real-backend walkthroughs (W01-W63, the 27 F walkthrough steps, V-2) with the candidate's production client build served same-origin by the isolated application host (the chain host on `127.0.0.1:5072`), then verify the whole collection before the next freeze.

This reverses the owner's U-096 Option 2 decision of 2026-12-14 ("same dev-server serving mode, bound to IPv4 loopback"; frozen by the R-2 test `walkthrough serving mode and run flags are frozen for every runner step of the plan`). The reason is the new evidence in section 1.

---

## 1. Diagnostic findings

### 1.1 Stage 2 events since R12 (all evidence kept under `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\` and `...\alv-n028-stage2\`)

| Candidate | Window run | Stopped at | Classification | Outcome |
|---|---|---|---|---|
| R12 `f02e938` | W1 `20261214-231757-w1-a0970911` | F-chrome-W26 | unexplained load failure ("Could not load the patient") | **U-131**, open; R13 assertion + diagnostics |
| R13 `92bb4e0` | W1 PASS 56/56; W2 `20261215-070954-w2-cca617c3` | W25 | product defect: follow-up history order | **U-132**, fixed (R14) |
| R14 `0a76c50` | W1 `20261215-083847-w1-c7662c01` | F-msedge-W04 | test-harness defect (`afterLoadsSettle` counters) | fixed (R15) |
| R15 `a79f4fb` | W1 `20261215-092920-w1-4c00617c` | F-chrome-W11 | unexplained load failure ("Could not load the calendar") | **U-133**, open |

U-132 and the helper defect were reproduced, root-caused, fixed and proven by negative controls. U-131 and U-133 were not reproduced (U-131: five instrumented reruns PASS).

### 1.2 The common request path of U-104, U-128, U-131 and U-133

| | U-104 | U-128 | U-131 | U-133 |
|---|---|---|---|---|
| When | 2026-12-08, BR-7 matrix, test 7 | 2026-12-13, chain dev run 71 | 2026-12-14, Window 1 R12 | 2026-12-15, Window 1 R15 |
| Page | patient workspace | manager's Documents tab | patient forms | calendar (dentist) |
| Failing load | `GET /api/patients/{id}` | `GET /api/patients/{id}` | `GET /api/patients/{id}` (patient context) | `getSchedulingSnapshot()` |
| Client serving | Vite dev server (`localhost`) | Vite dev server (`127.0.0.1`) | Vite dev server (`127.0.0.1`) | Vite dev server (`127.0.0.1`) |
| Server output | none | none | none | none |
| Rerun | passed | passed (runs 60-68, 72) | passed (5 instrumented) | not rerun |

What every occurrence shares, established from the code and the logs:

1. **A page's first data load after a full navigation (`page.goto`) or sign-in.** The shell, navigation and signed-in user render (the module graph loaded), then the page's first API GET rejects.
2. **That rejection is real, not a client timeout.** None of these loads has a client-side timeout (`CalendarPage.tsx:64-72`, `PatientContext.tsx:38-42`); the error state appears only when the promise rejects: a non-2xx/403/404 `ApiError`, a network error, or an unreadable body.
3. **The request path:** browser → Vite dev server `127.0.0.1:5173` (unbundled ES modules, HMR socket, and the `/api` proxy, `changeOrigin`) → Node http-proxy → chain host Kestrel `127.0.0.1:5072` → SQL Server. The API log holds no error for any occurrence.
4. **Every occurrence was on the Vite development server.** None has been seen on a production build: the mocked suites (static build on 4174) and the G9 chain since `81f8e05` (U-096 Option A, `vite preview`: development run 75, qualifying run 2 PASS 209/209) are on built clients. That is supporting evidence only: the runs on built clients are far fewer.
5. **The dev server is known to fail requests on this machine under load:** U-096 qualifying run 1 (2026-12-13) recorded `ERR_CONNECTION_TIMED_OUT` on Vite module requests inside a ~345-module burst (`trace.zip` kept). That was the reason the chain moved to a built client.

Hypotheses (not established; the shared diagnostics in 1.3 distinguish them on the next occurrence):
- **H1, dev-server origin saturation:** the first API call shares the dev-server origin (HTTP/1.1, six connections per host in Chromium-based browsers) with the module burst of a fresh navigation and is dropped or reset. It would appear as `-> FAILED net::ERR_...` on the API line.
- **H2, proxy keep-alive race:** Node's proxy agent reuses a keep-alive socket that Kestrel is closing; http-proxy answers with an error status (typically 500/502/504, non-JSON body). It would appear as `-> 5xx text/plain` or similar.
- **H3, a server-side fault:** it would appear as a JSON 5xx (`application/json`) and in the API log, which so far showed nothing.
- **H4, client response handling:** it would appear as a 2xx response followed by a `pageerror`.

Direct hosting removes the dev-server and proxy hops (H1, H2) entirely; H3 and H4 would remain visible.

The observed rate is low: about 2 occurrences in roughly 350 walkthrough step runs since R10 (≈0.6 %). No affordable controlled comparison can prove the failure is gone: ruling out a 0.6 % failure rate with 95 % confidence needs about 500 clean runs per mode. The decision therefore rests on architecture (section 2) and on verified equivalence (section 5), not on a reproduction.

### 1.3 Shared failure-only diagnostics (implemented, commit `82c584f`, test only)

- `e2e/support/realBackendTest.ts` wraps Playwright's `test`. Every browser context a walkthrough creates (`browser.newContext`, `browser.newPage`, the built-in fixtures) is tagged `ctxN` and records:
  - the method and route pattern of each `/api` request (GUIDs and numeric segments replaced, query strings dropped);
  - its HTTP status or network error, and the response content type;
  - page errors (the error name and a redacted, truncated message).
- No headers, tokens, credentials, request or response bodies, or patient values are read.
- For a failed test only, the recent lines (at most 400) are printed to the step log and attached to the test's report entry. For a passing test, nothing is written.
- All 62 real-backend specs import `test` and `expect` from the wrapper. W26's own R13 copy was removed.
- **Verification** (`alv-n028-f3-proof\shared-diag\`):
  - W11, W26 and W04 on Chrome: PASS, no diagnostics emitted;
  - a deliberate W11 failure (temporary, never committed) printed 295 lines from four contexts, including the dentist's context, with no GUIDs, query strings, long numbers or names;
  - SecretScan 0 hits; client `tsc` PASS; R-1 58, R-2 163 PASS; leak inventory unchanged.

---

## 2. Feasibility of direct same-origin hosting

### 2.1 Existing infrastructure (no product change needed)

- `Program.cs:506-522`: when `ClientBuildPath` (configuration) or, by default, `wwwroot` or `../alveara-client/dist` holds an `index.html`, the host serves the build with `UseDefaultFiles`/`UseStaticFiles` and `ClientShellMiddleware` (ALV-N027 F6 Addendum 02 Rev 4, approved R04). The SPA fallback answers only an unmatched GET/HEAD outside `/api` that is not file-like, so every API answer is identical with and without a client build. This is the production topology (one origin).
- `StartupModeMiddleware`: outside Normal mode only `/api` is restricted; client files pass in every mode, so the Setup, Upgrade and NotInstalled walkthroughs can load their pages from the host (designed for production first-run).
- The chain host is `WebApplicationFactory<Program>` on real Kestrel (`ChainHostMain.cs`), so it runs the same pipeline. Its content root is `src/Alveara.Api`, so the default already resolves to `src/alveara-client/dist`. That is why the probe worked without any setting.

### 2.2 Differences between the development and production client (inventory)

- `import.meta.env.DEV` is used twice: the Component Showcase module and route (`moduleRegistry.ts:91`, `App.tsx:132`). No real-backend walkthrough opens the Showcase (`grep`); menu assertions that count entries will be checked by the full sweep.
- React StrictMode double effects exist in development only. `afterLoadsSettle` still requires at least one load, so it works with one load (the readiness tests in R15 cover both).
- There are no development error overlays, and React development warnings are absent. No walkthrough asserts on them.
- Production bundles are minified, so page-error stack traces are less readable. The diagnostics record only names and messages.

### 2.3 Feasibility probe (read-only, about 2 minutes; evidence `alv-n028-f3-proof\hosting-probe\`)

- Two temporary configurations (not committed, deleted after use) were identical to `playwright.calendar.config.ts` and `playwright.forms.config.ts` except `baseURL: "http://127.0.0.1:5072"` and no `webServer`. The client was freshly built with `npm run build`, and nothing listened on 5173.
- Results through the unchanged runner on branded Chrome: **W11 13/13 PASS (51 s), W26 12/12 PASS (49 s)**, against 62-64 s for the same steps on the dev server. Every assertion, timeout and skip was unchanged. SecretScan 0 hits.

---

## 3. Controlled comparison (proposed, needs approval: about 55 minutes)

- **Workflows:** those of the four occurrences: W26 (forms), W11 (calendar), the patient-workspace walkthrough, V-2 (slice 2 matrix, U-104), and the documents walkthrough (U-128's page).
- **Design:** branded Chrome, 5 runs per workflow per mode, interleaved (dev, host, dev, host…), the same candidate tree, the shared diagnostics on, no other change.
- **Measured per run:** verdict, test counts, duration, and any emitted diagnostics.
- **Expected result and its limits:** equal results in both modes (all PASS). Any failure in either mode is analysed from its diagnostics before anything else. As section 1.2 explains, about 50 runs cannot show a difference in a 0.6 % rate. The comparison checks equivalence and speed, not elimination.

---

## 4. Implications

### 4.1 Runner and configuration (tooling only)

- `playwright.browsers.ts`: one helper decides `use.baseURL` and `webServer` for all 63 walkthrough configurations and V-2. **Host mode** (proposed frozen mode): `http://127.0.0.1:5072`, no `webServer`. **Dev mode** stays available to developers by an environment switch, but it is not used by the plan.
- `scripts/Invoke-RealBackendWalkthrough.ps1`:
  - passes `ClientBuildPath=<repo>\src\alveara-client\dist` explicitly to the chain host, so the default path is never relied on;
  - refuses to start when the build is missing;
  - after start-up, verifies that `GET /` returns the built `index.html` and that its asset names match the recorded build identity;
  - adds `serving host|dev` to the `Run flags:` line. A host restart (exit 75) re-verifies the same, like the existing clock-route check.
- **Plan:** a new Window 1 step builds the client once (`npm run build`). `RecordBuildIdentity.mjs` adds the client build identity: the sha256 of `dist/index.html` and of every asset. Windows 2 and 3 compare it, as they already do for the server. The plan grows by one step, from 133 to 134.
- **Mocked suites:** C-*, M and V-1 already use the static build on 4174 and are unchanged. The G9 chain (`vite preview`) is out of scope.

### 4.2 Tests and freezes

- **R-2 test** `walkthrough serving mode and run flags are frozen…`: it now asserts host mode for every plan configuration and the new flag. R-2 is re-frozen, with identities renamed only where titles change.
- **Expectations:** walkthrough pass and skip expectations are unchanged unless the sweep (section 5) shows a demonstrable development-only expectation. Any such case is reported before it is changed, under the existing rules.
- **Evaluator:** `Evaluate-Stage2.mjs` checks the new `serving host` flag value per step.

### 4.3 Security

- Same origin, as in production: the `LocalClientCorsPolicy` (5173) is no longer exercised by the walkthroughs, and the cookie, CSRF and SameSite behaviour is the shipped one.
- The host binds to loopback only, as now. The served folder holds only the built client, which S-8 already scans (the verified `mustChangePassword` exception).
- No product code, configuration default or security setting changes. `ClientBuildPath` is an existing setting, passed by the runner only.

### 4.4 Evidence

- Each window records the client build identity, and each walkthrough log carries `serving host`.
- The shared diagnostics appear only on failure. All earlier evidence and every freeze record (R1-R15) are kept unchanged.

---

## 5. Bounded verification plan before the next freeze (needs approval: about 2 h 15 min of runs in total)

1. **Implement** sections 4.1-4.2 (tooling and tests only). Checks: `tsc`, R-1, R-2, plan `--check`, coverage `--check`, plus negative controls:
   - the runner refuses a missing build;
   - the runner refuses a build-identity mismatch;
   - the R-2 test fails on a configuration left in dev mode.
   About 10 minutes.
2. **Controlled comparison** (section 3): about 55 minutes.
3. **Whole-collection sweep in host mode**, each step exactly as the driver builds it, with its frozen database state, clock, browser, cap and the evaluator:
   - all 63 W steps;
   - all 27 F walkthrough steps;
   - V-2.
   About 70-75 minutes, against about 83 minutes for the same steps on the dev server (measured step times). Any failure is analysed from its diagnostics before anything changes. No reruns in the hope of a different result.
4. **Contract amendment and R16 freeze record**, then the environment check. Only then, with your Go, Window 1 and Window 2.

---

## 6. Stage 1 contract amendment and revised estimates

**Amendment A-H1, replacing the "Serving mode (frozen, R01 item 2)" paragraph:**
- Every walkthrough configuration (W, F walkthroughs, V-2) serves the candidate's **production client build** same-origin from the isolated application host at `http://127.0.0.1:5072` (`ClientBuildPath` = the build made by Window 1's client-build step).
- The runner verifies the served build against the recorded client build identity at start-up and after each restart, and logs `serving host`.
- The Vite development server is not used by any Stage 2 step. The chain (`vite preview`) is unchanged.
- An R-2 test freezes this for every configuration the plan uses.

**Other contract and record updates:**
- Section 3.0, Window 1 step list: plus the client-build step (134 steps).
- The run-flags line format.
- The build-identity record (client build).
- The environment check's port rule: port 5173 stays required to be free, so that a stray dev server fails the environment check.

**Revised estimates** (measured dev-server step times; host times from the probe, about 20 % shorter):

| Window | Now (dev server) | Proposed (host) |
|---|---|---|
| Window 1 | 36.7 min measured | about 33 min (client build +1 min; F walkthroughs about 20 min instead of 24.6) |
| Window 2 | about 62 min (W at a measured average of 53 s, plus X) | about 52 min |
| Window 3 | unchanged | unchanged |
| One-time verification before the freeze | none | about 2 h 15 min (section 5) |

**Review questions:**
1. Approve host mode as the frozen walkthrough serving mode (Amendment A-H1), reversing U-096 Option 2?
2. Approve the section 5 plan and its run time (about 2 h 15 min, in three approved blocks)?
3. Keep developer dev mode available behind an environment switch, or remove it?
