# ALV-N013 pre-implementation brief: review request R02

**Story:** ALV-N013 — Windows Installation, Upgrade, Schema Migration, and Rollback (Execution Plan v4, item 66)
**Status:** revised draft for independent review. Documentation only. No product, test, fixture, installer or deployment change has been made, and no VM was started, provisioned or changed.
**Inspected SHA:** `8361b154b5b1ee1fe8830821619e2f7193ce0487` (local `main` = `origin/main` after `git fetch` on 2026-12-20; the remote has not advanced since R01).
**Date:** 2026-12-20 · **Session:** CC-20261219-usk5
**Supersedes:** R01 (`REVIEW-REQUEST-R01.md`, kept unchanged beside this file).

**This revision grants no release clearance and no exception.** ALV-N013 implementation cannot begin until the owner has completed the final manual E2E and explicitly cleared the release transition (section 2).

---

## 0. What changed from R01, and why

| # | R01 said | R02 says | Why |
|---|---|---|---|
| C-1 | D-0: the owner may "rule that N013 may start before the final manual E2E" | Withdrawn. The release-entry rule is followed as written: the final manual E2E is completed and the release transition is cleared **before** N013 implementation (section 2) | EP-REL line 3717 and the owner's release order of 2026-12-17 already decide this; R01 should not have offered an exception |
| C-2 | D-8: record N013's full regression as `PENDING_RELEASE_CANDIDATE` "(the N037-N042 pattern)" | Withdrawn. N013 is high-risk and gets its own two-stage regression before it can be `COMPLETE` (section 3) | The deferred routes are limited to named stories (SCHEMA lines 26 and 88); the N038-N039 pattern was an owner release-order route for client-only stories, not authority for N013 |
| C-3 | "Hyper-V tooling is not available, so the target is unverified" | VirtualBox 7.2.8 **is** installed on this machine, with four registered VMs (section 4.1). Hyper-V's absence is only a local tooling fact; target availability is recorded separately | Read-only `VBoxManage list vms` / `showvminfo` this session |
| C-4 | D-2: recommend a fresh Windows Server 2022/2025 VM | Recommend a fresh, dedicated Windows 11 Pro (64-bit, workgroup) VM with SQL Server 2025 Express as the first supported target, matching the only verified deployment topology (N002 R06); Windows Server is an owner option, not the default (section 4.2) | Verified facts from N002 R06 evidence and the product reference (SQL Server Express for production) |
| C-5 | D-7: one fixture, `8361b154` as N-1 | Two fixtures: **F-1** the N-1 deployment at `8361b154` (app + config + DB), and **F-2** a migration-path database at the S2-G baseline migration 61, because `8361b154` already contains every guarded migration and the L079 migration, so an upgrade from F-1 alone would exercise none of them (section 5) | Migration list at the inspected SHA; the N028 S2-G rehearsal design |
| C-6 | L079: "a production-sized synthetic database at an owner-named size" | Concrete proposed volumes, a measurement method, Express's 10 GB limit, and a measured baseline first with any threshold left open (section 6) | The request; C-7 identifies the exact migration (`20261202171401_IndexRecallPlanAudit`) |
| C-7 | Estimate 14-25 hands-on days | 17-30 hands-on days, with machine time and waiting shown separately (section 9) | Adds the two fixtures, the L079 generator, and the Stage 2 cycle |
| C-8 | Final manual E2E "ledger N37-3, N38-3, N39-3, N39-6, N42-3 **and earlier rows**" | Exactly those five reworded rows apply on top of the existing manual E2E script; the ledger has no earlier manual E2E rows | `grep` of the ledger: seven mentions, all at lines 400-434 |

Everything else in R01 (current behaviour, slices S1-S6, exclusions, architecture rules) is carried forward and restated where it changed.

## 1. Sources (additions to R01 section 1)

| Ref | Source | Used for |
|---|---|---|
| EP-REL | `GPT Docs/Alveara_Dental_Execution_Plan_v4.md` line 3717 | the four release-entry conditions |
| EP-66 | the same file, lines 4043-4127 | scope, acceptance, required tests; "After implementation and all required tests/regressions pass, commit the implementation" |
| OWNER-ORDER | owner release order 2026-12-17, recorded at `.alveara/PROGRAM_REGRESSION_LEDGER.md` line 404 | pre-release stories, "then the integrated release candidate and the final manual E2E" |
| LEDGER-R26 | the same ledger, lines 371-400 | R26 coverage and the seven carried N013 obligations |
| LEDGER-PRE | the same ledger, lines 402-436 | N38-1..3, N42-1..3, N37-1..3, N39-1..6 |
| SCHEMA-16 | `.alveara/HANDOFF_SCHEMA.md` item 16 (line 204) | the risk-based cadence and high-risk definition |
| SCHEMA-2S | the same file, lines 66-75 | the two-stage conditional approval |
| SCHEMA-DEF | the same file, lines 26 and 86-94 | the deferred routes, limited to named stories |
| ARCH | `docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md` sections 2, 3, 5, 6, 7 | installer, privilege, supervisor, release record, recovery, status |
| REF | `GPT Docs/Alveara_Dental_Engineering_Product_Reference_v2.md` line 25 (SQL Server Express for production), lines 184 and 220 (REQ-020, local Windows server, offline LAN) | target constraints |
| N002-R06 | `.alveara/handoffs/ALV-N002/R06-evidence/DEMO_EVIDENCE.md` lines 7-18 and 79; R03 evidence line 31 | the verified deployment topology |
| S2-G | `docs/design/ALV-N028_STAGE1_CONTRACT.md` section 3.11 (lines 342-378); `scripts/stage2/Invoke-MigrationRehearsal.ps1`; `scripts/stage2/rehearsal/*.sql` | the reusable migration-path fixture |
| C-7 | `docs/design/ALV-N028_STAGE1_COVERAGE.md` lines 87 and 223-225 | the exact L079 migration and its residual |
| VBOX | `VBoxManage list vms` and `showvminfo --machinereadable` (read-only), 2026-12-20 | the local VM inventory |

