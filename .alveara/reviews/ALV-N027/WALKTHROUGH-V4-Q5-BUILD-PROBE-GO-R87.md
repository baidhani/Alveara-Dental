# ALV-N027 — Q5 build-only probe Go (R87)

Date: 2026-12-08

## Decision

**GO to run Q5 once, on the R10 source and manifest only.** Q5 is a build-only diagnostic for `dotnet build ... -nr:false` and post-build process residue. It is not V4 or BR-7 evidence. Do not draft R11 before Q5 reports; its result may affect the next revision.

Use the full, reviewer-approved manifest SHA-256 `1103570ad93d6bf0a359bfed106bd9cf7f171e415abf65ec3a4d2bc19ba90ebe`. The approved `v4.sh` SHA-256 is `545caac63adfcb9d34580f3edd802c8d16629649b6c2340004f88691dc4f1887`. I rechecked those two hashes and confirmed `scratchpad/v4-probes/Q5` was absent at this review.

## Pre-run conditions

Immediately before execution, verify that the manifest still has the approved hash, all four R10 source files match it, and the Q5 output directory does not exist. Verify repository HEAD `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`, exactly the 15 approved working-tree entries, `src` diff SHA-256 `e039d8003a36df40d54c67a90c462a657a37cb748e62c7a0db7d0cf5eb9cf85e`, runner SHA-256 `0ddb37676b925784393d72b8ffb948e5843ddb6062d956c95286cccf475536d5`, and ledger SHA-256 `9dffef6ca84bd1e7814581cdd004276c669d1248c837ed9e975134c6d7cf8233`. If anything differs, stop before Q5 and report it.

## One authorized command

From Git Bash, execute once:

```bash
V4_MANIFEST_SHA=1103570ad93d6bf0a359bfed106bd9cf7f171e415abf65ec3a4d2bc19ba90ebe bash /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-plan-r10/v4.sh q5 /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-probes/Q5
```

The driver must refuse an existing output directory. Q5 takes before/after integrity gates and process inventories, then builds only if the baseline inventory and before gate pass. It does not start a database, API, Vite or browser. Its reviewed timeout mechanism is limited to the launched PowerShell process; it does not prove containment of a persistent descendant. Do not manually stop or delete any process or resource if Q5 fails or leaves residue.

## Result report

Stop after this single Q5 run, whatever the result. Report the build's raw and classified exit status, elapsed time, both gate verdicts, process inventory and classification results (including any MSBuild or compiler server), database and port state, repository pins, driver exit code, and full hashes of every retained evidence file. If a process or resource remains, leave it in place and report its identity. Preserve all output on failure. The previously agreed 15-minute observation deadline applies; if execution is unresolved at that deadline, report NOT_VERIFIED and seek a separate recovery decision.

Q2–Q4, V4, R11 source changes, application staging or commit, and BR-7 remain unauthorized by this Go. A Q5 PASS does not authorize V4.
