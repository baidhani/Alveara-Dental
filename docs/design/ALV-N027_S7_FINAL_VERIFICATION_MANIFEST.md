# ALV-N027 slice 7 wrap-up: final verification manifest (DRAFT for independent review)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-04
- **Status:** DRAFT revision 2 (after manifest review R01), not frozen. Once reviewed, the owner confirms its SHA-256, and it is committed unchanged in a documents-only freeze commit before the first run. After that, nothing below may change: the class list, the order, the walkthroughs, the clock, the commands or the rules. Results are recorded in the slice 7 closure reconciliation, never in this file.
- **Product tree under test:** `dc241e9` (step 8), with no product or test change after it.
  - `origin/main` is `0c849dc`, and `dc241e9` is 34 commits ahead of it. Both values are checked again just before the freeze commit.
  - Nothing is pushed.
- **Contract:** brief §7 as amended by `ALV-N027_S7_BRIEF_AMENDMENT_01.md` revision 2 (review R02).

## 1. Commands

All paths are relative to the repository root. `<OUT>` is a fresh folder per run under the session scratchpad.

- **Backend:**
  - build once: `dotnet build src/Alveara.Api.Tests`;
  - then each class alone: `dotnet test src/Alveara.Api.Tests --no-build --filter "FullyQualifiedName~Alveara.Api.Tests.<Class>."`;
  - record N/M from the summary line and the wall-clock time.
- **Walkthrough:** run through a child PowerShell with `Set-Location -LiteralPath` (the path contains brackets). No `-InjectedClockUtc`, no trace and no API log.
  - `.\scripts\Invoke-RealBackendWalkthrough.ps1 -Config playwright.reports.config.ts -OutputVariable REPORTS_E2E_OUT -OutputDir '<OUT>'`
- **Chain:** `.\scripts\Invoke-AccumulatedChain.ps1`, with **no `-SkipBuild`**, the default injected clock and no `-OnlyStage`. Without `-SkipBuild`, the runner first builds `src\Alveara.Api.ChainHost\Alveara.Api.ChainHost.csproj` (script line 120), so the chain runs a ChainHost built from the tree under test. The backend build above does not build the ChainHost (manifest review R01).
- **Client** (in `src/alveara-client`):
  - K1: `npx tsc --noEmit -p tsconfig.app.json`;
  - K2: `npx vitest run`, started from the upper-case `C:` path;
  - K3: `npm run build`;
  - K4: `npx playwright test`, recording both passed and skipped.
- **Model check:** `dotnet ef migrations has-pending-model-changes`, run in `src/Alveara.Api`.
- **Residue:** `sqlcmd -S .\SQLEXPRESS -E -Q "SELECT name FROM sys.databases WHERE name LIKE 'AlveraTest[_]%' OR name LIKE 'AlveraWalk[_]%' OR name LIKE 'AlveraChain%'"`. Expected 1 0 0: only the 2026-11-16 `AlveraTest_` leftover.

## 2. Pre-run checks (read-only, before the first run)

| # | Check | Required |
|---|---|---|
| P1 | `git rev-parse --short HEAD` | the freeze commit |
| P2 | `git diff --name-only dc241e9 HEAD` | exactly this manifest and PROGRESS.md |
| P3 | `git status --porcelain` | only the two never-committed files (`GPT Docs/Alveara_Dental_Execution_Plan_v4.md`, `docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md`) |
| P4 | Model check (§1) | "No changes have been made to the model since the last migration." |
| P5 | Guard number: `THROW 51315` in `src/Alveara.Api/Migrations` | exactly one occurrence, in `BaselineNameKeyUnique`; no other migration uses 51315 |
| P6 | Residue | 1 0 0 |
| P7 | `PROVIDER_SPECIALTY_BASELINE` and `PROVIDER_SPECIALTY_PRESENTATION_SOFT` | unset (no walkthrough here reads them; checked for consistency with slice 6) |

## 3. Backend classes (in this order)

| # | Class | What it proves | Estimate (source) | Cap |
|---|---|---|---|---|
| B1 | `BaselineNameKeyMigrationTests` | Owner tests 1–4 and the cleanup checks, on each test's own new `AlveraTest_<32 hex>` clone: clean upgrade with both guards untouched and Up → Down → Up; 51315 with the frozen text and no change; the diagnostic's 20-of-21 groups and exact total, with code and count only in the log; the script/C# query parity; the 150-id group; report-only first, name refusals before any delete statement, the injected failure rolling back with both triggers enabled, the success path keeping the first row per key (including a `SetAtUtc` tie) with its metrics, then the upgrade | 62 s (step 1–4 final run) | 5 min |
| B2 | `RealMigrationInventoryTests` | inventory pin 44 | 4 s | 1 min |
| B3 | `MeasurementBaselineTests` | owner test 5 (409 `baseline_exists` sequentially and under four simultaneous keys; direct-SQL 2601 on the named index only; same-key replay); F-217 sentence; existing behaviour | 82 s (step 6) | 5 min |
| B4 | `MeasurementApiTests` | the measurement endpoints over HTTP (**not measured before**: 7 tests) | ~60 s | 5 min |
| B5 | `MetricsTests` | the Q-5ce label pin (key and version unchanged) | 62 s (step 6) | 5 min |
| B6 | `FinancialReportsTests` | financial reports on the new schema | 89 s (baseline) | 5 min |
| B7 | `ClinicalReportsTests` | clinical reports on the new schema | 74 s (baseline) | 5 min |
| B8 | `BillingReconciliationTests` | the ALV-N024 reconciliation | 34 s (baseline) | 2 min |
| B9 | `ReportReconciliationTests` | case 12.02: each component against its own period ledger entries | 33 s (step 8) | 2 min |