## 2. Release-entry sequence (before N013 implementation)

### 2.1 What the records decide

- **EP-REL (line 3717):** release engineering (N013, N014, N008) "may not begin until": (1) the selected packages have closed; (2) ALV-N028 proves the chain and the consolidated release-candidate regression with no release-blocking exception; (3) owner-selected additional features are implemented and covered; (4) "the owner chooses the timing of one final manual E2E, completes it, and explicitly clears the release transition."
- **OWNER-ORDER (ledger line 404):** "ALV-N038, then ALV-N042, each with its own approved brief and closure; then the integrated release candidate and the final manual E2E." The later stories close "with `fullRegression: "PENDING_RELEASE_CANDIDATE"`: the integrated regression is owed by the later release candidate that contains **all** selected pre-release stories. ALV-N028's R26 regression of record does not cover them."
- ALV-N037 and ALV-N039 were then selected by the owner and closed under the same route (ledger lines 424, 430, 436).

### 2.2 R26's coverage versus what is still owed

| | Covered by R26 (candidate `72161ecd…`, STAGE2-R01 APPROVED) | Still owed by the release candidate |
|---|---|---|
| Scope | Everything up to and including ALV-N028: Stage 2 135/135, strict chain 209/209, backend 7,665 frozen cases, client C-1..C-5 (ledger 371-382) | The four stories merged after R26: N038 (PR #2), N042 (PR #3), N037 (PR #4), N039 Phases A and B (PR #5, PR #6) |
| Client | Vitest 3,025 in 235 files at R26 | N38-1, N42-1, N37-1, N39-1, N39-4: full Vitest, `tsc -b`, oxlint, production build, the mocked Playwright suite where it reaches the changed screens |
| Real backend | the full walkthrough set and the strict chain at R26 | N38-2, N42-2, N37-2, N39-2, N39-5: the named walkthroughs on the candidate's own build, every walkthrough that opens a sidebar group (N39-2), and the **accumulated chain**, including the changed stages 8 and 13 (N42-2), which are type- and lint-checked but never run |
| Backend | 7,665 cases | No backend code changed in N038-N039 (all four are recorded as client-only), but the "integrated regression" is owed on the candidate as a whole |
| Manual | none | the final manual E2E: the existing script plus the reworded rows N38-3, N42-3, N37-3, N39-3 and N39-6, including the **actual 200 % browser zoom** checks (N39-3 item 1, N39-6 item 1) and the screen-reader and 390 px keyboard checks (N39-6 item 3, N42-3 item 8, N37-3 item 7) |

**Current candidate.** No release candidate has been frozen since R26. The natural candidate is `origin/main` = `8361b154`, which contains all five merged pre-release changes and nothing else. It becomes the candidate only when the owner confirms the final feature scope and a freeze record names it.

### 2.3 The sequence the records imply

1. **Owner confirms the final pre-release feature scope** (OWNER-ORDER: "After the owner confirms the final feature scope"). ALV-N039 Patient Summary and the Clinical notes count are DEFERRED; nothing else is open.
2. **Freeze the integrated release candidate** (`8361b154`, or a later SHA if scope changes) with a freeze record and a frozen regression contract.
3. **Run the accumulated chain and the integrated regression** on that candidate and discharge N38-1/2, N42-1/2, N37-1/2, N39-1/2 and N39-4/5.
4. **The owner chooses the timing of the final manual E2E and completes it** on that candidate's build (N38-3, N42-3, N37-3, N39-3, N39-6 plus the existing script).
5. **The owner explicitly clears the release transition.**
6. Only then: ALV-N013 implementation (this brief, once approved), followed by ALV-N014, ALV-N008 and Gate F.

### 2.4 Ordering points the records leave to the owner

- **O-1. Regression contract for step 3.** The records say "the accumulated chain and the integrated regression" but freeze no contract. The owner decides between: (a) a full R26-style Stage 2 (about 4 h 10 min of machine time on R26: window 1 2 h 38 min, window 2 1 h 30 min); or (b) a scoped contract covering the owed client gates, the named walkthroughs and the full chain, with a written reason why backend batches are not re-run for client-only changes. The records do not choose.
- **O-2. Order of steps 3 and 4.** OWNER-ORDER lists the candidate before the manual E2E, and EP-REL makes the manual E2E the last entry condition; neither says the E2E must wait for a **passing** step 3. I recommend that the E2E runs only on a candidate whose step 3 passed, so that it is not repeated after a fix.
- **O-3. Where the manual E2E runs.** On the candidate's normal published build on the dev machine, as for earlier walkthroughs. It cannot run on an N013-installed build, because N013 is not allowed to start yet. (R01's alternative is withdrawn, C-1.)

