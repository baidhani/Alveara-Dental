# ALV-N013 Update, Distribution, and Lifecycle Architecture

**Status:** Architecture direction recorded 2026-12-09.

**Sources:**
- **Installer and restart obligations:** these already exist in the ACCT brief (`docs/design/ACCT_PRE_IMPLEMENTATION_BRIEF.md`: owner answers Q2-Q4 and section 16.5, the ALV-N013 dependency contract CR-8) and in review `.alveara/reviews/ALV-N030/R02.md`.
- **Manual-update direction (sections 3-7):** recorded under the owner's documents Go of 2026-12-09. There is no separate earlier architecture approval.

**Primary implementation story:** ALV-N013 — Windows Installation, Upgrade, Schema Migration, and Rollback  
**Related work:** ACCT account bootstrap (ALV-N030); ALV-N004 backup/recovery; ALV-N014 security/privacy readiness; ALV-N008 production-candidate gate

## 1. Purpose

DentalKeep must be maintainable after first deployment without placing server-level database rights in the normal application process, silently changing a live database, or treating a failed upgrade as successful.

This document defines the architecture boundary for initial installation, later upgrade, and a future managed-update capability. It does not authorize automatic update delivery in the first release.

## 2. First-release deployment and upgrade contract

### Initial installation

The Windows installer is responsible for the privileged provisioning phase. It performs the packaged, guided deployment work; the operator is not expected to run an ad-hoc database script.

The installer must:

1. create the application database;
2. enable required database snapshot options;
3. apply approved migrations;
4. create/configure the ordinary least-privilege database identity for the application; and
5. start the normal application using only that least-privilege identity.

The running application must never retain database-create or server-level SQL rights merely to support future installation or upgrade.

### Bootstrap after database provisioning

Setup mode is available once the database is current (the installer has created and migrated it) and lasts until a Deployment Administrator exists. The ACCT setup-token flow then creates that account.

Setup mode is **not** a missing-database or pending-migration mode. A missing database, an incomplete installer run, or pending migrations is an installation/repair/upgrade condition owned by the installer.

The controlled restart follows Deployment Administrator creation, before normal routes and background services begin. The application signals it by exiting with code **75**. The installed supervisor treats exit code 75 as the controlled restart signal and restarts the service into normal mode with no operator step. Other exit codes follow the deployment recovery policy: code 0 is a deliberate stop; any other non-zero code is a crash, with a bounded restart count and an alert (ACCT brief section 16.5, CR-8). Proving this on the installed Windows service is an ALV-N013 acceptance obligation.

### Later upgrades

The application must detect pending migrations at startup and enter an **upgrade required** state. It must not automatically apply migrations merely because the process starts.

In upgrade-required state:

- normal application routes and background jobs remain unavailable;
- System Status presents truthful upgrade/recovery information to authorized administrators;
- the installer or dedicated upgrade command performs the approved upgrade after a verified backup checkpoint; and
- normal operation resumes only after the updated application and current schema pass health checks.

## 3. First-release update delivery

First release provides a safe, reproducible **manual update package** workflow:

1. An authorized operator obtains the approved release package from the chosen trusted distribution source.
2. The installer/upgrade tool verifies the package's SHA-256 against a trusted release record before staging it.
3. The authorized operator selects an installation or maintenance window.
4. The tool verifies a current backup, stops the application safely, applies application/configuration changes, applies migrations, restarts, and runs health checks.
5. It records a privacy-safe upgrade result in System Status and the upgrade log.

For an offline deployment, the same package, checked by SHA-256 against the trusted release record, can be carried to the server and applied locally. Package signing is not part of the first release; it stays deferred with managed updates (section 7). No patient data is sent to a release source or update service.

## 4. Future managed-update architecture

Automatic update discovery, download staging, and installation are deliberately deferred pending a separate owner-approved story. When authorized, that story must use this model:

```text
Local DentalKeep update agent
        ↓ checks only release metadata
Trusted release feed / artifact store
        ↓ signed manifest + version + hashes + release notes
Local staged package
        ↓ explicit approval and maintenance window
Installer / upgrade tool
        ↓ backup, upgrade, migration, restart, health checks
Updated DentalKeep server
```

### Roles

- The local update agent checks metadata and stages an already authorized package. It sends no patient data.
- A Practice Owner is the primary person who approves installation. The Deployment Administrator may do so while it remains available as an Administrator-equivalent deployment identity.
- Ordinary staff cannot approve, download, or install application updates.
- A future implementation must explicitly decide whether ordinary Administrators receive a narrowly scoped update-management permission.

### Release metadata

Each release must declare at minimum:

- application version;
- release notes;
- package identity, publisher signature and SHA-256 hash;
- minimum supported prior version;
- database/configuration migration requirement;
- migration class: no schema change, compatible/additive change, or recovery-required/non-reversible change; and
- required post-install health checks.

The concrete release feed, signing technology, artifact retention policy, and update-agent implementation remain decisions for the dedicated managed-update story. They are not silently selected by ALV-N013.

### Approval and installation

An available update may be shown in System Status. Installation is never silent:

- the authorized person reviews version, release notes, migration impact, and expected interruption;
- the package is verified before staging and again before installation;
- the person chooses Install now or a maintenance window;
- a verified backup precedes every database-changing update; and
- the process records the true final state rather than claiming success after a partial failure.

Critical security releases may be prominently flagged and may be automatically staged if a later owner decision permits it. They are still not automatically applied during normal clinic operation.

## 5. Recovery rules

| Update class | Recovery rule |
|---|---|
| Application/configuration-only hotfix | Restore prior binaries/configuration only after health checks prove the prior application is usable. |
| Compatible/additive schema migration | Follow the release-specific recovery plan; do not assume a database rollback is safe. |
| Non-reversible or data-changing migration | Stop, preserve evidence, and restore the verified backup when recovery is needed. Never invent a reversal. |

An application binary rollback is not represented as a successful recovery unless the restored application and database pass the required health checks.

## 6. Required first-release status information

System Status must ultimately report:

- installed application version;
- schema and configuration version;
- pending-upgrade state;
- last upgrade result and time;
- clear recovery instructions when an install or upgrade fails.

The upgrade-required state and the verified-backup requirement (sections 2 and 3) are first-release requirements. A separate System Status indicator showing whether a verified pre-upgrade backup was available is a **proposed follow-up**, not ALV-N013 acceptance scope.

Logs and status records must contain no passwords, setup tokens, connection strings, recovery keys, patient data, or other secrets.

## 7. Scope boundary

ALV-N013 implements the safe installer-led initial-install and manual-upgrade path required for first release.

The following are deferred until a separate approved managed-update story:

- periodic release-feed checks;
- background download/staging;
- release-feed hosting choice;
- code-signing or commercial distribution tooling;
- scheduled maintenance windows; and
- automated update installation.

The eventual managed-update story must retain all safeguards in this document and update the Execution Plan before implementation.

