# ALV-N027 — V4 R5 source review (R63)

Date: 2026-12-08

## Decision

**R5 source and its pinned manifest are approved for Q1 consideration.** This review does not authorize Q1 execution. Q1 requires a separate Go quoting the full manifest hash and using a fresh output directory. Q2–Q4, V4, the application commit and BR-7 remain blocked.

## Independent verification

- `v4-r5-source.zip`: 19,267 bytes, SHA-256 `1b67635e9a2c4e808ad4711327b629cdacaacfd497305a30c6304ecd72c061c3`. Its six entries match the reported sizes and hashes.
- `v4.sh`: 28,021 bytes, SHA-256 `f1a655bb01e387073fa80dd6b83f9cb91957c69711185f5976ceae2a5f052c43`, with no CR bytes. `v4-verdict.js`, `q3.js` and `expected-titles.txt` match their R4 hashes. The independent `v4-r5.sha256` manifest is SHA-256 `f95c0238f5ad71b5a052b9002e5e1829aa13232693a53e59ec61c3d535769457` and pins exactly those four source files. The supplied R4-to-R5 diff is SHA-256 `dd37fb0b58fa94e7199e8a7e987bf46a39cc8b3bd8580b7b93446eefd2cd425d`.
- The source diff changes the revision header, plan and manifest paths, the adjacent TIMEOUT comment, and `t1 - t0 >= limit - 1` to `t1 - t0 >= limit`. The exact-message and raw-124 checks from R4 remain. A count below the limit fails closed as ambiguous. Q1's timeout-status check already requires `TIMEOUT`.
- Repository HEAD is `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`, with the expected 13 working-tree entries. The raw `git diff -- src` SHA-256 is `bd18e2d2b52bbfb8b5f9ba928cec8a3236426e0a58906b7b34b776d440253f84`. The Test-Data inventory lists 72 files; all 72 hashes and the enumerated path set match. `v4-probes/Q1-r5` is absent.

## Next decision

A Q1-only Go may authorize one run of `v4-plan-r5/v4.sh q1` into `v4-probes/Q1-r5`, with `V4_MANIFEST_SHA=f95c0238f5ad71b5a052b9002e5e1829aa13232693a53e59ec61c3d535769457`. Before execution, confirm the source and manifest hashes and folder absence. Report the raw timeout status and diagnostic, child and sentinel identity, plain-exit-137 control, post-run gates, exit code and evidence hashes. Preserve all R3/R4, V3 and failed Q1 evidence. Stop after Q1 regardless of outcome; no Q2 follows automatically.
