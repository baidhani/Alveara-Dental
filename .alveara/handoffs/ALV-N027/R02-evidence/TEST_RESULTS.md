# ALV-N027 R02: test results

`fullRegression: "DEFERRED_TO_ALV-N028"`. Not release-certified. **No test was run for this package** (R135); every result below is an earlier committed record. Each record is kept separate; none is merged into another.

## 1. Focused proof per slice
Each slice's focused runs are recorded in its own evidence and closure documents. The brief requires named tests per acceptance id with a failure path where one exists (brief sections 4 and 12).

| Slice | Where the focused results are recorded |
|---|---|
| 1 | commit bodies `d34e394` (server 23/23, client 51/51) and `4c875c8` (real-backend auth and account-bootstrap checks) |
| 2 | `5602357`: real-browser visual matrix 10/10, 84 page states, 0 serious axe violations, minimum contrast 5.54 |
| 3 | slice 3 wip commit bodies (`d119965` onwards) |
| A4 (S3-11) | `docs/design/ALV-N027_FORM_PRESENTATION_EVIDENCE.md`, `docs/design/ALV-N027_A4_F6_EVIDENCE.md`, `07ea81c` (F7: 40/40 walkthrough campaign and final gates); closure review `AMENDMENT-A4-F7-CLOSURE-R01` |
| 4 | `docs/design/ALV-N027_S4_PART1_EVIDENCE.md`, `_PART2_`, `_PART3_` |
| 5 | `docs/design/ALV-N027_S5_PART*_EVIDENCE.md`; `docs/design/ALV-N027_S5_CLOSURE_RECONCILIATION.md` (final verification: backend 474/474, walkthroughs 75/75, client 2690/2692 with U-054 and U-072) |
| 6 | `docs/design/ALV-N027_S6_PART*_EVIDENCE.md`; `docs/design/ALV-N027_S6_CLOSURE_RECONCILIATION.md`; evidence `docs/design/evidence/ALV-N027_S6_FINAL_VERIFICATION/` |
| 7 | `docs/design/ALV-N027_S7_CLOSURE_RECONCILIATION.md`; evidence `docs/design/evidence/ALV-N027_S7_FINAL_VERIFICATION/`, `ALV-N027_S7_F157/` (client 2765/2767 not green, U-054) |
| 8 | `docs/design/ALV-N027_S8_CLOSURE_RECONCILIATION.md`; step evidence `docs/design/evidence/ALV-N027_S8_IMPL/` |

## 2. Slice 8 final verification (separate records, R29)
Source `239a417` (or source-equivalent). Evidence `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/`.

| Record | Result | Status |
|---|---|---|
| Campaign 1 (`campaign-1-stopped/`) | P1-P8; backend 339/339; walkthroughs 100/100; F-157 valid; chain PASS 42, FAIL 1, SKIPPED_BLOCKED 1 | **STOPPED** |
| Campaign 2 (`campaign-2-stopped/`) | P1-P8; backend 339/339; W1 7 passed, 1 failed, 5 did not run (U-096) | **STOPPED** |
| Campaign 3 (`campaign-3-stopped/`) | P1-P8; backend 339/339; walkthroughs 100/100; F-157 valid; chain PASS 44; K1; KG 10/10; **K2 2799/2801, not green** (U-054, U-072) | **STOPPED** |
| Supplemental K3/K4 (`supplemental-k3k4/`), not a campaign | K3 exit 0; K4 191 passed, 33 skipped (identities match) | passed |
| Supplemental K2 (`supplemental-k2/`), not a campaign | **207 files, 2801/2801, exit 0, green** | passed |

**No campaign passed end to end.** Campaign 3's K2 stays 2799/2801. The separate supplemental K2 was 2801/2801.

## 3. BR-7 frontend breadth (three separate records)
BR-7 is frontend regression only (brief section 12): the complete mocked Playwright suite plus the real-browser visual matrix.

| Record | Tree | Result |
|---|---|---|
| BR-7 first run (`ffcbed1`; freeze `eb7439a`, Go R09; evidence `docs/design/evidence/ALV-N027_BR7/`) | before the walkthrough fixes | build exit 0; M 191 passed, 33 skipped (identities match); X 10/10; **passed**. Superseded for the final tree by the records below. |
| Final-tree BR-7 attempt 1 (`4bf710c`; freeze `caf9071`; evidence `docs/design/evidence/ALV-N027_BR7_FINAL/attempt-1-failed/`) | final code `35f475b` | B exit 0; M 191 passed, 33 skipped; **X exit 1**: 6 passed, 1 failed (test 7, 390 px dark, patient load error), 3 did not run; driver exit 9. **FAILED**; finding U-104 (open, cause unknown). U-104 focused diagnostic `88136c3`. |
| Final-tree BR-7 attempt 2 (`52b3daf`; addendum freeze `be92dd6`; evidence `docs/design/evidence/ALV-N027_BR7_FINAL/attempt-2/`) | final code `35f475b` | driver exit 0; P1-P8 ok; B exit 0 (11 s); M 191 passed, 33 skipped (skip identity equal to K4); X 10 passed (153.9 s); EVIDENCE-OK axe 90, overflow 90, screenshots 90, measurements 228; residue 1 0 0; **PASSED** (R129 technical pass). The run Go is operator-reported (RUN-AUTHORIZATION-NOTE.md). |

