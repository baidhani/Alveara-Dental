# ALV-N027 — V4 Q3 Go (R68)

Date: 2026-12-08

## Decision

Following the Q2 PASS reviewed in R67, **GO for Q3 only, once**, using the approved R5 driver and its pinned manifest. Q4, V4, the application commit and BR-7 remain blocked.

## Pre-run checks

Immediately before execution, verify the R5 manifest SHA-256 is `f95c0238f5ad71b5a052b9002e5e1829aa13232693a53e59ec61c3d535769457` and all four source hashes match that manifest. Verify `v4-probes/Q3` is absent and the preserved V3 runner log at `v3-test5/runner.out.log` exists. Verify HEAD `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b` and the application `git diff -- src` SHA-256 `bd18e2d2b52bbfb8b5f9ba928cec8a3236426e0a58906b7b34b776d440253f84`. Stop before execution on any mismatch.

## Authorized command

Run exactly once in Git Bash:

```bash
V4_MANIFEST_SHA=f95c0238f5ad71b5a052b9002e5e1829aa13232693a53e59ec61c3d535769457 bash /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-plan-r5/v4.sh q3 /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-probes/Q3
```

Q3 creates 21 marked synthetic fixture directories and exercises the actual `verdict()` and `final()` functions. Each fixture must match its expected verdict exit, final exit and exact failure-reason categories. The valid synthetic fixture may have verdict exit 0 but must have final exit 79; no synthetic fixture is eligible for a real V4 PASS. The driver should exit 0 only if all fixture comparisons pass.

## Report and stop rule

Report the 21 fixture outcomes, any mismatched reason categories, overall Q3 and driver exit codes, and SHA-256 hashes for Q3 evidence and driver records. Confirm HEAD and source diff remain pinned after the probe. Preserve Q1, Q2, V3 and all source sets. Stop after Q3 regardless of result. No retry, source edit, manual cleanup or Q4 execution is authorized by this Go.
