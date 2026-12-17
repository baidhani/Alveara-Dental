# ALV-N028 Stage 1 freeze record, revision 26 (U-148: three stale backend tests)

**The candidate is the commit that adds this file.** Its parent is `6b96c1fbd1b610bca8942a42400ca2f4cdc5fece`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

## Replaces

- **Replaces as candidate:** `3cb60df` (`FREEZE_RECORD_R25.md`, kept unchanged).
- **Its candidate checks:** all passed (environment 55/55, plan 135, coverage current, partition sound, list-tests 7,665).
- **Its Window 1 run** `20261216-220304-w1-95620a46`: every step to B04 PASS (B01 1,564 s, B02 1,187 s, B03 868 s, B04 1,312 s), then **FAIL at B05** (1,519 s; 1,486 results, 3 failed). The folder, its B01-B05 TRX reports and its `window-verdict.json` are kept unchanged.
- **Cause (U-148):** three tests asserted behaviour that earlier owner-approved changes superseded: self-disable is 403 `self_disable` (U-053, `091770c`); `CompleteOwnStartedVisit` is role-limited to Dentist/Hygienist (ALV-N021 A2, `ce6e9da`); a household of one dissolves (ALV-N025 OQ-5, `7df91c2`). Pre-existing: the same 3 failed on `3cb60df` and on `549dd73`. Evidence: `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\r25-w1-b05-failure\`.
- R24 (`45beb49`, FAIL at R-2) and R23 (`1bfa1ac`, FAIL at B01) and their evidence are kept unchanged. `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R25.md` are kept.

## Authority

Owner order of 2026-12-17 (in chat):

> Update the three U-148 tests and verify both affected classes. Keep the 409 last_admin demotion check and assert 403 self_disable separately. Give the Office Manager every grant allowed for that role, then keep the successful user-listing check and prove protected actions are still refused. For the household test, verify that the household dissolves, both memberships clear, and both patient records remain.
>
> Show the focused diff and record the results. Run B06 and B07 sequentially with the official batch runner and evaluator as diagnostic runs. Keep both TRX reports and the cleanup checks. If one batch has a test failure and cleanup passes, continue to the other so we can review both failures together.
>
> If both batches pass, verify the frozen test identities, including any renamed methods, and freeze R26. Then start Window 1, followed by Window 2 only after a complete pass on the same candidate. The Go is conditional on those checks. If either batch fails, hold the freeze and return the failures together. Preserve R25's evidence. The push remains on hold.

## Change (commit `6b96c1f`)

Test-only: `PermissionPolicyPipelineTests` (two tests) and `PatientRelationshipTests` (one test); U-148 row. Method names unchanged; no product file changed.

## Verification before the freeze

| Check | Result |
|---|---|
| `PermissionPolicyPipelineTests` + `PatientRelationshipTests` | 41/41 (50 s); `alv-n028-f3-proof\u148-focused\u148-focused.trx` |
| Diagnostic B06, official runner + evaluator on `6b96c1f` | PASS, 1,288 s, cleanup (leak before/after) clean |
| Diagnostic B07, official runner + evaluator on `6b96c1f` | PASS, 1,246 s, 981 results, 0 not passed; cleanup clean |
| Frozen test identities (`Evaluate-Stage2 step B-list` on `6b96c1f`) | PASS: 7,665 discovered cases = the frozen inventory; no renamed method |
| CheckEnvironment on `6b96c1f` | 55/55 |

Evidence: `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\u148-diag-b06-b07\` (B06.trx, B07.trx, identity records, verdicts, leak inventories, logs).

No expectation file changed: every hash below equals R25's.

## Hashes (committed blobs at the parent)

| File | sha256 |
|---|---|
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `867b43270c3fb35a9e9d526ae0faebf479a4990f704df3754c2b50a32e4e47e3` |
| `docs/design/evidence/ALV-N028/stage1/expectations/R-2.json` | `5ff60ff12a34ec7feabe85e8897c26b627720bcb6bb4cec190d0984c6774cf80` |
| `docs/design/evidence/ALV-N028/stage1/expectations/backend-partition.json` | `8dc1e43500bebbc6feb6b7b932ca7ea5c387220627adcb940d1b161e5caf4e47` |
| `docs/design/evidence/ALV-N028/stage1/expectations/B-list.txt` | `9cb8ef0d6e5b469f0ad56c5f223d8a3ba94ccd6d34f1dc5ebe38c67eca62a282` |
| `docs/design/evidence/ALV-N028/stage1/expectations/B.json` | `94099506bdf1e315fa94119cdc4a53d1f30249a129f7ef0692ce3b49f0a173af` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `511b506f114d7d54bf0483640f27543eefdf829840f2c56278b2c1379bac856b` |
| `docs/design/evidence/ALV-N028/stage1/expectations/C-5.json` | `8290d845e5d7fcace84e88c1280a33144a12dc0ca1c6721e0c94fa49e6ecf2e9` |

Frozen inventories: 135 steps (W1 34, W2 101); B 7,665 cases / 4,755 methods / 521 classes in B01–B07 (90 min caps); C-5 3,025 / 235; R-1 58; R-2 194.

## Execution

- Candidate checks on this commit (clean tree): environment, plan, coverage, partition, build + list-tests = 7,665.
- **Window 1:** from E1 straight after the checks pass; every completed batch TRX kept; B-union must reconcile all 7,665 cases.
- **Window 2:** same candidate and plan, only after Window 1 PASS 34/34 and an unchanged environment, with the Window 1 folder as `-FirstWindowFolder`.
- On any failure, cap or drift: stop, keep the evidence, diagnose that step; a further official attempt needs the owner. Nothing is pushed.
