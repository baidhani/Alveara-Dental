# ALV-N036 R01: test results

Implementation `c8698d4` (step commits S0-S5b on `be49ccd`). Permission route: standing 10-minute rule (owner, 2026-12-10); every group was run with its expected duration under 10 minutes; the largest actual was R3, 9 m 52 s (R1-R5 held more cases than estimated because theories expand). Full logs in `docs/design/evidence/ALV-N036/` (ZIP `artifacts/evidence/`).

S0 (owner-verified before S1): EF model and creation-script hashes identical before and after the extraction; saved run 101/101 (`docs/design/evidence/ALV-N036/s0/`).

| Run | Scope | Result | Duration | Log SHA-256 |
|---|---|---|---|---|
| S1 run 1 | AppointmentReplacementTests, AppointmentReplacementPlanLinkTests, ReplaceFingerprintTests, AppointmentReplacementMigrationTests (new) | **28/30** - 2 test faults: the plan-link audit check read unordered audit rows with `.Last()` (now `Assert.Single` with `Contains`); the already-replaced case sent a stale row version, correctly refused as a concurrency conflict first (now reloads). No service change | 1 m 59 s | `3dea789f85ddaac8bfd9334def756eacfb1fd2da26ba95414acf1038b52ad4c9` |
| S1 run 2 | same | **30/30** | 1 m 58 s | `29692cdd066cbe8a2296a3bc6b5ff5936b60bf70a687d58f04da1d90f115ec3a` |
| S1 run 3 | migration test, RealMigrationInventoryTests, VisitActionsTests, TreatmentPlanAppointmentLinkTests, AppointmentMoveDestinationMigrationTests | 61/66 - migration test booked two 09:00 visits for one patient (moved to 13:00, 15:00); `DBNull` through `ExecuteSqlRaw` (separate statement); inventory count 49 -> 50 (expected); VisitActions table gains `replace` for manager and admin (intended) | 4 m 32 s | `a34f9e645b49cc05bab573531cd1c3b3158ebc48ada1ba7776352e8ae177d02c` |
| S1 run 4 | the failing classes | **38/38** | 2 m 25 s | `cec55086a10c24c775aa7cba79c80275d7657b465ef8290e4ba74df1e8ad6bcf` |
| S1 run 5 | AppointmentLifecycle, Scheduler, MoveHistory, CancellationCategory classes | **86/86** | 5 m 42 s | `b4cc24f6000a4208ca35c568030ad33fa4158746c4b774634608543c7566b3e2` |
| S2 run 1 | ReplacementReportTests, CancellationReport, Metrics, ProviderActivity, CancellationCategory | **33/33** | 2 m 53 s | `0a67692ba671c5a10baa6d87f82619da76039ac2ce11abf42799ff2958e8eb1e` |
| S2 run 2 | OperationalReportsTests, ReportsApiTests | **28/28** | 2 m 23 s | `b25304884f9370c56d94d7337ac91934c4df4e1406ca1fef4e3168704596625c` |
| S3 vitest A | ReplaceStep, AppointmentHistory | **12/12** | - | `edc1e214125bbed66df468b8c377f14c93630d010f24fc9b1538ae7aa66a2433` |
| S3 vitest B | calendar, reports, flow, scheduling folders | **132/132** | - | `40d711c4a8969d5f2d39d9c492b1257bf592e6d9f6b44b6cc26103976e576e97` |
| S4 run 1 | AppointmentReplacementApiTests (new) + AppointmentReplacementTests (2 new tests) | **26/27** - the API test expected 403 for a missing CSRF token; antiforgery returns 400 across the API (AppointmentLifecycleApiTests, BillingApiTests); assertion corrected. **Kept as its own result** | 2 m 7 s | `2f5ce9b09b727f4bb364cdbc3d23029da1702542d3bf997c6f3a7293ed723da2` |
| S4 run 2 | AppointmentReplacementApiTests | **4/4** (separate result) | 40 s | `ede37355ea49a6d7443fa503363e69e0b111076a2a69fa08f709e25ec3e2654d` |
| S4 W1 | real backend, `-DatabaseState SetUp`, own config | **5/5**, rc 0 | 54 s (tests 13.6 s) | `44c3a9b2cf50fede97cc817f25216cbfde28c61561921c8741a464aabaa16bed` |
| S5 run 1 | AppointmentReplacementRaceTests, AppointmentReplacementPlanRaceTests, TreatmentPlanEditVersionTests (new), before the fix | **14/21**: F-1 x3 (decision edit paths and the decline race saved without waiting), F-2 x2 (deadlocks), 2 test faults (check-in needs Confirmed first; add-item needs a key). Recorded as run | 1 m 54 s | `d9c67043dafc04481e5071118677f0ea73e98c7d257bd245516d3a9cfa61c31a` |
| S5 run 2 | the 4 unexplained failures, with full exception text | 1/4 (diagnosis: two deadlocks, add-item validation) | 43 s | `8caeb9ec097e6ade2a2e6700aed8e3b02e1e668b50e9a275914f7d1213328ce4` |
| S5 run 3 | the 21, after the fix | **21/21** | 1 m 51 s | `3295a658d4ea399a9acef14960f2fea58eda9dd8bb74e00df08b4d839c1f8d10` |
| S5 run 4 x3 | the 21, repeated on the final tree after the negative controls | **21/21, 21/21, 21/21** (repeat 3 is byte-identical to run 3: same tests, same reported duration, no timestamps in a passing log) | 1 m 52 s, 1 m 49 s, 1 m 51 s | `78156245fd08b60be5ad0bdee586216e6592495acce2439078265650f9c96bca` |
| S5 R1 | TreatmentPlanService, Lifecycle, StateService, Api, State, AppointmentLink | **121/121** | 8 m 37 s | `a91a530e06561755355ebc2e5b52fd2dd4cec3e6487ae580a5539549a416d86e` |
| S5 R2 | Revision, Copy, CompletionApi, CompleteAccepted(+Api), ProcedureUsage(+Api), ItemAppointmentLinkMerge, BookingApi, RevisionMigration, Audit, AppointmentReplacementPlanLink | 87/89 - **U-111**, pre-existing | 7 m 19 s | `2414cdf80a98013e1131de75872b2077df0424a8310769cfa83e0f1cb49fa335` |
| S5 R2b | the two R2 failures on baseline `be49ccd` (detached worktree) | 0/2, same messages - pre-existing | 33 s | `d7a2862fe1a4dee69524811611f0e8b8fcf016dc9613f34842b93f25b0b9fceb` |
| S5 R3 | CompletedProcedure Service/Adoption/Effects/AdoptionHardening, CompletionApi, CompletionAdoptionApi, RetiredCompletionCallerSearch | **127/127** | 9 m 52 s | `b5949c4369366122e690d85ec9e9d9af0768b7236cd91903186b860596c1a36c` |
| S5 R4 | BillingStatementsApi, BillingLedgerApi, BillingApi, DiagnosisReconciliation, BillingChargeSourceApi, CollectPaymentsApi | **110/110** | 8 m 49 s | `42de197bd783c2137a7fef3b055ea1b145c890e86557ec4fd7054109a2bab705` |
| S5 R5 | ClinicalReports(+Api), ReportScale, PracticeLocalInputApi, ReportExportApi | **44/44** | 3 m 28 s | `78f11c4679edaaf0d6547d631e66fb23157e7d091af54616a0b303a376d90657` |
| S5b | AppointmentReplacementRefusalTests (new) | **8/8** | 56 s | `66183da9c57b2039a8b0cefc1cda7d9b18f4b9813038b2b6a38fa987c42f603d` |

