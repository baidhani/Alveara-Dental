# ALV-N027 — V4 Q4-r6 Go (R73)

Date: 2026-12-08

## Decision

**GO for Q4-r6 only, exactly once.** R6 source and manifest were approved in R72. V4 execution, the application commit and BR-7 remain blocked regardless of Q4-r6's result.

## Pre-run verification

I independently rehashed the four R6 source files and `v4-r6.sha256`; all match R72. The manifest SHA-256 is `6bd469f888804013e59df01fe0e6572de5027f135236210c46c5de47713fb3c9`. `v4-probes/Q4-r6` is absent. Repository HEAD is `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`, with the expected 13 working-tree entries; raw `git diff -- src` SHA-256 is `bd18e2d2b52bbfb8b5f9ba928cec8a3236426e0a58906b7b34b776d440253f84`. Repeat these checks immediately before execution and stop on any mismatch.

## Authorized command

Run once in Git Bash:

```bash
V4_MANIFEST_SHA=6bd469f888804013e59df01fe0e6572de5027f135236210c46c5de47713fb3c9 bash /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-plan-r6/v4.sh q4 /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-probes/Q4-r6
```

The run is limited to the driver's before and after gates, process inventories, and isolated Playwright `--list` discovery. It must not execute matrix tests. Discovery must select exactly the ten reviewed chromium test identities in `slice2-matrix-real-backend.spec.ts`. The process check must omit only each inventory PowerShell process's own PID, while retaining other processes for classification.

## Required report and stop rule

Report the discovered titles and count; before and after gate results; both inventory statuses and the new-process classification; discovery-output contents; exit code; and SHA-256 hashes for all Q4-r6 evidence and driver records. State any service, database, browser or Vite activity observed, while retaining the snapshot visibility limitation. Preserve the failed first Q4 and all earlier source and probe evidence. Stop after Q4-r6 regardless of outcome. No retry, manual cleanup, source edit, V4 execution or BR-7 run is authorized by this Go.
