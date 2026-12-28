Written for: the independent reviewer of the ALV-N013 pre-implementation brief, and the owner.

# ALV-N013 pre-implementation brief: review request R03

**Story:** ALV-N013 — Windows Installation, Upgrade, Schema Migration, and Rollback (Execution Plan v4, item 66)
**Status:** consolidated draft for independent review. Documentation only. No product, installer, test or fixture code was changed. No test, case or deployment was run, and no VM was started, provisioned or changed.
**Date:** 2026-12-27 (corrected the same day: manual E2E dates, plan hashes, P-0) · **Session:** CC-20261219-usk5
**Consolidates and supersedes:** `REVIEW-REQUEST-R01.md`, `REVIEW-REQUEST-R02.md`, `REVIEW-ADDENDUM-R02-A1.md` and `REVIEW-ADDENDUM-R02-A2.md`. All four stay unchanged beside this file. Where R03 differs from them, R03 wins. Each owner decision recorded in A2 is carried forward unchanged.

**This request grants no release clearance and starts nothing.** The R03 corrections of 2026-12-27 change only the manual E2E dates, the plan hashes and P-0; every other decision stays open as before. ALV-N013 implementation begins only after the owner explicitly clears the release transition. That clearance is **PENDING**: no such decision is recorded anywhere (section 2).

---

## 0. What R03 changes

| # | Before R03 | R03 says | Why |
|---|---|---|---|
| C-1 | Pre-N013 sequence planned, on candidate `8361b154` (R02 section 2) | Steps 1-4 are done, on candidate **R05** `bd413ad54dc17ff3fe9a3fbad1d36f0bbc7f9feb`. Step 5, the release-transition clearance, is **pending** (section 2). | RC-PRE-N013 freezes R01-R05; the combined Stage 2 evidence was accepted (`.alveara/reviews/RC-PRE-N013-RESUME/R02.md`); manual E2E closeout R02 |
| C-2 | Inspected and base SHA `8361b154` | N013's base is the R05 candidate **content**. R05 exists only as a local branch (`rc/pre-n013-freeze-r05`), not on `origin/main`. Landing it is a new prerequisite, **P-0**: proposed through a draft PR that brings the reviewed R05 baseline and its closeout records into `main`, **pending review and merge** (section 8.3). | `git branch --contains` and the R05 diff (section 2.2) |
| C-3 | D-1 default: a .NET console tool and a PowerShell bootstrap, no Inno | **Inno Setup 7.1.1** for files, shortcuts, the uninstall entry and the hand-over to the tool. The .NET upgrade and recovery tool owns every database, identity, backup, migration and recovery step (A2 section 2). | Owner decision, 2026-12-20 (A2) |
| C-4 | Express 10 GB (R02); 50 GB (A1) | 50 GB stands. The F-3 data stays at about 6-7 GB. | A1-1 |
| C-5 | L-2, an optional 2.5× F-3 run | Deferred and out of N013 scope. L-1, a maintenance-window threshold, stays open but **does not gate** N013. | A2 |
| C-6 | Scope written against R01's six slices | Scope locked to installation, upgrade, schema migration, rollback, service supervision, and the System Status and configuration work they need. Nine slices with acceptance criteria (sections 3-5). Backlog and open findings are listed as **after N013** (section 3.3). | Owner's order for R03 |
| C-7 | A Stage 2 contract described in outline (R02 section 3.4) | A contract per window, built on the 135-step R05 plan structure, with the N013 additions and the R05 lessons (section 6) | Window composition: `docs/design/evidence/RC-PRE-N013/stage2-plan.json` |
| C-8 | Manual E2E obligations (N38-3 and the others) to come | The R05 manual E2E closeout is recorded: **owner-reported PASS with documented exceptions** (`MANUAL_E2E_RESULTS_R02.md`). N42-3 was rescoped by the owner on 2026-12-27: its legacy quick-entry check (N42-3.2) leaves first-release manual scope, and the active checklist has **162** IDs. N013 itself adds no manual E2E. | Closeout R02; ledger N42-3; `MANUAL_E2E_RUN_SHEET_FIRST_RELEASE_R01.md` |
| C-9 | Estimate 18-32 hands-on days (A2) | Unchanged in total. Split per phase, with machine time and waiting shown separately (section 9). | A2 section 6 |
| C-10 | — | Two design questions added for the reviewer: **DQ-1**, what is visible in `UpgradeRequired` mode; **DQ-2**, whether the Stage 2 plan carries the new N013 steps (section 8.4). | Found while consolidating; architecture section 2 |

