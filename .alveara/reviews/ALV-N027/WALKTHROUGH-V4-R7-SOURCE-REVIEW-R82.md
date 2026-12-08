# ALV-N027 — V4 R7 source review (R82)

Date: 2026-12-08

## Decision

**Revision required. Q5 and the V4 rerun remain blocked.** I reviewed the actual R7 diff and driver source without executing them. The proposed runner pin, 14-entry tree pin and Q5 result conditions are directionally sound, but the submitted source has a blocking V4 finalization defect and two Q5 preflight mismatches.

The source ZIP is SHA-256 `f0b18c1105f47fbe3ca8622cfd80b43fc01bde0d97cf9d02b731723e82722946`. Its four file contents match the on-disk R7 source and independent manifest `v4-r7.sha256` (SHA-256 `99f78bda1a11fd527cb88cc34046fbef633c4c6cfbac89604a203afb5bf16471`). The changed `v4.sh` is SHA-256 `f1840a6fba460801f5666b92a5d2ebfc06f5defd8d24199423b66c78edb6e477`; the R6-to-R7 diff is SHA-256 `5f0c054506fd71ab6502a4c9bb1b1a845196c9272357b4f2bf4f96c1f9120837`. The non-executing syntax checks were reported as clean; no probe was run for this review.

## Required corrections

1. **Restore the run start timestamp.** In `v4.sh` around line 230, `now > "$B/start.epoch"` sits after an inline `#` and is therefore a comment. Later `window.txt` reads that missing file, and `finish()` requires a nonempty `start.epoch`. Even a fully passing matrix would fail evidence freshness/finalization. Put the timestamp command on its own executable line immediately after `fresh "$B"`. Keep the output directory `v4-test5-r7` fresh and preserve the failed `v4-test5` evidence.
2. **Gate Q5 on the baseline process inventory.** At lines 312–314, `procs ...; pb=$?` can fail, yet Q5 starts the build when only `g1` is zero. If the baseline cannot be verified, record “build not run”, perform bounded after-checks if useful, and fail Q5. Do not launch a build without a usable before inventory. Preserve the separate gate and inventory statuses in evidence.
3. **Match the runner's build working directory.** The reviewed runner pushes to `src/Alveara.Api` before `dotnet build $hostProject --nologo -v q -nr:false`. Q5 remains in the repository root after `gate()`. Run the same command from `src/Alveara.Api` using literal-path-safe navigation, while retaining the absolute host project path, or explicitly demonstrate that the difference cannot affect this probe. The simpler correction is to align the working directory.

## Scope and next submission

Prepare a new immutable source folder and manifest. Show the exact R7-to-new-revision diff, full hashes for the four source files and manifest, and a non-executing syntax parse. Review the failed-baseline-inventory path and the run timestamp/finalization path statically. Do not run Q5, Q1–Q4, V4, a build or BR-7, and do not stage or commit application code under this decision. The prior R5 and R6 probe results remain records of those revisions; any affected probe on the corrected driver needs its own later Go.

The U-103 finding row is reviewed separately in R81.
