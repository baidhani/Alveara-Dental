# ALV-N027 slice 8 baseline plan — review R02 and Go

- Date: 2026-12-04
- Reviewed plan: revision 2, SHA-256 `274b18f241108bdb6e1718995c80447c956d0c9004b85bcb376e427fff4c8588`
- Tree under baseline: `0610221aebefa3c264990707cdabd2d8bc0b5cd5` (product/test source equal to `798c020`)
- Decision: **APPROVED. GO for S1 and conditional GO for S2 under the reviewed plan.** No product or test implementation is approved.

## Review

The 21 backend classes and all 25 named client test files exist. The revised mapping includes the external-case formatter and representative calendar, flow, patient, report and billing screens. It identifies six display areas without a pre-existing date-text assertion, and correctly defers their pre-change captures to the slice 8 test work before each conversion. The mapping distinguishes a file that checks some date from proof of a specific site. The estimate is about 17.5 minutes for S1 and 4.5 minutes for S2, with 25- and 10-minute segment caps. Full output per run, the class filters, residue and tree checks, and the no-rerun rule remain binding. `PdfEngineTests` has no accepted known-failure signature.

## Run authority

Run S1 (B0 and B1–B21) on the unchanged tree, one class at a time, with the reviewed evidence capture. Report its results at the segment boundary. **If S1 satisfies every stop rule and the source tree and residue remain as allowed, proceed to S2 (K1–K9) under this same Go.** If S1 stops or a precondition changes, do not start S2; report the cause. Apply S2's own stop rules and 10-minute cap. A failed or skipped test, incomplete output file, over-cap run, residue change or unapproved tree change is handled exactly as §5 states. Do not classify a failure as known merely because a prior run had one.

The plan may remain uncommitted during these read-only baseline runs as its tree rule specifies. Afterward, submit the per-run N/M, seconds, output paths and hashes, plus the site-gap status, for review before any evidence commit or implementation. Do not push or create a checkpoint under this review. ALV-N027 remains open.