## 1. Sources

| Ref | Source | Used for |
|---|---|---|
| EP-66 | `GPT Docs/Alveara_Dental_Execution_Plan_v4.md` lines 4043-4127 | scope, UI, security, failure paths, acceptance, required tests, packaging |
| EP-REL | the same file, line 3717 (and line 3923) | release engineering may begin only after the owner explicitly clears the release transition |
| ARCH | `docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md` sections 2, 3, 5, 6 and 7 (binding) | installer-led provisioning, least privilege, `UpgradeRequired`, exit 75, SHA-256 release record, recovery classes, status, exclusions |
| REF | `GPT Docs/Alveara_Dental_Engineering_Product_Reference_v2.md` (SQL Server Express; REQ-020, local Windows server, offline LAN) | target constraints |
| SCHEMA | `.alveara/HANDOFF_SCHEMA.md`, item 16 and the two-stage protocol | high-risk cadence; Stage 1 and Stage 2 |
| LEDGER | `.alveara/PROGRAM_REGRESSION_LEDGER.md` (R26 closure: the seven N013 obligations; pre-release rows N37 to N42) | carried obligations; manual rows |
| R01/R02/A1/A2 | this folder | the carried design, fixtures, drills and owner decisions |
| RESUME-R02 | `.alveara/reviews/RC-PRE-N013-RESUME/R02.md` | the accepted combined Stage 2 evidence for R05 |
| E2E-R02 | `docs/design/evidence/RC-PRE-N013/MANUAL_E2E_RESULTS_R02.md` | the corrected R05 manual E2E closeout |
| PLAN | `docs/design/evidence/RC-PRE-N013/stage2-plan.json` (135 steps) | the window structure that N013's own Stage 2 reuses |

## 2. Release-entry status

### 2.1 The sequence and where it stands

| Step (R02 section 2.3, with O-1 and O-2 from A1) | State on 2026-12-27 | Record |
|---|---|---|
| 1. Final pre-release scope confirmed | Done. N038, N042, N037 and N039 (Phases A and B) are in. N039's Patient Summary and Clinical notes count are deferred. | `PREFLIGHT_PREPARATION_R01.md` |
| 2. Integrated candidate frozen | Done. Five freezes (R01-R05); the current one is **R05** `bd413ad5`. Two frozen plans, each with its own role: the carried **R04 Window 1** ran on `f819a42dc085e08180286ce42b82d59b4e7185dc4ba85a0a3e32c57ae1b83685` (the original plan); **R05 Window 2** ran on `d164c0c30a7a774a6f9c42f8bf7f25bab9b37c8e3936785e6c5a81a8f371eb4b` (the same plan with `-SkipBuild` on X only). | `CLEAN_CANDIDATE_PREFLIGHT_R04.md`; freeze commits on `rc/pre-n013-freeze-r05` |
| 3. Full R26-style regression with the chain (O-1) | **Accepted** as combined evidence: 135 of 135 covered. The official R05 Window 2 stays **FAIL at W41**. The accepted coverage uses a fresh W41 pass and diagnostic passes for W42-W63, G and X; the chain was 209/0/0/0. | RESUME-R02 |
| 4. Owner's final manual E2E on the same candidate (O-2) | Done, **December 23–27, 2026**: **owner-reported PASS with documented exceptions**. N42-3.2 was blocked at the time and has since been removed from first-release manual scope. | E2E-R02; ledger N42-3 |
| 5. **Explicit release-transition clearance** | **PENDING.** No owner decision exists. | — |

### 2.2 What R05 adds over `8361b154` (read-only diff)

