# ALV-N028: backend suite as sequential class batches (review R01)

- **Session:** CC-20261123-q4vn. **Date:** 2026-12-16.
- **Owner order (2026-12-16):** prepare the next official backend run as sequential, class-based batches. First, a pilot. The evaluator rejects missing, duplicate and unexpected results, failed batches and aborted batches. Every batch uses the same frozen candidate and build. Caps come from measured evidence. The batches go early in the order. The freeze and official execution wait for this review.
- **Status:** PROPOSAL. Nothing here is frozen. The contract, the plan and the frozen expectations (`B.json`) are unchanged.

## 1. Why

- R22 Window 3 step B ran the whole backend suite in one `dotnet test` and reached its 270-minute cap at 4 h 45 min. It wrote no TRX report, so how far it got is not proven.
- Today's measured per-test times give **2.28 s per case** over 548 cases in 61 classes. 7,663 cases at that rate is **about 4.9 h**, which matches B being cut off at its cap.
- One run of that length leaves nothing usable when it is cut off.

## 2. Exact inventory

- Source: `dotnet test --no-build --list-tests` on the tree at `1a7d56a` (the U-145 fix plus pins).
- File: `list-tests.txt` (sha256 `fd0fc842c35f0fe3435872e21b9dc19bc447ac43a46b999a5890b50105f6a3aa`).
- Content: **7,663 cases, 4,753 methods, 520 classes.**
  - All 520 classes are top-level classes of `Alveara.Api.Tests`: no nested classes, no sub-namespaces.
  - Compared with the frozen `B.json` (7,642 cases): **+21, −0.**
    - `VisitDayClockTests`: 2 (U-140).
    - `FixtureOwnerConvertedClassesTests`: 16 (U-142).
    - `CultureEquivalenceTests`: 3 (U-145).
  - On approval, `B.json` is regenerated from this list (it is write-once, so the regeneration is an approved replacement, like R-5).

## 3. Partition

- **Tool:** `scripts/stage2/BuildBackendBatches.mjs`, with its logic in `scripts/stage2/backendBatches.mjs`.
  - It keeps whole classes together and groups them in name order.
  - Each batch's filter is `FullyQualifiedName~Alveara.Api.Tests.<Class>.` for each of its classes, joined with `|`.
  - The trailing dot stops one class's filter from selecting another class whose name starts the same way.
