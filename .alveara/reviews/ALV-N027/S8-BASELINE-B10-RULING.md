# ALV-N027 slice 8 baseline B10 stop — ruling and resume Go

- Date: 2026-12-04
- Baseline tree: `0610221aebefa3c264990707cdabd2d8bc0b5cd5`
- Failed run: B10 `FinancialDocumentTemplateVersionTests`, 23/24; saved output `docs/design/evidence/ALV-N027_S8_BASELINE/backend/B10-FinancialDocumentTemplateVersionTests.txt`, SHA-256 reported `b0737ecb02528e2da76ee2944f733b71264cf4df653b71389b62c257422578e4`
- Decision: **Record U-093 as a pre-existing stale test; GO for the scoped test-only repair and segmented baseline resume below.** No slice 8 product implementation is approved.

## Diagnosis

The failed theory includes `[InlineData(4)]` under `An_unknown_template_version_is_refused_for_statements_and_receipts`. `FinancialDocumentBuilder.CurrentTemplateVersion` is 4 and `IsSupported` includes 1–4. The builder therefore proceeds to the aging-basis validation and raises `ArgumentException`, as the saved B10 output shows. The test was written before version 4 became supported. The failure does not show a product regression. B0–B9 passed on the unchanged tree; B11–B21 and S2 did not run.

## Authorized repair

In `FinancialDocumentTemplateVersionTests` only, replace the obsolete unknown-version case 4 with **6**, which remains unknown after slice 8 adds version 5. Keep the 0 and -1 cases and all refusal assertions. Add a positive historical-version-4 case with a valid aging basis that exercises both statement and receipt construction and checks their version, so version 4 is not merely asserted through `IsSupported`. Do not alter product code, shared fixtures or existing business assertions. Record U-093 in `docs/stabilization/UNASSIGNED_FINDINGS.md` as a pre-existing test defect fixed test-only, retaining the original B10 failure and its log. Add a PROGRESS entry. A separate local test-only repair commit is authorized; do not push it yet.

## Resume authority

1. Build once on the repaired tree, save its complete output, and rerun **B10 alone** with the frozen filter. If it fails, stop and report. Its new total will exceed 24 by the added positive case.
2. If B10 passes, resume S1 at **B11–B21**, one class at a time, with the reviewed commands and full-output capture. Do not rerun B1–B9. Keep their original results as segment 1, including the failed B10 attempt; record the repaired B10 and B11–B21 as a separate segment on the test-only-repaired tree. The original baseline plan remains the source for class order and per-run caps.
3. Set a **15-minute cap for the resumed backend segment** (build, B10, B11–B21). Apply the original stop rules at every run boundary. The only allowed source change since `0610221` is the B10 test class; the finding, PROGRESS, plan and evidence files are documentation. Any other product, test or fixture change stops the resume.
4. If the resumed backend segment passes and residue remains 1 0 0, the earlier conditional Go extends to **S2 K1–K9**, under its original 10-minute cap and stop rules. Report the backend boundary before starting S2. If a stop rule fires, do not start S2.

Preserve all original and resumed output files with distinct names; no failed run is overwritten. Submit the exact changed-file list, hashes and both segment results before a baseline evidence commit or slice 8 implementation. No diagnostic capture, push or checkpoint is authorized here. ALV-N027 remains open.
