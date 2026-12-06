# ALV-N027 slice 8 wrap-up: final verification manifest, revision 6 (DRAFT for independent review)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-05
- **Status:** DRAFT revision 6, not frozen (drafting decision R15, SHA-256 `2b62eafbcb4580519bed93964532edbc3b26a844b480eea0acd56534230f097f`).
  - **Revision 5** (SHA-256 `37918ce9…ab5c`, approved by review R10) was frozen in `f7b5dbb` on tree `36eadde`. Campaign 2 ran under it (Go R11) and **stopped at W1** (§0, campaign 2). It stays committed, unchanged.
  - **What revision 6 changes, and nothing else:**
    - the tree under test (`ad5081b`);
    - a new scratchpad path (`s8-campaign-3`);
    - P1, P2 and P2a;
    - campaign 2 and U-096 as separate history (§0);
    - one stop rule for a W1 recurrence (stop rule 10);
    - the runner-review gate before P1 (§1).

    The scope, order, commands, pinned counts, caps, F-157 rule, chain verdict, `Test-Data/` check, K4 skip identities and known failures are revision 5's, unchanged.

  Revision-5 history (drafting decision R09, SHA-256 `de7e3764a6248c279b266f418bfba69cf67234b6ec9bd6aab5f8f10030a4c3ac`):
  - **Revision 4** (SHA-256 `9948e98b…0f09`, approved by manifest review R04) was frozen in `ab6ae04` on tree `3fd756d`. Campaign 1 ran under it (Go R05) and **stopped at the chain** (§0). It stays committed, unchanged, as the record of that attempt.
  - **What revision 5 changes, and nothing else:**
    - the tree under test (`36eadde`, the R06 chain repair);
    - a new scratchpad path;
    - the freeze-commit check P2;
    - the spec-folder inventory (§0a);
    - the chain's automatic failure trace (§4b);
    - the stop rules that name these.

    The scope, order, commands, counts, caps and known failures are revision 4's, unchanged (R06 option (a): full rerun).

  Revision-4 history: Revision 3 (SHA-256 `5d4a6461…034a`) was reviewed in manifest review R03 (SHA-256 `989a5e99cf6afdade90d528368f96210b072be211df577baa5a3ea88fb745668`), which required the wrapper to keep the exit code through the final `echo`, and P8 to probe a native code 7 that returns control (§4a, P8).

  Earlier: Revision 2 (SHA-256 `cc480a67…62e0`) was reviewed in manifest review R02 (SHA-256 `3d69079e7ce30c38d5e6de585590315a0f5da568dd79ca48f8af247941050008`), which required:
  - a wrapper that preserves the child's exit code (§4a);
  - K2's 2800/2801 outcome (§5);
  - a way to verify K4's skips by identity (§5).

  Earlier: Revision 1 (SHA-256 `ab40884b…6e70`) was reviewed in manifest review R01 (SHA-256 `8b1b669b4e03ce9047a50e3e8d2d90ea3a8b2d6c75ee81d6e780ca3662ea1e18`), which required:
  - exact walkthrough invocations (§4a);
  - a full rehash of `Test-Data/` at every check (§2a);
  - pinned test counts with a zero-test and skip rule (§3, §4a, §5, stop rule 9);
  - the chain's own evidence location and verdict check (§4b).

  R01 kept all nine walkthroughs, accepted the estimate and cap, and accepted the OneDrive folder as a provisional archive destination only.
  - **Freeze:** once reviewed, the owner confirms its SHA-256, and it is committed unchanged in a documents-only freeze commit with PROGRESS.md before the first run.
    - The two frozen lists are **unchanged** and are not re-committed: `TEST_DATA_INVENTORY.txt` (SHA-256 `d951027b…4158`) and `K4_EXPECTED_SKIPS.txt` (`d1a82b4a…67d3`).
    - Their bytes are identical in `ab6ae04`, `36eadde`, `f7b5dbb` and `ad5081b`. A commit cannot contain a file whose bytes did not change, so they are pinned by hash instead (P2a).
    - If either had to change, this manifest would return for review (R09).
  - **After the freeze:** nothing below may change — the class list, the order, the walkthroughs, the clock, the commands or the rules.
  - **Results:** recorded in the slice 8 closure reconciliation, never in this file.
- **Product tree under test:** `ad5081b`, which is the R06 chain repair (`36eadde`) plus documents and evidence only:
  - the revision-5 freeze `f7b5dbb`;
  - the campaign 2 record and U-096 in `ad5081b`.

  No product or test code has changed since `36eadde`.
  - `origin/main` is `798c020`; `ad5081b` is 18 commits ahead of it. Both values are checked again just before the freeze commit.
  - Nothing is pushed.
