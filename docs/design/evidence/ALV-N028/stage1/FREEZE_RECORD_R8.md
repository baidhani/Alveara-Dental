# ALV-N028 Stage 1 freeze record, revision 8 (auth walkthrough username check scoped to the users table)

**The candidate is the commit that adds this file.** Its parent is `3f2572ab11e7a65a2a95b44afc2a9a6f7460555e`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

- **Replaces as candidate:** `8aad5efd50b237ea236cf507529a1a394b468936` (`FREEZE_RECORD_R7.md`).
  - Its Window 1 run, `20261214-172234-w1-8c832f5e` (17:22 to 17:48), passed 41 steps: E1 through the mocked suite, V-1 and V-2, every Firefox walkthrough, and Edge up to W54.
  - It stopped at F-msedge-W04. In "security administration: list users, view detail, change role, set session timeout", `getByText(adminUsername)` resolved to 2 elements (the header account menu and the users-table cell): a strict-mode violation. This was a race in the test (it passed only when the check ran before the table loaded), not a product fault, and not U-096.
  - Browsers were unchanged (Edge 159.0.4402.55, Chrome 159.0.8154.59), and so was the leak inventory. The evidence is kept: the window folder, `browsers-before-w1-r7.json`, `browsers-after-w1-r7.json`, `leak-before-w1-r7.json`, `leak-after-w1-r7.json` and `w1-r7-driver-console.log`.
  - `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R7.md` are kept unchanged.
- **Authority:** owner approval, 2026-12-14; no further review round. Window 1 restarts from E1; every browser step runs again.

## Change (test only; 1 spec file)

- `src/alveara-client/e2e/auth-real-backend.spec.ts`: the check is now `getByRole("cell", { name: /^<escaped username>(\s|$)/ })`. The username is regex-escaped, and the cell name may be followed only by whitespace and the account labels (for example "Legacy") or nothing.
- The default timeout and every other assertion are unchanged. No product, expectation, plan or environment change.

## Checks

Evidence is in `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\r8\`.

- **W04, captured as the driver does:** Edge 3 runs, Chrome 159.0.8154.59 1 run and Firefox 1 run: 16 of 16 each, evaluator PASS each.
- **Control 1 (original failure reproduced):** the original unscoped check, run after waiting for the table: strict-mode violation, 2 elements; evaluator FAIL.
- **Control 2 (cell missing):** the users API answer has the admin's row removed while the header account menu visibly shows the username. The corrected check fails; evaluator FAIL.
- The controls were temporary spec edits, never committed. The source was restored and equals the parent.
- **Consistency:** plan `--check` PASS, 133 steps (sha256 unchanged); coverage `--check` current.
- **Environment check on the parent:** PASS 32 of 32.

## Hashes (committed blobs)

| File | sha256 |
|---|---|
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `635aacae46e3abac975ca3f8fa710d218fe27bb1a693ee6be17b457fe933ea1e` |
| `docs/design/evidence/ALV-N028/stage1/expectations/R-2.json` | `424292d916c5ab759b2ee14767418d8c08d8eab26d915fa67b9a63d4cd927597` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `c7ed33e3bcbf6eaacb5fa593e7fe4fd6ba2ba8af3b20e729919ad286f95ed7e8` |
| `src/alveara-client/e2e/auth-real-backend.spec.ts` | `71bf74dd80909e9ea1b3f855c3f354a2cabcc5cedb5a7dbef2b4302866bdd021` |

Leak baseline: `leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`.
