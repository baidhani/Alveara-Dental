# G10 evidence: Firefox and branded Edge (OD-1)

- Date: 2026-12-12. Session CC-20261123-q4vn. Owner Go 2026-12-12 (Firefox download and G10, including branded Edge).
- **Browsers:** Firefox 155.0 (Playwright build firefox-1543, downloaded with `npx playwright install firefox`; Playwright 1.63.0). Microsoft Edge 159.0.4402.55, the installed branded browser, driven through Playwright `channel: "msedge"` (not Chromium renamed). Chromium is Playwright's default build.

## How a browser is chosen

New `src/alveara-client/playwright.browsers.ts`: `ALV_E2E_BROWSER` is unset or `chromium` (unchanged default), `firefox`, or `msedge`. Any other value stops the run, so a misspelt name can never fall back to Chromium and be reported as another browser's pass.
- Mocked suite (`playwright.config.ts`): with the variable set, the projects are `<browser>-desktop` and `<browser>-desktop-dev` at the desktop width. Unset, the projects are exactly as before. `--list`: Chromium 254 tests (unchanged), Firefox 127.
- Real-backend configs in the G10 set use `realBackendProjects()`: practice-time, calendar, schedule, auth, mfa-qr, mfa-admin-reset, forms, billing, documents, notifications. All other configs are unchanged and still run Chromium.
- `e2e/support/desktopProject.ts`: specs that set their own viewports ran only in a project named exactly "desktop", so every other browser skipped them. They now run in `desktop`, `firefox-desktop` or `msedge-desktop`. Their explicit `browserName !== "chromium"` conditions are unchanged.

## Defects found and fixed (each with a test that failed before the fix)

| # | Browser | Defect | Fix | Proof |
|---|---|---|---|---|
| G10-1 | Firefox | A dashboard widget whose request was cut off by leaving the page was reported as a failure ("A dashboard widget could not be loaded TypeError"). A probe of the event order showed Firefox runs `beforeunload`, then rejects the fetch, then fires `pagehide`. The U-115 flag is set on `pagehide`, which is too late. | `useWidgetLoad`: `beforeunload` sets a leaving hint. A failure under the hint is held for `LEAVE_GRACE_MS` (2 s) and is reported after all if the page did not unload. The app's unsaved-changes prompt can keep the person on the page, so the hint alone never hides a real failure. A restore clears it. | `dashboard-loading.spec.ts` red in Firefox before the fix, then 3/3 repeats green. 4 new unit tests: held then unload; stay, so reported; later failures reported at once; restore reloads and the held report never fires. |
| G10-2 | Edge | Edge restored the dashboard from the back/forward cache with the widget's request still pending. That request neither answered nor failed, so the widget stayed "Loading…" with no new request (probe: `restored: true`, 1 request). In use it would show failed after the 10 s widget timeout. The failure was consistent (3/3), with or without G10-1. | `useWidgetLoad`: a request still unsettled at `pagehide` counts as interrupted, so the restore sends one new request and the effect cleanup cancels the old one (its late answer is ignored). | Edge 3/3 red before the fix, 3/3 green after. 2 new unit tests: pending at hide, then reloaded with the old signal aborted and its late answer ignored; an already-loaded widget is not reloaded. |
| G10-3 | Firefox (test) | `mfa-admin-reset` W0 fixture failed in 2 of 4 runs at line 174. Temporary capture (U-085 rule, removed) showed the Practice Owner landing on `/setup-wizard`: ALV-N034 D-1 sends an owner whose setup has not started from the dashboard to the wizard, so the "Dashboard" heading shows only briefly and the test raced the redirect. Product behaviour is as intended. | The test waits for where each person really lands: the wizard URL for the owner, the Dashboard for the other administrator. | Firefox 4/4 green after the fix, Chromium 8/8. |

`dashboard-loading.spec.ts` back-forward-cache annotation (U-115 obligation): **Edge: restored (same page; widget reloaded on pageshow)**; Firefox: not restored (fresh load); Chromium: not restored (fresh load), the same as recorded for U-115.

## Results

| Run | Chromium | Firefox | Edge |
|---|---|---|---|
| Mocked suite (`npx playwright test`, after the fixes) | 209 passed, 43 skipped, 2 failed (U-120 desktop+tablet) | 101 passed, 25 skipped, 1 failed (U-120) | 124 passed, 2 skipped, 1 failed (U-120) |
| practice-time (F-068 time and date fields) | - | 2/2 | 2/2 |
| calendar (booking) | - | 13/13 | 13/13 |
| schedule | - | 10/10 | 10/10 |
| auth (sign-in) | - | 16/16 | 16/16 |
| mfa-qr | - | 1/1 | 1/1 |
| mfa-admin-reset | 8/8 | 8/8 (4 runs) | 8/8 |
| forms (forms in surfaces) | - | 12/12 | 12/12 |
| billing (billing and payments) | - | 12/12 | 12/12 |
| documents (upload, open) | - | 14/14 | 14/14 |
| notifications (notification centre) | - | 13/13 | 13/13 |

