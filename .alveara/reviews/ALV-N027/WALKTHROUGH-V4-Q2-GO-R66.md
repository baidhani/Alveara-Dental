# ALV-N027 — V4 Q2 Go (R66)

Date: 2026-12-08

## Decision

Following the Q1-r5 PASS reviewed in R65, **GO for Q2 only, once**, using the approved R5 driver. Q3–Q4, V4, the application commit and BR-7 remain blocked. Q2 is a synthetic exit-code propagation probe; its verdict fixtures must fail without real matrix evidence even when a child exits 0.

## Pre-run checks

Immediately before execution, verify the R5 manifest SHA-256 is `f95c0238f5ad71b5a052b9002e5e1829aa13232693a53e59ec61c3d535769457`, the four source files still match its entries, and `v4-probes/Q2` does not exist. Verify HEAD remains `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b` and the application `git diff -- src` SHA-256 remains `bd18e2d2b52bbfb8b5f9ba928cec8a3236426e0a58906b7b34b776d440253f84`. Stop before the probe if any check fails.

## Authorized command

Run exactly once in Git Bash:

```bash
V4_MANIFEST_SHA=f95c0238f5ad71b5a052b9002e5e1829aa13232693a53e59ec61c3d535769457 bash /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-plan-r5/v4.sh q2 /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-probes/Q2
```

Q2 runs two native-command controls through `x_launch`: exit 7, then exit 0. Expected `q2-results.txt` lines are `x_launch rc=7 x.status=EXIT 7 verdict exit=87` and `x_launch rc=0 x.status=EXIT 0 verdict exit=87`, followed by `Q2 PASS`. The overall driver should exit 0 only if both comparisons hold; neither synthetic case is an actual V4 PASS.

## Report and stop rule

Report both child exit codes, timeout diagnostics (if any), `x.status` values, verdict exit codes, overall driver exit code, and SHA-256 hashes of all Q2 evidence. Preserve all earlier source and probe evidence. Stop after Q2 regardless of result. No retry, source edit, manual cleanup or later probe is authorized by this Go.