- **Product code:** one client change, `src/alveara-client/src/pages/followups/FollowUpForm.tsx`. This is the U-149 follow-up assignee fix carried since R04.
- **Tests:** test-only fixes, among them `ReversibleNotificationVisibilityMigrationTests.cs` and the stale N039 specs fixed in R03.
- **Stage 2 tooling:** the plan generator, environment checks, evaluator and window runner.
- **Unchanged:** no migration, `appsettings` or `.csproj` file. The migration set at R05 is the same as at `8361b154`.
- **Consequence for fixture F-1:** F-1 stays at `8361b154` as the owner approved (A2, D-7). It has the same schema and configuration as R05, so it still represents the last pre-installer deployment. The reviewer may require F-1 at `bd413ad5` instead; that would cost nothing extra.

### 2.3 What this brief does not do

- It does not record clearance.
- It does not merge R05.
- It does not start N013.

N014, N008, Gate F, release certification and deployment stay on hold.

## 3. Scope

### 3.1 In scope (EP-66 and ARCH, locked)

1. **Installation:** a repeatable first install on a clean Windows target. Privileged provisioning is done by the installer and tool, never by the running app.
2. **Upgrade:** a manual package verified by SHA-256 against a trusted release record. The upgrade checks compatibility, takes a verified backup checkpoint, stops the service, swaps files, migrates, starts, checks health and records the true result.
3. **Schema migration:** only the tool migrates. The app reports `UpgradeRequired` when migrations are pending. The guarded migrations (L037-L084) run through the tool.
4. **Rollback and recovery:** by recovery class (ARCH section 5).
   - **Application and configuration only:** health-checked rollback.
   - **Schema change:** never an invented reversal. The process stops, keeps the evidence and restores the verified backup.
   - **MFA recovery:** an application rollback is refused while any account is in MFA recovery (N033 4.7).
5. **Service supervision:** a Windows service that supervises the API process, using the CR-8 policy:
   - exit 75 restarts the API;
   - exit 0 stops it;
   - any other exit gets bounded restarts and then an alert.
6. **System Status and configuration (only what items 1-5 need):**
   - one application-version source;
   - the schema version, the configuration version and a forward configuration migration (no version counts as v0);
   - the pending-upgrade state;
   - the last upgrade result and time;
   - recovery instructions;
   - a privacy-safe upgrade log;
   - the installed-configuration values the service needs. These include the client build path: without `ClientBuildPath`, every page returns 404, as R05's run showed.
7. **The seven carried ledger obligations:** L021, L057, L062, L074, L037-L084, N033 4.7 and L079 (section 5).

### 3.2 Explicit exclusions (unchanged from R01, with A2 applied)

- ARCH section 7:
  - periodic feed checks;
  - background staging;
  - release-feed hosting;
  - code signing and commercial distribution;
  - scheduled maintenance windows;
  - automatic installation.
- The "verified pre-upgrade backup available" status indicator (an ARCH section 6 follow-up).
- Windows Server targets, domain or gMSA identities, an MSI or WiX build, the L-2 larger-data run, and a maintenance-window threshold (L-1).
- ALV-N014, ALV-N008, Gate F and its drill, release certification and deployment to a practice.
- Real PHI and real backups. Synthetic data only.

### 3.3 Kept for review after N013 closes (not N013 work)

- **Product backlog:**
  - ALV-N043 to N045;
  - N039's Patient Summary and Clinical notes count;
  - the odontogram tooth-drawing idea;
  - N014's, N046's and N047's carried items.
- **Open findings:**
  - U-150, the W41 accessibility timing margin;
  - U-151, the password-reset usability gap;
  - U-152, the missing voluntary change-password entry;
  - U-153, the cancelled appointment missing from the Schedule list;
  - U-154, the lab-case tooth field using FDI only;
  - U-155, no tooth-numbering preference;
  - the other OPEN rows in `docs/stabilization/UNASSIGNED_FINDINGS.md`.
- **U-150's effect on N013:** it changes no N013 scope, but it is a known Stage 2 risk (section 6.4).
- **F-017 ("Stay signed in"):** owner-protected and unchanged by this brief. It is product backlog, so it is not N013 work.

## 4. Current behaviour that N013 builds on