**Subtotal:** about 500 s (8.5 minutes), plus the build (about 30 s).

## 4. Walkthrough and chain (after the backend, in this order)

| # | Run | Estimate | Cap |
|---|---|---|---|
| W1 | Reports walkthrough, 8 tests, including "F-157 TIMING" (builds) | 45 s (step 0 run) | 5 min |
| CH | Chain, unfiltered, with its ChainHost build | ~470 s: the ChainHost build (~60 s, not measured separately) + the chain (~410 s; slice 6 segment 2 took 406 s with `-SkipBuild`) | 9 min |

**Why the chain is included (kept by manifest review R01):** its last green run (`49e594e1`, on `6eb6d96`) predates slice 7's migration. Every walkthrough and the chain migrate a fresh database, so this run proves the full migration path, including `BaselineNameKeyUnique`, from an empty installation. A ChainHost build failure counts as a failure under stop rule 1.

**F-157 timing evidence (Amendment 01 A5, applied to W1's `reports-evidence.json`):**
1. **Validity first:** `permissionsCalls` is in sequence 1..N with no gaps. Every `ms` is a non-negative integer and every `status` is 200 or 401 (401 = a signed-out page before sign-in). Call #1 is `startup`, and at least one call is `post-startup`. An invalid or missing record is a failure (stop rule 1).
2. **Then the rule:**
   - a call over 1,000 ms triggers one unchanged rerun of W1;
   - F-157 counts as reproduced only if a post-startup call is over 1,000 ms on that rerun. Then the campaign stops and a budget test is proposed;
   - slow startup calls alone are logged as the next free unassigned finding, and the campaign continues.
3. **Recording:** every call's phase and duration go into the closure record.
4. **Earlier result (step 0, unchanged product):** 39 valid calls; startup 13 ms; slowest post-startup 67 ms; none over 1,000 ms (`docs/design/evidence/ALV-N027_S7_F157/`).

## 5. Client (after the chain, in this order)

| # | Check | Estimate | Cap |
|---|---|---|---|
| K1 | Type check | ~11 s | 2 min |
| K2 | Full client unit suite, reported as N/M | ~226 s (slice 6 K2) | 5 min |
| K3 | Build | ~12 s | 2 min |
| K4 | Mocked Playwright. Expected: 191 passed and 33 skipped (the reports spec is a real-backend spec, unchanged in that list) | ~26 s | 2 min |
| R | Residue | — | — |

## 6. Total estimate

- **Total:** 30 s (backend build) + 500 s (backend) + 45 s (walkthrough) + 470 s (ChainHost build and chain) + 275 s (client), about 1,320 s or **22 minutes**.
- **Proposed cap:** 30 minutes (stop rule 5).

## 7. Known-failure signatures (client K2 only)

A failure counts as known only when the exact test **and** signature recur:

- **U-054** (`src/app/MfaEnrollmentRequired.test.tsx`). Two separate signatures, each tied to its own test and line:
  - **test "a gated user lands on the enrolment page with the notice, from the dashboard or a deep link, and sees no app page":** declared at line 63, failing at line 68, with `TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Set up an authenticator app"`;
  - **test "after confirming, the notice is gone and Continue opens the app":** declared at line 84, failing at line 89, with the same error text.
- **U-072** (`src/pages/BackupRecoveryPage.test.tsx`). Test "makes notification delivery testable and shows a broken channel as a failure", with `TestingLibraryElementError: Found multiple elements with the text: /could NOT be delivered/` at line 127.
- **No other failure is known.**
  - No backend, walkthrough or chain failure is known.
  - U-085 (`follow-ups`) is not in this campaign.
  - U-087 to U-090 and U-092 are fixed. A recurrence of any of them counts as an unknown failure.

## 8. Stop rules

1. **Any failure that is not a known signature (§7),** including an invalid F-157 record (§4) or a failed pre-run check (§2): stop at once and report. No fix, rerun or loosening without the owner's decision. The one exception is the A5 unchanged rerun of W1.
2. **A known signature:** match it to §7 before continuing. A suite with any failure is reported as N/M and never called green.
3. **No diagnostic capture:** no diagnostic rerun, trace or API-log capture without the owner's approval (capture only on recurrence; U-085 ruling). The A5 W1 rerun is part of the contract, not a diagnostic.
4. **A run over its cap (§3–§5),** or an unmeasured class (B4) over twice its estimate: let it finish, then stop at that boundary and report before the next run.
5. **Time:** if the campaign passes 30 minutes, stop at the next safe boundary (between runs) and report.
6. **Residue:** any leftover database beyond 1 0 0 is reported. It is not deleted without the owner's decision.
7. **The tree:** between runs, `git status` may show only the two never-committed files. Anything else: stop before the next run.
8. **`AlveraDev`:** no command in this campaign targets it. The cleanup script's `-Delete` runs only inside B1, on that test's own clone.

## 9. Not part of this verification

- the once-only full frontend regression (BR-7, after slice 8);
- the broad backend regression (ALV-N028);
- slice 8 (date format).
