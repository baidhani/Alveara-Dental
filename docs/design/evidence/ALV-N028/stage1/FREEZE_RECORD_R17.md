# ALV-N028 Stage 1 freeze record, revision 17 (walkthrough fixture callback renamed for oxlint)

**The candidate is the commit that adds this file.** Its parent is `1669e6e2eba71f5344bddc9549777ca9991d08ff`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

## Replaces

- **Replaces as candidate:** `99404f044399523071e2d38a2fcdc6bf63b4824d` (`FREEZE_RECORD_R16.md`).
- **Its Window 1 run** `20261215-173752-w1-c739e4cb`:
  - passed 19 steps, including R-1 (58) and R-2 (181) with their logs;
  - **stopped at C-4** (`npx oxlint --format default`, exit 1, "Found 119 warnings and 2 errors");
  - Window 2 did not start.
- **After the stop:**
  - browsers unchanged (Edge 159.0.4402.55, Chrome 159.0.8154.107);
  - leak inventory identical to the R2 baseline (`alv-n028-f3-proof\r16-w1-c4-failure-leak.json`);
  - ports free.
- **Failure evidence kept:** the window folder, and a copy in `alv-n028-f3-proof\r16-w1-c4-failure\` (window.json, window-verdict.json, steps.jsonl, C-4.log).
- `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R16.md` are kept unchanged.

**Authority:** owner approval of 2026-12-15:
- rename the fixture callback;
- verify C-4 through the evaluator, R-2, W11 in host mode and the diagnostics control;
- run the environment check on the clean R17 candidate;
- restart Window 1 from E1, and continue to Window 2 on a complete pass;
- Window 3 needs separate approval.

## Cause

Both errors were `react-hooks(rules-of-hooks)` in `e2e/support/realBackendTest.ts` (A-H1 commit `7eff764`).

- Playwright's fixture callback is conventionally named `use`, and oxlint read the calls `await use(...)` as a React hook called outside a component.
- This is a test-code lint false positive, with no product involvement.
- It was not caught before R16 because the pre-freeze checks did not include oxlint. C-4 runs over the whole client, `e2e/` included.

## Change (test only)

The commit is `1669e6e2eba71f5344bddc9549777ca9991d08ff`. In the four fixtures of `realBackendTest.ts`, the callback parameter `use` is renamed `provide`. Playwright passes it by position, so no behaviour, assertion or timeout changes.

- sha256 of the committed blob: `5d0b6b4bb85a71cf8414ae5f3b2a9ad0f00a4dc1da1769e228b19de4e35e37f9`.
- No product path changed. The 11 authorized pins are unchanged from R16.

## Verification before the freeze

| Check | Result |
|---|---|
| Frozen **C-4** command through the evaluator | **PASS**: exit 0, "Found 119 warnings and 0 errors" (`alv-n028-f3-proof\r17-fix\C-4\`) |
| **R-2** through the evaluator, with its log | **PASS 181** (180 + 1 skip); `tsc -b` exit 0 |
| **Diagnostics control** (deliberate failures) | PASS on Chromium (6 failure blocks, 47 lines checked) and branded Chrome (6 blocks, 52 lines checked); no planted values |
| **W11** in host mode on `1669e6e2eba71f5344bddc9549777ca9991d08ff` | **PASS 13/13**; browsers unchanged before and after (`r17-fix\w11\`) |

Frozen inventories are unchanged from R16:
- 133 steps;
- B 7,642 / 4,747;
- C-5 3,023 / 234;
- R-1 58; R-2 181.

## Hashes (committed blobs at the parent)

| File | sha256 |
|---|---|
| `src/alveara-client/e2e/support/realBackendTest.ts` | `5d0b6b4bb85a71cf8414ae5f3b2a9ad0f00a4dc1da1769e228b19de4e35e37f9` |
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `a5097e9711759f23a38327d34928dbeae92d27a8f376be70a35fc7c9f8894caf` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `7e232876f4a7e267e6dae3c0cc9bd673429dfc655b34051ee92421430a9a76e6` |

The expectation files and the 11 product pins are as in `FREEZE_RECORD_R16.md`. Leak baseline: `leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`.

## Execution

- **Window 1:** from E1 on this candidate.
- **Window 2:** on the same candidate and plan, only after a complete Window 1 PASS with passing post-window browser and leak checks, using the Window 1 folder as `-FirstWindowFolder`.
- **Window 3:** needs a separate Go.
- Stop on any failure or browser drift. Nothing is pushed.
