# ALV-N013 brief R02, addendum A2: owner decisions of 2026-12-20

Date: 2026-12-20. Session: CC-20261219-usk5. Status: DRAFT for independent review, uncommitted.

This addendum records the owner's decisions on the N013 open items. It leaves `REVIEW-REQUEST-R02.md` and `REVIEW-ADDENDUM-R02-A1.md` unchanged; where this text and R02 differ, this text wins. The pre-N013 regression decisions (FR-1 to FR-4) are recorded in `docs/design/evidence/RC-PRE-N013/PREFLIGHT_PREPARATION_R01.md`, which links here.

Nothing here starts N013. N013 implementation needs the owner's explicit release-transition clearance after the pre-N013 automated regression has passed, its evidence has been reviewed, and the owner's final manual E2E has run on the same candidate. N014, N008, Gate F and release work remain on hold.

## 1. Decisions

| Item | Owner decision (2026-12-20) | What changes in R02 |
|---|---|---|
| **D-1 installer** | **Inno Setup selected.** Installing the toolchain and implementing the installer are still on hold. | Replaces R02's default ("a .NET console tool plus a PowerShell bootstrap, no MSI or WiX/Inno"). See section 2. |
| **D-2 / T-1 test target** | Approved: a new, dedicated VirtualBox VM running Windows 11 Pro x64 (workgroup) and SQL Server 2025 Express, with named clean snapshots. Windows Server stays outside the first target. | Unchanged from R02 and A1. The Windows image, licence and prerequisites must be confirmed before provisioning (section 4). |
| **D-3 supervisor dependency** | **Still open.** The owner asked for one exact Microsoft package and version. | Section 3 gives the recommendation. Adding it needs separate approval. |
| **D-4 database identities** | Approved for the first target. A privileged Windows-authenticated identity does install and upgrade. A separate least-privilege Windows service identity runs the application. | Proof plan in section 5. |
| **D-5 trusted release record** | Approved: a small reviewed JSON record with the release version, package filename and SHA-256, and upgrade-compatibility information. It is distributed with its checksum through an owner-controlled channel that operators can reach independently of the package. | **Operational detail still to be named:** the exact channel or URL. |
| **D-7 / F-a, F-b upgrade fixtures** | Both approved. **F-1** = the reconstructed `8361b154` deployment, for the application and configuration upgrade and data preservation. **F-2** = the reviewed older S2-G synthetic database, to prove the N013 tool runs the guarded migrations and recovers from a seeded failure using its verified backup. | The two acceptance claims stay distinct: F-1 never stands in for the migration-recovery claim, and F-2 never stands in for the deployed-application upgrade claim. |
| **D-6 / L-1 F-3 timing drill** | Approved as a **baseline measurement**. Start from the proposed representative synthetic workload and calibrate audit volume against a representative workflow (A1 section 2). Record migration duration and blocking time. **No maintenance-window pass threshold is set.** | As A1. L-1 stays open as a threshold question, not a gate. |
| **L-2 larger-data drill** | **Deferred** for initial launch. Recorded as a later-release capacity follow-up; the 2.5x workload in A1 is its starting point. | A1's optional L-2 point is removed from N013 scope, and so is its +0.5 day. |
| **Estimate and checkpoints** | Provisional. Reassess for the Inno choice and the outstanding prerequisites. Keep machine runtime, pre-N013 verification and waiting time separate. N013 keeps its own two-stage review and full-regression requirement. | Section 6. |

## 2. D-1: what Inno Setup handles and what stays in the .NET tool

The rule: Inno owns **files, shortcuts, the Windows uninstall entry and handing over to the tool**. Every step that touches the database, the service's identity, a backup or a migration, or that must be retried, verified or rolled back, stays in the .NET upgrade and recovery tool. That tool is idempotent and testable without an installer. Inno never runs SQL and never decides whether an upgrade is safe.

| Concern | Inno Setup | .NET upgrade and recovery tool |
|---|---|---|
| Elevation | Requests administrator rights (`PrivilegesRequired=admin`) | Runs elevated, as started by Inno; refuses to run unelevated |
| Prerequisite checks | Windows 11 x64 check; detects the VC++ runtime and starts its redistributable when missing | Re-checks every prerequisite it depends on (SQL instance reachable, .NET payload present, PDF engine files) and refuses with a clear message |
| Files | Lays out the application, the PDF engine, `runtimes/` and the tool under Program Files; app data under ProgramData | Verifies the laid-out files against the release record's hashes before acting |
| Release record (D-5) | Carries the package; nothing else | Reads the separately obtained release record, checks the package SHA-256 and the upgrade-compatibility information, and refuses a mismatch |
| Install vs upgrade | Detects an existing installation by `AppId` and passes `install` or `upgrade` to the tool | Decides whether the upgrade is allowed (compatibility, version order); verified backup first, then guarded migrations, then verify |
| Service | Stops the service before replacing files and starts it after, by calling the tool | Registers the service and its least-privilege identity (D-4), sets SCM recovery, start and stop; idempotent on re-run |
| Database | Nothing | Provisioning, logins and grants (D-4), `ALLOW_SNAPSHOT_ISOLATION`, backup, migrations, post-migration checks |
| Failure | Shows the tool's exit message; on a failed tool step it does not report success | Restores from its verified backup (the F-2 claim), writes a recovery log, and exits non-zero with a classified error |
| Uninstall | Removes program files and shortcuts; calls the tool to stop and unregister the service | Leaves the database and backups untouched unless the operator explicitly asks otherwise |
| Setup token | Nothing | Generates and writes the first-run setup token, as R02 planned |

