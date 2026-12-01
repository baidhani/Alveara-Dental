# ALV-N027 Amendment A4 — F7 Closure Review R01

**Reviewed scope:** ALV-N027 Amendment A4 R03, slices F1–F7, including the owner-approved row 118b corrective sub-slice  
**Review date:** 2026-12-01  
**Reviewed HEAD:** `d029e5d`  
**Decision:** **ACCEPTED — F7 AND AMENDMENT A4 CLOSED**

## 1. Decision

F7 and the ALV-N027 Amendment A4 form-presentation work are accepted and closed.

The repository contains the required final inventory map, presentation guard with checked allowlist, negative control, reproducible inventory/evidence scripts, frozen 40-configuration walkthrough manifest, campaign results, final client gates, and the two closure-review corrections. No inventory row remains blocked by A4.

This closes Amendment A4 only. It does not close ALV-N027 as a whole, authorize the next ALV-N027 slice without its normal proposal, close the disclosed unassigned findings, remove the old test database, approve the oversized auth-spec cleanup, or push `main`.

## 2. Repository state reviewed

The closure chain is present:

- `bab94a1` — owner-approved row 118b corrective sub-slice (U-078);
- `5d2540b` — F7 guard, allowlist, count script and evidence map;
- `023b3f0` — U-079 stale completion-review reload race fixed;
- `07ea81c` — frozen manifest and completed 40-walkthrough campaign record;
- `d029e5d` — closure-review corrections for `FormFieldInputs` coverage and row 118b evidence.

At review, `main` is 143 commits ahead of `origin/main`. The only uncommitted items are the two previously excluded owner files:

- `GPT Docs/Alveara_Dental_Execution_Plan_v4.md`;
- `docs/design/ALV-N013_UPDATE_DISTRIBUTION_AND_LIFECYCLE_ARCHITECTURE.md`.

They are outside this closure and remain untouched.

## 3. Inventory and guard

The reproducible count passes:

- 139 product rows;
- 140 product line items;
- split rows `76(a)` and `118(ab)`;
- supplemental entries `76b` and `S1`.

The generated row-map section equals a fresh `node scripts/formPresentationEvidence.mjs` result. Row 118b now names and maps:

- `AppointmentTreatment.tsx` — list and opener;
- `UnlinkTreatmentStep.tsx` — `FIELD_PIECE`, the reason field;
- `AppointmentPanel.tsx` — drawer-step host.

The guard explicitly recognizes `FormFieldInputs`, and its synthetic negative test proves an unclassified consumer fails. Focused guard result: **8/8**.

The planted-field negative control failed as required, the source file was restored to its original git blob hash, and the guard then passed.

## 4. Walkthrough campaign

The frozen manifest contains 40 unique configurations. All 40 passed after the approved U-079 repair:

| Batch | Configurations | Result | Time |
|---|---:|---:|---:|
| 1 | 1–10 | 10/10 | 527 s |
| 2 | 11–20 | 10/10 | 515 s |
| 3 | 21–30 | 10/10 | 551 s |
| 4 | 31–40 | 10/10 | 615 s |

Every configuration stayed below five minutes and every batch below twenty minutes. The two invalid runner attempts and the first stopped batch-2 attempt remain disclosed and are not counted.

The campaign left no run-owned database or API-process residue. The one `AlveraTest_` database created on 2026-11-16 remained unchanged and is not attributed to this campaign.

## 5. Final gates

On the final product/test code tree before the documentation-only campaign record:

- client units: **2616/2616**;
- client TypeScript: clean;
- Vite build: passed;
- mocked Playwright: **191 passed, 33 skipped**.

After the closure-review guard correction, the required focused and reproducibility checks passed and the full client unit suite reported **2616/2617**. Its sole failure is the already recorded intermittent U-054 MFA-enrolment test. The correction touched only the presentation guard and inventory/evidence documents; the A4 guard itself passed 8/8. The disclosed U-054 recurrence is unrelated to A4 and does not invalidate this closure. It remains open.

No backend run is required for F7 because F7 changed no server code. The earlier server changes in F6 were separately reviewed and proven under their approved addenda.

## 6. Open items not absorbed into A4

The following remain open and unassigned as already recorded: U-054, U-070, U-072, U-073, U-074 and U-077.

These are separate decisions:

- whether to remove the old 2026-11-16 test database;
- whether and where to split `auth-real-backend.spec.ts` (716 lines);
- when to push `main`.

None blocks F7/A4 closure.

## 7. Next repository-control step

Before any `main` push, create and verify an off-machine checkpoint at the commit containing this closure review:

1. create a git bundle of `main`;
2. verify it with `git bundle verify`;
3. test-clone it and confirm the expected HEAD;
4. record a SHA-256 manifest;
5. copy the handoff ZIPs;
6. confirm OneDrive synchronization;
7. push an immutable checkpoint branch naming the story and HEAD.

Do not move `origin/main` until the checkpoint is reported and the owner gives the separate push instruction.