## Negative controls (`docs/design/evidence/ALV-N036/s5/nc/`, script `s5/negative_controls_n036.py`)

Each control breaks one line, builds, runs only the named tests, restores the file from a byte copy (the F-1/F-2 fix was uncommitted) and checks the restored SHA-256.

| Id | Break | Caught by | Result |
|---|---|---|---|
| NC-1 | conflict check without `excludeAppointmentId` | same-slot happy path | CAUGHT (`provider_double_booked` against its own original) |
| NC-2 | no replay check under the locks (step 8) | identical concurrent requests | CAUGHT (second request: concurrency conflict) |
| NC-3 | replacement does not hold the plan rows | item withdrawal during the replacement | CAUGHT (withdrawal saved) |
| NC-4 | replacement does not touch the plans | withdrawal during the replacement; plan edit after | CAUGHT (2 tests: withdrawal saved; no conflict) |
| NC-5 | manual link without the patient lock | manual link during the replacement | CAUGHT (link accepted to the cancelled original) |
| NC-6 | F-1: item decision without the plan-row lock | decision edit path; decline during the replacement | CAUGHT (2: did not wait, saved) |
| NC-7 | F-2: item withdrawal without the plan-row lock | withdrawal during the replacement | CAUGHT (deadlock victim) |

Summary SHA-256 `5d0a3075db5e89df4aa97cdf41a62129e62cad4024cc713af1bfdf9c9fdb3b6f`.

## Playwright discovery (`s5/mocked_discovery.txt`)

- Mocked (`playwright.config.ts`): 252 tests in 19 files (desktop 114, tablet 114, desktop-dev 12, tablet-dev 12); **0** replace-appointment lines (`s5/list_mocked.txt`, SHA-256 `ad41bdff6ba48fb07f1d7a96d7a9f2f9abb2cf6b686509adc9cb555918fcf43f`, identical to the S4 listing).
- Dedicated (`playwright.replace-appointment.config.ts`): 5 tests in 1 file (`s5/list_replace_config.txt`).
- `REAL_BACKEND_SPECS` contains `replace-appointment-real-backend.spec.ts`.

## Not run (ALV-N028, ledger N36-1 to N36-5)
Full backend suite; migration on a populated copy; full vitest, build, lint, mocked Playwright run; accumulated real-backend chain; repository and leak checks.
