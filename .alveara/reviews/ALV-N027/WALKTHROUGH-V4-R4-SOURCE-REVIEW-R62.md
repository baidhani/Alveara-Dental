# ALV-N027 — V4 R4 source review (R62)

Date: 2026-12-08

## Decision

R4 is **held for one narrow correction**. Q1 rerun, Q2–Q4, V4, the application commit and BR-7 remain blocked. This review authorizes preparation of a corrected source set and manifest for static review only. It does not authorize a probe or other execution.

## Independently verified

The R4 ZIP is 19,230 bytes with SHA-256 `0b500cc88011a673f04ff3d9be7ce6d5032b4db3a0410b54e43260907bf07963`. Its six entries and their bytes match the reported source, manifest and diff hashes. The four-file manifest has SHA-256 `c3c1f7f67c863493e6e7982aafc67aaae25115936a054d9846eaa38cca7a6175` and pins the four files actually in the ZIP. The three unchanged source files are byte-identical to R3. `v4.sh` contains no CR bytes. A direct R3-to-R4 diff matches the supplied diff: revision and path updates, timeout comments, and the timeout branch. Repository HEAD remains `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`, with the expected 13 status entries. No probe was run in this review.

The classification now requires raw exit 124 and the exact observed GNU timeout diagnostic, and leaves exit 137 without that diagnostic as `EXIT 137`. This is consistent with the R61 decision. The verdict layer does not need a change for this correction.

## Required correction

R61 specified that elapsed time meet the five-second Q1 limit. R4 retains `t1 - t0 >= limit - 1`, which would allow a four-second count to be classified as `TIMEOUT` in Q1. Change that threshold to `t1 - t0 >= limit` and update the adjacent comment. Preserve every other R4 rule. If the coarse `$SECONDS` clock is the reason for the one-second tolerance, state and justify it before using a weaker criterion; the observed Q1 duration was five seconds.

Submit the exact new diff and full SHA-256 hashes for the revised source, independent manifest and archive. Keep R3/R4, V3 and failed Q1 evidence immutable. Verify the same repository and source-diff pins and confirm the fresh Q1 output folder is absent. After the source review, a separate Go is still required to rerun Q1 once. A Q1 pass would not automatically authorize Q2.
