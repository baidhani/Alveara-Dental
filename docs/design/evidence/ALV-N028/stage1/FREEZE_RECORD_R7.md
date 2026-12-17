# ALV-N028 Stage 1 freeze record, revision 7 (S-8 bundle exception; branded Chrome 159)

**The candidate is the commit that adds this file.** Its parent is `d55c850fe2ee446ad4d89cbcf2596961dd5bac3b`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

- **Replaces as candidate:** `8590bb30ea0de50ce53c09a16be7228f0e602ae9` (`FREEZE_RECORD_R6.md`).
  - Its Window 1 run, `20261214-143110-w1-000b07c4` (14:31:10 to 15:08:31), passed 55 of 56 steps. U-096 did not recur.
  - It stopped at S1: `password_assignment` matched the minified comparison `e.mustChangePassword===!0` in `out/publish/wwwroot/assets/index-CFS-ckMa.js` (from `ChangePasswordPage.tsx`, present since 9e580f1). This was a false positive, not a secret.
  - Browsers were unchanged during that run, and so was the leak inventory. The evidence is kept unchanged, including its failed `secret-scan.json`.
  - `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R6.md` are kept unchanged.
- **Authority:** owner rulings of 2026-12-14 (the narrow scan exception, then Option 1 for the browser update). No further review round. Window 1 restarts from E1, and every browser step runs again; no earlier Chrome result counts as R7 evidence.

## Changes since R6

1. **ab17f3e: S-8 secret scan.** `SecretScan.mjs` `scanFile` blanks only the exact text `mustChangePassword===!0`, and only in `.js` files, before every pattern runs. The `password_assignment` rule itself is unchanged.
   - New `tests/stabilization/stage2-secret-scan-exception.test.mjs` (4 controls): the known comparison is not a finding in a bundle but is outside one; a connection-string password is a finding; passwords beginning with `=` are findings; a genuine secret (a `Password=` or a JWT) elsewhere in the same bundle still fails.
   - R-2 is re-frozen from 159 to 163: exactly these 4 identities added, 0 removed.
2. **d55c850: browser update.** Branded Google Chrome updated itself on 2026-12-14 at 16:08, from **158.0.8127.108** to **159.0.8154.59** (the updater is not disabled, by owner decision). Only the `chrome` pin in `environment.json` changed; the contract browser row records both versions. Edge stays 159.0.4402.55.

## Checks

Evidence is in `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\r7\`.

- **Scan controls:** 4 of 4 pass. Negative controls: with the exception removed, 2 fail; with the whole file blanked, 3 fail.
- **Copy of the complete R6 window folder:** PASS, 665 files, 0 hits (`secret-scan-r6-copy.json`). With a `Password=` planted in the same bundle file: FAIL, 1 hit. The copy was deleted afterwards.
- **R-2:** a fresh run gave 163 tests (162 passed, 1 accepted skip, 0 failed); evaluator PASS. With the 4 new testcases removed: FAIL (4 missing).
- **Branded Chrome 159.0.8154.59, captured as the driver does:** W26 forms 12 of 12, evaluator PASS; W32 notifications 13 of 13, evaluator PASS.
- **Consistency:** plan `--check` PASS, 133 steps (plan sha256 unchanged); coverage `--check` current.
- **Environment check on the parent:** PASS 32 of 32.

## Hashes (committed blobs)

| File | sha256 |
|---|---|
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `635aacae46e3abac975ca3f8fa710d218fe27bb1a693ee6be17b457fe933ea1e` |
| `docs/design/evidence/ALV-N028/stage1/expectations/R-2.json` | `424292d916c5ab759b2ee14767418d8c08d8eab26d915fa67b9a63d4cd927597` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `c7ed33e3bcbf6eaacb5fa593e7fe4fd6ba2ba8af3b20e729919ad286f95ed7e8` |
| `docs/design/ALV-N028_STAGE1_CONTRACT.md` | `cb4e8bcc5c2b46585f1ed1f4aa58c28026b7808dd1f079fa77d1a4f8e2457e6e` |
| `scripts/stage2/SecretScan.mjs` | `7c3e51440126d3b7508446100bdef14cc95f9b3bd6005fc65076acf4fecb6347` |
| `tests/stabilization/stage2-secret-scan-exception.test.mjs` | `9a056aecda08d37e7ca9deba56e02fd812e50ba0fe603bf6f9a01d4ae62dd286` |

Leak baseline: `leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`.
