# ALV-N028 Stage 1 freeze record, revision 3 (C-4 Options c and c2)

**The candidate is the commit that adds this file.** Its parent is `52ac77ad6a5151cd8157c0ebb91d276c5894142f`. Each Stage 2 window records the full 40-character candidate it ran on, read from `HEAD`.

- **Replaces as candidate:** `a7e46ed14fd85e073c31cd0bd97182de5525954e` (`FREEZE_RECORD_R2.md`). It is kept unchanged, as are `FREEZE_RECORD.md` (ebbaef5) and the failed Window 1 evidence.
- **Authority:** owner Options (c) and (c2), 2026-12-14; no further review round is required. Window 1 runs under the owner's existing Go and starts again from E1.
- **Unchanged:** every acceptance criterion and every expectation file.
  - `environment.json` is as in R2: `9f23870a1ce65a96cff2caa82197885154675c61a0e25a3510806b5f5eab5744`.
  - The product diff and its authorized react-router exception are as in R2.
- **Changed since R2:**
  - C-4 runs `npx oxlint --format default`, and its abort check is narrowed to C-4 only. See `RR_UPGRADE_RECORD.md` section 7.
  - Plan `stage2-plan.json`: sha256 `635aacae46e3abac975ca3f8fa710d218fe27bb1a693ee6be17b457fe933ea1e`. It is 133 steps (window 1: 56, window 2: 70, window 3: 7), and only C-4 differs.
  - Contract blob sha256: `fb3fcdb3fcb445f1d21e7b2fd8982826ee0456b33241d66c4a586412952eca3e`.
  - `RR_UPGRADE_RECORD.md` blob sha256: `8c10df36d5585343927d907bde26cc1e130d0132eff9a64a24d3bf9392672a3a`.
- **Not authorized by this record:** a release or a push. ALV-N028 stays PLANNED.
- **Session:** CC-20261123-q4vn.

## Checks on the parent

- Environment check: **PASS 32 of 32**.
- Plan `--check`: PASS, 133 steps.
- Coverage `--check`: current.
- Stage 2 tooling tests: 24 of 24 passed, including `stage2-c4-abort-scope.test.mjs`.
- C-4 controls in the real evaluator:
  - The real log passes.
  - An abort, a nonzero exit, lint errors and a missing summary all fail.

## Leak baseline

As in R2: `leak-freeze-r2.json`, sha256 `8a07516346639cf4635c755e485c15fe14fb2cd59747ae121fb5b7849ed57143`. It records 33 databases, 9 files, 16 folders, 211 run folders and 0 logins.
