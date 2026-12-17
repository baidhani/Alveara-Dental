# ALV-N028 Stage 1 freeze record, revision 10 (secret-scan control test title renamed)

**The candidate is the commit that adds this file.** Its parent is `4ab01fa255bc20f46c3f402f984eeeecfb8a2735`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

- **Replaces as candidate:** `438400c2629ddb894e1b5728a00ee5d8b57cda47` (`FREEZE_RECORD_R9.md`).
  - Its Window 1 run, `20261214-193226-w1-7c9aa1a0` (19:32 to 20:09), passed 55 of 56 steps, including W04 on Firefox, Edge and Chrome (16 of 16 each).
  - It stopped at S1: `password_assignment` hit `logs/R-2.log` and `reports/R-2.xml`. Both hits were the title of the R7 control test, "the verified mustChangePassword===!0 comparison in a .js bundle is not a finding". R-2 writes test titles into those files, and the R7 exception rightly covers `.js` files only.
  - The R7 verification had scanned only R6 evidence, from before that test existed; it never scanned the new R-2 output. This revision closes that gap.
  - Browsers were unchanged (Edge 159.0.4402.55, Chrome 159.0.8154.59), and so was the leak inventory. The evidence is kept: the window folder, `browsers-*-w1-r9.json`, `leak-*-w1-r9.json` and `w1-r9-driver-console.log`.
  - `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R9.md` are kept unchanged.
- **Authority:** owner approval, 2026-12-14; no further review round. Window 1 restarts from E1.

## Change

- **`tests/stabilization/stage2-secret-scan-exception.test.mjs`:** the title only, now "secret scan exception: the verified mustChangePassword comparison in a .js bundle is not a finding". The test body and `scripts/stage2/SecretScan.mjs` are unchanged.
- **`expectations/R-2.json`:** regenerated. It still holds 163 identities (162 passed, 1 accepted skip). Exactly one identity is renamed: +1 with the new title, -1 with the old.

## Checks

Evidence is in `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\r10\`.

- **Fresh R-2:** 163 tests (162 passed, 1 skip, 0 failed); evaluator PASS.
- **Obsolete identity rejected:** the R9 window's `R-2.xml`, which has the old title, gives evaluator FAIL: the new identity is missing and the old one is unexpected.
- **Secret scan of the fresh R-2 output:** the log and the XML, 0 hits each.
- **Copy of the complete R9 window folder,** with the fresh `R-2.log` and `R-2.xml` substituted: 664 files, 0 hits (`secret-scan-r9-copy.json`). The copy was deleted afterwards; the original R9 folder is unchanged.
- **Consistency:** plan `--check` PASS, 133 steps (sha256 unchanged); coverage `--check` current.
- **Environment check on the parent:** PASS 32 of 32.

## Hashes (committed blobs)

| File | sha256 |
|---|---|
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `635aacae46e3abac975ca3f8fa710d218fe27bb1a693ee6be17b457fe933ea1e` |
| `docs/design/evidence/ALV-N028/stage1/expectations/R-2.json` | `26f8ec20d8c61e82b78202964675241b1e61dc22113a63214b9a47fa48df4951` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `c7ed33e3bcbf6eaacb5fa593e7fe4fd6ba2ba8af3b20e729919ad286f95ed7e8` |
| `tests/stabilization/stage2-secret-scan-exception.test.mjs` | `5a8fe399cb090fb2b1c5a2b1ad40d20fbd6ca0851063902cecfc7753ffeb5dca` |
| `scripts/stage2/SecretScan.mjs` | `7c3e51440126d3b7508446100bdef14cc95f9b3bd6005fc65076acf4fecb6347` |

Leak baseline: `leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`.
