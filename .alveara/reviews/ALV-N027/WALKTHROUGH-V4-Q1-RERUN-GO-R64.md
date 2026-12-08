# ALV-N027 — V4 Q1 rerun Go (R64)

Date: 2026-12-08

## Decision

**GO for Q1-r5 only, exactly once.** R5 source and manifest were approved in R63. Q2–Q4, V4, the application commit and BR-7 remain blocked regardless of Q1's result.

## Pre-run verification

I independently rehashed the four R5 source files and `v4-r5.sha256`; all match R63. The manifest SHA-256 is `f95c0238f5ad71b5a052b9002e5e1829aa13232693a53e59ec61c3d535769457`. `v4-probes/Q1-r5` is absent. Repeat these checks immediately before the run; stop if any value changes or the folder exists.

## Authorized command

Run once in Git Bash:

```bash
V4_MANIFEST_SHA=f95c0238f5ad71b5a052b9002e5e1829aa13232693a53e59ec61c3d535769457 bash /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-plan-r5/v4.sh q1 /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-probes/Q1-r5
```

This authorization covers the Q1 timeout and plain-exit-137 controls, its independent sentinel, and the driver's post-run read-only gates. It does not authorize product, database or browser execution, a retry, manual cleanup, source edits or a later probe.

## Required report

Report the raw GNU timeout exit code, exact timeout diagnostic and measured duration; timeout child's PID and creation time and whether that identity terminated; sentinel PID and creation time before and after; plain exit-137 classification; all post-run gate results; driver exit code; and SHA-256 for every new evidence file. Preserve R3/R4 source, V3 evidence and the first failed Q1 evidence. Stop after this Q1 outcome, even if it passes. If any identity, timeout attribution or boundary check is ambiguous, report failure without intervening in processes or files.
