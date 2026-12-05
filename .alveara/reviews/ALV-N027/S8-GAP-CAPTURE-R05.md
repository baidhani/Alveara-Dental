# ALV-N027 slice 8 pre-change gap capture — review R05

- Date: 2026-12-04
- Tree with unchanged product code: `ca212e7c032c556b180b26279a4633065b26c33a`
- Decision: **ACCEPTED. GO for one local test-and-evidence commit as scoped below. No date-format product conversion is approved.**

## Reviewed result

The supposed appointment-panel gap was an inventory mistake: `Calendar.test.tsx` already asserts the drawer's `2030-01-14 09:00–10:00 (60 min)` and the step note's ISO date text. Those assertions ran in baseline K6. Keep the original baseline plan as historical evidence, and document this correction in a separate short note.

The other five gaps now have six explicit pre-change tests in five client files: patient appointments, patient search, two merge displays, billing responsibility, and the case-document option. The tests assert the current ISO display text; the appointments test also pins its unchanged ISO calendar URL. The files were run separately on unchanged product code: G2 7/7, G3 28/28, G4 41/41, G5 35/35, G6 35/35, all exit 0. I checked the five saved output files and their reported SHA-256 values. The segment took 69 seconds, under its 10-minute cap. The original slice 8 baseline evidence remains untouched.

## Authorized commit

Commit locally only the five test files, five saved outputs in `docs/design/evidence/ALV-N027_S8_GAP_CAPTURE/`, a short note recording the gap-1 correction and G2–G6 results, this review record byte-unchanged, and a PROGRESS entry. Do not rewrite the reviewed baseline plan or the original baseline results; cite them and the correction note instead. Use committed-blob hashes as primary in the note if Git changes line endings. Report the exact changed-file list and committed hashes after the commit.

The next step is a separate slice 8 implementation plan for review. The approved contract's hook, guard, versioned print and historical-reprint proof remain required. No product code, migration, broad suite, push or checkpoint is authorized here. ALV-N027 remains open.