This brief does not run, freeze or schedule any of steps 1-5.

## 3. N013's own regression and handoff

### 3.1 The rules

- **SCHEMA-16 (line 204):** "Run the full regression before every high-risk story handoff." High-risk "includes a migration/schema change; … backup/restore; … shared middleware/runtime configuration; production build/deployment configuration; or test infrastructure." N013 touches all of these.
- **The same item, later:** "At every quality gate, release, or declared milestone, the full regression … uses the two-stage protocol in Section 4 … Future story prompts must use the same sequence rather than requiring broad regression before initial handoff."
- **SCHEMA-2S (line 68):** "Use this flow for every future story, milestone, release, and gate that requires expensive broad regression after `ALV-010-C01`."
- **EP-66:** "After implementation and all required tests/regressions pass, commit the implementation".
- **SCHEMA-DEF (lines 26, 88):** `DEFERRED_TO_ALV-N028` applies only to the named stories; ALV-N013 is not among them. `PENDING_RELEASE_CANDIDATE` exists only in the owner's release-order route for the pre-release stories (ledger line 404), not in the schema.

### 3.2 Reconciliation

- N013 is high-risk, so a full regression is **required** before `COMPLETE`. No deferral applies, and neither N028's deferral route nor the pre-release `PENDING_RELEASE_CANDIDATE` route is authority to defer it.
- The full regression is expensive, so SCHEMA-2S governs its **timing**: Stage 1 reviews the focused evidence and a frozen Stage 2 contract; Stage 2 runs only after `APPROVED_PENDING_REGRESSION`, on a commit equivalent to the Stage 1 closure commit.
- EP-66's "all required tests/regressions pass" before the implementation commit is read as the Stage 1 focused set; the broad regression follows under SCHEMA-2S. SCHEMA item 16 explicitly tells future story prompts to use this sequence "rather than requiring broad regression before initial handoff".
- **Decision R-1 (reviewer):** confirm the two-stage route for N013. The only alternative the schema allows is single-stage, which a reviewer may require "only when broad regression itself is necessary to prove a specific acceptance criterion". I do not see such a criterion: every N013 acceptance item is proven by focused tests and target drills.

### 3.3 Stage 1 package (first review)

- **Focused local tests**, each group under 10 minutes:
  - S1: version sources, schema/config version, upgrade log privacy, config forward migration;
  - S2: upgrade command integration tests on disposable Test-Data databases, covering happy path, hash mismatch, missing or unverified backup, incompatible version, guarded refusal, MFA-recovery refusal and idempotency;
  - S3: supervisor tests with a stub child returning 75, 0 and 1;
  - S4: the idempotency of each provisioning step;
  - the backup-prerequisite integration test (ALV-N004);
  - the startup-mode tests that already exist;
  - repository checks (`node --test …`, about 137 s);
  - client tests for the System Status changes.
- **Changed-subsystem regression:** the full backup/restore, setup/startup-mode and System Status test classes; the S2-G rehearsal (`Invoke-MigrationRehearsal.ps1`), re-run unchanged as the control that the migration set still upgrades.
- **Installed-target drills D1-D9** (section 7), with their evidence and cleanup proofs.
- **TEST_RESULTS.md** states the cadence classification ("high-risk; full regression PENDING Stage 2") and freezes the Stage 2 contract.

### 3.4 Stage 2 contract (proposed, frozen in Stage 1)

- The full backend suite (all batches, as in R26), full Vitest, `tsc -b`, oxlint, production build, the mocked Playwright suite and repository checks.
- The real-backend walkthroughs: the set from R26, including `practice-setup-wizard-real-backend` and `practice-setup-wizard-resume-real-backend`, plus the mocked `system-status` specs touched by S1.
- **The accumulated chain**, because N013 changes startup, hosting and the configuration model that the chain host uses.
- Machine time: about 4-5 h, based on R26's two windows (4 h 10 min). It needs the owner's explicit Go under the test-run rule.
- **Not** in Stage 2: the target drills (they are Stage 1 acceptance evidence). A drill re-run is required only if the Stage 2 equivalence check fails.

### 3.5 What must pass before closure

