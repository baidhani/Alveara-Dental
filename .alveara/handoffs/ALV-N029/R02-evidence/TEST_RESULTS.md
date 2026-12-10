# ALV-N029 R02: test results

Every run's full output is kept unchanged in the repository; evidence folders carry a `.gitattributes` `-text` rule so the bytes (and hashes) survive checkout.

## Server (`docs/design/evidence/ALV-N029_SERVER/`, commit `d1cb0a7`)
| Run | Command scope | Result | SHA-256 |
|---|---|---|---|
| G1 | `LoginThemeScheduleTests` | 28/28, exit 0, 5.7 s. Run before the concurrency changes (shared catalog lock on runtime reads, `LoginThemeRotationRaceTests`) | `2f9921eb2b387e3963a46d4518067f21252438279cc40ffd990748f17be84239` |
| G2 (first) | rotation API, grace, migration, restore drill, race | 19/26, exit 1. 6 failures: 64 x 48 test images refused (`background_dimensions`); 1: rollback assertion expected `True`, SQL `CONCAT` gives `1`. Test-only fixes | `6d3fc50c65a7f4681238e5bae21c8a974d2574768732e8ac1631dd015b52b0eb` |
| G2 run 2 | same | **26/26, exit 0**, 2 min 50 s | `5419f3e14bdc39e4d8048d855f2ebc792108c1a491530e5a1000ac14c07477fa` |
| G3 | kept-green group (login presentation, catalog, concurrency, schema, export catalog and filters, migration inventory) | **33/35, exit 1**, 1 min 36 s. Failures: `LoginBackgroundCatalogTests.The_bundled_logo_carries_no_metadata_chunks` (U-106) and `ExportDomainCatalogTests.Every_table_of_the_model_is_named_in_the_catalog_exactly_once` (U-107: `MfaRecoveryHandoffs`, `UserPreferences`) | `885f69d522d105b612d88860fe6de171054f3e948f770caa51911fa571696136` |
| BASELINE-G3 | the two failing tests on unchanged `9c552b6`, clean detached worktree | 0/2, exit 1, same assertions: both pre-existing | `32ef69571bca5fe0384c1fb1ccfedbf5ce144ef79343f7b5c4204f6b148e2d50` |

## Client (`docs/design/evidence/ALV-N029_CLIENT/`, commit `2a2da5b`)
| Run | Scope | Result | SHA-256 |
|---|---|---|---|
| V1 | vitest `SignInScreenTab.test.tsx`, `SignInScreenTab.schedule.test.tsx`, `themeScheduleDraft.test.ts` | 18/18, exit 0, 9 s | `549cd9e8f831bac26085e4c2d2640ced9fe4e3faf84dd56bb5856fef40fa1de3` |
| V2 | same, final client tree | **18/18, exit 0**, 13 s | `a476c422a829636c571b33ce8014e5ee66aa26145463a5b3c143ab194b9a542b` |
| B1 | `npm run build` | exit 0, 14 s | `154131a023cb763825b1dab1471ac42e8744149ead6db19cfe3d93074eece67a` |
| P1 | Playwright desktop `login-theme-schedule.spec.ts` + `login-presentation.spec.ts` | 12/16, exit 1: stale pre-slice `dist` | `115ea4689fe9db2c4f743677bafdd831b348e0013375ca18dc387696b79a1548` |
| P2 | same, B1 build | 15/16, exit 1: `getByLabel("Start date")` also matched the Scheduled radio (test-only fix: `exact: true`) | `3e2080fdd9b050be030c9c067196014245d12d0c9cef7c1e23ff40bc5e0ac634` |
| P3 | same | 15/16, exit 1: `getByRole("status")` matched two regions (test-only fix: `getByText`) | `bd5154b5125a35e0bbfc7eb8c66ad29038b2374cc828e82e76fffacfd681d431` |
| P4 | same | **16/16, exit 0**, 7 s, incl. the keyboard test's request-body assertion | `cfe1e4339224eb56526e96034dbc7ac23dce3d5c0652fabb30498b2c521ec4f4` |