R01 section 3 (code facts) is carried forward. At R05, none of the files it names has changed (section 2.2). In short:
- **Already in place:**
  - startup modes `NotInstalled`, `UpgradeRequired`, `Setup` and `Normal`;
  - exit 75 after setup;
  - the dev restart loop;
  - the dev-only database script;
  - `Install-PdfEngine.ps1`, which checks the VC++ runtime but does not install it;
  - SkiaSharp 4.156.0;
  - the N028 publish inventory;
  - `SystemStatusController`, with `AssemblyName.Version`.
- **Inconsistent today:** `BackupService` uses `AssemblyInformationalVersion`, so the app has two version sources.
- **Not yet built:** the installer, the upgrade tool, the supervisor and the release record.

## 5. Slices, acceptance criteria and focused tests

Each slice ends with its focused checks and **stops for the owner's Go**. Every focused group is expected to run in 10 minutes or less (the test-run rule). Anything longer is asked for first.

### 5.1 Slice table

| Slice | Content | Acceptance criteria (each must be proven) | Focused tests (local, ≤ 10 min per group) | Installed-target drill |
|---|---|---|---|---|
| **S0** base | Branch from the agreed base (P-0). Re-verify the R01 section 3 facts at that SHA. No code. | The base SHA is recorded. The facts table is confirmed, or corrections are listed. | repository checks (`node --test …`, about 140 s) | — |
| **S1** version and configuration truth | One informational-version source, used by System Status and backup. Schema version, config version and file with forward v0 → v1 migration, pending state, last upgrade result and time, recovery text, privacy-safe log records. System Status UI (admin only). | AC-1.1 both surfaces report the same version. AC-1.2 the schema version equals the last applied migration. AC-1.3 a v0 config migrates to v1 and is idempotent; an unknown future version is refused. AC-1.4 the log and status contain no password, token, connection string, key or PHI (a test scans them). AC-1.5 non-admins get 403. AC-1.6 in `UpgradeRequired`, only what DQ-1 allows is shown. | new unit and integration tests; the existing startup-mode tests; client Vitest for System Status; `tsc -b`; oxlint | D9 (versions against the record) |
| **S2** upgrade and recovery tool | A self-contained .NET tool with the verbs `install`, `upgrade`, `rollback`, `verify` and `status`. It runs elevated and refuses otherwise. Upgrade order: release-record hash, compatibility, verified backup checkpoint (ALV-N004), stop, swap (keeping the prior set), migrate, start, health check, true result. Recovery by class. The MFA-recovery refusal. A classified exit code. | AC-2.1 a hash mismatch is refused, with nothing staged. AC-2.2 a missing or unverified backup is refused. AC-2.3 an incompatible "from" version is refused. AC-2.4 a guarded-migration refusal is reported as "failed", the evidence is kept, and the database is restored from the checkpoint. The result reads "recovered" only after health passes. AC-2.5 an app-only rollback passes health or is reported failed. AC-2.6 rollback is refused during MFA recovery, with counts only. AC-2.7 re-running a completed upgrade does nothing. AC-2.8 no secret appears in any output. | tool integration tests on disposable Test-Data databases (each failure path above); the backup-prerequisite integration test; the S2-G rehearsal re-run unchanged as a control (about 2 min) | D3, D4, D5, D6, D7 |
| **S3** supervisor (needs **D-3**) | A new `src/Alveara.Supervisor` project, using `UseWindowsService()` and a `BackgroundService` that starts and watches the API child process with CR-8. | AC-3.1 exit 75 restarts the child at once. AC-3.2 exit 0 stops the service cleanly. AC-3.3 any other exit gets bounded restarts with backoff, then an event-log alert and a stop. AC-3.4 a controlled restart is not counted as a crash. | supervisor tests with a stub child returning 75, 0 and 1 | D2 (L062) |
| **S4** installer (needs the Inno toolchain Go) | One reviewed `.iss` script, built with `ISCC.exe` 7.1.1 by full path, with `/D` defines. Admin elevation, a Windows 11 x64 check, the VC++ runtime when missing, the file layout (app, PDF engine, `runtimes/`, tool), detection of install or upgrade by `AppId`, and hand-over to the tool. Uninstall leaves the database and backups in place. The tool's `install` verb: database with explicit files, snapshot options, migration, the D-4 identities and grants, storage ACLs, service registration, and the setup token. | AC-4.1 a clean install ends healthy in `Setup`; after the Deployment Administrator is created and the exit-75 restart, it is in `Normal`. AC-4.2 the runtime identity cannot `CREATE`, `ALTER` or `DROP`; its grants equal the reviewed list (D-4). AC-4.3 an interrupted install, re-run, resumes or refuses with no half state. AC-4.4 the installed-tree inventory equals the release record (L074). AC-4.5 a tampered engine hash makes the install refuse, leaving no install root and no database (L057). AC-4.6 Inno never reports success after a failed tool step. | the idempotency tests of each tool provisioning step; a reproducible installer build check (same inputs give the same file list and hashes) | D1, D1-neg, D7 |
| **S5** failure paths (folded into S2-S4) | The six EP-66 failure paths | Each one is named in at least one AC above and in one drill. | — | D5, D7 |
| **S6** fixtures and drill tooling (test tooling, not product) | F-1 builder (`8361b154` deployment), F-2 (S2-G baseline 61 with phases A and B), F-3 generator (calibrated to the audit rows per visit measured on a synthetic workflow), the L079 timing probe, and the drill scripts | AC-6.1 each fixture is reproducible from its recorded inputs (SHA, digest). AC-6.2 F-1 and F-2 claims stay distinct (A2, D-7). | builder self-checks on local Test-Data databases | — |
| **S7** installed-target drills | D1-D9 on the D-2 VM, each from a named snapshot and ending with a restore to it | listed in 5.2 | — | D1-D9 |
| **S8** Stage 1 package | Handoff per SCHEMA. `TEST_RESULTS.md` states "high-risk; full regression PENDING Stage 2" and freezes the Stage 2 contract. | complete package; ZIP validated | — | — |