1. Stage 1 review returns `APPROVED_PENDING_REGRESSION`, recorded by a closure-only commit; status becomes `AWAITING_REGRESSION`.
2. The equivalence check: the diff from the implementation commit contains only the review artifact, `EXECUTION_STATUS.json` and `BUILD_STATE.md` (SCHEMA-2S step 3).
3. Every frozen Stage 2 check passes, followed by the regression evidence commit with `fullRegression: "PASSED"`.
4. The final review returns `APPROVED`, followed by the approval closure, setting `COMPLETE` with `releaseCertified: false`.

A Stage 2 product failure means `CHANGES_REQUIRED` and a new attempt. An environment-only failure means `BLOCKED`, and the unchanged contract is re-run.

## 4. Deployment target

### 4.1 Verified facts

| Fact | Source |
|---|---|
| The product's database engine is SQL Server Express for production | REF line 25 ("Discussed and confirmed with the product owner") |
| The deployment model is a local Windows server with LAN clients and no public-internet dependency | REF lines 184, 220, 260 (REQ-020) |
| The only proven deployment topology (N002 R06) is a **VirtualBox** Windows VM, guest OS reported as `Microsoft Windows 10.0.26200 X64` (a Windows 11 build), machine name `<N002 VM computer name>`, running .NET 10 and **SQL Server 2025 Express** with Mixed Mode authentication, a local service account `svc-alveara-api`, and a SQL login `alveara_app_login` (`db_datareader` + `db_datawriter`); the database was migrated by a Windows-authenticated administrator | N002-R06 lines 7-18; N002 R03 evidence line 31 |
| N002 R06 explicitly left "service-account provisioning automation, and SQL Server edition/licensing" to ALV-N013/N014 | N002-R06 line 79 |
| No domain or Active Directory appears in any N002 evidence; the VMs used local accounts | N002 evidence (no domain references found) |
| This machine has **VirtualBox 7.2.8** with four registered VMs, all powered off: `Windows 11 VM` (Windows 11 64-bit, 6 GB, 4 vCPU, NAT, **no snapshot**); `Sifra-VM-01` and `Sifra-VM-02` (Windows 11 64-bit, each with a `CleanImage` snapshot); `HAVM` (Oracle Linux) | VBOX, read-only |
| Hyper-V tooling (`Get-VM`) is not available on this machine | R01 (a local tooling fact only) |
| Dev and test run SQL Server 2025 Express (`.\SQLEXPRESS`) on Windows 11 Pro | repository environment map; this machine |

### 4.2 Not verified (assumptions), and the recommendation

- **Unverified:**
  - whether `Windows 11 VM` is the N002 server VM; the name differs from `<N002 VM computer name>`, which is the guest computer name;
  - what is installed on it;
  - whether its Windows licence or evaluation period is still valid;
  - who owns the `Sifra-*` VMs. Their name suggests another project; they are **not** proposed for use.
- **No practice target is defined.** The records name no customer OS version, SQL edition beyond "Express", domain policy or hardware.
- **Recommended first supported target (proposed, owner decision T-1):**
  - a **new, dedicated VirtualBox VM**: Windows 11 Pro 64-bit (current release), workgroup, local administrator, 4 vCPU, 8 GB RAM, about 80 GB disk;
  - SQL Server 2025 Express installed by the drill preparation, Windows authentication only, with no Mixed Mode unless decision D-4 chooses a SQL login;
  - nothing else installed: no .NET SDK, no VC++ runtime, no Git, and no network shares;
  - a VirtualBox snapshot `clean-os` before SQL, `clean-sql` after SQL, and `F-1-installed` after the N-1 fixture (section 5); every drill starts from a named snapshot and ends with a restore to it.
- **Why not reuse `Windows 11 VM`:** it has no snapshot and an unknown install state (it likely carries the .NET SDK and SQL from N002), so it cannot prove a clean install or the absence of the VC++ runtime (L057).
- **Windows Server 2022/2025** is a valid **additional** target if the owner intends to support practices running a server OS. It would add one more clean-install drill (about 0.5-1 day) and an evaluation image. It is not the default, because the only verified topology and the dev/test platform are Windows 11.
- **Target availability (separate from tooling):** the hardware and VirtualBox exist. What is not yet available is a Windows 11 installation image and a licence or evaluation acceptance for a new VM, and the SQL Server 2025 Express installer staged offline. These are waiting items (section 9).

## 5. Previous-version fixtures

### 5.1 Why `8361b154` alone is not enough

`8361b154` already contains all 106 migrations, including every guarded migration carried to N013:
- L037 `20261117180509_AddTypedClearanceDocumentAndPerioDiagnosisLinks`;
- L042 `20261118143203_AddTreatmentPlanItemAppointmentLinks`;
- L046 `20261119034014_AddReceiptReplacementAndPayerEligibility`;
- L050 `20261119222212_RestoreAppointmentRetiredRecordGuard`;
- L054 `20261121172403_AddDocumentClassificationAndManageDocuments`;
- L065 `20261125183354_AddSetupTokenPurpose`;
- L084, the six N027 migrations;
- the L079 migration `20261202171401_IndexRecallPlanAudit`.