- **Contract:**
  - `ALV-N027_S8_VERIFY_FIRST_PROPOSAL.md` revision 3;
  - brief amendments 01 (revision 2) and 02 (revision 2);
  - `ALV-N027_S8_IMPLEMENTATION_PLAN.md` revision 4;
  - chain failure review R06, repair reviews R07 and R08, drafting decision R09;
  - revision-5 review R10, campaign 2 Go R11, W1 failure review R12, standalone result review R13, record commit review R14, drafting decision R15.

## 0. Campaign 1 (stopped): a failed first attempt, not part of these results

(Campaign 2 is §0b.)

- **Record:** campaign 1 is committed in `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-1-stopped/` (`36eadde`).
- **What it reached:** pre-run checks passed; backend 339/339; walkthroughs 100/100; F-157 valid.
- **Where it stopped:** the chain gave PASS 42, FAIL 1, SKIPPED_BLOCKED 1. Case 3.13 failed on an ISO calendar heading, and 3.14 was blocked by it. K1, KG, K2, K3 and K4 did not run.
- **Not merged:** none of those numbers is counted in this campaign. This campaign's results stand alone.
- **Its outputs stay untouched:** the old scratchpad folder `C:\Users\firas\AppData\Local\Temp\claude\dfe629a69afb811c\afb95fc1-46b3-41b8-895f-3a50adaec3d9\scratchpad\s8-campaign`, and its chain run folder `C:\.alvera-data\Test-Data\Temp\chain-output\65a5ee6f66ce44aa99ec437b6715403d\`. No command here reads or writes either.
- **Its automatic failure trace:** `…\65a5ee6f66ce44aa99ec437b6715403d\playwright-artifacts\stage-3-3-13-day-and-week--60020-wn-working-hours-are-marked-chromium\trace.zip`, 1,710,752 bytes, SHA-256 `2085f2045930d4e1f0c4a4f9ce7f5ebaac829e794691e6e149be746fad110f24`. It stays in place (§4b).

## 0a. Playwright spec folders (R06–R09)

| Folder | Tracked files | In this campaign | Slice 8 date assertions |
|---|---|---|---|
| `src/alveara-client/e2e/` | 68 `*.spec.ts` | W1–W9 (nine real-backend specs, §4a); K4 runs the mocked ones (`playwright.config.ts`, real-backend specs excluded by `testIgnore`) | step 5's nine specs (`3fd756d`) |
| `src/alveara-client/chain/` | 4 `*.spec.ts` plus `stage3-support.ts` | CH (§4b), through `playwright.chain.config.ts` | three lines in `36eadde`: `stage-3.spec.ts:197` (day heading `01/15/2026`), `:211` (`Week of 01/12/2026 to 01/18/2026`), `stage-1.spec.ts:171` (absence of `03/14/1985` after sign-out) |
| `src/alveara-client/gate-a/` | 5 | no | none (no dates) |
| `src/alveara-client/gate-c/` | 1 | no | none (one ISO date, request input only) |
| `src/alveara-client/gate-b/tablet-generated/` | 0 tracked (7 ignored files) | no | gitignored output of `gate-b/make-tablet-specs.mjs`, copied from the `e2e` originals; not a source in this campaign |

**Intended ISO exception:** `e2e/bulk-import-real-backend.spec.ts:462` checks that two dates of birth are absent from the import audit entries. That is server text read from the API, which keeps ISO.

## 0b. Campaign 2 (stopped): a second failed attempt, separate history

- **Record:** campaign 2 ran under revision 5 (freeze `f7b5dbb`, tree `36eadde`). It is committed in `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign-2-stopped/` (`ad5081b`).
- **What it reached:** P1–P8 passed and the backend passed 339/339.
- **Where it stopped:** W1 calendar gave **7 passed, 1 failed, 5 did not run**. Test 8, "NO-SHOW", hit the page's data-load error state, "Could not load the calendar".
- **What did not run:** W2–W9, F-157, CH, K1, KG, K2, K3 and K4.
- **The automatic failure snapshot:** original SHA-256 `ed69f0a7ae4b4e7618d78f7494236436a09e916efc7306e3bd0cdccd0b558c84` (CRLF), committed blob `133f3823a7ec1b6e077e047c066b3adc1f9e1c05e9fd85d16110dcf62b90ea51` (LF).
- **U-096** (`docs/stabilization/UNASSIGNED_FINDINGS.md`) is **open, cause unknown**.
- **One unchanged standalone W1 run** without capture (R12) passed **13/13**. That neither resolves U-096 nor establishes its cause.
- **Not merged:** none of these results is counted in this campaign.
- **Untouched by this campaign:** campaign 2's scratchpad folders (`C:\Users\firas\AppData\Local\Temp\claude\dfe629a69afb811c\afb95fc1-46b3-41b8-895f-3a50adaec3d9\scratchpad\s8-campaign-2\`, `C:\Users\firas\AppData\Local\Temp\claude\dfe629a69afb811c\afb95fc1-46b3-41b8-895f-3a50adaec3d9\scratchpad\s8-campaign2-W1-failure-snapshot\`, `C:\Users\firas\AppData\Local\Temp\claude\dfe629a69afb811c\afb95fc1-46b3-41b8-895f-3a50adaec3d9\scratchpad\s8-w1-standalone\`) and campaign 1's (§0). No command here reads or writes any of them.

## 1. Commands

**Runner review gate (R15; the R11 timing deviation is not to be repeated):**
- The campaign 3 runner is a copy of campaign 2's runner (`campaign-2-stopped/s8campaign2.sh`).
- Its exact diff is shown to the owner **and reviewed before P1**. The campaign starts only after the owner confirms the diff, in a later step; never in the same step as showing it.
- Allowed differences, and only these:
  - the scratchpad path (`s8-campaign-3`);
  - the expected HEAD (P1);
  - P2's base (`ad5081b`);
  - P2a;
  - harmless header or history comments.
- Any other behaviour change stops for review.

All paths are relative to the repository root.

- **`<S>`** is `C:\Users\firas\AppData\Local\Temp\claude\dfe629a69afb811c\afb95fc1-46b3-41b8-895f-3a50adaec3d9\scratchpad\s8-campaign-3`. It is a **new** path: it must not exist before P1, and is created empty at the start. Campaign 1's `\s8-campaign` and campaign 2's `\s8-campaign-2` are different folders, and nothing here touches them (§0, §0b).
- **Runner logs:** every run's full output (stdout and stderr, with the command, start and end times, exit code and wall-clock seconds) is saved to `<S>\logs\<id>.log`.
- **Walkthrough artifacts:** W1–W8 write to `<S>\<id>-<name>` (§4a).
- **Nothing is written to the repository during the campaign.** The logs are copied into `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/campaign/` only in the closure commit, after the last run.
- **`<S>` does not redirect the chain:** its evidence goes to its own data root (§4b).
- **Nothing is written under the repository's `Test-Data/`** (§2a).

- **Backend:**
  - build once: `dotnet build src/Alveara.Api.Tests`;
  - then each class alone: `dotnet test src/Alveara.Api.Tests --no-build --filter "FullyQualifiedName~Alveara.Api.Tests.<Class>."`;
  - record N/M from the summary line and the wall-clock time.
- **Model check:** `dotnet ef migrations has-pending-model-changes`, run in `src/Alveara.Api`.
- **Walkthroughs:** the exact invocations are in §4a. No trace and no API log.
- **Chain:** the exact invocation and its evidence check are in §4b.
- **Client** (in `src/alveara-client`):
  - K1: `npx tsc --noEmit -p tsconfig.app.json`;
  - KG: `npx vitest run src/test/dateFormatGuard.test.ts` (the guard and the per-component hook check);
  - K2: `npx vitest run`, started from the upper-case `C:` path;
  - K3: `npm run build`;
  - K4: `npx playwright test`, recording both passed and skipped.
- **Residue:** `sqlcmd -S .\SQLEXPRESS -E -Q "SELECT name FROM sys.databases WHERE name LIKE 'AlveraTest[_]%' OR name LIKE 'AlveraWalk[_]%' OR name LIKE 'AlveraChain%'"`. Expected `1 0 0`: only the 2026-11-16 `AlveraTest_` leftover.

## 2. Pre-run checks (read-only, before the first run)

| # | Check | Required |
|---|---|---|
| P1 | `git rev-parse --short HEAD` | the revision-6 freeze commit |
| P2 | `git diff --name-only ad5081b HEAD` | exactly this manifest and PROGRESS.md |
| P2a | `sha256sum` of the two frozen lists (committed blobs `git show HEAD:<path>`) | `TEST_DATA_INVENTORY.txt` `d951027be3be0e9be9de1179c8b5726496cfe7bb891acd94a219cf166e7c4158`; `K4_EXPECTED_SKIPS.txt` `d1a82b4ac311094fc34aed50937611cd9889e4cc10efca21692107b9dfb467d3`; and `git diff --name-only ab6ae04 HEAD` lists neither. If either list's bytes had changed, the manifest returns for review (R15) |
| P3 | `git status --porcelain` | exactly three entries: the two never-committed files (`GPT Docs/Alveara_Dental_Execution_Plan_v4.md`, `docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md`) and `?? Test-Data/` |
| P3a | `Test-Data/` full rehash (§2a, the T-check) | exactly the 72 files of `TEST_DATA_INVENTORY.txt`, each byte-identical, and no other file |
| P4 | Model check (§1) | "No changes have been made to the model since the last migration." |
| P5 | Guard numbers in `src/Alveara.Api/Migrations` (non-Designer files) | `THROW 51316` exactly once, in `PrintIssueVersions`; `THROW 51315` exactly once, in `BaselineNameKeyUnique` |
| P6 | Residue | `1 0 0` |
| P7 | `PROVIDER_SPECIALTY_BASELINE` and `PROVIDER_SPECIALTY_PRESENTATION_SOFT` | unset |
| P8 | Wrapper self-check (§4a): the wrapper with `& cmd.exe /c "exit /b 7"` in place of the script (read-only; no repository file, no database) | `<S>/logs/P8.log` ends `exit code: 7` **and** the whole wrapper's status is 7 |

### 2a. The `Test-Data/` artifacts (owner decision R16: keep, exclude from commits)

- **What they are:** the step 5 walkthrough outputs, untracked: 72 files (64 PNG screenshots, 8 JSON evidence files) in 8 folders `Test-Data/Temp/walkthrough-output/s8-step5-*`.
  - `TEST_DATA_INVENTORY.txt` lists each file with its SHA-256.
  - The list's own SHA-256 is `d951027be3be0e9be9de1179c8b5726496cfe7bb891acd94a219cf166e7c4158`.
  - The data is synthetic test data only; they are not evidence of this campaign.
- **Proposed retention decision:**
  1. **During the campaign:** they stay in place, unchanged and uncommitted. Nothing in the campaign writes to `Test-Data/`, because every log and artifact folder is in `<S>`. P3a checks them before the first run, and the same T-check runs between every two runs (stop rule 7).
     - **The T-check (R01 finding 2)** is a full rehash, not a check of the inventory file's own hash. Run from the repository root, in Git Bash:
       1. the set: `find Test-Data -type f | sort` must equal, line for line, the sorted paths of `TEST_DATA_INVENTORY.txt` (`cut -d' ' -f2- | sed 's/^\*//' | sort`), so an extra or missing file fails;
       2. the bytes: `sha256sum --check --strict --quiet docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/TEST_DATA_INVENTORY.txt` must exit 0 and print nothing, so each of the 72 files is recomputed and a changed screenshot or JSON fails.
     - Each T-check takes a few seconds (6.4 MB) and is counted in the campaign time.
  2. **They are not committed:** 6.4 MB of screenshots do not belong in git, and the committed step 5 logs already carry the results.
  3. **Provisional archive destination (R01):** the OneDrive folder of a future checkpoint, beside its bundle, as `test-data-s8-step5.zip` with this inventory. Making the copy needs its own owner decision, at that checkpoint. The copy is verified file by file against the inventory before any removal is even proposed.
  4. **Removal of the originals:** only on a separate, later owner decision, after the archive is verified.

## 3. Backend classes (after the build, in this order)

| # | Class | What it proves | Estimate (source) | Cap |
|---|---|---|---|---|
| B1 | `PracticeDateFormatMigrationTests` | step 1 migration: backfill, the exact CHECK, Up → Down → Up on a clone | 31 s (S1R-1) | 3 min |
| B2 | `PrintIssueVersionsMigrationTests` | step 4a: three disposable clones (old rows, 51316 refusal, injected-fault atomicity), pins | 49 s (S4A-4) | 3 min |
| B3 | `RealMigrationInventoryTests` | inventory pin 46 | 4 s | 1 min |
| B4 | `PracticeDateFormatTests` | the write (each refusal, no-op, audit text), the identity value | 82 s (S1R-3) | 5 min |
| B5 | `PracticeConfigurationServiceTests` | configuration service with the new setting | 95 s (S1R-5) | 5 min |
| B6 | `VisitWorkflowSettingsTests` | unchanged neighbour of the practice row | 48 s | 3 min |
| B7 | `ConfigurationApiTests` | the new endpoint over HTTP | 65 s | 5 min |
| B8 | `PracticeTimeZoneSessionTests` | session time zone with the date format | 45 s | 3 min |
| B9 | `AuthControllerPermissionMatrixTests` | `practiceDateFormat` in the identity; permissions | 55 s | 5 min |
| B10 | `UserPreferencesApiTests` | unchanged neighbour | 39 s | 3 min |
| B11 | `PrintDatesTests` | the print date writer, `StyleFor`, new versions recorded | 5 s (S4B-A1) | 1 min |
| B12 | `PrescriptionPdfTextTests` | prescription text rules | 3 s | 1 min |
| B13 | `FinancialDocumentTemplateVersionTests` | version 5 content and hash; `IsSupported` 1–5; 6 refused | 3 s | 1 min |
| B14 | `BillingDocumentBuilderTests` | builder unchanged | 3 s | 1 min |
| B15 | `PracticeTimeTextTests` | readable-record time text | 3 s | 1 min |
| B16 | `PdfEngineTests` | engine and template pins | 11 s | 1 min |
| B17 | `PrescriptionWorkflowApiTests` | p3 field by field under MDY/YMD/DMY; p2 reprint ISO | 214 s (S4B-A7) | 5 min |
| B18 | `BillingStatementsApiTests` | version 5 field by field; version 4 reprint ISO | 168 s | 5 min |
| B19 | `TreatmentPlanCopyApiTests` | v3 print form; v2 reprint ISO | 103 s | 5 min |
| B20 | `ClinicalRecordCopyApiTests` | v2 print form; v1 replay ISO | 84 s | 5 min |
| B21 | `ReadableRecordLoaderTests` | print style rewrites only the dates | 76 s (S4B-B1) | 5 min |
| B22 | `BillingDocumentTemplateVersionServiceTests` | versions on real SQL; unknown version 6 refused | 61 s | 5 min |
| B23 | `BillingDocumentServiceTests` | document service | 109 s | 5 min |
| B24 | `PatientReadableRecordServiceTests` | the readable record stays ISO | 54 s | 3 min |
| B25 | `PatientDataPackageServiceTests` | the export package stays ISO | 104 s | 5 min |
| B26 | `ClinicalRecordCopyOwnershipTests` | v2 issue and merge | 43 s | 3 min |
| B27 | `PrescriptionIssueOwnershipTests` | ownership unchanged | 37 s | 3 min |
| B28 | `TreatmentPlanCopyIssueOwnershipTests` | ownership unchanged | 37 s | 3 min |

**Subtotal:** about 1,650 s (27.5 minutes), plus the build (~35 s) and the model check (~27 s). B3 runs once (pin 46); it covers both steps 1 and 4a.

**Pinned test counts (R01 finding 3).** Each class must report exactly this Total, with Failed 0 and Skipped 0. The counts are taken from the passing runs in the step 1, 4a and 4b evidence (`S1R-*`, `S4A-4`, `S4A-5`, `S4B-A*`, `S4B-B1`–`B8`).

| Class | Total | Class | Total | Class | Total | Class | Total |
|---|---|---|---|---|---|---|---|
| B1 | 2 | B8 | 6 | B15 | 4 | B22 | 8 |
| B2 | 5 | B9 | 8 | B16 | 13 | B23 | 19 |
| B3 | 5 | B10 | 3 | B17 | 43 | B24 | 5 |
| B4 | 15 | B11 | 22 | B18 | 30 | B25 | 12 |
| B5 | 21 | B12 | 9 | B19 | 17 | B26 | 5 |
| B6 | 6 | B13 | 26 | B20 | 15 | B27 | 3 |
| B7 | 10 | B14 | 15 | B21 | 9 | B28 | 3 |

**Backend total:** 339 tests. A class that runs zero tests (for example, a mistyped filter that exits 0), skips any test, or reports any other Total stops the campaign (stop rule 9).

## 4. Walkthroughs and chain (after the backend, in this order)

### 4a. Walkthroughs: exact invocations (R01 finding 1)

**Wrapper (the same for every W run, and for CH in §4b).** It is started from Git Bash. The whole `-Command` text is in **bash single quotes**, so bash expands nothing inside it: `$LASTEXITCODE` reaches the child PowerShell unchanged and is that child's own variable (R02 finding 1). Inside, every path is in PowerShell double quotes. The repository path contains brackets, hence `-LiteralPath`.

```
( powershell -NoProfile -Command 'Set-Location -LiteralPath "C:\Users\firas\Documents\AI-Project-[Alveara-Dental]"; & .\scripts\Invoke-RealBackendWalkthrough.ps1 <ARGS>; exit $LASTEXITCODE' > "<S>/logs/<id>.log" 2>&1; rc=$?; echo "exit code: $rc" >> "<S>/logs/<id>.log"; exit $rc )
```

- `<ARGS>` is exactly the row below, with `<S>` written out in full (§1). The `-OutputDir` values are in double quotes, so the single-quoted bash string is never broken.
- Each `-OutputDir` folder must not exist before its run.
- **The exit code (R03):**
  - The child ends with `exit $LASTEXITCODE`, so `powershell` returns the runner script's own exit code.
  - Bash saves it in `rc` **before** the `echo`, writes `exit code: $rc` to the log, and the subshell ends with `exit $rc`. So the whole wrapper's status is the runner's code, not the `echo`'s.
  - Both are recorded for every run: the log's last line, and the wrapper's status.
- **A self-check before W1 (P8):** the same wrapper with `& cmd.exe /c "exit /b 7"` in place of the script.
  - That is a harmless native command that **returns control** to PowerShell with code 7, so the wrapper's own `exit $LASTEXITCODE` tail runs.
  - Its log goes to `<S>/logs/P8.log`.
  - It must give **both** a log ending `exit code: 7` **and** a wrapper status of 7.
  - It touches no repository file and no database.

| # | `<ARGS>` | Expected (step 5) | Estimate | Cap |
|---|---|---|---|---|
| W1 | `-Config playwright.calendar.config.ts -OutputVariable CALENDAR_E2E_OUT -OutputDir "<S>\W1-calendar"` (no `-SkipBuild`: this run builds the chain host) | 13 passed, 0 skipped | 82 s | 5 min |
| W2 | `-Config playwright.schedule.config.ts -OutputVariable SCHEDULE_E2E_OUT -OutputDir "<S>\W2-schedule" -SkipBuild` | 10 passed, 0 skipped | 49 s | 3 min |
| W3 | `-Config playwright.reports.config.ts -OutputVariable REPORTS_E2E_OUT -OutputDir "<S>\W3-reports" -SkipBuild` | 8 passed, 0 skipped | 45 s | 3 min |
| W4 | `-Config playwright.board.config.ts -OutputVariable BOARD_E2E_OUT -OutputDir "<S>\W4-visit-board" -SkipBuild -InjectedClockUtc 2030-01-14T13:30:00Z` | 18 passed, 0 skipped | 95 s | 5 min |
| W5 | `-Config playwright.patients.config.ts -OutputVariable PATIENT_E2E_OUT -OutputDir "<S>\W5-patient-registration" -SkipBuild` | 7 passed, 0 skipped | 42 s | 3 min |
| W6 | `-Config playwright.workspace.config.ts -OutputVariable WORKSPACE_E2E_OUT -OutputDir "<S>\W6-patient-workspace" -SkipBuild` | 16 passed, 0 skipped | 78 s | 5 min |
| W7 | `-Config playwright.practice-time.config.ts -OutputVariable PRACTICE_TIME_E2E_OUT -OutputDir "<S>\W7-practice-time-zones" -SkipBuild` | 2 passed, 0 skipped | 36 s | 3 min |
| W8 | `-Config playwright.external-cases.config.ts -OutputVariable EXTERNAL_CASES_E2E_OUT -OutputDir "<S>\W8-external-cases" -SkipBuild` | 10 passed, 0 skipped | 79 s | 5 min |
| W9 | `-Config playwright.auth.config.ts -SkipBuild` (the auth spec reads no output variable and writes no artifacts) | 16 passed, 0 skipped | 67 s | 5 min |

- **Clock:** only W4 uses an injected clock; W1–W3 and W5–W9 run on the real clock (`CHAIN_CLOCK_MODE=real`).
- **Each W run passes only when:**
  - exit code is 0;
  - Playwright's summary shows exactly the expected passed count;
  - there is no `failed`, `flaky` or `skipped` line, and no "did not run".

### 4b. Chain: invocation and its own evidence (R01 finding 4)

- **Invocation:** the same wrapper (§4a), with `& .\scripts\Invoke-AccumulatedChain.ps1` and **no arguments**. That means no `-SkipBuild`, so the runner builds `src\Alveara.Api.ChainHost` from the tree under test first; the default injected clock; no `-OnlyStage`; and no `-RunId`, so it makes a fresh one. The wrapper's output goes to `<S>\logs\CH.log`.
- **Automatic failure trace (R09):** `playwright.chain.config.ts` sets `trace: "retain-on-failure"`, so a failing chain case keeps its trace in the run's `playwright-artifacts` folder.
  - This is the chain's standing configuration, not a capture requested for this campaign.
  - If it happens, the trace stays in place, and its path, size and SHA-256 are recorded.
  - Stop rule 3 still forbids requesting any **additional** trace, API log or rerun without approval.
- **Where the chain's evidence goes:** the chain does **not** write to `<S>`. It keeps its evidence in its own data root, `C:\.alvera-data\Test-Data\Temp\chain-output\<runId>\` (script line 62). This is outside the repository, so the repository's `Test-Data/` and the T-check are unaffected.
  - The path is taken from the log's last line, "Evidence kept in …", and recorded in the closure record together with the run id.
- **Verdict check:** the chain passes only when all of these hold:
  - the wrapper exits 0;
  - that folder's `evidence.json` exists;
  - `evidence.json` has `stage` 0, `label` "FRESH", `exitCode` 0, and `counts` exactly `{ "PASS": 44, "FAIL": 0, "TRACKED_EXCEPTION": 0, "SKIPPED_BLOCKED": 0 }` (as in slice 7's run `57d8aade…`);
  - `clock-mode.json` has `requested` and `reported` both "injected".

  Read from the JSON, not from the console.
  - A ChainHost build failure, a missing `evidence.json`, or any other count is a failure (stop rule 1).
  - Cases 3.13 and 3.14 are expected to pass now, because of the R06 repair, so they are not exceptions.
  - The chain's evidence folder is not copied into the repository. Its path, run id and the `evidence.json` counts go into the closure record.

| # | Run | Estimate | Cap |
|---|---|---|---|
| CH | chain, unfiltered, with its ChainHost build | ~440 s: the slice 7 chain took 6.3 min plus its build | 9 min |

**Why the chain is included:** slice 8 adds two migrations (`PracticeDateFormat`, `PrintIssueVersions`). The last chain run (slice 7) predates both. The chain migrates a fresh database, so it proves the full migration path from an empty installation. A ChainHost build failure counts as a failure (stop rule 1).

**F-157 (`<S>\W3-reports\reports-evidence.json`), as in slice 7 Amendment 01 A5:**
- **Validity first:** calls numbered 1..N with no gap; non-negative integer `ms`; status 200 or 401; call #1 `startup`; at least one `post-startup`.
- **Then the rule:**
  - a call over 1,000 ms triggers one unchanged rerun of W3. It has the same `<ARGS>` except `-OutputDir "<S>\W3r-reports"`, its log is `<S>\logs\W3r.log`, and it must have the same expected count;
  - F-157 counts as reproduced only if a post-startup call is over 1,000 ms on that rerun. Then the campaign stops.
- **Recording:** every call's phase and duration go into the closure record.

## 5. Client (after the chain, in this order)

| # | Check | Estimate | Cap |
|---|---|---|---|
| K1 | Type check: exit 0, no error output | ~11 s | 2 min |
| KG | Guard and hook check: exactly 10 tests, 10 passed, 0 skipped (step 3c) | ~9 s | 2 min |
| K2 | Full client unit suite, reported as N/M: exactly 207 files and 2801 tests, 0 skipped and 0 todo (step 3c `S3c-K-full`; the client has not changed since step 3c). Exactly one of three outcomes is accepted (R02 finding 2): **2801/2801** (green); **2800/2801**, with exactly one failure that is one of U-054's two signatures (§7), reported as not green; **2799/2801**, with exactly U-054's two signatures failing, reported as not green. Any other failure, including U-072, stops the campaign | ~222 s | 5 min |
| K3 | Build: exit 0 | ~12 s | 2 min |
| K4 | Mocked Playwright: exactly 191 passed and 33 skipped, with the 33 checked **by identity** (below). Any other passed or skipped count, any failed or flaky test, or any skip not on the list stops the run | ~26 s | 2 min |
| R | Residue | — | — |

**K4's 33 skips, by identity (R02 finding 3):**
- `K4_EXPECTED_SKIPS.txt` (frozen with this manifest; SHA-256 `d1a82b4ac311094fc34aed50937611cd9889e4cc10efca21692107b9dfb467d3`) lists the 33 skipped tests, one per line, as `[project] › file:line:col › title`.
  - They come from slice 7's K4 log (committed in `289e1ba`): 4 in `desktop` and 29 in `tablet`, from `architecture-map` (2), `login-layout-polish` (9), `login-presentation-access` (6), `login-presentation` (12) and `server-states-real-backend` (4).
  - They are tests the specs skip themselves in the mocked projects. (Revision 2 wrongly called them real-backend specs; the real-backend specs are excluded by `testIgnore` and never listed.)
  - None of those five specs, nor `playwright.config.ts`, has changed since `289e1ba`.
- **The check:**
  1. Take every skipped line of K4's list-reporter output (a line starting with `-` and an index).
  2. Remove the leading `-` and the run index; strip carriage returns and trailing spaces; sort.
  3. The result must equal `K4_EXPECTED_SKIPS.txt` line for line. Any missing, extra or changed entry stops the run, even when the count is 33.

## 6. Total estimate

- **Total:** 35 s (build) + 27 s (model check) + 1,650 s (backend) + 573 s (walkthroughs) + 440 s (chain) + 280 s (client), about 3,005 s or **50 minutes**.
- **Proposed cap:** 65 minutes (stop rule 5).
- Each run stays under 5 minutes except the chain, capped at 9.
- The whole set exceeds 10 minutes and needs its own Go.

## 7. Known-failure signatures (client K2 only)

A failure counts as known only when the exact test **and** signature recur:

- **U-054** (`src/app/MfaEnrollmentRequired.test.tsx`). Two signatures, each tied to its own test and line:
  - **test "a gated user lands on the enrolment page with the notice, from the dashboard or a deep link, and sees no app page":** fails at line 68 with `TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Set up an authenticator app"`;
  - **test "after confirming, the notice is gone and Continue opens the app":** fails at line 89 with the same error text.