### 5.2 Installed-target drills (carried from R02 section 7, with the A2 changes)

| Drill | Start snapshot | Proves | Obligation |
|---|---|---|---|
| **D1** clean install | `clean-os-sql` | Inventory and native assets: SkiaSharp loads and renders one derivative under the service identity. VC++ runtime absent before the install and present after. PDF ready, and one statement PDF renders. Installed tree equals the release record. | L021, L057, L074, AC-4.1, AC-4.2, AC-4.4 |
| **D1-neg** | the same | a tampered engine hash or a removed SkiaSharp asset is refused or reported not ready | L057, L021 |
| **D2** supervisor | after D1 | setup through the page leads to an automatic restart into `Normal`; injected exit 1 leads to bounded restarts and an alert; exit 0 stays stopped | L062 |
| **D3** upgrade from N-1 | `f1-8361b154` | config v0 → v1; seed digest, blobs, audit history, users and MFA, settings, backup catalogue, key ring and PDF engine all preserved; `Normal`; versions true | EP-66 upgrade acceptance |
| **D4** guarded migration path | `clean-os-sql` + F-2 | the tool applies migrations 61 → head; the S2-G snapshot is unchanged; 39 postconditions; schema equal to a fresh head | L037-L084 |
| **D5** failed migration and restore | F-2 with a seeded refusal (51312) | "failed" and a non-zero exit; System Status shows recovery steps; restore from the verified checkpoint; digest equal; "recovered" only after health passes | EP-66 failure paths |
| **D6** app-only rollback and MFA rule | after D3 | rollback refused during MFA recovery (counts only); after recovery is cleared, rollback proceeds and is health-checked | N033 4.7 |
| **D7** interruption and repeat | various | killed install resumes or refuses; repeated upgrade does nothing; too-new or too-old schema puts the app in `UpgradeRequired` or an incompatibility state | EP-66 failure paths |
| **D8** L079 timing | `clean-os-sql` + F-3 | duration per migration and in total; longest blocked interval per table (probe plus XE); log and tempdb growth; sizes. **Baseline only; no pass threshold** | L079 |
| **D9** server verification | after D1 and after D3 | `Invoke-ServerVerification.ps1`; System Status against the release record and `__EFMigrationsHistory` | AC-1.1, AC-1.2 |

