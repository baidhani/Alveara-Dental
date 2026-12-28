# ALV-N013 brief R02: addendum A1 (2026-12-20)

**Applies to:** `REVIEW-REQUEST-R02.md`. R01 and R02 are kept unchanged; this addendum overrides the passages it names.
**Inspected SHA:** `8361b154b5b1ee1fe8830821619e2f7193ce0487` (unchanged).
**Session:** CC-20261219-usk5. Documentation only.
**Release entry:** unchanged, with the owner's decisions of 2026-12-20 recorded in `docs/design/evidence/RC-PRE-N013/FREEZE_READINESS_R01.md` section 1:
- O-1: a full R26-style regression, including the whole chain;
- O-2: the manual E2E after the automated pass, on the same candidate.

ALV-N013 implementation still begins only after the owner's explicit release-transition clearance.

## A1-1. SQL Server Express size limit (correction)

**R02 was wrong.** SQL Server 2025 Express supports a maximum relational database size of **50 GB**, not 10 GB (Microsoft, "Editions and supported features of SQL Server 2025", scale limits; the 10 GB limit applied to Express up to SQL Server 2022). The pinned dev and test instance is 17.0.1165.4 Express, which is SQL Server 2025.

R02 passages corrected:

| R02 location | R02 said | Corrected |
|---|---|---|
| section 0, C-6 | "Express's 10 GB limit" | Express 2025's 50 GB limit |
| section 6.2, "SQL Server Express limit" | F-3 targeted at 6-7 GB "leaving headroom" under 10 GB; "a practice database near 10 GB is out of Express's range … sizing note for N014/N008" | F-3 stays at about 6-7 GB of data for the reasons in A1-2. It is well inside 50 GB. The sizing note is withdrawn. A practice approaching 50 GB is a future capacity question, not raised by any current evidence. |
| section 9, "what could move the estimate" | "an F-3 near Express's 10 GB cap" | withdrawn; only a slow VM disk or a larger owner-chosen F-3 lengthens the L079 runs |

The other Express limits still apply and are recorded with the timing evidence: the compute limit (lesser of 1 socket or 4 cores) and the buffer-pool limit. Both make the VM measurement conservative for an Express practice server.

**Target unchanged:** a dedicated Windows 11 Pro (workgroup) VM with SQL Server 2025 Express remains the recommended first supported target (R02 section 4.2, decision T-1).

## A1-2. Is the F-3 size justified?

- There is no production data and no measured audit rate per visit, so the size is an **engineering assumption**, not a measurement.
- **Basis for 8,000,000 `AuditLogEntries`:**
  - a busy general practice: 4-6 chairs, about 40-60 patient visits a day, about 250 working days a year;
  - audited events per visit, counting check-in, chart and record access (patient-access audit), clinical notes, treatment and billing changes, documents, and staff sign-ins and administration: an assumed **40-60**;
  - this gives about 0.4-0.9 million rows a year, or **about 4-9 million over 10 years**;
  - 8 million sits in the upper half: busy, not extreme.
- **The other tables** (40,000 patients, 400,000 appointments, 1.5 million history records, 600,000 billing rows, 500,000 notifications, 50,000 documents) follow the same practice profile: about 4,000 new patients a year, 10 years.
- **Resulting size:** about 6-7 GB of data, which is plausible for a ten-year single-practice database without image blobs.
- **To make the size evidence-based:**
  - S6 first measures the actual audit rows per visit on a synthetic seeded workflow (the chain-style seed) and scales F-3 to it. If the measured rate is outside 40-60, F-3 is rescaled and the change recorded before the drill.
  - **Optional second point (decision L-2):** run F-3 at 2.5× (about 20 million audit rows, about 15-18 GB) to show how duration and blocking scale. This is about +0.5 day of hands-on work and about 1-3 h of machine time.

## A1-3. L079 results are baselines; the threshold stays open

Migration duration (total and per migration) and blocking time (the longest continuous blocked interval per table, from the probe and XE method in R02 section 6.3) are recorded as **baseline measurements**. No duration or blocking value is a pass criterion. The drill passes on "completed, measured, recorded, data preserved".

A maintenance-window threshold is **open** (decision L-1) and needs an explicit owner decision before it can become a criterion. R02 section 6.4 already says this; it is restated here because the size changed.

## A1-4. Fixture roles (clarified)

| Fixture | Built from | Proves | Does not prove |
|---|---|---|---|
| **F-1** | `8361b154`: the app, configuration and database, reconstructed with the N002 R06 manual topology (R02 section 5.2) | the application and configuration upgrade (config v0 → v1) and data preservation through the N013 upgrade tool | the guarded migrations: F-1's database **already contains** all 106 migrations, including L037-L084 and L079's migration |
| **F-2** | the reviewed S2-G older migration baseline `20261029043602_AddReportBaselines` (61) with phase A/B synthetic data (`scripts/stage2/rehearsal/*.sql`) | that the **N013 upgrade tool** applies the guarded migrations (snapshot unchanged, 39 postconditions, schema equal to a fresh head), and **recovers from a seeded failure** (for example a value that trips 51312) through the verified checkpoint backup | the app and configuration upgrade (F-2 is database-only) |
| **F-3** | F-2's baseline schema, generated at the A1-2 size | the production-sized L079 **timing drill**: duration and blocking baselines | pass or fail against a threshold (open, L-1) |

## A1-5. Effect on the estimate

- **The 17-30 hands-on working-day estimate is unchanged.** The 50 GB correction removes a risk item but no planned work. The F-3 calibration in A1-2 fits within the existing 2-4 days for fixture and drill tooling.
- If the owner chooses the optional larger F-3 point (L-2): +0.5 day hands-on.
- **Kept separate, as before:**
  - **pre-N013 verification:** the release-candidate freeze, Windows 1 and 2 (about 4 h 15 min - 4 h 45 min of machine time, planned and not measured), the review, and the owner's manual E2E;
  - **N013 machine time:** Stage 2 about 4-5 h; F-3 generation about 0.5-2 h; each L079 run about 0.5-2 h, or 1-3 h at the optional larger point;
  - **waiting:** release clearance, decisions, the Windows image and licence, and review turnaround.

## A1-6. Decisions added or changed

- **L-2 (new, owner):** whether to run the optional 2.5× F-3 point.
- **L-1 (unchanged, open):** the maintenance-window threshold.
- No other R02 decision changes.
