# ALV-N027 — V4 R7 driver draft Go (R80)

Date: 2026-12-08

## Decision

**GO to prepare R7 driver, Q5 probe and manifest source for static review only.** This is independent of the U-103 row draft. No script execution, build, browser run, source commit, staging or BR-7 work is authorized.

## Required R7 changes

1. Pin the current application working diff SHA-256 `e039d8003a36df40d54c67a90c462a657a37cb748e62c7a0db7d0cf5eb9cf85e`, the expected 14 working-tree entries, and the working-file SHA-256 `0ddb37676b925784393d72b8ffb948e5843ddb6062d956c95286cccf475536d5` for `scripts/Invoke-RealBackendWalkthrough.ps1`. The runner pin must be checked by the integrity gate before discovery/build, immediately before X and after the run. A runner hash failure must stop X and prevent PASS.
2. Add Q5 as a **build-only** probe using the same chain-host project and exact `dotnet build ... --nologo -v q -nr:false` command as the reviewed runner. Use a fresh `v4-probes/Q5` directory, before and after integrity gates covering the original 13 checks **plus the new runner hash**, and process inventories. Require build exit 0 and process classification 0. A new MSBuild reuse node, compiler server, unknown or V4-related residual process must fail Q5. Do not start a database, API, Vite or browser and do not terminate processes manually or automatically. Preserve all evidence on failure.
3. Change the V4 diagnostic output to a fresh `v4-test5-r7` directory; preserve the failed `v4-test5` folder. Retain the reviewed exact discovery, timeout, measurement/axe, verdict and final-hash rules unless a change is specifically justified and disclosed.
4. Pin the four R7 implementation files in a new independent SHA-256 manifest. Submit the exact R6-to-R7 diff, full source and manifest hashes, a source ZIP, and a static explanation of Q5 success/failure/timeout paths and exit-code precedence. Identify which earlier probe results still apply to unchanged functions and any affected probe that would need repeating before V4.

Only non-executing syntax parses and hashing are authorized while drafting. Preserve R3–R6, V3, Q1–Q4 and the failed V4 evidence. Q5 needs a separate Go after R7 source review; a Q5 pass does not automatically authorize a V4 rerun.