- **Snapshot names (A2):** `clean-os`, `clean-os-sql`, `f1-8361b154`, `f2-s2g` and `f3-workload`.
- **Cleanup proof:** every drill records a restore to its snapshot. Raw drill logs stay private, referenced by identifier and SHA-256.
- **Command Center artifacts:** EP-66 asks that they stay intact. This is checked with the repository checks.

### 5.3 EP-66 required tests, mapped

| EP-66 required test | Where |
|---|---|
| clean-install smoke | D1 (plus the S4 idempotency tests) |
| upgrade migration | D3, D4 (plus the S2 integration tests) |
| failed migration and recovery | D5 (plus AC-2.4 integration) |
| version and config migration | S1 tests, D3, D9 |
| service startup and restart | S3 tests, D2, D7 |
| backup prerequisite integration | S2 (ALV-N004 integration test), AC-2.2 |

## 6. Full regression after Stage 1 approval (N013's own Stage 2)

### 6.1 Route

- **Route:** N013 is high-risk under SCHEMA item 16, because it touches migrations, backup and restore, runtime configuration, deployment configuration and test infrastructure. It uses the **two-stage** protocol, as in R02 section 3:
  1. Stage 1 returns `APPROVED_PENDING_REGRESSION`.
  2. A closure-only commit sets the status to `AWAITING_REGRESSION`.
  3. An equivalence check confirms that the regression runs on the same commit.
  4. Stage 2 runs on that frozen contract.
  5. The final review follows, then `COMPLETE` with `releaseCertified: false`.
- **Not allowed:** no deferral route, `PENDING_RELEASE_CANDIDATE` and `DEFERRED_TO_ALV-N028` included.
- **R05's regression covers none of this:** it is evidence for the pre-N013 candidate only, and it neither discharges N013's Stage 2 nor is replaced by it.

### 6.2 Window 1 (proposed; the structure of the 34-step R05 Window 1, plus the N013 additions)

| Group | Content | N013 addition |
|---|---|---|
| E1, L1 | environment check; residue baseline and end check | add the Inno 7.1.1 pin and the supervisor package to the environment check |
| R-1..R-7 | repository checks (chain-runner resilience included) | none |
| P-1..P-3 | vulnerable packages; publish inventory | the publish inventory includes `Alveara.Supervisor` and the tool; **new P-4**: the installer build reproduces its file list and hashes (DQ-2) |
| C-1..C-5 | full Vitest, `tsc -b`, oxlint, production build, line-ending and asset checks | the System Status client tests are inside C-1 |
| BUILD, build identity | API, chain host and test builds; identity at start and end | the supervisor and tool builds are added to the identity |
| B-list..B-union | **the full backend suite** in its batches, with the frozen list and partition checks | the new N013 backend and tool test classes are added to the frozen list (count re-frozen in Stage 1); the supervisor tests are a new batch, or are folded into an existing one |
| S1 | secret scan of the Window 1 evidence | none |

### 6.3 Window 2 (proposed; the structure of the 101-step R05 Window 2)

| Group | Content | N013 addition |
|---|---|---|
| E2, L2, build identity | as Window 1 | as Window 1 |
| M | the mocked Playwright suite | the `system-status` specs touched by S1 |
| V-1, V-2 | visual and accessibility checks | none |
| F (3 + 24) | cross-browser suites and the per-walkthrough browser variants | none |
| W01-W63 | **every real-backend walkthrough** (prescription W47 and W48 included), as in R05 | `practice-setup-wizard-real-backend` and its resume variant are already included and cover the setup → exit 75 path in the dev loop |
| G | the S2-G migration rehearsal | run unchanged; the tool-based upgrade proof is D4, not G |
| X | **the accumulated chain** (209 checks at R05), run in full and strict | required, because N013 changes startup, hosting and configuration, which the chain host uses |
| S2 | secret scan of the Window 2 evidence | none |

### 6.4 Machine time and risks

