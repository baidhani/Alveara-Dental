# ALV-N027 slice 6 final verification: resume manifest (segment 2)

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-04
- **Status:** proposed. It becomes immutable once the owner confirms its SHA-256. It is then committed unchanged before the first segment-2 run.
- **The frozen manifest is unchanged.** `ALV-N027_S6_FINAL_VERIFICATION_MANIFEST.md`, SHA-256 `e1c0ce87…fcb5c8`, committed in `feda166`. Its commands, known-failure signatures (§8), presentation rule (§7) and stop rules (§9) apply to segment 2 unchanged, except where §5 below states otherwise.
- **Why a resume:** owner decision of 2026-12-04. Segment 1 stopped at B21 on U-092, and the repair is test-only. Segment 2 resumes from B21 and does not repeat B1–B20.

## 1. Segment 1, preserved as run

- **Tree:** `feda166`.
- **Started:** 2026-12-04 07:22:35 −06:00.
- **Stopped:** at 1,538 s, under stop rule 1.
- **Raw log:** `scratchpad\s6final\summary.txt` (session scratchpad), copied verbatim into the reconciliation §5 when it is written.

| # | Class | Result | Time |
|---|---|---|---|
| — | Build | ok | 17 s |
| B1 | `UnscheduledTreatmentJobTests` | 28/28 | 139 s |
| B2 | `SpecialtyCatalogueV1Tests` | 174/174 | 2 s |
| B3 | `CodeProviderSpecialtiesMigrationTests` | 25/25 | 114 s |
| B4 | `TransactionRollbackTests` | 2/2 | 22 s |
| B5 | `RealMigrationInventoryTests` | 5/5 | 3 s |
| B6 | `ProviderSpecialtyApiTests` | 4/4 | 36 s |
| B7 | `ProviderEligibilityTests` | 8/8 | 52 s |
| B8 | `StaffProviderServiceTests` | 18/18 | 83 s |
| B9 | `ConfigurationApiTests` | 10/10 | 60 s |
| B10 | `SchedulingConfigurationTests` | 7/7 | 46 s |
| B11 | `AvailabilityConcurrencyTests` | 5/5 | 38 s |
| B12 | `StaffMemberAndOwnerTests` | 11/11 | 63 s |
| B13 | `CompletedProcedureServiceTests` | 19/19 | 106 s |
| B14 | `CalendarBlockedTimeApiTests` | 23/23 | 113 s |
| B15 | `ProcedureCatalogApiTests` | 24/24 | 118 s |
| B16 | `ProcedureCatalogRulesTests` | 35/35 | 150 s |
| B17 | `PatientMergeServiceTests` | 20/20 | 128 s |
| B18 | `BillingDocumentServiceTests` | 19/19 | 111 s |
| B19 | `PracticeOwnerInvariantTests` | 14/14 | 77 s |
| B20 | `InactivateIdentifierPinTests` | 4/4 | 3 s |
| **B21** | **`StaffInactivationServiceTests`** | **7/9, failed: STOP (U-092)** | 53 s |

**The two B21 failures:**
- `When_the_login_is_the_last_administrator_nothing_changes_a_failure_is_recorded_and_the_alert_is_attempted` (line 164);
- `A_failing_alert_does_not_change_the_outcome_or_hide_the_failure_record` (line 194).

Both failed with `Assert.Equal() Failure: Strings differ`: expected `"staff_login_last_admin"`, actual `"staff_login_not_allowed"`.

## 2. The repair between the segments

- **Commit:** `718078b`, test-only.
- **Content:**
  - `StaffInactivationServiceTests` (2 tests) and `StaffInactivationAlertTests` (2 tests) expect `staff_login_not_allowed`, 403 and `AccountTargetNotAllowedException`. Their no-change, durable failure-record and alert assertions are unchanged.
  - One test is renamed to describe its case: `When_the_administrator_deactivates_their_own_profile_the_self_disable_refusal_changes_nothing_a_failure_is_recorded_and_the_alert_is_attempted`.
  - U-092 is recorded in `UNASSIGNED_FINDINGS.md`; PROGRESS.md gets an entry.
- **Pre-segment runs, each alone:**

| Class | Result | Time |
|---|---|---|
| `StaffInactivationServiceTests` | 9/9 | 58 s |
| `StaffInactivationAlertTests` | 4/4 | 40 s |
| `AccountSafetyTests` | 27/27 | 128 s |

## 3. Why B1–B20 still hold (checked 2026-12-04)

- **Files changed since segment 1 (`git diff --name-only feda166 718078b`):** exactly
  - `PROGRESS.md`;
  - `docs/stabilization/UNASSIGNED_FINDINGS.md`;
  - `src/Alveara.Api.Tests/StaffInactivationAlertTests.cs`;
  - `src/Alveara.Api.Tests/StaffInactivationServiceTests.cs`.
- **No product code** (`src/Alveara.Api`), no client code, no migration and no shared fixture changed. The two changed files are leaf test classes: no other test class inherits from or calls them.
- **Neither file is used by B1–B20.** The code and fixtures those classes compile and run against are byte-identical to segment 1.
- **The restart condition:** per the owner's rule, a change to shared fixtures or product code would require a full restart. Neither happened, so a resume is allowed.
- **This manifest's own commit adds only itself and a PROGRESS.md entry.** Before the first run, `git diff --name-only 718078b HEAD` must list exactly those two files.

## 4. Segment 2 runs (in this order)

**Backend:** one build of the test project, then each class alone, with the frozen manifest's command.

| # | Class | Estimate (source) |
|---|---|---|
| — | Build | ~20 s |
| B21 | `StaffInactivationServiceTests` | 58 s (pre-segment run) |
| B21a | `StaffInactivationAlertTests` (added: it holds two of the repaired tests) | 40 s (pre-segment run) |
| B22 | `PracticeConfigurationServiceTests` | ~130 s (not measured before) |
| B23 | `PatientEditTests` | ~90 s (not measured before) |
| B24 | `ProcedureCatalogLifecycleTests` | ~110 s (not measured before) |

**Then the remaining gates of the frozen manifest, unchanged:**
- walkthroughs W1–W8: commands, `-OutputVariable` names and the §7 presentation rule as frozen;
- the unfiltered chain (CH);
- the client checks K1–K4;
- the residue check R.

**Estimate:** about 450 s (backend) + 850 s (walkthroughs and chain) + 280 s (client), about 1,580 s or **26 minutes**.

## 5. Rules for segment 2

1. **Known failures, stops and residue:** frozen manifest §8 and stop rules 1–3 and 6 apply unchanged. U-092 is fixed, so a B21 or B21a failure is an unknown failure.
2. **Unmeasured classes (B22–B24):** frozen stop rule 4 applies, with the same limits (twice the estimate, or 5 minutes).
3. **Time cap (replaces frozen rule 5 for this segment):** if segment 2 passes **35 minutes**, stop at the next safe boundary and report. Segment 1's 26 minutes are not counted against it.
4. **The tree (replaces frozen rule 7 for this segment):**
   - Before the first run, `HEAD` must be this manifest's commit.
   - `git diff --name-only 718078b HEAD` must list only this manifest and PROGRESS.md.
   - At the start and between runs, `git status` may show only the two never-committed files.
   - Anything else: stop before the next run.
5. **If anything forces a code or fixture change during segment 2:** the segment stops. Resuming again needs the owner's decision, and a shared-fixture or product change means a full restart.
6. **Recording:** results of both segments are recorded in the reconciliation §5, segment 1 exactly as run (including the B21 failure) and segment 2 separately. Slice 6 is not marked closed.
