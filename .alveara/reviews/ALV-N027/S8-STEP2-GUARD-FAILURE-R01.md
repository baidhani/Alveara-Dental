# ALV-N027 slice 8 Step 2 guard failure — review R01

- Date: 2026-12-04
- Reviewed output: `S2-1-guard.txt`, 4/9; `S2-0-typecheck.txt`, exit 0
- Tree: local `main` at `9b4b2e0`, uncommitted Step 2 code
- Decision: **GO for a test-harness repair and a resumed Step 2 set. Keep the original failed output. No Step 2 commit is approved yet.**

The five failed cases are all planted hook-check fixtures. Each reports zero renderers, including the positive fixture. The two real-source tests and two direct-format guard fixtures passed, but the required per-component negative proof is absent. The fixture imports `./fmt` from a virtual directory; its compiler host supplies files but does not explicitly resolve that virtual module. This is a plausible harness cause, not yet a confirmed diagnosis.

## Authorized repair and run sequence

1. Change only the static-check test/harness files to make `/fx/screen.tsx` resolve `./fmt` to `/fx/fmt.ts`. Add a fixture self-check that fails clearly if the imported formatter symbol does not resolve to the virtual formatter declaration. Keep the two-component, nested-component, callback and other planted cases unchanged.
2. Make the real-source renderer list durable. A runner-provided path under the Step 2 evidence directory is acceptable; the test must assert that the complete list was written. Keep the count and zero-findings assertions. Do not rely on `console.info` appearing in Vitest output.
3. Rerun the guard file first, saving output under a new name. Require all nine tests to pass and the complete renderer-list file to exist. If any fixture still yields zero renderers unexpectedly, stop for review.
4. If the guard passes, resume the remaining Step 2 run set, one run at a time, with full saved output and a fresh 10-minute resumed-segment cap. The plan's exact U-054 rule and all other stop rules remain. The original S2-0 and failed S2-1 outputs stay unchanged.

No formatter, hook, settings, session or other product change is authorized by this repair. No push or checkpoint is authorized.