- **Machine time:**
  - R26 measured 2 h 38 min for Window 1 and 1 h 30 min for Window 2.
  - The R05 plan estimates 291 and 192 minutes, with caps of 749 and 1,043.
  - **Expected: 4-5 h** of machine time over two windows.
  - **Each window needs the owner's explicit Go.**
- **Not in Stage 2:** drills D1-D9 are Stage 1 acceptance evidence. They are re-run only if the equivalence check fails.
- **R05 lessons, to apply before the Stage 2 freeze:**
  - a byte-exact worktree (`core.autocrlf=false`);
  - the chain host built in Debug before R-2;
  - the Python PATH prefix for the runner;
  - `-SkipBuild` on X when the build identity is preserved;
  - every stale spec or expectation re-listed before the freeze.
- **Known risk U-150:** the W41 perio accessibility test has a narrow margin under its 30 s timeout. A recurrence would fail Window 2, as in R05. The R05 resume tooling is unreviewed and uncommitted. Whether it may be used is decision **S2-R** (section 8.3).

## 7. Manual and hands-on work

- N013 adds **no** manual E2E case. Its hands-on proof is the installed-target drills in S7.
- The first-release manual checklist (`MANUAL_E2E_RUN_SHEET_FIRST_RELEASE_R01.md`, 162 IDs; N42-3.2 removed by the owner) stays the release-level manual record. N013 neither runs nor changes it.
- Whether a later release candidate that contains N013 needs another manual E2E is a release decision, after N013. It is not decided here.

## 8. Decisions

### 8.1 Recorded and carried forward (not reopened)

| Item | Decision | Source |
|---|---|---|
| O-1 / O-2 | Full R26-style regression with the chain; manual E2E after the automated pass, on the same candidate | A1; FREEZE_READINESS_R01 |
| D-1 | Inno Setup (pin proposed: 7.1.1). Installing the toolchain stays on hold. | A2 |
| D-2 / T-1 | A new, dedicated VirtualBox VM: Windows 11 Pro x64 (workgroup) and SQL Server 2025 Express, with named clean snapshots. No Windows Server. | A2 |
| D-4 | Privileged, Windows-authenticated install and upgrade identity; separate least-privilege Windows service identity for the runtime; no stored SQL password | A2 |
| D-5 | Reviewed JSON release record, distributed with its checksum through an owner-controlled channel | A2 (the channel is still to be named; 8.3) |
| D-7 / F-a, F-b | F-1 = the reconstructed `8361b154` deployment; F-2 = the S2-G synthetic database; their claims kept distinct | A2 |
| D-6 / L-1 | F-3 is a baseline measurement with no threshold | A2 |
| L-2 | Deferred to a later release | A2 |
| N42-3 | The legacy quick-entry check is removed from first-release manual scope (fresh install, no legacy imports) | owner, 2026-12-27; ledger N42-3 |

### 8.2 Assumptions (implementation level, logged)

- **A-1:** the tool and supervisor target `net10.0`, are self-contained for win-x64, and pin Microsoft packages at the 10.0.12 servicing level.
- **A-2:** the configuration lives in one versioned file under ProgramData, with no secrets in it (Windows authentication, D-4).
- **A-3:** setup-token generation reuses the existing ACCT command, run by the tool.

### 8.3 Genuinely open (decisions and prerequisites)

