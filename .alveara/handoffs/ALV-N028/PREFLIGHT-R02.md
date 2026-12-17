# ALV-N028 preflight - consolidated handoff PREFLIGHT-R02

- **Story:** ALV-N028 (plan item 65, Post-Gate-E stabilization exit). This package is the **preflight** that precedes Stage 1 (approved proposal `docs/design/ALV-N028_PREFLIGHT_PROPOSAL.md`, review `.alveara/reviews/ALV-N028/PREFLIGHT-R02.md` APPROVED_FOR_PREFLIGHT_IMPLEMENTATION). It is **not** a Stage 1 attempt and claims no story acceptance; ALV-N028 stays `PLANNED` in `EXECUTION_STATUS.json` until Stage 1.
- **Attempt:** PREFLIGHT-R02. It corrects PREFLIGHT-R01, which was reviewed CHANGES_REQUIRED (review recorded verbatim at `.alveara/reviews/ALV-N028/PREFLIGHT-HANDOFF-R01.md`; the earlier `PREFLIGHT-R01.md` and `PREFLIGHT-R02.md` in that folder are the proposal reviews). The R01 handoff, its evidence folder and its ZIP are unchanged.
- **Session:** CC-20261123-q4vn.
- **Baseline:** `e5ddab1` (record of the preflight proposal R02 approval). Owner decisions OD-1..OD-8 recorded at `4aa9cd9` (G1).
- **Implementation SHA (final preflight tree):** `9e580f1` (G8 complete). The R02 corrections add evidence and records only; no product or test code changed.
- **Branch:** `main`, local only. `origin/main` is behind by the preflight commits; **nothing pushed** (owner hold).
- **Reviews already received inside the preflight:** G9 brief R01/R02 (`.alveara/reviews/ALV-N028/G9-BRIEF-R0*.md`), G9 qualifying readiness R01/R02 (`docs/design/evidence/ALV-N028/g9/ALV-N028_G9_QUALIFYING_READINESS_R0*.md`), G9 qualifying run 2 independent review (APPROVED, `.../g9/ALV-N028_G9_QUALIFYING_RUN_2_INDEPENDENT_REVIEW.md`).

## Scope delivered, by group (proposal section 8 order)

| Group | Result | Main commits | Evidence |
|---|---|---|---|
| G1 Owner decision packet | OD-1..OD-8 recorded (Firefox added as G10); later rulings OD-9, OD-10, U-123..U-129 recorded where made | 4aa9cd9 | `docs/design/ALV-N028_OWNER_DECISION_RECORD.md` |
| G0 Records | records-only reconciliation with before/after table | a8e3143 | `evidence/ALV-N028/g0/` |
| G2 Backend test-only | U-111, U-112 fixed (tests only) | a5c881b | `g2/G2_TEST_RESULTS.md` |
| G3 Client reliability | U-065/U-072, U-070, U-077 root-caused, 20/20 alone; U-003 reproduced for G5 | 9451e87 | `g3/G3_TEST_RESULTS.md` |
| G4 Guards | U-110, U-113, U-080 guard correction, N32-5 rerun | 24574e1 | `g4/G4_TEST_RESULTS.md` |
| G5 Product fixes | U-108, U-086, U-069, U-115, U-003, U-019, U-116 (OD-9), OD-10, message-content exclusion (+U-117), U-001/U-007, U-002, U-058, U-094/U-095, U-055 (+U-118), U-004 check (none; stays ALV-N046), U-119 | 787b0d3 .. 8b1a3fb | `g5/*.md` (one file per item) |
| G6 Configuration and walkthrough | real-backend exclusion list derived (C01-4, U-109); U-041 = U-063 | 9658ec0 | `g6/G6_TEST_RESULTS.md` |
| G10 Firefox (OD-1) | Firefox 155 + branded Edge 159 + branded Chrome; widget fixes; U-120 catalog entries | 6eddf0d, 256c090, ad2bd92 | `g10/G10_BROWSER_EVIDENCE.md` |
| G9 Chain completion | stages 2, 5..14 built; 19 untagged exceptions + F-014 tagged; R01/R02 readiness corrections; U-096 Option A (built client); U-121, U-123..U-127, U-129 resolved; qualifying run 2 PASS 209/0 | df85a86 .. f124e97 | `g9/` (stage evidence, manifest, results, reviews) |
| G7 Harness + closure | strict switch, register agreement, four cases, map (a6fb6f7); closure of all 22 entries with both halves (30bdb78) | a6fb6f7, 30bdb78 | `g7/` |
| G8 Exit gate | all checks pass on the final tree; current failures found were fixed (none dispositioned); U-103 five tables contained. R02: backend groups 2-4 rerun to completion (the R01 runs were aborted); repository and U-103 checks rerun and saved | 8f748b0, 50c8e33, 9e580f1; R02 evidence | `g8/G8R02_EXIT_CHECKS.md` (results of record); `g8/G8_EXIT_CHECKS.md` (R01 history) |

## Exit condition (proposal G8): status

