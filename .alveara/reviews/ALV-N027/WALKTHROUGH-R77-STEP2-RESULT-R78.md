# ALV-N027 — R77 step-2 result review (R78)

Date: 2026-12-08

## Decision

**The two R77 source edits and focused checks are accepted as a working-tree draft.** They are not yet browser- or build-proven. No staging, commit, Q5, V4 rerun or BR-7 is authorized by this result review.

## Independent verification

The saved `r77-change.diff` is SHA-256 `f6502f2341923e88d327f5d38859404d84b0c50583724cde6d1671a96a7b30d3`. It includes only the one build-line change and the configuration-table wrapper on top of the existing U-099 actions-cell working diff. The wrapper uses the existing `.alv-table-scroll` class, a named region and `tabIndex={0}`; the table markup and U-099 inner actions `<div>` remain. The runner build command now includes `-nr:false`; its database and cleanup code are unchanged.

Current working-file SHA-256 values match the reported `beb89f459949033d4e0d8d6fb0d88d44b6c8b66c314d21e819a42d5a2e619c5c` for `ConfigEntityPanel.tsx` and `0ddb37676b925784393d72b8ffb948e5843ddb6062d956c95286cccf475536d5` for `Invoke-RealBackendWalkthrough.ps1`. Repository HEAD remains `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`, the tree has the expected 14 entries, and raw `git diff -- src` SHA-256 is `e039d8003a36df40d54c67a90c462a657a37cb748e62c7a0db7d0cf5eb9cf85e`.

The successful absolute-path PowerShell parse reports zero errors. The initial relative-path command did not read the script and is a tooling error, not a parse result. Focused vitest passed 27/27 in 9 seconds, TypeScript exited 0 in 12 seconds, and oxlint exited 0 in one second.

**Correction to the implementation report:** oxlint reported **four warnings**, at lines 132, 146, 367 and 404, not two. The diff shows none of those lines was added or changed by the R77 wrapper edit. The committed version was not linted for a direct warning comparison. This discrepancy does not change the exit-0 lint result and does not require a repeat run.

The accessible scroll region is still a proposed remedy: only a real browser check can show whether it contains the Staff table's narrow-width overflow. Likewise `-nr:false` needs Q5 evidence that no new MSBuild reuse node remains after this build in the local environment.
