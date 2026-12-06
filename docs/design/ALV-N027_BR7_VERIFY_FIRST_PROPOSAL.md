# ALV-N027 BR-7 (frontend breadth): verify-first proposal and estimate (DRAFT for review)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-05
- **Status:** **DRAFT revision 3, for review.** Revision 3 corrects R04's points:
  - the tree line now records the approved test edit;
  - the spec's history separates `ca1f459` from the BR-7 repair;
  - the load-order claim is replaced by what is actually known;
  - the completed audit is no longer listed as a future step.

  Revision 2 added the real-backend inventory correction (R01), the matrix audit, and the test 5 optional-branch weakness with its approved test-only repair (§3.1; R02, R03). It authorises nothing: no run, and no frozen manifest. After review, a frozen BR-7 manifest is drafted separately, and the run needs its own Go.
- **Tree:** base HEAD `4c971ad` (slice 8 closed and pushed; `origin/main` = `4c971ad`).
  - **No product code changes.**
  - **One test change:** the approved test-only edit to test 5 of `e2e/slice2-matrix-real-backend.spec.ts` (§3.1; R02, R03), to be committed before BR-7.
- **Out of scope here (deferred by the owner):** the OneDrive sync check of checkpoint `20261205-4c971ad`, and the 72 `Test-Data/` artifacts. Their files, `MANIFEST.md` and `checkpoint.sha256` stay unchanged.

## 1. The exact BR-7 scope and gates (sources)

BR-7 is defined in the ALV-N027 pre-implementation brief. The committed execution plan v4 does **not** name BR-7: its item 64 (ALV-N027) carries the acceptance for the whole package, and item 65 (ALV-N028) the program-level regression.

| Source | Text |
|---|---|
| Brief, rulings table (line 33) | "BR-7 \| Accepted: the full mocked Playwright UI suite runs once on the final tree (frontend regression), with the owner's approval if it is over 5 minutes, together with the real-browser visual matrix \| Section 10" |
| Brief §10, slice 2 proof (line 475) | "**BR-7:** the full mocked Playwright UI suite **once on the final tree** (section 12)." |
| Brief §12 (line 609) | "**Frontend breadth (BR-7):** after slice 8, on the final tree, one run of the **complete mocked Playwright UI suite**, plus the real-browser visual matrix. This is frontend regression only. If it is estimated over 5 minutes, the owner approves it first. It runs **once**, never per slice." |
| Brief §12 (around it) | backend breadth stays deferred to **ALV-N028** (not release-certified); an **owner walkthrough** at the end, on a throwaway database (never AlveraDev), with a step-by-step guide; **a single review after slice 8** |
| Engineering and product reference v2, §v3.6 (committed) | the post-Gate-E exception: every package needs focused review and all required browser and chain evidence; the package closes only with `fullRegression: "DEFERRED_TO_ALV-N028"`; the program-level regression runs at ALV-N028 |

**Gates, as read:**
1. **When:** after slice 8, on the final tree. Slice 8 is closed at `4c971ad`.
2. **How often:** once, never per slice.
3. **Owner approval first** if the estimate is over 5 minutes (§4).
4. **What it is:** frontend regression only. It is not the ALV-N028 program regression, and it is not a backend breadth run.
5. **Afterwards:** BR-7, the owner walkthrough and the single final ALV-N027 review are separate steps.

## 2. What the two parts are, concretely

### 2.1 The complete mocked Playwright UI suite

- **Config:** `src/alveara-client/playwright.config.ts`. **Command:** `npx playwright test`, run from `src/alveara-client` (upper-case `C:` path).
- **Projects** (all four run under the default command):
  - `desktop` (1280×800) and `tablet` (768×1024), against the production build served by `npm run preview` on port 4173;
  - `desktop-dev` and `tablet-dev`, which run only the two dev-only specs (`shell.spec.ts`, `notification-contrast.spec.ts`) against the dev server on port 4174.