## 4. Final-tree focused checks for `35f475b`
From the `35f475b` commit body: vitest 10 files 184/184; `tsc` exit 0; oxlint exit 0 (5 warnings); ConfigEntityPanel vitest 27/27; V4 R11 diagnostic (R91) 10/10 matrix tests, 0 px page overflow and 0 px Staff row-cell spread in six cells, 90/90 axe entries clean. V4 is diagnostic, not BR-7 evidence.

## 5. Not run (deferred to ALV-N028)
- Full backend suite on the final tree.
- Full client vitest, lint and build after `35f475b` (the last full client run is the supplemental K2 on `239a417`-equivalent source).
- All real-backend walkthroughs and the accumulated chain on the final tree.
- Populated-database upgrades of the eight migrations.
- Repository checks and leak accounting in a broad run.
See `.alveara/PROGRAM_REGRESSION_LEDGER.md`, section ALV-N027.

## 6. R02 focused proof (new in R02; each tied to the tree it ran on)
No full suite was run for R02. Runs on the working tree that became implementation `57ca6fd` (base `8d0736a`, product code `35f475b` plus the R02 edits):

| Check | Tree | Command | Result | Artifacts |
|---|---|---|---|---|
| P2 U-091 negative | `8d0736a` + new test only (mark still `AD`) | `npx vitest run src/app/AppShell.menuGroups.test.tsx` | 1 failed (Expected "DK", Received "AD"), 9 passed | output in the session transcript only (not saved to a log) |
| P2 U-091 | `8d0736a` + test + `AD`->`DK` (= `57ca6fd` for these files) | same | 10/10, 4 s | `artifacts/p2-u091/vitest-after.log` |
| P2 tsc | same | `npx tsc -p tsconfig.app.json --noEmit` | exit 0, 10 s | `artifacts/p2-u091/tsc.log` |
| P3 12.03 | `8d0736a` + the P2 edits (no server change since `35f475b`) | `dotnet test src/Alveara.Api.Tests --filter FullyQualifiedName~Alveara.Api.Tests.OperationalReportsApiTests` | 4/4 (39 s test time, 76 s wall), including `A_bad_request_gets_a_stable_code_and_a_malformed_id_is_a_plain_400` (400 `invalid_range` for a reversed range) | `artifacts/p3-reports/` (log, trx, residue.txt) |
| P3 residue | - | residue query | **1 0 0, post-run only**; the before-count failed (helper not loaded) and is unavailable | `artifacts/p3-reports/residue.txt` |
| P1 U-052 component | `57ca6fd` content | `npx vitest run src/pages/MfaSettingsPage.test.tsx` | 12/12, 5 s | `artifacts/p1-u052/vitest.log` |
| P1 U-052 browser | `57ca6fd` content, fresh `npm run build` | `npx playwright test e2e/mfa-page-spacing.spec.ts --project=desktop` | 4/4; 16/12/16 px in every cell (below notice / between buttons / below success; tokens 16 and 12 px) | `artifacts/p1-u052/current/*.json`, `playwright-current2.log`, `run_p1.log` |
| P1 negative control | the two U-052 CSS rules removed (isolated), rebuilt | same | failed 4/4; 0/8/0 px in every cell; CSS restored byte for byte (SHA-256 4135A6E2...784D) and rebuilt | `artifacts/p1-u052/negative/*.json`, `playwright-negative.log`, `run_p1.log` |

**Disclosure (P1):** the first browser run (`playwright-current.log`, `measurements-current.json`) passed 4/4 but saved one cell's measurements only, because parallel workers overwrote one file. The spec was changed to write one file per cell and to mock `/api/setup/status`; the rerun (`playwright-current2.log`) produced all four.

**Baseline note:** the new spec adds four desktop tests and four tablet skips to the next full mocked-suite baseline. The historical BR-7 attempt 2 result stays **191 passed, 33 skipped** (it ran before this spec existed).

**Branding evidence is two separate things:** the BR-7 attempt 2 screenshots (on `35f475b`) show the **old** mark `AD`; they are historical. The `DK` mark is proven only by the P2 component test on `57ca6fd`. No browser screenshot of `DK` exists.
