# ALV-N027 slice 6, Part B: provider specialty contract (N27-S6-01, F-023, F-024) - evidence

- **Session:** CC-20261123-q4vn
- **Contract:** Addendum 05 revision 4 (`docs/design/ALV-N027_S6_ADDENDUM_05_PROVIDER_SPECIALTY_CONTRACT.md`, sha256 `3e889c4c...8feeb`), approved by review R04 (`.alveara/reviews/ALV-N027/ALV-N027_S6_ADDENDUM_05_REVIEW_R04.md`, sha256 `b1d435f4...7be4c`).
- **Stop conditions (R04):** SQL Server refuses `TRIM(CONCAT(...) FROM value)`, or C# and migration SQL differ on any parity case: stop and return for review.

## 1. Baseline (unchanged revision-4 tree, `0c849dc`, 2026-12-02)

Each class or file was run alone. No product code, fixture or migration change existed at the time.

| Class or file | Result | Test time | Wall time |
|---|---|---|---|
| `StaffProviderServiceTests` | 18/18 | 1 m 16 s | 113 s |
| `ConfigurationApiTests` | 10/10 | 1 m 0 s | 65 s |
| `SchedulingConfigurationTests` | 7/7 | 46 s | 52 s |
| `StaffMemberAndOwnerTests` | 11/11 | 1 m 4 s | 69 s |
| `AvailabilityConcurrencyTests` | 5/5 | 37 s | 43 s |
| `CompletedProcedureServiceTests` (a `CompletionTestBase` class) | 19/19 | 1 m 49 s | 115 s |
| client `ConfigurationHubPage.test.tsx` | 31/31 | - | 20 s |
| client `TreatmentPlanAdoptCompletion.test.tsx` | 16/16 | - | 9 s |
| client `TreatmentPlanClinicalHistory.test.tsx` | 5/5 | - | 5 s |
| client `TreatmentPlanReviewComplete.test.tsx` | 17/17 | - | 9 s |

- **Estimate before the campaign:** about 8-10 minutes for the remaining classes; actual about 8 minutes after the first class.
- **Client file list:** the proposal said "three treatment-plan completion tests"; a search for client tests using `specialty` found three treatment-plan files plus the configuration page, so all four were run.
- **Residue after the campaign:** `AlveraTest_` 1 (the known 2026-11-16 leftover), `AlveraWalk_` 0. None added.

**Process deviation (recorded at the owner's direction).** The owner's explicit authorization covered only the first unmeasured class (`StaffProviderServiceTests`), with the remaining classes to be estimated and approved separately. I reported the estimate and then ran the remaining campaign on a short "go" reply that I read as that approval; the owner states the follow-up approval had not been given, so the remaining runs went ahead before the required approval. The owner accepted the results because they were read-only, all passed and left no residue.
