# ALV-N028 Stage 2: freeze-readiness record (two-window order, backend class batches)

Session CC-20261123-q4vn, 2026-12-16. Prepared on commit `4fd2265` (parent `1a7d56a`). This is a readiness record, not the freeze record: no candidate has been frozen, no window has run, nothing is pushed.

## 1. Inventory (verified on 4fd2265)

- `dotnet test --no-build --list-tests` after a fresh Debug build (36 s): **7,663 cases**. The R22 inventory had 7,642; the difference is **+21 / -0**:
  - `VisitDayClockTests` 2
  - `FixtureOwnerConvertedClassesTests` 16
  - `CultureEquivalenceTests` 3
- The `list-tests` check against `expectations/B-list.txt` passes: "7663 discovered cases = the frozen inventory".
- `expectations/B.json`: 7,663 cases, 4,753 methods (sha `aabc0e24…`). `B-list.txt` sha `fd0fc842…`.
- `expectations/R-2.json` regenerated: 194 stabilization tests (181 before: 2 renamed, 15 added; sha `d3b39a40…`).
- **This must be re-verified on the final candidate** (step B-list does that inside window 1).

## 2. Final partition (`expectations/backend-partition.json`, sha `d90199b3…`)

| Batch | Classes | Cases | Estimate | Cap |
|---|---|---|---|---|
| B01 | 95 | 1,163 | 39 min | 90 min |
| B02 | 63 | 1,017 | 40 min | 90 min |
| B03 | 51 | 1,044 | 38 min | 90 min |
| B04 | 104 | 1,121 | 40 min | 90 min |
| B05 | 89 | 1,478 | 38 min | 90 min |
| B06 | 65 | 871 | 39 min | 90 min |
| B07 | 53 | 969 | 37 min | 90 min |
| **Total** | 520 | 7,663 | about 4 h 27 min | |

- The partition was built by `BuildBackendBatches.mjs --max-weight 2400 --weights backend-batches/class-weights.json --cap-minutes 90`.
- `BuildBackendBatches.mjs check` reports the partition sound: every case is in exactly one batch, and every batch filter, simulated against all 7,663 cases, selects exactly its batch.

## 3. Cap rationale

- The owner set 90 minutes per batch as a provisional ceiling.
- Each estimate is 37 to 40 minutes, so every batch has more than twice its estimate in margin. The builder refuses any batch whose estimate is more than half its cap.
- **Weight sources:**
  - Measured wall times for 65 classes (today's runs and the pilots).
  - For the other classes, the measured per-case rate for their kind: migration 6.36 s, database 2.45 s, host 0.39 s, process 17.78 s, no database 0.01 s.
- **Heavy-class pilot:** the four heaviest classes ran far below their estimates:

  | Class | Cases | Wall time |
  |---|---|---|
  | TestSupportGuardTests | 39 | 113 s |
  | BackupCryptoTests | 29 | 30 s |
  | PrescriptionWorkflowSchemaTests | 68 | 109 s |
  | OdontogramServiceTests | 65 | 77 s |

  No batch needed isolating.
- **Teardown is included:** pilot-2 measured 0.1 to 0.2 s between the TRX finishing and the process exiting. The test assembly hash was the same before and after, no test hosts were left, and the database count was unchanged.
- The full diagnostic measurement pass was skipped, as the owner directed.

## 4. Evaluator and runner controls

**Synthetic (`stage2-backend-batches.test.mjs`, 13 tests).** Each of the following is rejected:
- a missing, duplicated or unexpected case;
- a failed or aborted batch;
- a list that does not equal the inventory;
- a batch identity record with the wrong candidate, a wrong build before or after, or a refused run;
- a plan with no union step, a union before a batch, batches split across windows, or no listing step.

**Real path, on pilot-2's P02 TRX.** Missing, duplicate, unexpected, failed, aborted and no-report cases were each rejected (exit 1).

**Runner (`Invoke-BackendBatch.mjs`).** It refused to run, writing no TRX (exit 3), for:
- a wrong build identity;
- a wrong candidate.

**Plan and driver (`stage2-evaluator.test.mjs`, `stage2-driver-chaining.test.mjs`):**
- The two-window plan is accepted: 135 of 135 steps (34/101).
- A plan without B-union is rejected.
- A B03 failure is rejected.
- `-Window 3` is refused ("no steps for window 3").

**Whole stabilization suite:** 194 tests, 193 pass, 0 fail, 1 skip (as before).

## 5. Two-window plan (`stage2-plan.json`, sha `867b4327…`; `BuildStage2Plan --check` current)

- **Window 1:** E1, L1-start, R-1..R-7, P-1a..P-3b, C-1..C-5, BUILD-1, BUILD-2, build-identity, B-list, B01..B07, B-union, build-identity-end, L1-end, S1. 34 steps; estimate about 4 h 51 min.
- **Window 2:** E2, L2-start, build-identity (must equal window 1), M, V-1, V-2, the three branded-browser runs, 24 F walkthroughs, W01..W63, G, X, build-identity-end, L2-end, S2. 101 steps; estimate about 3 h 12 min.
- The contract (`ALV-N028_STAGE1_CONTRACT.md` 1.1, 3.12, section 5) is updated to match. The R-6 coverage map is current.

## 6. Clean environment result

`CheckEnvironment.mjs --candidate 4fd2265` on the committed, clean tree: **PASS, 52 of 52 checks.** This includes the five U-145 product pins (blobs of `f29a4e0`).

## 7. Held

- The freeze record (choosing the candidate), both windows, and the push all wait for the owner.
- After this record is committed, its commit (or a later one) becomes the candidate. The environment check and the inventory check are repeated on it at the start of window 1.