An upgrade from an `8361b154` deployment to the N013 build therefore applies only N013's own migrations, if any. It proves the realistic "last build → first installer release" path, but none of the guarded migration paths.

### 5.2 F-1 — the N-1 deployment (`8361b154`)

- **Purpose:** EP-66 acceptance "a test upgrade from a previous fixture version migrates schema/config and preserves representative data", for both application and configuration.
- **Assembly:** there is no installer at `8361b154`, so a fixture-build script (written in S6, versioned under test tooling, not product code) reproduces the N002 R06 manual topology on the `clean-sql` snapshot:
  1. `dotnet publish` of `8361b154`: Release, win-x64, self-contained, so that no .NET runtime is needed on the VM; its SHA-256 inventory is recorded.
  2. Database creation with explicit files and `READ_COMMITTED_SNAPSHOT ON`, as in `Initialize-DevDatabase.ps1`.
  3. Migration to head 106 with an EF migration bundle built from `8361b154`, run by the local administrator.
  4. The least-privilege identity, the storage ACLs, the PDF engine through `Install-PdfEngine.ps1`, and the VC++ runtime installed by hand.
  5. Running the app in a restart loop under the service account, `appsettings` as at `8361b154`, and completing setup through the setup-token flow.
  6. A synthetic seed through the API: patients, appointments, a treatment plan, billing with receipts, documents with blobs, follow-ups, prescriptions, audit history, an MFA-enrolled user and the backup catalogue.