Also: `npx tsc -p tsconfig.app.json --noEmit` exit 0 (not logged to a file).

## Real-backend walkthrough (`docs/design/evidence/ALV-N029_WALKTHROUGH/`, commit `44cac03`)
| Run | Command | Result | SHA-256 |
|---|---|---|---|
| W1 | `scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.login-theme.config.ts -OutputVariable LOGIN_THEME_E2E_OUT -InjectedClockUtc 2030-01-15T18:00:00Z` | **11/11, exit 0, 62 s** (Playwright 17.5 s); database `AlveraWalk_playwright_login_theme_config_3e46aa91` created and dropped | `W1_output.txt` `66ca1d7655d399d817f5961c04c84fa413fa57cd94796a5db1211d30fdc86c38` |
| W1 pre-run | ports 5072, 5073, 5173 free; 0 ChainHost processes; no AlveraWalk database; output folder absent | — | `W1_prerun.txt` `58fd3621cbe10456c9719c30b91e986af9ff339c31ecba13600ef8f67a076a76` |
| W1 post-run | same checks clean; 11 screenshots in the output folder | — | `W1_postrun.txt` `62aa04057ee6534dfc5763d0d7f2a252e5c861073978efb95a2329b51a70f2a3` |

## Focused follow-up (`docs/design/evidence/ALV-N029_FOLLOWUP/`, working tree `44cac03` plus the five follow-up files = commit `c3135e7`)
| Run | Scope | Result | SHA-256 (working file) |
|---|---|---|---|
| G4 | `LoginThemeRotationApiTests`, `LoginThemeRotationGraceApiTests`, `ExportDomainCatalogTests`, `LoginPresentationApiTests`, `LoginThemeHostZoneTests`; exactly one exclusion by name: `ExportDomainCatalogTests.Every_table_of_the_model_is_named_in_the_catalog_exactly_once` (U-107, baseline-confirmed). Exact command in `G4_command.txt` | **32/32, exit 0, 127 s**; host zone recorded `Central Standard Time`; practice zones Europe/London, Asia/Tokyo | `G4_output.txt` `dda159a31caea12e65a0e54ca5999d0c28f8e66fe1138fc8ca6a8a6e79dc276f`; `G4_command.txt` `4abd9baebb458d302aa50db3ac530054257b5e7b0ecebb7df460b8710f08638d` |
| V3 | vitest sign-in coverage: `src/pages/LoginPage.test.tsx`, `src/pages/login/LoginLayout.test.tsx`, `src/pages/login/loginLogo.test.ts`, `src/styles/loginContrast.test.ts` | **34/34, exit 0, 5 s** | `V3_output.txt` `f81c48870b2c1dd001191498eddb2979485d5b72e6af6a0345cd5afc653ddb2f` |

G3 is not rerun and stays 33/35, exit 1. W1 ran on `44cac03`, before the image route's cache-header change, and is not rerun.

## R02 fix (`docs/design/evidence/ALV-N029_R02/`, commit `fdef31f`)
| Run | Scope | Result | SHA-256 (committed) |
|---|---|---|---|
| G5 | `LoginThemeRotationFixedSwitchTests` (new: Daily, Weekly, unavailable entry), `LoginThemeRotationApiTests`, `LoginThemeRotationGraceApiTests`, `LoginThemeRotationRaceTests`, `LoginThemeScheduleTests`; no exclusion. Exact command in `G5_command.txt` | **53/53, exit 0, wall 162 s** (test run 2.12 min, incl. build); the three new cases passed (Daily 186 ms, Weekly 222 ms, unavailable entry 267 ms) | `G5_output.txt` `2728f04845eaf683d0c02cc8fe4b56924aa8f7cc9910cf40ae31944e73592a0c`; `G5_command.txt` `36a5876e04fc698e8d1f29081b64250cca3049ab5b9e903642f8b06d4a419316` |

All R01 runs above are kept unchanged as history; none was rerun for R02. G4 and V3 ran on `c3135e7`, before the R02 server change (which touches only the save path, not the public routes or the client).

## Not run
Full backend suite, full client suite, other walkthroughs and chain stages (owed to ALV-N028).
