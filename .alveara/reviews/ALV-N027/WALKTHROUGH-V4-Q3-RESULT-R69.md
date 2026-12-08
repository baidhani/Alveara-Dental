# ALV-N027 — V4 Q3 result review (R69)

Date: 2026-12-08

## Decision

**Q3 passed and is closed.** It validates the R5 verdict and finalization functions against the 21 approved synthetic fixtures. It does not turn synthetic evidence into a V4 pass or establish real browser execution.

## Evidence independently checked

`q3-results.txt` is SHA-256 `0cf8d533c899a7c5abad46b347eb6e4629aafc7a1684069a1a3d7d78dee358ec`; the driver exit record says exit 0 in under one second. The file lists 21 `OK` outcomes and `Q3 PASS`. Each outcome matches its fixture's expected verdict exit, `final()` exit and exact failure-reason categories in the approved `q3.js` source. The valid synthetic fixtures 01 and 17 have verdict 0 but final 79. The missing-verdict fixture 16 has final 79. The simultaneous runner and post-gate failure fixture retains both classes of reason.

The per-file inventory `v4-probes-Q3.hashes.txt` is SHA-256 `a5289f5174002cbed471f2869c8e0842ee4e7867c72381abd2085feaa1ff539c`. I independently rehashed all 180 listed files and compared the listed paths to the 180 files on disk: zero hash failures and zero path differences. The driver output hash matches the reported `2306b6d041dc236ba35f89677b8811fefe269ecb99c0d94691280234fb0015a2`; its exit record hash matches `c08dfa98a461cfca7687f59c23a49853d83acc5b23b96803b9d21e686a02c6d7`.

Repository HEAD remains `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b` with the expected 13 working-tree entries. `v4-probes/Q4` is absent. No probe was run in this review.
