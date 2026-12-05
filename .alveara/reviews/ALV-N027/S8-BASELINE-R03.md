# ALV-N027 slice 8 baseline — review R03

- Date: 2026-12-04
- Reviewed baseline plan: revision 2, working-copy SHA-256 `274b18f241108bdb6e1718995c80447c956d0c9004b85bcb376e427fff4c8588`
- Original tree: `0610221aebefa3c264990707cdabd2d8bc0b5cd5`
- Decision: **Baseline evidence accepted with the original B10 failure retained. GO for two separate local commits below. No slice 8 product implementation, push or checkpoint is approved.**

## Evidence reviewed

The evidence folder contains 33 distinct files: original B0–B10, resumed R-B0 and R-B10–R-B21, and client K1–K9. I inspected their recorded commands, tree, times, exit codes and summaries. The only nonzero exit is the original B10, which reports 23/24 and the unsupported-version assertion against supported version 4. The repaired B10 reports 25/25. B1–B9 and R-B10–R-B21 together report **266/266** backend tests on product code unchanged from `0610221`; the client groups report **475/475** with no skips. The resumed backend segment stayed under 15 minutes and S2 stayed under 10 minutes. The reported residue remained 1 0 0. These are separate segments, not one uninterrupted green run.

The U-093 source change is confined to `FinancialDocumentTemplateVersionTests.cs`: the unknown case 4 becomes 6, and a new test builds valid version-4 statement and receipt content and compares each to version 3 apart from the version field. The U-093 finding row describes the original failure and its pre-existing cause. The original B10 output remains saved under its original name; resumed files have `R-` prefixes.

## Authorized commits

1. **Test-only repair commit:** `FinancialDocumentTemplateVersionTests.cs`, the U-093 row in `docs/stabilization/UNASSIGNED_FINDINGS.md`, and a PROGRESS entry. Keep the original B10 failure and the repair's rationale explicit. No product or shared-fixture change.
2. **Documents-only baseline evidence commit:** the reviewed baseline plan, a concise baseline results record that separates the original stopped segment from the resumed backend and client segments, all 33 output files, the immutable baseline reviews R01–R03 and B10 ruling, and a PROGRESS entry. List each N/M, duration and output path. Check the evidence for secrets and patient data before committing. Record the **committed-blob** SHA-256 as primary wherever Git normalizes line endings; retain original hashes separately if useful. Do not overwrite the failed B10 output or claim the original S1 was green.

After both commits, provide the exact changed-file lists, committed hashes and branch state for independent review. The six date-display gaps still require pre-change tests on unchanged product code before each conversion. Any implementation plan and runs need their own Go. `main` pushing and checkpoint remain separate decisions. ALV-N027 remains open.
