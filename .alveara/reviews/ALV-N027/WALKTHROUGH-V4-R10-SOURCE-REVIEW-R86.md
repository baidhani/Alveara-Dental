# ALV-N027 — V4 R10 source review (R86)

Date: 2026-12-08

## Decision

**R10 source is approved for the Q5 build-only probe, subject to a separate Q5 Go.** This review does not start Q5 and does not approve a V4 rerun, application commit or BR-7.

I reviewed the R9-to-R10 diff and the actual source. The only functional changes are the 15-entry working-tree pin and a full SHA-256 check of the U-103 ledger inside the shared `gate()` function. A mismatch returns FAIL; a hash error or timeout returns NOT_VERIFIED. The common gate runs before and after Q5, and before, immediately before X, and after a V4 run. Q5's existing baseline inventory guard and terminating `Set-Location` remain intact.

I independently verified:

- R10 ZIP SHA-256 `1f47204731c779eedd32ec7f6896ed2d377fefb2bb9fd545a5ff56e61504848c`; its four source entries and manifest match the on-disk files.
- `v4.sh` SHA-256 `545caac63adfcb9d34580f3edd802c8d16629649b6c2340004f88691dc4f1887`.
- Independent manifest `v4-r10.sha256` SHA-256 `1103570ad93d6bf0a359bfed106bd9cf7f171e415abf65ec3a4d2bc19ba90ebe`.
- R9-to-R10 diff SHA-256 `e6e1f1e51e545192a320b1dd1e9b365dd47a613b3ea38f4c580341d986dcadf5`.
- Ledger SHA-256 `9dffef6ca84bd1e7814581cdd004276c669d1248c837ed9e975134c6d7cf8233`; runner SHA-256 `0ddb37676b925784393d72b8ffb948e5843ddb6062d956c95286cccf475536d5`; HEAD `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`; and 15 working-tree entries matching the listed expected paths.
- The reported non-executing `bash -n` and two `node --check` syntax checks exited zero. The fresh `v4-probes/Q5` and `v4-test5-r7` directories are absent at review time.

## V4 run-path issue

**V4 remains blocked for an additional reason.** In `run)`, `procs "$B/procs-before.txt"; pb=$?` is followed by the before gate, but the decision to launch discovery and X checks only `pre.status`. If the baseline process inventory fails while the gate passes, V4 can still launch without a usable process baseline. Before V4 receives a Go, revise the run path to record the failed inventory as NOT_VERIFIED, prevent discovery and X, and retain bounded after-checks and evidence. This change need not precede Q5 because Q5 already blocks its build on `pb != 0`. A later source revision must receive focused review; repeat any probe affected by that revision as determined then. The absence of complete process containment remains a disclosed limitation.

## Next authorization boundary

Q5 needs its own Go quoting the full R10 manifest SHA-256 above. Before such a run, recheck the four source hashes against that manifest, the repository pins, and that the Q5 output directory is still absent. Q5 must run once only, preserve all output, stop on any failure or unexpected resource, and not manually or automatically clean up processes or databases. Its result cannot by itself authorize V4.

No script, probe, build or browser was executed in this source review.
