# ALV-N027 — V4 diagnostic run Go (R75)

Date: 2026-12-08

## Decision

Following Q1-r5, Q2, Q3 and Q4-r6 review, **GO for one V4 full-matrix diagnostic run** using the approved R6 source. This is a diagnostic rehearsal, never BR-7 evidence. The application commit, BR-7 manifest and BR-7 execution remain blocked pending separate review and authorization.

## Pre-run checks

Immediately before execution, verify the R6 manifest SHA-256 `6bd469f888804013e59df01fe0e6572de5027f135236210c46c5de47713fb3c9` and all four source hashes pinned by it. Verify `scratchpad/v4-test5` does not exist. Verify repository HEAD `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`, the 13 expected working-tree entries and raw `git diff -- src` SHA-256 `bd18e2d2b52bbfb8b5f9ba928cec8a3236426e0a58906b7b34b776d440253f84`. Verify all 72 Test-Data files against their inventory, database residue `1 0 0`, no walkthrough database, ports 5072 and 5173 free, and no unrelated server that could be reused. Stop before launch on any mismatch.

## Authorized command

Run exactly once in Git Bash, capturing the complete driver output and its exit code in new scratchpad evidence files:

```bash
V4_MANIFEST_SHA=6bd469f888804013e59df01fe0e6572de5027f135236210c46c5de47713fb3c9 bash /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-plan-r6/v4.sh run
```

The driver must perform its before gates, isolated `--list` discovery of exactly ten reviewed tests, a second gate immediately before X, then one full ten-test matrix run through the established real-backend runner. Its X timeout is 600 seconds. It must perform after gates and process comparison, validate the fresh JSON evidence against the reviewed 24 measurement keys and exact 90 axe keys, generate a structured verdict, then finalize and hash the evidence. A failed gate or discovery must prevent X. No package installation, manual edits or retry is authorized.

## Time and recovery boundary

The 15-minute deadline is an **observation deadline**, not a guarantee that every process will terminate. If the run is still active at that deadline, stop observing, report it unresolved and unsuccessful for acceptance, mark unavailable checks NOT_VERIFIED and preserve evidence. Do not terminate processes or manually remove a database, output folder or config. The runner's scoped GNU timeout is the only approved automatic termination attempt. Any recovery needs separate review.

## Required report

Report pre-run checks; discovery identities and exit; before-X gate; X child/driver exit and complete test summary; exact 90 axe entries and blocking counts; all 24 required measurements and their thresholds, including narrow owner-note wrapping; after gates, database/port and process classification; `verdict.json` fields and failure reasons; final driver exit; evidence file inventory and SHA-256 hashes. Distinguish test failure, timeout, cleanup failure and boundary failure if more than one occurs. Preserve all earlier source sets, V3 and Q1–Q4 evidence. Stop after V4 regardless of result. No application commit or BR-7 work follows automatically.