- **Register:** 22 of 22 blocking entries CLOSED, 0 OPEN (`docs/stabilization/TRACKED_EXCEPTIONS.json`, committed sha256 `144ec783...5ce7`): F-021, F-037, F-155, F-014 (ALV-N020); F-107, F-118, F-053, F-061, F-071, F-059, F-063, F-065 (ALV-N021); F-103, F-078, F-086, F-084, F-085, F-111 (ALV-N022); F-185, F-188, F-221 (ALV-N023); F-114 (ALV-N024); pre-closure copy unchanged (`g7/TRACKED_EXCEPTIONS_PRE_CLOSURE.json`, sha256 `6a11609e...ce72`).
- **No applicable failing test is carried into Stage 1:** every failure G8 found was fixed (see TEST_RESULTS); none needed a non-blocking ruling. Every G8 result is now a completed run: backend groups 2, 3 (+3b) and 4 executed 134, 283 (+16) and 157 tests, all passed, each exit 0 with no abort; repository checks 58/58, exit 0; U-103 4/4, exit 0. Historical attempts (the R01 backend G2-G4 runs, which were ABORTED; the first repository-checks run, 55/58; qualifying run 1; the launch failure; the G2/G3 first attempts) are kept apart and are not counted.
- **U-103:** the five related tables overflowed at 390 px and are now contained; Stage 2 repeats the visual proof.

## Architecture, schema, API, UI, security changes (summary; details per group evidence)

- **Schema (migrations):** `AddStaffCreateRequestHash` (U-108), `AddHistoryRecordSequence` (U-123, nullable sequence column on history records), `RepairMergeGuardDrift` (U-125: merge stand-aside back in `TR_Notifications_Guard`, 7 merge-scope columns). Each has up/down tests; listed in `RealMigrationInventory` (G8).
- **API:** `POST /api/patients/search` (U-124; `GET /api/patients?q=` refused); staff-member create idempotency bound to the request fingerprint (U-108, 409 `idempotency_key_unverifiable` for legacy rows); readable export follows section permissions (U-116) and complete outputs need full access (OD-10); data packages exclude message content (D12).
- **UI:** audit log and backup alerts show codes in plain words (U-127 completion with a generated server code catalogue + drift test; U-129); five tables contained at phone width (U-103); several G5 presentation fixes (U-001/U-007, U-002, U-058, U-069, U-094/U-095).
- **Test harness:** accumulated chain stages 0..14 with an expected-step manifest (sha256 `79963a7b...d250`), 14.e (catalogue-seeded raw-code, privacy) and 14.f (timing) cross-cutting checks, SCRIPTS real test-count verdict, built-client mode (vite preview), strict `-RequireNoBlocking` switch and register-agreement check.
- **Security/privacy:** no secrets, tokens or real patient data in commits or packages; chain evidence scanned; search terms moved out of URLs (U-124).

## Decisions and deviations

- Owner rulings during the preflight are recorded verbatim in their evidence files or the decision record (OD-9, OD-10, U-096 Option A, U-123..U-129, G9 Option A runs, G8 approvals).
- G8 fixes beyond the proposal's list, all to make current checks pass (no product behaviour change except U-103): fixture brand name, six stale time-guard allowlist entries, migration inventory listing (incl. two ALV-N031/N032 classes missing since 2026-12-11), repaired-guard test expectation, MfaRecoveryVerifyPage test race.

## R02 package provenance

The PREFLIGHT-R02 ZIP is built from raw committed blobs (`git cat-file blob <evidence commit>:<path>`). Only `MANIFEST.json` and `evidence/GIT_STATE.md` are generated. Every other member is checked byte-for-byte against its blob after the build, together with the inventory, lengths and hashes, plus a secret scan. The R01 ZIP (`Alveara_Handoff_ALV-N028_9e580f1_PREFLIGHT-R01.zip`, sha256 `c68b2060...1b49`) is kept unchanged.

## Limitations, debt and disclosures

1. **Post-qualification changes.** After qualifying run 2 (`ef5568e`) the tree changed: G7 records, G8 test fixes, and the U-103 markup on the backup and Availability pages. No chain locator targets the changed tables (checked: stage 14 uses the "Backup status" region and "Storage status" table only). Stage 2 must re-prove every tagged step on the frozen candidate.
2. **R01 misreported G8 backend groups 2-4.** My 11-minute timeout guard killed each test host while the run was still going ("Test Run Aborted"), and R01 reported them as PASS. They are reclassified as ABORTED. In R02 they were rerun once each, serially, under the owner's 20-minute allowance: 674 s, 1131 s and 705 s, all passing. The G3 filter (the same in R01) named a non-existent class, `TreatmentPlanCompleteAccepted`, which matched 0 tests. The two real classes ran as supplement G3b (16/16). The R01 kills left three template backups and three databases; only those six were removed, and the R02 runs left nothing.
3. **Watch items, not resolved root causes:** U-096 (Vite dev-server module timeout; mitigated by serving a production build) and U-128 (one S13.0190 transient).
4. **Lint:** 0 errors, 115 warnings; one new since G9: unused `planNamed` in `chain/stage-07.spec.ts:32`, left so the qualified spec stays as run.
5. **Assigned elsewhere:** U-122 and U-126 to ALV-N014 audit review; U-004 class stays in ALV-N046.
6. **Not done here (by plan):** Stage 1 freeze, the Stage 2 strict uninterrupted chain and full integrated regression, release certification, push.

## Unresolved questions for the reviewer

- None blocking. The reviewer may wish to rule on the lint warning in item 4 (fix now and re-prove stage 7, or carry to Stage 1).

## Next-step impact

See `PREFLIGHT-R02-evidence/NEXT_STORY_IMPACT.md` (unchanged from R01): Stage 1 freezes this register (0 OPEN) and the integrated regression manifest; Stage 2 runs the chain strict with `-RequireNoBlocking` on the frozen candidate.