**Proposed pin:** Inno Setup **7.1.1**, the current stable release (dated 2026-10-28 on jrsoftware.org; 7.2.0 is a preview and must not be used). Build requirements for later approval:

- The Inno Setup 7.1.1 installer, with its SHA-256 recorded when it is downloaded. The compiler `ISCC.exe` is called from a build script with its full path; nothing assumes a global install.
- One reviewed `.iss` script in the repository; the version, package name and paths are passed as `/D` defines, never typed into the script.
- Builds on the Windows development machine; output named per the release record.
- **To verify before approval:** the Inno Setup 7 licence terms for commercial use, and from the 7.x release notes, anything that changes 64-bit install mode and signing settings. Code signing stays a later step (ARCH section 7); until then, an unsigned installer shows a SmartScreen warning, which the operator guide must state.

## 3. D-3: supervisor package recommendation (decision still open)

**Recommendation:** `Microsoft.Extensions.Hosting.WindowsServices` **10.0.12** (NuGet; confirmed listed 2026-12-20). It matches the API's `net10.0` target and the 10.0.12 servicing level of the Microsoft packages already referenced (`Microsoft.AspNetCore.OpenApi`, `Microsoft.EntityFrameworkCore.*`). 10.0.16 is the newest servicing release. Moving every Microsoft package to it together is a separate decision, not part of D-3.

How it supports the design:

- `UseWindowsService()` runs a .NET generic host as a real Windows service. The SCM's start and stop map to the host's lifetime, logging goes to the Windows event log, and the content root is the install folder.
- The supervisor is a `BackgroundService` in that host. It starts `Alveara.Api` as a **child process**, waits for it, and applies CR-8 to its exit code:
  - **75**: the API asks for a restart (`StartupMode.RestartRequestedExitCode`, already in `src/Alveara.Api/Architecture/Startup/StartupMode.cs`). The supervisor starts the child again at once, with no operator step.
  - **0**: the child stays stopped and the supervisor ends the service cleanly.
  - **Anything else**: bounded restarts with backoff, then an event-log alert and a stop.
- SCM recovery actions alone can't tell 75 from 1 (R02, ACCT 16.5). That is why a supervising process is needed, not just a package setting.

What the project would need to add, only after approval:

- a small new project (for example `src/Alveara.Supervisor`) with this one package reference, added to `src/Alveara.slnx`;
- the S3 tests with a stub child returning 75, 0 and 1;
- service registration of the supervisor (not the API) by the .NET tool, under the D-4 runtime identity;
- the L062 proof on the D-2 VM;
- its inclusion in the release record's file hashes.

The package pulls in `Microsoft.Extensions.Hosting` and the event-log logging provider transitively. Those are reviewed with the dependency request.

## 4. D-2: prerequisites to confirm before provisioning (later, not now)

- The Windows 11 Pro x64 image source and its version, and the licence or evaluation terms for a test VM.
- SQL Server 2025 Express installer and version; the VC++ runtime; VirtualBox 7.2.8, already installed.
- Host resources (memory, disk for snapshots plus the F-3 data).
- The snapshot names: for example `clean-os`, `clean-os-sql`, `f1-8361b154`, `f2-s2g`, `f3-workload`.

No VM is provisioned and no existing VM is touched by this addendum.

## 5. D-4: installed-target proof plan

On the D-2 VM, after an install and after an upgrade:

1. The runtime service identity performs the application's normal operations through the installed service: sign-in, a patient read and write, an audit write, a backup request where the design allows it.
2. The same identity is refused schema changes: `CREATE TABLE`, `ALTER TABLE` and `DROP` attempts are each refused by SQL Server, captured as evidence.
3. Install and upgrade run under the privileged identity only. The runtime identity's grants are listed and compared with the reviewed grant list.

## 6. Estimate reassessment (provisional)

R02 and A1 estimated **17-30 hands-on working days**. With Inno, and with L-2 deferred:

| Change | Effect |
|---|---|
| Inno `.iss` script, `/D` build wiring, upgrade detection by `AppId`, uninstall path, tests on the VM | +1.5 to +2.5 days |
| PowerShell bootstrap no longer needed | -0.5 day |
| L-2 deferred | 0 (A1's +0.5 day was never in the base) |
| Licence and signing checks for Inno 7 | +0.25 day |

**Provisional N013 hands-on estimate: 18-32 working days.** It still excludes the items below, which are listed separately as before:

- the pre-N013 regression and its preflight (see the preparation record);
- machine runtime (N013's own two-stage full regression, F-3 drill runs);
- waiting for reviews and owner decisions (D-3, the D-5 channel, FR-4).

Review checkpoints are unchanged: N013's own two-stage review, and the full regression required for a high-risk story.
