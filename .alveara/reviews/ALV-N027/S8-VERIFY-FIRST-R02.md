# ALV-N027 slice 8 verify-first proposal and amendment 01 — review R02

- Date: 2026-12-04
- Reviewed proposal: revision 2, SHA-256 `104231673bd29f3b7b747befc57d7b3b02d243a5803f8a02294871659d4e396c`
- Reviewed amendment: revision 1, SHA-256 `46dc88589290c4bd5f8247e99f7069355af0d8a2cc282872a97fcd517dec4dcc`
- Tree read: `798c02044e0c6ef34e765532d791f873e7cf84a6`
- Decision: **Owner rulings below; CHANGES REQUIRED before the amendment is approved.** No baseline, code, migration, test run or commit of these drafts is approved by this review.

## Owner rulings

- **S8-D6:** convert all display sites in proposal Appendix A groups A, C and D, plus the shared formatter entry points in group B. Preserve ISO strings used as data, keys, URLs, inputs, comparisons and exports. The 42-site count is an inventory aid; correctness is per enumerated display site.
- **S8-D7:** keep the restore-drill label as a named exception. Its date remains `d MMM yyyy` through the shared formatter and its time remains 12-hour, identical under MDY, YMD and DMY. This preserves the earlier unambiguous-name ruling.
- **S8-D8:** preserve each screen's existing time style, including 12-hour displays. Only the displayed date part follows the setting. Printed times remain 24-hour under S8-D5.

Amendment A1, A3 and A4 follow R01's rulings, including the dedicated write, version-aware C# PDF inputs, one migration and financial content version 5. A5's session ownership and reset rule is right in direction. The enumerated print inventory includes the shared clinical-record loader and preserves the data-export package's ISO output.

## Required corrections before approval

1. **Guard coverage (§3 / A2):** the current guard wording catches `toLocaleString(` only when date or zone options are present. A direct `new Date(value).toLocaleString()` with no options would evade it, although the brief requires a guard against new direct date formatting. State how the guard distinguishes a Date receiver from numeric `toLocaleString()` without requiring options, and include a planted-defect check for the no-options Date case. Keep numeric formatting allowed.
2. **Mounted-screen refresh (§2.2 / A5):** `setRenderDateFormat` is module state. Updating it during `AuthContext.refresh` does not itself notify a component that rendered a date. Specify and test a render-invalidation path so an already mounted screen with formatted dates updates after a successful date-format save and identity refresh, including a screen that does not directly call `useAuth`. A failed refresh keeps its last visible format; sign-out resets it. Do not rely solely on testing the module getter.
3. Resolve the pending language in amendment A2 and A6 using D6 and D7, and add D8 to the amendment. The proposal's decision section should show these as decided. Keep date-only values free of time-zone conversion and retain the historical print-version tests.

The revised proposal and amendment may be prepared read-only for another review. Commit, baselines and implementation wait for approval. Pushing and checkpoint remain separate decisions.
