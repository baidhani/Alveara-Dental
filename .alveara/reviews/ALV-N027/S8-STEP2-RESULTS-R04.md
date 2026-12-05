# ALV-N027 slice 8 Step 2 results — review R04

- Date: 2026-12-04
- Tree under test: local `main` at `9b4b2e0`, uncommitted Step 2 client changes
- Decision: **APPROVED for one local Step 2 commit with the evidence and records below. Step 3, push and checkpoint need separate decisions.**

## Result

The original hard guard run failed 4/9 because the planted virtual imports did not resolve; its output is retained. The repaired guard passed 10/10, including the virtual-import self-check and the mandatory two-component planted fixture. The durable renderer list records 117 components, 54 date-formatting functions and zero findings. The formatter, session, settings and K1–K5 focused runs passed. A missed unpadded statement-line assertion failed 18/19, was retained and then passed 19/19 after the one-line approved format update. The first full suite was 2795/2798: two exact U-054 failures plus an unclassified new form. The A4 guard correctly caught that gap. Inventory row 47b and the single `INL` allowlist entry were added without weakening the guard; its focused run passed 8/8.

The final full client unit suite is **2797/2798, not green**. Its sole failure is the frozen U-054 first signature in `MfaEnrollmentRequired.test.tsx` at line 68, with the exact expected error. The second U-054 test passed on that run; it failed on the earlier full-suite run. U-072 did not occur. No other test failed. The final run's output and the earlier not-green output are both retained. The success toast now confirms the save without promising that a failed identity refresh has updated screens.

## Commit conditions

Commit the Step 2 client code and tests, inventory row 47b and its allowlist entry, the narrow Step 1 plan correction, all Step 2 outputs and renderer list, an evidence note, the immutable Step 1 commit review R04 and Step 2 reviews R01–R04, and a PROGRESS entry. The evidence note must retain every failed run and distinguish the final not-green full suite from a pass; use committed-blob hashes as primary. No unreviewed product or assertion change belongs in this commit. After committing, report the exact file list, hashes and branch state. ALV-N027 remains open.
