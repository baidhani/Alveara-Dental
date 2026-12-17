# ALV-N028 Stage 1 freeze record, revision 5 (forms walkthrough focus checks)

**The candidate is the commit that adds this file.** Its parent is `1428fe4257c74b6c62ae8d091a8237a4a0c4b05d`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

- **Replaces as candidate:** `37d64cdaa868632a81bd5a44741c6e9b311e2108` (`FREEZE_RECORD_R4.md`).
  - Its Window 1 run, `20261214-121438-w1-817cdf83` (12:14:38 to 12:51:26), passed 50 steps and then stopped at F-chrome-W26.
  - The failing check was "Create focuses the saved template's row". The other 11 tests in that step passed.
  - Browsers were unchanged (Edge 159.0.4402.55, Chrome 158.0.8127.108), and the leak inventory was unchanged.
  - That run's evidence is kept: the window folder, plus `browsers-before-w1-r4.json`, `browsers-after-w1-r4.json`, `leak-after-w1-r4.json` and `w1-r4-driver-console.log`.
  - `FREEZE_RECORD.md` and `FREEZE_RECORD_R2.md` to `FREEZE_RECORD_R4.md` are kept unchanged.
- **Authority:** owner approval, 2026-12-14; no further review round. Window 1 starts again from E1 under the owner's Go.
- **Diagnosis:**
  - On return from the editor, the template list shows its notice at once, from the navigation state.
  - It moves focus to the saved row only after the list has loaded. This is the product's documented behaviour, applied once the list renders and without a timer.
  - The test read `document.activeElement` once, as soon as the notice appeared, so it raced the list request. The Cancel checks in the same test already waited with a bounded `toBeFocused()`.
- **Change (test only):** `src/alveara-client/e2e/forms-real-backend.spec.ts`.
  - The Create and Publish focus checks now wait with `expect(row).toBeFocused()`. The row is the button named `/^Page-made consent/`, the same destination as before.
  - The Publish check still asserts the path `/admin/form-templates`.
  - The timeout is unchanged (the default expect timeout).
  - The now-unused `focusedText` helper is removed.
  - Product code is unchanged: product paths are byte-equal to 9e580f1, except the authorized react-router files.
- **Unchanged:** every acceptance criterion, the plan, every expectation and the contract. Test names are unchanged, so the W26 expectations still match.
- **Not authorized by this record:** a release or a push. ALV-N028 stays PLANNED.
- **Session:** CC-20261123-q4vn.

## Checks

Evidence is in `C:\.alvera-data\Test-Data\Temp\alv-n028-f3-proof\r5\`.

- **Forms walkthrough:** 12 of 12 passed in every run below.
  - Branded Chrome, 4 runs. The 4th ran after a rebuild from the restored source.
  - Branded Edge, 1 run.
  - Firefox, 1 run.
- **Driver-style capture:** a Chrome run captured through cmd with a wrapper script, as the driver does it, gives `PASS F-chrome-W26` in the evaluator, including the log-content requirements.
  - The earlier PowerShell captures wrapped the long `Run flags` line, so their log-content check could not match.
  - Their Playwright results (12 of 12, as expected) were evaluated and matched.
- **Negative control:**
  - The product's `target?.focus()` was disabled in the working tree only, never committed, and the client rebuilt.
  - The corrected Create and Publish checks failed, as did both existing Cancel checks.
  - The source was then restored, and `git diff --quiet 37d64cd -- src/alveara-client/src` exits 0.
- **Static checks:** `tsc -b` exit 0. oxlint reports 115 warnings and 0 errors.
- **Consistency:**
  - Plan `--check`: PASS, 133 steps.
  - Coverage `--check`: current.
  - Since R4, the only paths that changed are this spec and PROGRESS.md.
- **Environment check on the parent:** PASS 32 of 32.

## Hashes (committed blobs)

| File | sha256 |
|---|---|
| `src/alveara-client/e2e/forms-real-backend.spec.ts` | `3004b3f01efa59e84c58c7827b32d7aee0772ccd10ad818d0943f9c5cd4df551` |
| `docs/design/evidence/ALV-N028/stage1/stage2-plan.json` | `635aacae46e3abac975ca3f8fa710d218fe27bb1a693ee6be17b457fe933ea1e` |
| `docs/design/evidence/ALV-N028/stage1/expectations/R-2.json` | `a169aabccaff864f7f58ea2b088fdf6c0ff6fd998a3bc15857409275c9c1e68f` |
| `docs/design/evidence/ALV-N028/stage1/expectations/environment.json` | `9f23870a1ce65a96cff2caa82197885154675c61a0e25a3510806b5f5eab5744` |
| `docs/design/evidence/ALV-N028/stage1/expectations/F-chrome-W26.json` | `ebe645e8c8ebaf52f47c1df3739c4748963ffa2ab0d6a94bb783d7725bc79dda` |
| `docs/design/ALV-N028_STAGE1_CONTRACT.md` | `c71228a6f2565cc726070a7f0ef6ed3803aa820ea359d53caa2f2434f9354d0d` |

Leak baseline: `leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`.