Each walkthrough log was checked to confirm the tests really ran under `[firefox]` or `[msedge]`. Each run took under 10 minutes (walkthroughs 36 to 89 s each).

- **Skipped in Firefox only (by design, unchanged):** login-layout-polish, login-presentation-access (forced-colours emulation), mfa-page-spacing and mfa-recovery are marked Chromium-only (`browserName !== "chromium"`). They run in Chromium and Edge. Whether to extend them to Firefox is a later choice.
- **U-120 (pre-existing, every browser, not a browser issue):** `architecture-map.spec.ts` "describes every ledger story exactly once" fails because `.alveara/story_catalog.json` has no entries for ALV-N031 to ALV-N050. Logged for an owner decision on titles and subsystems.
- Regression obligations (final manifest; Stage 2 component S2-F): the mocked suite with `ALV_E2E_BROWSER=firefox` and `=msedge`; the ten walkthrough configs above in both browsers; vitest `useWidgetLoad`; `dashboard-loading.spec.ts` in all three browsers with its annotation.

## Remaining G10 checks (owner order 2026-12-12)

### Branded Google Chrome
`ALV_E2E_BROWSER=chrome` added (Playwright `channel: "chrome"`, the installed Google Chrome **158.0.8127.108**).
- Mocked suite: 125 passed, 2 skipped (the capture-only test and the architecture-map conditional), with no failures after the fix below.
- Representative real-backend group: auth 16/16, calendar 13/13, forms 12/12, notifications 13/13. The logs show `[chrome]`.

### Firefox skips reviewed (25 -> 5)
| Spec | Before | Now |
|---|---|---|
| login-layout-polish, login-presentation-access, mfa-page-spacing, mfa-recovery | whole files Chromium-only | run in Firefox: layout, 200 % zoom, keyboard order, axe, MFA spacing and MFA recovery dialogs (20 passed) |
| the three forced-colours tests (login-layout-polish 1, login-presentation-access 2) | skipped | **kept Chromium-only per test**: `emulateMedia({ forcedColors })` is Chromium-only in Playwright |
| login-layout-polish "capture" | skipped | kept: runs only when `POLISH_SHOTS_OUT` is set (any browser) |
| architecture-map "a portal story ... shows as in progress" | skipped | kept: skips when no planned portal story is left to start (data, not browser) |

- **G10-4 (Firefox, test):** the narrow sign-in layout measured the logo-to-heading gap as 23.99998 px against a 24 px minimum. Firefox lays out in 1/60 px units. The two gap checks now allow exactly one layout unit (`LAYOUT_UNIT = 1/60`); a real shortfall still fails.
- Firefox mocked suite: 122 passed, 5 skipped (the ones above), 0 failed.

### G10-5: dashboard dark-mode axe check, intermittent in branded Chrome and Edge (test)
`accessibility.spec.ts` "Dashboard ... dark mode" failed in branded Chrome in 3 of 8 runs and in Edge in 1 of 8. axe read a Retry button's background as `#7c838a`, part way through the 0.12 s colour transition in `Button.css`. Playwright Chromium and Firefox passed 8/8. The finished theme passes, so this is a measurement race, not a contrast defect. `setTheme` now waits until no animation is running before axe measures. The dark-mode tests then passed 8/8 repeats in Chrome, Edge, Chromium and Firefox (24/24 each).

### OD-10 refusal messages in the browser
- **Found:** the server's OD-10 refusal (`complete_record_access_required`) was not mapped on the Export screen, so a refused package showed the generic "You do not have permission to do that." The clinical-record copy button already showed the server's message.
- **Fix:** `exportErrorMessage` maps the code to the server's wording, word for word. Unit test in `patientExportsApi.test.ts`; vitest exports 55/55.
- **Browser proof (real backend, new step "OD-10 REFUSALS" in `patient-export-package-real-backend.spec.ts`):**
  - The Dentist role is granted only `ExportPatientData`. A one-patient package from the Export screen shows the OD-10 text, and the generic sentence is absent.
  - `ViewExternalCases` is revoked from the Dentist role, which otherwise holds every permission a copy needs, so OD-10 correctly allowed the copy, as a probe showed. "Clinical record copy (PDF)" on the Clinical tab then shows "Nothing was printed. " followed by the OD-10 text.
  - No download happened and the export history is unchanged.
  - Walkthrough 11/11. NC (client mapping removed): red at the package message, restored.

Further regression obligations: mocked suite with `ALV_E2E_BROWSER=chrome`; the four Chrome walkthroughs; the walkthrough patient-export-package (OD-10 REFUSALS); vitest `patientExportsApi`.