- **`check` mode proves the partition independently:**
  - every case is in exactly one batch;
  - every batch filter, applied to all 7,663 cases the way vstest applies `~` (a substring of the method's fully qualified name), selects exactly that batch's cases;
  - a class it cannot prove exact (nested, or in a sub-namespace) is refused.
- **Provisional partition** (`partition-provisional.json`, sha256 `f87179c33447bebff985f59e69a570f0504b01119d32a9b4193f0ece2162c048`):
  - weighted by case count, at most 1,000 cases per batch;
  - `check`: sound.

| Batch | Classes (first .. last) | Classes | Cases | Methods | Estimate at 2.28 s/case (min) |
|---|---|---|---|---|---|
| B01 | AccountBootstrapMigrationTests .. BillingServiceTests | 77 | 977 | 725 | 37 |
| B02 | BillingStatementsApiTests .. DiagnosisRulesTests | 71 | 979 | 608 | 37 |
| B03 | DiagnosisSchemaTests .. ExternalCaseControllerPermissionTests | 39 | 994 | 547 | 38 |
| B04 | ExternalCasePermissionTests .. NoPublicInternetDependencyTests | 107 | 998 | 790 | 38 |
| B05 | NotificationApiTests .. PerioMigrationTests | 64 | 977 | 596 | 37 |
| B06 | PerioRulesTests .. ProcedureCatalogLifecycleTests | 50 | 998 | 547 | 38 |
| B07 | ProcedureCatalogRulesTests .. TreatmentPlanAuditTests | 71 | 1000 | 545 | 38 |
| B08 | TreatmentPlanBookingApiTests .. WorkQueueSchemaTests | 41 | 740 | 395 | 28 |

- **Limitation:** case count is not time. Per-class cost varies from milliseconds (source guards) to about 15 s per case (a spawned API process).
- **Measured class times:** `measured-class-seconds.json` covers only 61 classes. This is the largest gap in this review (section 6).

## 4. Pilot (pilot-2; pilot-1 was a runner fault)

- **pilot-1:** my runner started PowerShell outside the repository (`MSB1009 Project file does not exist`, 0.8 s per batch).
  - The evaluator rejected all three batches (`trx-batch no report`) and the union (43 problems).
  - Kept as an unplanned control of the missing-report rejection.
- **pilot-2:**
  - **Setup:** three batches from `pilot-partition.json`. Batch commands and checks are exactly as the plan would hold them: `--no-build`, run one after another.
  - **Filter proof:** each filter was proved against the full 7,663-case inventory before the run.
  - **Report retention:** every TRX was kept under `reports\trx\<id>.trx`.

| Batch | Content | Cases | Wall (process start to exit) | TRX start to finish | Before TRX start | After TRX finish (teardown and exit) | Evaluator |
|---|---|---|---|---|---|---|---|
| P01 | 4 classes with no database (guards, clock, culture) | 36 | 17.0 s | 15.7 s | 1.1 s | 0.1 s | PASS, 36 results / 20 methods |
| P02 | 3 database classes incl. an expanded theory | 27 | 95.3 s | 94.3 s | 0.8 s | 0.2 s | PASS, 27 / 12 |
| P03 | spawned API process + teardown tests | 7 | 110.4 s | 109.0 s | 1.2 s | 0.2 s | PASS, 7 / 7 |
| PU | union of the three | 70 | | | | | PASS, 3 batches, 70 results = the 70-case inventory |

- **Durations include teardown:**
  - Wall time is measured from process start to process exit, so it includes discovery, every class's teardown (fixture database drops) and the test host's exit.
  - TRX time ends when the last result is written.
  - The extra after TRX finish is 0.1–0.2 s per batch, because class teardown runs inside the TRX window.
  - No `testhost.exe` started by a batch was left behind.
- **Same build:** the test assembly sha256 was `f6dfadb4…` before and after every batch.
- **No leaks:** the 33 `AlveraTest_` databases were identical before and after the pilot.

## 5. Evaluator and controls

- **New check types** in `Evaluate-Stage2.mjs`:
  - `trx-batch`: one batch's TRX against that batch's cases.
    - Run outcome must be `Completed`.
    - All failure counters must be zero.
    - Every result must be passed.
    - The exact multiset of cases must match its own list.
    - Every method must match.
  - `trx-union`: every batch's report must be present and `Completed`, with every case of the inventory exactly once across all batches.
- **Synthetic controls** (`tests/stabilization/stage2-backend-batches.test.mjs`, 9/9 pass):
  - a filter that also selects another batch's class;
  - a filter without the trailing dot;
  - a nested class;
  - a changed inventory;
  - a batch report with a case missing, duplicated, unexpected or failed;
  - an aborted run, by outcome and by counter;
  - a missing report;
  - an unknown batch;
  - a union with a missing batch, a case run twice, a case run in no batch, a failure or an aborted batch.
- The whole stabilization suite still passes: 190 tests, 189 passed, 0 failed.
- **Real-path controls:** pilot-2's real P02 report, altered and run through `Evaluate-Stage2 step`.
  - Every alteration was rejected with exit 1:
    - missing → `missing case (0 of 1 results)`;
    - duplicate → `case reported 2 times, discovered 1`;
    - unexpected → `result for an unexpected method`;
    - failed → `not passed`;
    - aborted → `run outcome Aborted`;
    - no report → `no trx report`.
  - Evidence: `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\backend-batches\pilot-2-controls\`.
- **Same candidate and build for every batch:**
  - The batches run inside one window that is already bracketed by `build-identity` and `build-identity-end` (assembly hashes, candidate).
  - Every batch uses `--no-build`.
  - Proposed addition: the driver records the test-assembly sha256 before each batch, and the batch fails if it differs from the window's `build-identity`.
  - That driver change is not yet made. It waits for your decision.

## 6. Caps: what is measured and what is not

- **Measured:** 61 classes and 548 cases (7% of cases), at 2.28 s per case.
- **Not measured:** the remaining 459 classes. Caps derived from case counts would be guesses, so none are proposed as final.
- **Proposal:** before the freeze, run **one diagnostic measurement pass**: the 8 provisional batches, run one after another, on the committed tree.
  - Provisional cap per batch: 90 min, about 2.4× its count estimate.
  - A batch that reaches the cap is recorded and the pass continues with the next batch (diagnostic only).
  - Expected total: about 5 h.
  - It yields a measured wall time for every batch and a per-class time (TRX) for every class.
- **Then:**
  - rebuild the official partition with measured class weights (`--weights`), targeting about 30 min per batch;
  - set each batch's cap to 1.5× its measured wall time plus 5 min;
  - set the window cap to the sum.
- This pass is over 10 minutes and needs your approval.

## 7. Revised order (proposal)

- **Window 1:** E1, L1-start, R-1..R-7, P-1a..P-3b, C-1..C-5, BUILD-1, BUILD-2, build-identity.
  - Then the **backend batches B01..Bnn and B-union**.
  - Then build-identity-end, L1-end, S1.
  - The build and safety checks stay first, so the backend batches run immediately after them on the recorded build.
- **Window 2:** M, V-1, V-2, the F (browser) components and G (moved from Window 1), then the current Window 2 walkthroughs and X.
- **Window 3:** retired. Its only work was B.
- This changes the contract's window table (section 5) and the generated plan (`BuildStage2Plan.mjs --check`), so it needs your approval with the caps.

## 8. Decisions requested

1. Approve the inventory (7,663 cases) and the replacement of `B.json` from `list-tests.txt`.
2. Approve the diagnostic measurement pass (section 6): about 5 h, 8 batches.
3. Approve the revised order (section 7) and the per-batch assembly-hash check in the driver.
4. After the measurement: approve the measured partition and caps, then the freeze.
