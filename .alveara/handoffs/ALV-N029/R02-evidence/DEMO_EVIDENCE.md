# ALV-N029 R02: demo evidence (walkthrough W1)

**Run:** W1, 11/11, exit 0, 62 s, chain host under Test with the clock injected at 2030-01-15T18:00:00Z (Tuesday noon, America/Chicago), fresh database `AlveraWalk_playwright_login_theme_config_3e46aa91` (dropped afterwards). Spec `src/alveara-client/e2e/login-theme-rotation-real-backend.spec.ts`, config `playwright.login-theme.config.ts`.

## Steps
| Step | What was asserted |
|---|---|
| R0 | Two fixture Admins; one grants `ManageLoginPresentation` to the other; four added images "Walk fixed", "Walk A/B/C"; server today = 2030-01-15 |
| R1 | UI: fixed = Walk fixed; Daily Random over A, B, C from 2030-01-16. Public read and sign-in page show Walk fixed |
| R2 | One day passes: a rotation theme shows; Walk fixed's link 200 (grace) |
| R3 | Next midnight: a different theme; yesterday's link 200; Walk fixed's link 404 |
| R4 | A fresh second backend process on 127.0.0.1:5073 using the same database and storage gives the same theme and a 200 link; it is stopped and awaited before clean-up |
| R5 | UI: Weekly Sequential from Monday 2030-01-21; fixed until then; then A, then B; last week's link 200 |
| R6 | UI: Walk B made unavailable: flagged "(unavailable — skipped)", never shown, link 404 |
| R7 | Three more week starts with the usable set steady: no consecutive repeat, only A and C |
| R8 | B made available again; Random saved; "Shuffle again" saved alone: background unchanged; the next boundary shows the preview's next row, differs from the outgoing one; outgoing link 200 |
| R9 | Walk fixed's "Make unavailable" disabled; server 409 `background_in_use` |
| R10 | UI: Manual; Walk fixed shown, link 200 |

## Method
- **Date fixture:** "N days pass" = the rotation start date and every stored random-order start date move back N days in one transaction (`SET XACT_ABORT ON; BEGIN TRANSACTION ... COMMIT`) in the walkthrough's own database. Seeds and preceding-background records untouched; resolver, image route and preview unchanged.
- **Fresh requests:** every "what is shown" check reads `GET /api/public/login-presentation` and every link check fetches the image URL from a new Playwright request context straight to `http://127.0.0.1:5072` (or 5073), so no browser cache can satisfy it.

## Screenshots (`W1-artifacts/`, reviewed)
All 11 opened. They show the synthetic fixture username (truncated) only; no password, key, token or patient data. Each copy's SHA-256 equals the runner's original.

| File | SHA-256 |
|---|---|
| R1-editor-daily-random.png | `95bf4e2f2dbd40c0558b39359a2357430434c6b890a80d7eb4c9fd1112a247a8` |
| R1-signin-fixed.png | `f9693487cdd04856ed3516a6c078d57d3940e378d91edb5f5a1d9914a8f35a4e` |
| R2-signin-first-day.png | `8b0402021502d1da50d8f90c2280306b9a19ef4190bf69d6a1f288d11d663ce4` |
| R3-signin-second-day.png | `830264604a52d4d4488df30a98ba7e87f27d9fb0da03b0a321fa3592cd2155f5` |
| R5-editor-weekly-sequential.png | `0773827d1a2a35f6b1dec1d7272643b288bb941fbdaf23c1dea14b6789d26e53` |
| R5-signin-week-two.png | `830264604a52d4d4488df30a98ba7e87f27d9fb0da03b0a321fa3592cd2155f5` |
| R6-editor-unavailable.png | `011cbf8abe02bc023d31b4987cba94f1262a3453f8e90931e96cb8d9eab9015f` |
| R8-editor-shuffle-saved.png | `efd37777015112af3310cc03ce39be372a7cd648714e0d1d5a3d7df2c03d6f99` |
| R8-signin-new-order.png | `830264604a52d4d4488df30a98ba7e87f27d9fb0da03b0a321fa3592cd2155f5` |
| R10-editor-manual.png | `d7a4453bcf6521d3dae3ffd60ff142b487827a098d6e9235da3a5e6b5f57c284` |
| R10-signin-manual.png | `f9693487cdd04856ed3516a6c078d57d3940e378d91edb5f5a1d9914a8f35a4e` |

## Limits of the screenshot evidence
- **Byte-identical groups, recorded as observed:** R1-signin-fixed = R10-signin-manual; R3-signin-second-day = R5-signin-week-two = R8-signin-new-order. No inference is made about which random background was chosen at R2, R3 or R8.
- The spec asserted the backdrop URL against the API's answer at each screenshot step, but logged no background names; the screenshots alone do not identify the backgrounds.
- Screenshots are taken after the assertions passed; they illustrate, they do not prove. The proof is the assertions in the passing run.

## R02
W1 is not rerun for R02. The R02 change is server-only and is proven at the API boundary by G5 (the public sign-in read one tick before and at the start boundary).
