# ALV-N027 slice 8 verify-first proposal and amendment 01 — review R03

- Date: 2026-12-04
- Reviewed proposal: revision 3, SHA-256 `1f54f9324a9fe4344eb48f29c5bd4c72300e90d2fe1f3d78d1d628e2a635808d`
- Reviewed amendment: revision 2, SHA-256 `4245646fed356cf1099af7f7355bdfdae2626189edff8926b4577770be151ea6`
- Tree read: `798c02044e0c6ef34e765532d791f873e7cf84a6`
- Decision: **APPROVED as the slice 8 contract, with the implementation proof condition below. GO for a local documents-only commit of the two reviewed drafts, immutable R01–R03 review records, and a PROGRESS entry. Baselines, product/test code, migration, push and checkpoint remain unapproved.**

## Review findings

The R02 corrections are addressed. The guard uses the TypeScript type checker, so it can refuse a no-options `Date.toLocaleString()` while allowing number and bigint formatting. Its fixture includes the no-options Date call, a Date variable, `any`, `Intl.DateTimeFormat`, and numeric controls. The format store uses `useSyncExternalStore` to notify mounted components when the authenticated identity's value changes. The plan tests an open patient-search date, a mounted date-time, failed refresh, sign-out and unchanged-value notification. D6–D8 are recorded as decided: all enumerated display sites convert, the restore-drill name is a month-word exception, and screen time styles stay as they are.

The dedicated write, one migration, financial content version 5, recorded-version PDF formatting, historical reprint fidelity and the full print inventory remain consistent with R01. The original brief's 21-caller count is replaced by the enumerated inventory. The amendment's A3 reference to proposal revision 2 is an editorial pointer; Appendix B remains in the reviewed proposal revision 3. It does not change the approved scope.

## Implementation proof condition

The static hook check is described at `.tsx` **file** level, while the contract says each **component** that renders a formatted date subscribes. A hook in one component must not cause an unrelated date-rendering component in the same file to pass the guard. Before relying on that check, plant a two-component fixture with the hook in one component and a date formatter in the other, and require the guard to catch it; otherwise strengthen the checker to the rendering component/function level. The mounted-screen behavior tests remain required. If this cannot be made to work within the approved design, stop and return to review before changing the architecture.

After the documents-only commit, provide the committed hashes and exact changed-file list. Baseline runs need their own measured plan and Go. Do not start implementation from this review alone. ALV-N027 remains open.
