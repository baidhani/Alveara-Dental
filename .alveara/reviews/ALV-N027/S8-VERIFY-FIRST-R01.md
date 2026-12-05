# ALV-N027 slice 8 verify-first proposal — review R01

- Date: 2026-12-04
- Reviewed draft: `docs/design/ALV-N027_S8_VERIFY_FIRST_PROPOSAL.md`, SHA-256 claimed `3515df54362247fe5e42267357682c8563bd6ec589c31f5754a9c4f971e815cb`
- Tree read: `798c02044e0c6ef34e765532d791f873e7cf84a6`
- Decision: **Rulings below; revise the proposal and draft a brief amendment for review before implementation. No code, migration, test run or baseline is approved by this review.**

## Owner rulings

1. **S8-D1 — own write:** use a dedicated date-format write under `ManagePracticeConfiguration`, with row-version checking, a no-op when unchanged, and `PracticeDateFormatChanged` recording only old and new codes. The new endpoint and its request/response contract require a brief amendment before code.
2. **S8-D2 — corrected inventory, not a fixed count:** replace the brief's stale 21 with an enumerated inventory of actual date-formatting sites and formatter entry points. The proposal currently says **six** direct calls in five files, but the five named production files each contain **one** direct date-formatting site. Recount and name every site, then pin the inventory and guard to the agreed scope. Do not count numeric `toLocaleString` calls as date formatting.
3. **S8-D3 — version-aware C# inputs:** choose the print date style in each C# PDF input builder from the recorded document/template version. Keep historical versions' date text unchanged; new versions use the new print form. Create and pin the new Typst version folders, including where the template text is nearly identical. The prescription slice must be updated for p3. Rendered-text and version-selection tests prove this, not PDF-byte equality.
4. **S8-D4 — financial content version 5:** use the brief's `statement/v5` and `receipt/v5`, and extend `FinancialDocumentBuilder` and `IsSupported` for newly issued version-5 content. Preserve rebuilding and rendering versions 1–4. The version-5 canonical content and hash contract must be tested explicitly. Do not add a separate PDF-render-version column or a second migration on this ruling.
5. **S8-D5 — print form:** use `d MMM yyyy` with no leading zero on a one-digit day (`4 Mar 1985`). Printed times remain 24-hour `HH:mm`; only their date part changes. The print form is independent of the practice's MDY/YMD/DMY screen setting.

## Proposal corrections and scope checks

- `pages/backup/drillLabels.ts` deliberately uses a month word so drill dates cannot be confused. The revised proposal or amendment must reconcile that earlier rule with the new practice-format rule explicitly. Do not silently convert it to an ambiguous numeric label or leave an unexplained exception.
- The proposal's statement that `AuthContext` exposes the value while the formatter reads a module-level setting needs a clear contract: the authenticated identity owns the value, and the shared formatter receives the current value through the same controlled session update path as the practice zone. State the reset and failed-refresh behavior in tests.
- The print inventory must check every issued-document date field and every versioned builder, including dates composed with times. Test historical reprints against their recorded versions, and test new versions with all three practice settings to prove the print form stays the same.
- Keep the first-run default `MDY`, the single `PracticeSettings.DateFormat` migration, the ALV-N026 fidelity rule and the migration inventory pin. The amendment should state every departure from brief §8 and §11, including the new endpoint, corrected caller inventory, and C# input-builder implementation. It should record the financial version-5 contract consequences without treating them as an extra migration.

The read-only verify-first may continue to resolve these inventory and contract points. The proposal and amendment require independent review before baselines or implementation. `main` pushing and any checkpoint are separate decisions.