- **U-072** (`src/pages/BackupRecoveryPage.test.tsx`, "makes notification delivery testable and shows a broken channel as a failure", `Found multiple elements with the text: /could NOT be delivered/`, line 127).
  - **Owner rule for slice 8:** a U-072 occurrence **stops the campaign** and is reported. It is not accepted as known.
- **No other failure is known.**
  - No backend, walkthrough or chain failure is known.
  - U-085 (follow-ups) is not in this campaign.
  - A recurrence of a fixed finding counts as unknown.

## 8. Stop rules

1. **Any failure not listed in §7 as known**, including an invalid F-157 record or a failed pre-run check: stop at once and report. No fix, rerun or loosening without the owner. The one exception is the F-157 unchanged rerun of W3.
2. **A known signature (U-054):** match it to §7 before continuing. A suite with any failure is reported as N/M and never called green.
3. **No diagnostic capture:** no trace, API log or diagnostic rerun is requested without approval. The chain's standing `retain-on-failure` trace (§4b) is not a request; it is recorded if it occurs.
4. **A run over its cap:** let it finish, then stop at that boundary and report before the next run.
5. **Time:** if the campaign passes 65 minutes, stop at the next safe boundary (between runs) and report.
6. **Residue:** any leftover database beyond `1 0 0` is reported. It is not deleted without the owner's decision.
7. **The tree, between runs:** `git status --porcelain` must show exactly the three P3 entries, and the full T-check of §2a must pass: the exact file set and a recomputed SHA-256 of each of the 72 files against the inventory (R01 finding 2). An extra, missing or changed file, or anything else: stop before the next run.
8. **`AlveraDev`:** no command in this campaign targets it.
9. **Counts (R01 finding 3):** stop on any of these, even when the exit code is 0:
   - a run reports zero tests;
   - a run reports a Total other than its pinned count (§3, §4a, §5);
   - a run reports any skipped test, except K4's 33 named skips;
   - a missing or unreadable summary line counts as zero tests.
10. **W1 again (R15):** if W1 fails again, in any test, stop at once. Preserve the automatic failure context (`src/alveara-client/test-results/…/error-context.md`) byte-identically outside the repository before any other Playwright run. Then wait for a separate owner decision on capture. No API log, trace or rerun is approved by this manifest.

## 9. Not part of this verification

- campaign 1 (§0): its results are evidence of a stopped attempt only;

- the once-only full frontend regression (BR-7, after slice 8);
- the broad backend regression (ALV-N028);
- U-094 and U-095 (server-built ISO text; open, out of slice 8 scope);
- pushing, the checkpoint and the archive of `Test-Data/` (§2a item 3), each a separate decision.