- **Real-backend specs (corrected under review R01, SHA-256 `0175e489a34db1bc9da7ee0519efc3694359b388f65520968635d4c5ee378ead`):**
  - There are **53** tracked `e2e/*real-backend*.spec.ts` files.
  - The mocked config excludes **52** of them through `REAL_BACKEND_SPECS` and `testIgnore`.
  - The 53rd, `server-states-real-backend.spec.ts`, is **not** excluded. It is collected by the `desktop` and `tablet` projects and skips itself, contributing **4 of the 33 expected skips** (two tests × two projects; all four appear in `K4_EXPECTED_SKIPS.txt`).
  - The config and that spec stay unchanged. The frozen manifest accounts for those 4 skips by identity.
- **Prerequisite:** `npm run preview` serves the existing `dist/`. The suite must run **after a fresh `npm run build`** of the same tree, or it tests a stale build.
- **This is exactly K4** of the slice 8 campaign manifests. Latest result, the supplemental K3/K4 run on source equivalent to `239a417`, which equals `4c971ad`: K3 exit 0 (14 s); K4 **191 passed, 33 skipped** (26 s). The 33 skips match the frozen list `K4_EXPECTED_SKIPS.txt` line for line.

### 2.2 The real-browser visual matrix

- **Definition:** `docs/design/ALV-N027_SLICE2_VISUAL_MATRIX.md`, fixed in slice 2. **10 named pages**, each in both themes, at 1280 px, 390 px and 200 % zoom, with axe and measured contrast for named elements. F-162 and F-163 are re-checked on pages 1, 3 and 7.
- **Spec and config:** `e2e/slice2-matrix-real-backend.spec.ts`: 10 tests, no soft checks, and one variable, `SLICE2_MATRIX_E2E_OUT`. It runs with `playwright.slice2-matrix.config.ts`: dev server on 5173, one worker, 180 s per test.
- **Runner:** `scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.slice2-matrix.config.ts -OutputVariable SLICE2_MATRIX_E2E_OUT -OutputDir <fresh>`. This is the chain host on a throwaway database; never AlveraDev.
- **Measured:** 10/10 in 104 s and 118 s (2026-11-29 and 2026-12-01), on the spec as of `ca1f459`.
- **History:** the spec was last committed in `ca1f459` (2026-12-01). Since then, its only change is the **BR-7 repair of test 5** (§3.1), uncommitted until the commit proposed with this revision. The repaired spec has **not** been run yet.
- **No recorded run after 2026-12-01 (slice 4):** the last run found in PROGRESS.md is 2026-12-01. Slices 5 to 8 changed UI that the matrix touches (dashboard, notifications, configuration, workspace, billing, security administration; slice 8 dates). Its first BR-7 run could expose a change **in the spec** (as the step 5 and chain gaps did), not necessarily in the product. That is the main risk (§5).

## 3. Verify-first checks (read-only, before any manifest)

1. **Source pin:** at freeze time, `git diff --name-only 4c971ad HEAD -- src scripts` lists exactly `src/alveara-client/e2e/slice2-matrix-real-backend.spec.ts` (the test-only change of §3.1). Product source equals the slice 8 closure tree.
2. **The matrix spec against today's UI:**
   - a read-only review of the spec's 10 tests for text, roles and headings that slices 5 to 8 changed (for example dates, labels, panel and drawer patterns, Specialty);
   - any assertion needing an update is listed for owner review **before** the run, as in step 5;
   - **Done** (§3.1). No drift was found. The one weakness found was repaired test-only under R02 and R03; no other spec edit is made.
3. **The mocked suite:** no spec change since the K4 run. Its expected counts are reused (191 passed; 33 skips by identity).
4. **The dev-only projects:** already confirmed from the saved K4 log. All four projects ran: `desktop` 100, `tablet` 100, `desktop-dev` 12, `tablet-dev` 12. That is 224 tests = 191 passed + 33 skipped. So `npx playwright test` is the complete mocked suite.

### 3.1 Result of verify-first check 2: the matrix audit (reviews R02, R03)