- **Recorded:** the commit SHA; the publish inventory SHA-256; the last migration id (`20261213204153_RepairMergeGuardDrift`); the `__EFMigrationsHistory` count (106); the `appsettings` hash with secrets excluded; the seed generator version and a seed digest (row counts plus per-table content hashes over the stable columns, as in S2-G's `snapshot.sql`); and blob SHA-256 values.
- **A synthetic N-1 release record** is written for it, so that the upgrade tool's compatibility check has a "from" version. **Decision F-a (owner):** accept that F-1 is a reconstructed N-1 deployment rather than a shipped release.
- **Config:** `8361b154` has no configuration version. The upgrade must treat "no version" as v0 and migrate it forward; this is the "configuration migration" proof.
- **The upgrade must preserve:**
  - the seed digest and blob hashes;
  - the audit history;
  - users, roles and MFA enrolments;
  - the Deployment Administrator, so the upgraded app starts in `Normal`, not `Setup`;
  - the settings;
  - the backup catalogue;
  - the data-protection key ring;
  - the PDF engine.
- **Snapshot `F-1-installed`** is taken after seeding and reused by every upgrade drill.

### 5.3 F-2 — the migration-path database (S2-G baseline)

- **Purpose:** the installer upgrade path for L037-L084 and the L079 migration, plus the failed-migration drill.
- **Assembly:** reuse the reviewed S2-G design (contract section 3.11):
  - build a database at the baseline `20261029043602_AddReportBaselines` (61) with the N013 build's migration bundle targeted at that migration;
  - seed phase A (`phase-a-baseline.sql`), migrate to `20261211161237_AddLateArrivalAndNoShow` (103), seed phase B;
  - stop there.
- **Upgrade:** run the **N013 upgrade tool**, not `dotnet ef`, from that state to head. Then check:
  - `snapshot.sql` unchanged;
  - the 39 postconditions;
  - `schema-dump.sql` equal to a fresh head;
  - the app starting in `Normal`.
- **Recorded:** the S2-G expectation file hashes, the baseline and phase-B migration ids, and the snapshot digest.
- **Note:** F-2 is a database-only fixture: there were no released binaries at migration 61. That is acceptable because the guarded behaviour lives in the migrations. **Decision F-b (owner):** accept F-2 as the guarded-path fixture.

### 5.4 Drills kept distinct

| Drill | Fixture | Start snapshot | Proves |
|---|---|---|---|
| Clean install | none | `clean-sql` (and `clean-os` for the SQL-absent refusal) | installer provisioning, L021, L057, L062, L074 |
| Upgrade from N-1 | F-1 | `F-1-installed` | app + config + schema upgrade, data preserved |
| Guarded migration path | F-2 | `clean-sql` + F-2 restore | L037-L084 through the tool |
| Failed migration and restore | F-2 with a seeded refusal (for example a 101-unit audit value that trips 51312) | same | "failed" reported, evidence kept, verified-backup restore |
| App-only rollback | F-1 upgraded | after the upgrade drill | health-checked binary and config rollback; the MFA-recovery refusal |
| Repeat upgrade | F-1 upgraded | same | re-running a completed upgrade is a no-op |
| L079 timing | F-3 (section 6) | `clean-sql` + F-3 restore | duration and lock time |

## 6. L079 timing drill

### 6.1 What drives the work

- L079's migration `20261202171401_IndexRecallPlanAudit`:
  - converts `AuditLogEntries.EntityType` and `EventType` from `nvarchar(max)` to `nvarchar(100)`, keeping each column's collation;
  - runs a preflight scan (51312) and a collation guard (51313);
  - creates `IX_AuditLogEntries_EntityType_Target_EventType_Time`.
- Its cost grows with the `AuditLogEntries` row count: a full scan, a column rewrite and an index build.
- The other size-of-data migrations after baseline 61 that the F-3 upgrade will also time are the patient MRN backfill and normalisation (`Patients`) and the history-record sequence backfill (`AddHistoryRecordSequence`). The exact list is extracted in S6 from the migration bodies (any `UPDATE`, `ALTER COLUMN` or index creation on a populated table), not assumed.

### 6.2 Proposed synthetic volumes (F-3)

The proposal represents a busy single practice over about 10 years.

| Table | Proposed rows | Reason |
|---|---|---|
| `AuditLogEntries` | 8,000,000 | the L079 driver; a realistic mix of entity and event types, plus 1 % of values at exactly 100 code units |
| `Patients` | 40,000 | MRN and normalisation backfills |
| `Appointments` | 400,000 | history and guard joins |
| history records (the table `AddHistoryRecordSequence` sequences) | 1,500,000 | sequence backfill |
| billing (ledger, payments, receipts) | 600,000 | receipt replacement and guard scans |
| notifications | 500,000 | visibility default |
| documents (metadata only; small synthetic blobs) | 50,000 rows / 1 GB of blobs | classification migration |

- **SQL Server Express limit.** Express caps each database's data at **10 GB**. The F-3 data size is targeted at about 6-7 GB, measured after generation, leaving headroom for the index build. A practice database near 10 GB is out of Express's range regardless of N013, and the brief records that as a sizing note for N014/N008.
- **Generation:** set-based T-SQL inserts at the F-2 baseline schema (61), with fixed seeds for reproducibility, run once per F-3 build. A backup of the generated F-3 is kept privately and restored per drill.

### 6.3 Measurement method

- The app is stopped during the upgrade (ARCH section 3), so "lock time" means how long the upgrade holds blocking locks on the affected tables, which bounds the maintenance window.
- **Total and per-migration duration:** the upgrade tool logs UTC start and end for each migration from EF's migration events. Total time runs from the start of "stop service" to "health check passed".
- **Lock duration:**
  - a probe connection runs `SET LOCK_TIMEOUT 0; SELECT TOP (1) 1 FROM dbo.AuditLogEntries WITH (READCOMMITTEDLOCK)` and the same on `Patients`, every 500 ms, logging each blocked interval;
  - an Extended Events session filtered to the database captures `lock_acquired` and `lock_released` for `Sch-M` and `X` object locks (or the lighter `lock_escalation` plus a `sys.dm_tran_locks` sample every 250 ms if the XE volume is too high).
  - The longest continuous blocked interval per table is the reported lock time.
- **Also recorded:**
  - transaction log growth and peak tempdb use;
  - the database data size before and after;
  - the VM's vCPU, RAM, disk type and host load (with the host otherwise idle);
  - the SQL edition and build.
- **Kept:**
  - a privacy-safe timing JSON: per-migration duration, blocked intervals, sizes, environment;
  - the XE summary;
  - the F-3 generator version and digest.
- Raw XE files stay private by identifier and SHA-256, as for the other evidence.

### 6.4 Baseline versus threshold

- **Recommendation: a measured baseline**, not a pass threshold, for this story. There is no production data, and the VM is not a practice server, so any threshold set now would be arbitrary. The measurement becomes the input for an owner-set maintenance-window rule.
- **Open decision L-1 (owner):**
  - the size in 6.2 (or another);
  - whether to set a provisional maintenance-window threshold later, for example "the upgrade of F-3 completes within 60 minutes";
  - who sets it.

  Until the owner sets one, the drill passes only on "completed, measured, recorded, data preserved"; **no duration or lock value is a pass criterion.**

## 7. The seven carried obligations and the target drills

| Id | Existing evidence | Gap on an installed target | Acceptance check (drill) | Recovery / cleanup evidence |
|---|---|---|---|---|
| **L021** SkiaSharp native assets | `ImageDerivativePipeline` tests on dev; R26 | `libSkiaSharp.dll` present and loading under the service identity on a VM with no SDK | D1 clean install: the inventory lists the asset; a post-install probe renders one derivative under `svc` identity. Negative control on a copy: asset removed → the probe fails and the install reports not ready | snapshot restore to `clean-sql`; the restored state is proven by `Get-ChildItem` of the install root (absent) and SQL (no database) |
| **L057** production PDF engine | `Install-PdfEngine.ps1` (Dev/Test); R26 Test-Data manifest check | VC++ runtime installed by the installer; engine and fonts at the production data root; readiness | D1: the VC++ runtime is absent before (registry check), present after; the engine and fonts match `build/pdf-engine.manifest.json`; System Status shows PDF ready; one statement PDF renders. D1-neg: a tampered engine hash → install refuses, nothing staged | snapshot restore; the refusal run is proven to leave no install root or database |
| **L062** installed supervisor and exit 75 | S20-S22; `RestartLoop.ps1` in S2-W/S2-X | Proof on a real Windows service | D2: setup through the page leads to an automatic restart into `Normal` with no operator step; injected exit 1 leads to bounded restarts plus an alert (event log entry); exit 0 stays stopped | service event log and supervisor log captured; restore |
| **L074** `runtimes/` inventory | N028 P-3 publish inventory | Installed tree = release record | D1: the installed-tree SHA-256 inventory equals the release record; no extra or missing `runtimes/` file | none needed (read-only) |
| **L037, L042, L046, L050, L054, L065, L084** guarded installer paths | migration tests; S2-G (via `dotnet ef`) | The **upgrade tool** applying them on a populated old database, and reporting refusals truthfully | D4: F-2 upgrade through the tool, checking S2-G's snapshot, the 39 postconditions and schema equality. D5: a seeded refusal → the tool reports "failed", exit non-zero, System Status shows recovery instructions | D5: restore from the verified checkpoint backup taken by the tool; the digest equals the pre-upgrade digest; health passes; only then "recovered" |
| **N033 4.7** MFA-recovery rollback rule | migration `Down` guard and its test | The tool and the runbook refusing an app rollback during MFA recovery | D6: with an account in MFA recovery on upgraded F-1, the rollback command refuses and reports counts only (no names). Positive control after clearing → rollback proceeds and is health-checked | restore to `F-1-installed` |
| **L079** production-sized timing | Up-Down-Up tests; S2-G (about 90 s on a small copy) | Measurement at size | D8 (section 6) | restore; F-3 kept privately |

**Other drills:**
- **D3, the N-1 upgrade:** F-1 is upgraded, then the digest, blobs, `Normal` mode, versions and the config v0 → v1 change are checked.
- **D7, interrupted install and repeat upgrade:**
  - the installer is killed mid-provisioning and re-run, and must resume or refuse with no half state;
  - a completed upgrade is re-run, and must be a no-op;
  - the service is started against a schema that is too new or too old, and the app must refuse into `UpgradeRequired` or an incompatibility state.
- **D9, server verification:** `Invoke-ServerVerification.ps1`, plus System Status versions compared with the release record and `__EFMigrationsHistory`.

**"Command Center artifacts intact"** is checked locally with the repository checks.

## 8. Slices, prerequisites and decisions

### 8.1 Slices

Unchanged from R01. Each slice ends with focused checks and stops for the owner's Go.

| Slice | Content | Prerequisites |
|---|---|---|
| S1 version truth | one informational-version source; schema, config, pending, last-result fields; privacy-safe log | release clearance (section 2) |
| S2 upgrade command | verify hash against the release record, compatibility, backup checkpoint, stop, swap, migrate, start, health, true result, recovery, MFA check | D-4 privilege, D-5 release record |
| S3 supervisor | CR-8 policy as a Windows service | D-3 |
| S4 installer | provisioning, VC++ runtime, PDF engine, `runtimes/`, service registration, setup token | D-1, D-4 |
| S5 failure paths | folded into S2-S4 | as above |
| S6 fixtures and drills | F-1/F-2/F-3 builders (test tooling), D1-D9 | T-1 target, F-a, F-b, L-1 |

### 8.2 Recommended defaults (taken unless the owner decides otherwise)

- **D-1 installer:** a self-contained .NET console tool (`install`, `upgrade`, `rollback`, `verify`) plus a PowerShell bootstrap, with **no MSI or WiX/Inno**. This satisfies ARCH's "packaged, guided deployment" without a third-party build dependency. An MSI wrapper can come later with code signing (ARCH section 7).
- **D-3 supervisor:** a small .NET service host that runs the API as a child process and applies CR-8. It requires either `Microsoft.Extensions.Hosting.WindowsServices` or `System.ServiceProcess.ServiceController`. Neither is referenced today (the `.csproj` files were checked), so **it is a new first-party Microsoft package and needs owner approval** under the dependency rule. SCM recovery actions alone cannot distinguish exit codes (ACCT 16.5), so they are not an alternative.
- **D-4 privilege separation:**
  - the installer and upgrade tool run elevated as a local administrator, using a **Windows-authenticated** sysadmin connection that is never stored;
  - the runtime uses a dedicated local service account mapped to a Windows-authenticated database user (`db_datareader` + `db_datawriter` + EXECUTE where needed), so that **no SQL password is stored** and Mixed Mode is not required;
  - this differs from N002 R06, which used a SQL login. ARCH requires only that the app never keeps create or alter rights.
- **D-5 release record:** a JSON record per release (version, package SHA-256, minimum prior version, migration list and class, config version, PDF-engine manifest hash), committed and reviewed in Git like `build/pdf-engine.manifest.json`. The operator supplies the record file and its SHA-256, published through the owner-controlled channel, and the tool refuses on a mismatch. The record cannot travel only inside the package it verifies.

### 8.3 Decisions still open (material only)

| # | Decision | Owner of the decision | Blocks |
|---|---|---|---|
| **E-1** | Final pre-release feature scope; freeze the candidate; O-1 regression contract; O-2 order; then the final manual E2E and **explicit release-transition clearance** | owner | all N013 implementation |
| **R-1** | Confirm the two-stage route for N013 (section 3) and the Stage 2 contract shape, including the chain | reviewer / owner | the Stage 1 package |
| **T-1** | Supported target(s): Windows 11 Pro workgroup + SQL Server 2025 Express (recommended); add Windows Server? The source of the OS image and licence or evaluation | owner | S6, environment preparation |
| **D-3** | Approve the Microsoft service-hosting package | owner | S3 |
| **D-4** | Windows authentication for the runtime identity (recommended) vs a SQL login as in N002 | owner | S2, S4 |
| **D-5** | The release-record channel (where the operator gets the record and its hash) | owner | S2 |
| **F-a / F-b** | Accept the reconstructed N-1 fixture F-1 and the database-only F-2 | owner / reviewer | S6 |
| **L-1** | F-3 size; whether a maintenance-window threshold is set later, and by whom | owner | D8 |

D-1 needs a decision only if the owner wants an MSI now (that would add WiX as a new dependency and about 3-5 days).

## 9. Revised estimate

Assumptions:
- release clearance is given;
- the decisions resolve as recommended;
- one new VirtualBox VM on this machine;
- no MSI or code signing;
- two Stage 1 review rounds and one Stage 2 run with one final review.

| Part | Hands-on effort | Change from R01 |
|---|---|---|
| Implementation S1-S5 | 8-13 days | unchanged |
| Fixture and drill tooling (F-1 builder, F-2 reuse of S2-G, F-3 generator, the timing probe, drill scripts) | 2-4 days | new |
| Environment preparation (VM, SQL Express, snapshots, offline installers, release records) | 1-2 days | was 1-3; VirtualBox already exists |
| Stage 1 focused verification and drills D1-D9 | 3-5 days | unchanged; each drill plus restore takes about 0.5-1.5 h |
| Stage 1 packaging and two review rounds | 2-4 days | was 1-2 per round |
| Stage 2 freeze, supervision, regression package, final review fixes | 1-2 days | new (R01 excluded it) |
| **Total hands-on** | **about 17-30 working days** | was 14-25 |

**Machine time, not included above:**
- the Stage 2 run, about 4-5 h, extrapolated from R26's 4 h 10 min;
- the F-3 generation, about 0.5-2 h;
- each L079 run, about 0.5-2 h at the proposed size;
- the S2-G control, about 2 min;
- focused groups under 10 minutes each.

**Waiting, not included above:**
- the whole pre-N013 sequence (section 2), including the release-candidate regression and the owner's manual E2E;
- the owner's decisions;
- obtaining the Windows image and licence or evaluation;
- review turnaround for each round.

**What could move the estimate materially:**
- a Windows Server target in addition to Windows 11: +0.5-1 day of preparation and +0.5-1 day of drills;
- an MSI with WiX: +3-5 days;
- the SQL-login identity instead of Windows authentication: about neutral, with password-storage and rotation handling instead;
- a Stage 2 failure: a new attempt and a re-run of 4-5 h, plus 1-3 days;
- an F-3 near Express's 10 GB cap or a slow VM disk: longer L079 runs;
- a domain-joined target: +1-3 days (gMSA, policy);
- an owner-set L079 threshold that the measurement misses: a design change to the migration, outside this estimate.

## 10. Relationship to later work

- ALV-N014, ALV-N008 and Gate F (including its clean-install and upgrade/recovery drill, EP line 4238) depend on N013 and stay on hold.
- Release certification and deployment to a practice stay outside N013.
- The pre-N013 release-candidate chain, integrated regression and final manual E2E (section 2) are prerequisites, not N013 work.
- The final manual E2E obligations N38-3, N42-3, N37-3, N39-3 and N39-6, including both actual 200 % zoom checks, the screen-reader count check and the 390 px keyboard passes, are preserved unchanged.
- N013's own Stage 2 regression (section 3) is separate from the release-candidate regression and does not discharge or replace it.
- A future managed-update story (ARCH section 4) must extend this work through a plan amendment.

## 11. Requested from the reviewer

1. Confirm the release-entry sequence (section 2) and that this brief grants no exception; note O-1 and O-2 for the owner.
2. Rule on R-1: two-stage regression for N013, with the Stage 2 contract including the accumulated chain.
3. Accept or amend the target recommendation T-1, and the F-1/F-2/F-3 fixture design (F-a, F-b).
4. Accept the L079 method and "measured baseline, no threshold" (L-1).
5. Accept the defaults D-1, D-3, D-4 and D-5, or name who decides each.
6. Accept the revised estimate and its assumptions.
