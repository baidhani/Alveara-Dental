# ALV-N013 pre-implementation brief: review request R01

**Story:** ALV-N013 — Windows Installation, Upgrade, Schema Migration, and Rollback (Execution Plan v4, item 66)
**Status:** draft for independent review. No product, test, fixture, installer or deployment change has been made.
**Inspected SHA:** `8361b154b5b1ee1fe8830821619e2f7193ce0487` (local `main` = `origin/main`, the PR #6 merge; tree `5272d71f14c908119a16e65aeb454fa7b369d245`).
**Date:** 2026-12-19 · **Session:** CC-20261219-usk5

Read-only inspection only. No target was provisioned, no installer or deployment was run, no machine configuration was changed, and neither the chain nor the integrated regression was run.

---

## 1. Sources

| Ref | Source | Used for |
|---|---|---|
| EP-66 | `GPT Docs/Alveara_Dental_Execution_Plan_v4.md`, item 66 (lines 4043-4127) | scope, failure paths, acceptance, required tests, packaging and review transition |
| EP-REL | the same file, "Post-Gate-E Stabilization Program" preamble (line 3717) | the release-engineering entry condition |
| EP-67/68 | the same file, items 67 onwards (lines 4132-4238) | later work that depends on N013 (N014, N008, Gate F drill) |
| REF-11 | `GPT Docs/Alveara_Dental_Engineering_Product_Reference_v2.md`, section 11 "Quality Gates Are Above Story Completion" | gates stay above story completion; install/upgrade failure can fail a gate after the story closes |
| ARCH | `docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md` (2026-12-09) | the binding architecture source named by EP-66 |
| ACCT | `docs/design/ACCT_PRE_IMPLEMENTATION_BRIEF.md`, sections 16.2b and 16.5 (CR-8) | exit 75, the supervisor contract and the required proof |
| N033 | `docs/design/ALV-N033_*BRIEF*.md`, section 4.7 | the MFA-recovery rollback rule owed to the N013 runbook |
| LEDGER | `.alveara/PROGRAM_REGRESSION_LEDGER.md`, the ALV-N028 closure, "Still assigned" | the seven carried N013 obligations |
| C-7 | `docs/design/ALV-N028_STAGE1_CONTRACT.md`, section 7, and `docs/design/ALV-N028_STAGE1_COVERAGE.md` | definitions of L021, L057, L062, L074, L079 and the installer-path rows |
| STATUS | `.alveara/EXECUTION_STATUS.json`, ALV-N013 record | `PLANNED`, attempt null, dependencies ALV-N004, ALV-018-C01, ALV-N002, ALV-N028 |
| BUILD | `.alveara/BUILD_STATE.md`, "What does not exist yet" (line 576) and the N002 R06 entry (line 544) | no Windows-service packaging yet; the N002 VM topology precedent |
| SCHEMA | `.alveara/HANDOFF_SCHEMA.md` | the status lifecycle and the handoff/review protocol |
| CODE | listed in section 3 | current behaviour |

**Not inspected (gaps, recorded and worked around):**
- The Gate E / N002 server and client VMs are named in BUILD line 544. Hyper-V tooling is not available in this session (`Get-VM` is not present), so their existence, OS and SQL versions are unverified.
- No installer toolchain (WiX, Inno Setup, NSIS) is installed. Only `dotnet-ef` 10.0.12 is present as a global tool.
- No production-sized database copy exists locally (C-7 already recorded this for L079).

## 2. Why ALV-N013 is next, and the entry condition

- EP-66 is the next plan item after ALV-N028 (item 65, `COMPLETE`, `fullRegression: PASSED`). Its dependencies (ALV-N004, ALV-018-C01, ALV-N002, ALV-N028) are all `COMPLETE` in STATUS.
- ALV-N038, N042, N037 and N039 have closed and merged, so no owner-selected pre-release story is open.
- **Entry condition (EP-REL, line 3717).** Release engineering (N013, N014, N008) "may not begin until" four things are true:
  1. the selected packages have closed;
  2. N028 has passed;
  3. owner-selected features are covered;
  4. "the owner chooses the timing of one final manual E2E, completes it, and explicitly clears the release transition."

  Items 1 to 3 are met. **Item 4 is not recorded anywhere I inspected.** The final manual E2E is still open (ledger N37-3, N38-3, N39-3, N39-6, N42-3 and earlier: "wording recorded here; not executed").
- This brief is therefore drafted on the owner's order, but **implementation needs decision D-0** (section 6).

## 3. Current behaviour (CODE, at the inspected SHA)

| Area | What exists | What is missing for N013 |
|---|---|---|
| Startup modes | `Architecture/Startup/StartupMode.cs`: `NotInstalled`, `UpgradeRequired` (pending migrations; "The API never migrates; the upgrade tool does (ALV-N013)"), `Setup`, `Normal`. `SetupController` returns 503 `installation_incomplete` / `upgrade_required`. | The installer and the upgrade tool that move a database out of those states. |
| Controlled restart | `StartupModeMiddleware.cs` sets `Environment.ExitCode = 75` and stops after a successful setup. `scripts/RestartLoop.ps1` and `Start-DevApi.ps1` restart on 75 in dev and test. | Any installed supervisor. Windows service recovery cannot tell exit codes apart (ACCT 16.5). |
| Database provisioning | Dev only: `scripts/Initialize-DevDatabase.ps1` creates AlveraDev with explicit files and `READ_COMMITTED_SNAPSHOT ON`. 213 migration files exist. | An installer path that creates the database, sets snapshot options, migrates, and creates the least-privilege login and user. |
| Least-privilege runtime | Proven manually in N002 R06 on VMs (`svc-alveara-api`, `alveara_app_login` with `db_datareader` and `db_datawriter`); `ops/deployment-verification/Invoke-ServerVerification.ps1` captures it. | Repeatable creation by the installer. Note: an "app-only" identity that can never migrate needs the upgrade tool to use a separate, privileged identity. |
| PDF engine (L057) | `scripts/Install-PdfEngine.ps1` provisions Typst and its fonts to Dev-Data or Test-Data from `<root>\release-artifacts`, checked against `build/pdf-engine.manifest.json`. It is idempotent and refuses rather than overwriting. It checks `vc_redist.x64.exe` (hash and Microsoft Authenticode) but **does not install it: "installing the runtime is the installer's job (ALV-N013)"**. `PdfEngine.cs` reads the engine location, "Set by the installer in production (ALV-N013)". | Production provisioning, installing the VC++ runtime, and a production readiness check on the target. |
| SkiaSharp (L021) | `Alveara.Api.csproj`: `SkiaSharp` 4.156.0; used by `Architecture/Imaging/ImageDerivativePipeline.cs` (login backgrounds, N020-C01). | Proof that the native asset is present and loads on the deployment target. |
| Publish inventory (L074) | The N028 P-3 publish inventory is recorded, including the `runtimes/` copies; P-1 vulnerable-package check. | Proof that the installer ships exactly the `runtimes/` needed, and that the inventory matches the installed tree. |
| System Status versions | `SystemStatusController.cs` reports `appVersion` from `AssemblyName.Version`. `BackupService` uses `AssemblyInformationalVersion`. | Schema version, configuration version, pending-upgrade state, last upgrade result and time, recovery instructions (ARCH section 6). Two different version sources today. |
| Guarded migrations | Migrations refuse unsafe `Down` with THROW 512xx/513xx (for example 51290; the N033 recovery guard). Populated-copy upgrade rehearsal S2-G ran in N028. | The installer path for L037, L042, L046, L050, L054, L065 and L084, and the MFA-recovery check before any application rollback (N033 4.7). |
| Installer, upgrade command, release record | Not present (`BUILD` line 576; no `.wxs`, `.iss`, `.nsi` or installer project in Git). | All of it. |

## 4. Carried deployment-target obligations (LEDGER, C-7)

The ledger still assigns **seven** obligations to ALV-N013, not three. All are proposed in scope because the ledger and C-7 assign them here.

| Id | Obligation | Current evidence | Missing on the intended target | Proposed acceptance check | Needs a target? |
|---|---|---|---|---|---|
| **L021** | SkiaSharp 4.156.0 native assets on the deployment targets | Unit and integration tests of `ImageDerivativePipeline` on the dev machine; N028 Stage 2 on this machine | That `libSkiaSharp.dll` (win-x64) is in the installed tree and loads under the service account on a clean target with no SDK | Installed-tree inventory lists the native asset; a post-install health probe renders one derivative under the service identity; a negative control with the asset removed makes the probe fail | **Yes**, clean target |
| **L057** | Production PDF-engine provisioning | `Install-PdfEngine.ps1` for Dev and Test; N028 S2 checked the Test-Data engine against the manifest | Installer provisioning to the production data root, VC++ runtime installed, readiness on a clean target | Installer verifies engine, fonts and runtime against the manifest before staging; the post-install System Status shows PDF ready; one real statement PDF renders; a tampered engine hash makes the install refuse and leave no half-written target | **Yes**, clean target (VC++ runtime absent beforehand) |
| **L062** | The installed supervisor handles exit 75 | S20-S22 tests; `RestartLoop.ps1` in S2-W and S2-X | A Windows-service supervisor proof | On the installed service: setup through the page leads to an automatic restart into `Normal` with no operator step; an injected non-75 exit follows the crash policy (bounded restarts plus an alert) and is not counted as a controlled restart; exit 0 stays stopped | **Yes**, installed service |
| L074 | Installer inventory of `runtimes/` | N028 P-3 publish inventory; P-1 vulnerable-package check | The installed tree matching the reviewed publish inventory | Installed-tree SHA-256 inventory equals the release record; no extra or missing `runtimes/` files | Yes |
| L037, L042, L046, L050, L054, L065, L084 | The installer upgrade path for guarded migrations | Migration tests (Up, Down, refusals) and the N028 S2-G populated-copy rehearsal | That the **upgrade tool** runs these migrations on a previous fixture version and reports refusals truthfully | Upgrade from the previous-release fixture applies them; a seeded refusal (for example a value that trips a 513xx guard) stops the upgrade, reports "failed", preserves evidence and leaves the database restorable from the checkpoint backup | Representative target (unit-level parts run locally) |
| N033 4.7 | The MFA-recovery rollback rule | The migration `Down` guard and its test | The runbook and tool check before an application rollback | The rollback command refuses while any account is in MFA recovery or a handoff is current, and names counts only (no account names) | Local plus target |
| L079 | Duration and lock time on a production-sized database | Up-Down-Up tests; S2-G on a populated copy | A production-sized measurement | Upgrade a synthetic production-sized database and record duration and lock time in the evidence; no pass threshold is proposed unless the owner sets one (D-6) | Production-sized **synthetic** database |

**Already covered locally or by prior regression (not to be re-proved):**
- the startup-mode logic;
- exit 75 being set;
- the migration Up, Down and refusal semantics;
- the PDF manifest checks;
- the dev restart loop;
- the N028 S2-G populated-copy upgrade.

**Need an installed or representative target:**
- L021, L057, L062 and L074;
- the end-to-end installer path for the guarded migrations;
- L079's measurement.

## 5. Proposed scope

### In scope (EP-66 and ARCH section 2, in slices)

- **S1 — Version truth (local, no target).**
  - One application-version source: the informational version, used by both System Status and backup.
  - A schema version (the last applied migration), a configuration version (a versioned config file with forward migration), the pending-upgrade state, the last upgrade result and time, and recovery instructions in System Status (ARCH section 6).
  - Privacy-safe upgrade log records.
- **S2 — Upgrade command (local plus target).** A separate, privileged CLI is the only component that migrates. It:
  1. verifies the release package's SHA-256 against the trusted release record;
  2. checks compatibility (minimum prior version and migration class);
  3. requires and verifies a current backup (ALV-N004);
  4. stops the service;
  5. swaps binaries and configuration with the prior set retained;
  6. migrates;
  7. starts and runs health checks;
  8. records the true result.

  Recovery follows the ARCH section 5 table. Never claim rollback success unless the restored version passes health checks. The MFA-recovery check runs before any application rollback.
- **S3 — Supervisor (target).** A small service host that runs the API, reads its exit code and implements CR-8: 75 means restart, 0 means stop, other codes mean bounded restarts plus an alert. This is preferred over SCM recovery actions because those cannot tell exit codes apart (ACCT 16.5). It needs D-3.
- **S4 — Installer (target).**
  - Initial install: create the database with explicit files, set the snapshot options, migrate, create the least-privilege login and user, create the service account and storage ACLs, provision the PDF engine and fonts, install the VC++ runtime, lay down `runtimes/` (L021, L074), register the S3 service, and call the setup-token command.
  - The interrupted-install path: re-running it resumes or refuses deterministically.
- **S5 — Failure paths (EP-66):**
  - installer interrupted;
  - service fails to start;
  - migration fails halfway;
  - application incompatible with the schema or configuration;
  - backup missing or unverified;
  - rollback unsafe, in which case stop, preserve evidence and restore the verified backup.
- **S6 — Target drills and evidence:**
  - a clean install;
  - an upgrade from the previous-release fixture with representative synthetic data;
  - a failed migration and its recovery;
  - the supervisor proof;
  - L079 on a synthetic production-sized database;
  - server verification with the existing `Invoke-ServerVerification.ps1`;
  - the Command Center artifacts left intact in the repository (EP-66 acceptance).

### Explicit exclusions

- ARCH section 7: periodic feed checks, background staging, release-feed hosting, code signing and commercial distribution, scheduled maintenance windows, and automatic installation.
- The "verified pre-upgrade backup available" System Status indicator (ARCH section 6: proposed follow-up).
- ALV-N014, ALV-N008, Gate F and the Gate F clean-install drill (EP-68 line 4238 uses N013's output, but is not N013).
- Release certification, deployment to a production practice, the accumulated chain and integrated regression.
- The final manual E2E obligations already in the ledger are preserved unchanged and are not executed here.
- No real PHI or real backups: synthetic data only.

## 6. Decisions required before coding

| # | Decision | Why it blocks | Recommendation |
|---|---|---|---|
| **D-0** | Clear the release-engineering entry (EP-REL item 4), or rule that N013 may start before the final manual E2E | The plan forbids beginning release engineering until the owner clears it | Owner's call. If N013 starts first, record that the final manual E2E later runs on an N013-installed build. |
| **D-1** | Installer technology: WiX Toolset (MSI), Inno Setup, or a PowerShell plus .NET CLI bundle | A new external build dependency (CLAUDE.md escalation list) | A .NET CLI upgrade tool plus a PowerShell bootstrap, with no new third-party build dependency for the first release; an MSI wrapper later with code signing. Owner approval needed if WiX or Inno is chosen. |
| **D-2** | The intended deployment target: OS version, SQL Server edition and version, domain or workgroup, and whether the N002 VMs may be reused or a fresh clean VM is created | L021, L057, L062 and L074 are only provable there; it is not inspectable from here | A fresh Windows Server 2022 or 2025 VM with SQL Server Express, never used for development, plus a snapshot taken before each drill for cleanup |
| **D-3** | The supervisor mechanism | CR-8 requires a stated mechanism | A small .NET service host (`Microsoft.Extensions.Hosting.WindowsServices`, already in the .NET runtime family) that launches the API child process and applies the CR-8 policy; it needs owner approval if counted as a new dependency |
| **D-4** | The privileged upgrade identity, which runs the installer and upgrade tool, against the least-privilege runtime identity | ARCH: the app never keeps create or alter rights | Installer and upgrade tool run elevated as a local administrator with a sysadmin SQL Windows login; the runtime service account stays `db_datareader` plus `db_datawriter` plus EXECUTE as needed |
| **D-5** | The trusted release record: format and where it is kept (owner-controlled store, alongside `release-artifacts`) | SHA-256 verification needs a trust root | A JSON release record in the owner-controlled store, reviewed and version-controlled like `build/pdf-engine.manifest.json` |
| **D-6** | L079: the size of the "production-sized" synthetic database and whether there is a pass threshold | There is no production copy; real data is forbidden | A synthetic generator at an owner-named size (for example 5 years of one practice); duration and lock time recorded, no threshold unless the owner sets one |
| **D-7** | The previous-release fixture for "upgrade from a previous fixture version" | EP-66 acceptance | The last merged `main` before N013 (`8361b154`) as release N-1, with its published build kept as the fixture |
| **D-8** | Regression route: N013 is high-risk (migration path, deployment configuration, shared runtime) | HANDOFF_SCHEMA item 16 requires full regression for high-risk stories; the owner keeps integrated regression on hold | Focused proof plus target drills in this story, with the full regression recorded as `PENDING_RELEASE_CANDIDATE` (the N037-N042 pattern); the owner must confirm |

## 7. Implementation and verification sequence

Each slice ends with focused checks, then stops for the owner's Go before the next. Target work starts only after D-0, D-2 and D-3.

1. **S1, version truth:** unit tests for each version field and source; System Status API and client tests; a privacy test asserting the log has no secrets or PHI; a config-version forward-migration test.
2. **S2, upgrade command, local:** integration tests against Test-Data SQL on disposable databases:
   - happy-path upgrade;
   - a hash mismatch refuses before staging;
   - a missing or unverified backup refuses;
   - an incompatible minimum version refuses;
   - a seeded guarded-migration refusal stops the upgrade and reports "failed", and the database stays restorable;
   - rollback refused during MFA recovery;
   - idempotency: re-running a completed upgrade is a no-op and re-running a failed one resumes or refuses deterministically.
3. **S3, supervisor, local:** host tests with a stub child process returning 75, 0 and 1: restart, stop, and bounded restarts plus an alert.
4. **S4, installer, local dry parts:** idempotency of each provisioning step on Test-Data, and the refuse-not-overwrite rule as in `Install-PdfEngine.ps1`.
5. **Environment preparation (target):** build the clean VM from D-2, take a snapshot, stage the release artifacts and record.
6. **S6, drills on the target**, each with evidence captured by script, never by narrative:

| Acceptance (EP-66) | Check | Evidence | Failure and cleanup verified by |
|---|---|---|---|
| Clean install starts a healthy server | install on the clean snapshot; `/api/health`, System Status, `Invoke-ServerVerification.ps1`; L021 and L057 probes; the L074 inventory | SUMMARY.json, inventory hash, version JSON | revert to the snapshot; an interrupted install (process killed mid-step) is re-run and resumes or refuses, never leaving a half state |
| Upgrade from a previous fixture preserves data | install N-1 (D-7), seed synthetic data, upgrade, compare row counts and hashes of representative tables | before/after data digest, upgrade log | the checkpoint backup restores to an identical digest |
| A failed migration is not reported as successful | inject a guarded-migration refusal | System Status shows "failed" with recovery instructions; exit code non-zero | the verified-backup restore passes health checks; only then is "recovered" shown |
| Recovery path demonstrated | application-only rollback (health-checked), and restore from backup for a non-reversible migration; MFA-recovery refusal | logs and health results | each run from a fresh snapshot |
| System Status reports versions truthfully | compare the reported application, schema and config versions with the release record and `__EFMigrationsHistory` | JSON comparison | N/A |
| Service startup and restart (L062) | setup through the page leads to an automatic restart into Normal; injected exits 1 and 0 | the service event log and supervisor log | revert to the snapshot |
| L079 | upgrade of the D-6 synthetic database | duration and lock-time capture | revert to the snapshot |
| Command Center artifacts intact | `node --test tests/*.test.mjs` | test output | N/A |

7. **Package:** per EP-66 "When you finish" and HANDOFF_SCHEMA (implementation commit, evidence commit, ZIP), then stop at `AWAITING_REVIEW`. Raw logs stay private by neutral identifier and SHA-256.

## 8. Time estimate

Assumptions: D-0 to D-8 resolved as recommended; one clean target VM available to me with administrator rights; no MSI or code-signing work; two review rounds.

| Part | Hands-on effort | Notes |
|---|---|---|
| Implementation, S1-S5 | **8-13 working days** | S1 about 1 day; S2 3-5; S3 1-2; S4 2-4; S5 is folded into S2-S4 |
| Environment preparation | **1-3 working days** | clean VM, SQL Express, snapshots, artifact store and release record. More (+1-2 days) if the N002 VMs cannot be reused and a Windows Server image must be obtained. |
| Focused verification and target drills | **3-5 working days** | local tests run under 10 minutes per group; each target drill plus snapshot revert takes 0.5-1.5 h; L079 depends on the D-6 size (a large synthetic generation could add 0.5-1 day) |
| Review and packaging | **1-2 working days of my effort per round** (2 rounds expected) | the ZIP and evidence follow the established protocol |
| **Total hands-on** | **about 14-25 working days** | |

**Waiting time, not included above:**
- owner decisions D-0 to D-8;
- getting target access and an OS image or licence (unknown; could be days);
- review turnaround for each round.

**Effect of the uninspectable target:** if the target differs from the assumption (for example a domain-joined server, a different SQL edition, or no snapshot capability), environment preparation and the drills each grow by roughly 1-3 days. Without snapshots, cleanup must be scripted and itself verified.

The full backend regression (about 83 minutes, measured) and the integrated regression are **not** in this estimate (D-8).

## 9. Relationship to later work

- **ALV-N014** (security and privacy readiness), **ALV-N008** (production-candidate gate) and **Gate F** (including the clean-install and upgrade/recovery drill, EP line 4238) depend on N013 and stay on hold. This brief does not start them.
- Release certification, deployment, the accumulated chain and integrated regression stay outside this brief's execution scope.
- The existing final manual E2E obligations (ledger N37-3, N38-3, N39-3, N39-6, N42-3 and earlier rows) are preserved unchanged. D-0 decides whether that E2E runs before N013 or on an N013-installed build.
- A future managed-update story (ARCH section 4) must extend this work and update the Execution Plan before implementation.

## 10. Requested from the reviewer

1. Rule on D-0 (the entry condition) and D-8 (the regression route).
2. Approve, amend or reject the scope and exclusions (section 5), including taking on all seven carried obligations.
3. Rule on D-1 to D-7, or name who decides each.
4. Confirm the slice order and the stop-after-each-slice cadence.
5. Accept or adjust the time range and its assumptions.