- **The audit:** all 10 tests and the setup of `slice2-matrix-real-backend.spec.ts` were read, as committed in `ca1f459`, before the repair below. Every selector, label, route and CSS hook they use was found in today's source, including the labels built at run time: `Bill {code}`, `` `Issue this ${type}` ``, and `Add {noun}` with `noun="location"`. **No drift** in the spec's dependencies was found.
- **What only a run can show:** layout and accessibility. The pages it visits that slices 5 to 8 changed are configuration (the slice 8 `DateFormatPanel` on the Practice tab), billing, notifications and the dashboard. Overflow at 390 px and 200 %, and axe results, can only be measured by the run.
- **One coverage weakness found (the optional branch in test 5):**
  - **The check:** the fixed matrix requires page 5 to check that "Add location" opens its form in view with focus (F-020).
  - **The weakness:** the spec ran those checks only `if (await add.count())`, and otherwise recorded "not offered on this tab". `add.count()` does not wait. The Location section (`LocationPanel` in `PracticeTab.tsx:136`, on the Practice tab itself; there is no Locations tab) shows its button only after its own list has loaded (`ConfigEntityPanel`: the toolbar renders when the state is `loaded`). Nothing guarantees that has happened when the test reaches `add.count()`. The test waits only for the Time zone field, a separate element, so the count **could** read 0. Whether it did in earlier runs is **not known**: no matrix evidence JSON was saved in the repository. The F-020 focus and position checks, and the axe and overflow check on the open form, could then be **skipped silently**, in any viewport or theme, without the test failing.
  - **The repair (test-only, owner ruling R02, approved R03):**
    - the test now waits for **Add location** to be visible (`await expect(add).toBeVisible()`);
    - it then **requires** the existing F-020 checks in every viewport and theme;
    - the "not offered on this tab" branch is removed;
    - the checks themselves are unchanged.

    The button is always enabled once loaded (the Location panel passes no `createDisabledReason`).
  - **Spec working-copy SHA-256 after the change:** `174bf3dc4e8e4267169c1a9f5fcf950af0a3941bc01d4336f479014883c3465b`.
- **Effect on the source pin:** the BR-7 tree becomes the test-only commit carrying this change. `src/` then differs from `4c971ad` only in this spec.

## 4. Estimate (measured; one attempt each)

| Run | Measured | Proposed cap |
|---|---|---|
| Client build `npm run build` (prerequisite) | 12–14 s | 2 min |
| Mocked suite `npx playwright test` | 24–26 s | 2 min |
| Visual matrix (runner builds the chain host, then 10 tests) | 104–118 s (plus build, about 10 s) | 5 min |
| Checks before, between and after: tree, `Test-Data/` (72 files), residue `1 0 0` | about 10 s each | — |

- **Total:** about **3 to 4 minutes**. Each run is under 5 minutes, and so is the whole set.
- The brief requires owner approval only above 5 minutes. **I propose a separate Go anyway** (the standing rule that every run needs a Go), with a **10-minute total cap**.

## 5. Risks and proposed handling

- **Matrix drift:** the spec was last committed (`ca1f459`) before slices 5 to 8. Verify-first check 2, done (§3.1), found no drift in its dependencies.
  - **The remaining risk is runtime layout and axe** on the changed pages, which only the run measures.
  - Any failure stops the run and comes to the owner unedited.
- **Known client flakes (U-054, U-072):** they are in the unit suite (K2), which is **not** part of BR-7. BR-7 is Playwright only. No known flake exists in the mocked suite or the matrix.
- **U-096** (W1 calendar load error): it is in a real-backend walkthrough, not in BR-7's scope. Not expected here, but any unexplained failure stops the run.
- **One attempt:** any failure, count drift or cap breach stops the run, and is reported with saved output. No rerun without a new decision.

## 6. What BR-7 does not cover (stays outstanding)

- the ALV-N028 program regression, and backend breadth;
- the owner walkthrough;
- the single final ALV-N027 review;
- the package record `fullRegression: "DEFERRED_TO_ALV-N028"`;
- the handoff, status files and ZIP;
- the open findings U-054, U-072, U-094, U-095 and U-096.

## 7. Next steps (each a separate owner decision)

1. ~~Review this proposal~~: R01 (scope and estimate), R02 (audit ruling), R03 (test diff approved), R04 (these corrections).
2. ~~The verify-first checks~~: **done** (§3, §3.1).
3. Commit the test-only repair, this proposal and the review records (commit review).
4. A frozen BR-7 manifest: exact commands, counts (191 passed; 33 skips by identity, 4 of them from `server-states`; matrix 10/10), checks and stop rules.
5. The BR-7 Go and the run.
6. Its result review, then its evidence commit.
