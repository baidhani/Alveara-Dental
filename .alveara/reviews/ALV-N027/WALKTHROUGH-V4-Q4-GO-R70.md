# ALV-N027 — V4 Q4 discovery Go (R70)

Date: 2026-12-08

## Decision

Following the Q3 PASS reviewed in R69, **GO for Q4 only, once**, using the approved R5 driver and pinned manifest. V4 execution, the application commit and BR-7 remain blocked. Q4 is Playwright test discovery; it does not run the matrix tests.

## Pre-run checks

Immediately before execution, verify the R5 manifest SHA-256 is `f95c0238f5ad71b5a052b9002e5e1829aa13232693a53e59ec61c3d535769457` and the four source files match it. Verify `v4-probes/Q4` is absent. Verify HEAD `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`, the 13 expected working-tree entries and the application `git diff -- src` SHA-256 `bd18e2d2b52bbfb8b5f9ba928cec8a3236426e0a58906b7b34b776d440253f84`. Stop before discovery on any mismatch.

## Authorized command

Run exactly once in Git Bash:

```bash
V4_MANIFEST_SHA=f95c0238f5ad71b5a052b9002e5e1829aa13232693a53e59ec61c3d535769457 bash /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-plan-r5/v4.sh q4 /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-probes/Q4
```

Q4 runs before and after integrity gates and process inventories around `playwright test --list`, through the verified local Playwright installation, with a 60-second discovery limit. It must discover exactly the ten expected titles in `expected-titles.txt`, in the chromium project and `slice2-matrix-real-backend.spec.ts`, with `Total: 10 tests in 1 file`. Discovery output is isolated under Q4. Any failed gate, discovery mismatch or newly observed process classified as residue or not verified makes Q4 fail. Process inventories are snapshots and cannot prove the absence of short-lived processes between them.

## Report and stop rule

Report the exact discovered test list and count; effective project, workers, retries and repeat settings; before and after gate results; process-inventory and classification results; discovery output contents; exit code; and SHA-256 hashes for all Q4 evidence and driver records. Report any service, database, browser or Vite activity observed during discovery. Preserve Q1–Q3, V3 and all source sets. Stop after Q4 regardless of result. No retry, source edit, manual cleanup, V4 execution or BR-7 run is authorized by this Go.