| # | Open item | Who | Blocks |
|---|---|---|---|
| **E-1** | **Explicit release-transition clearance** | owner | all N013 implementation |
| **P-0** | Bring the R05 candidate content into `main` before the N013 branch: the U-149 client fix, the test fixes, the Stage 2 tooling and the closeout records. **Proposed through the draft PR from `feature/rc-pre-n013-r05-baseline`, pending review and merge.** Merging needs separate authorization. | owner / reviewer | S0 |
| **R-1** | Confirm the two-stage route and the Stage 2 contract in section 6, with the chain | reviewer | Stage 1 package |
| **D-3** | Approve `Microsoft.Extensions.Hosting.WindowsServices` 10.0.12 as a new dependency | owner | S3 |
| **D-1a** | Go to download and pin Inno Setup 7.1.1 (record its SHA-256), after the licence terms for commercial use and the 7.x 64-bit and signing notes are checked | owner | S4 |
| **D-5a** | Name the release-record channel or URL | owner | the S2 operator guide; the D3 drill record |
| **T-1a** | Windows 11 Pro image source and licence or evaluation terms; SQL Server 2025 Express installer staged offline; the VC++ redistributable; host disk and memory for snapshots and F-3; Go to provision the VM | owner | S6, S7 |
| **DQ-1** | What `UpgradeRequired` and failed-install states show. Proposed: the tool's `status` verb and the upgrade log give the full detail. The browser shows a static, unauthenticated "upgrade required: run the upgrade tool" page with no version detail beyond the app version, because sign-in is a normal route and is unavailable in that mode. System Status shows the last result once back in `Normal`. | reviewer | S1 |
| **DQ-2** | Whether N013's Stage 2 adds the installer-build check (P-4) and the supervisor batch, which changes the frozen plan generator (tooling under review) | reviewer | Stage 2 contract |
| **S2-R** | If W41 (U-150) times out again in N013's Stage 2: a fresh rerun of the whole window, or the R05 resume protocol (which would need its tooling reviewed and committed first) | reviewer / owner | Stage 2 only |

**Non-blocking, left open on purpose:** L-1 (any future maintenance-window threshold).

## 9. Effort by phase

The total is still **18-32 hands-on working days** (A2). It assumes clearance is given, the open items resolve as proposed, there is one VM, there is no MSI or signing, there are two Stage 1 review rounds, and there is one Stage 2 run.

| Phase | Prerequisites | Hands-on | Machine time (separate) |
|---|---|---|---|
| S0 base | E-1, P-0 | 0.5 d | repository checks, about 2-3 min |
| S1 version and config truth | S0 | 2-3 d | focused groups ≤ 10 min each |
| S2 upgrade and recovery tool | S1; D-5a for the operator guide only | 4-6 d | focused groups ≤ 10 min; S2-G control, about 2 min |
| S3 supervisor | D-3 | 1-2 d | ≤ 10 min |
| S4 Inno installer and the tool's `install` verb | D-1a | 2.5-4.5 d | installer build, a few minutes |
| S6 fixtures and drill tooling | S2; T-1a for F-1 | 2-4 d | F-3 generation 0.5-2 h |
| Environment preparation (VM, SQL, snapshots, offline installers, release records) | T-1a | 1-2 d | OS and SQL installs and snapshots, about 2-4 h |
| S7 drills D1-D9 | S2-S6 and the environment | 3-5 d | each drill with its restore 0.5-1.5 h; D8 0.5-2 h |
| S8 Stage 1 package and two review rounds | S7 | 2-4 d | — |
| Stage 2 freeze, supervision, package, final-review fixes | `APPROVED_PENDING_REGRESSION`; owner Go per window | 1-2 d | **4-5 h** over two windows |
| **Total** | | **about 18-32 d** | listed per phase |

- **Waiting, not included:**
  - E-1 and P-0;
  - the owner's decisions (D-3, D-1a, D-5a, T-1a);
  - obtaining the Windows image and licence;
  - review turnaround.
- **What could move the estimate:**
  - a Stage 2 product failure: a new attempt, a 4-5 h rerun and 1-3 days of fixes;
  - a W41 recurrence (S2-R);
  - a slow VM disk lengthening D8;
  - a Windows Server or domain target, which is excluded unless the owner reopens it.

## 10. Requested from the reviewer

1. **Release entry:** confirm that section 2 records the release-entry state accurately, and that clearance stays **pending**.
2. **Scope:** accept the scope lock in section 3 and the items deferred to after N013.
3. **Slices and drills:** accept slices S0-S8, their acceptance criteria and the drill mapping (section 5).
4. **Stage 2:** rule on R-1, DQ-2 and S2-R (section 6).
5. **Upgrade-required display:** rule on DQ-1.
6. **Owner items:** confirm that E-1, P-0, D-3, D-1a, D-5a and T-1a are the only open owner items. Confirm that the carried decisions in 8.1 need no change.
7. **Estimate:** accept the per-phase effort table.
