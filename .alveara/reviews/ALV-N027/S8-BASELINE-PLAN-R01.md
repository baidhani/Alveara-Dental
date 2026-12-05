# ALV-N027 slice 8 baseline plan — review R01

- Date: 2026-12-04
- Reviewed draft: `docs/design/ALV-N027_S8_BASELINE_PLAN.md`, SHA-256 `4fd94ddf31ae89837b4d12b1b0d49529ee8c54621ebfb18634725c790290ac6f`
- Tree to baseline: `0610221aebefa3c264990707cdabd2d8bc0b5cd5`
- Decision: **CHANGES REQUIRED before the baseline run.** No test run or plan commit is approved by this review.

## Accepted parts

All 21 named backend classes exist once, and all nine client test files named in K1–K4 exist. The backend class filters, one-build/`--no-build` order, saved full output, residue check and stop rules are suitable. The approximate backend sum and the 30-minute cap are plausible for the listed runs. Preserve the known `PdfEngineTests` result as uncertain; a failure there is not pre-classified as known.

## Coverage gap to resolve

The approved contract converts **every enumerated date display site** in Appendix A groups A, C and D. K3 omits the external-case direct formatter in group A, and K1–K4 name no tests for the group C or D display sites. The plan's purpose says it baselines every existing affected class, so the current client selection does not support that claim.

Revise the client manifest before running:

1. Map the existing client test files that actually cover the external-case formatter and representative group C and D displays, including a date-of-birth screen, a practice-local calendar/appointment label, and a report or billing date. Add those files as explicit groups with estimates and caps. If a display has no existing test, state that gap and put its pre-change capture in the later slice 8 implementation plan rather than implying the baseline covered it.
2. Recalculate the total and segment cap. If the expanded client set materially lengthens the run, split the backend and client into separate approved segments with a safe stop between them.
3. Keep the original K1–K4 and the 21 backend classes unless the mapping gives a specific reason to change one. Preserve the output-file and residue rules.

Return the revised plan and hash for review. Do not run, commit the plan, push or create a checkpoint on this review. ALV-N027 remains open.
