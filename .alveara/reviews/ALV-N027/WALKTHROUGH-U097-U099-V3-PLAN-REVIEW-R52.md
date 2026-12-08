# ALV-N027 U-097 through U-099 V3 plan review R52

- Date: 2026-12-07
- Session: CC-20261123-q4vn
- Reviewed revision-3 diff SHA-256: `cdb123eb0bff902d3cfb9748e401be15fd541d4250e6df4b0fa1b376cf0dc71c`.
- Reviewed V3 driver SHA-256: `a74429838ef5260bf2aced52faebbe5cf52f05f3b9c2195d87615ac959d31800`.
- Reviewed V3 PowerShell runner SHA-256: `6e03e9399a10250ff1f09bf6e138773603f73c5bdf63b424eb71a155624378e5`.
- Decision: Go for one oxlint run on the changed matrix spec only. Hold the V3 browser run until the corrections below are reviewed. No commit, BR-7 run, push, checkpoint or package approval is authorised.

## Accepted revisions

Only the matrix spec changed since the V1/V2-reviewed revision-2 diff. The temporary staff-create responses are not parsed by the new test. The revised owner-note check measures containment in its actions cell without forcing below-button placement at every width. The Staff row bottom-edge spread and computed table-cell checks remain in all six viewport/theme combinations. The scratchpad PowerShell script refuses an existing output directory and temporary config, creates the output directory before redirecting child output, and attempts to delete only the config it wrote when its hash is unchanged. The `-File` path for this helper is outside the bracketed repository folder; it calls the actual walkthrough runner via `-Command` and `Set-Location -LiteralPath`.

## V3 blockers

1. **Boundary checks must gate the run.** `v3.sh` reuses `walk-start4/checks.sh`, which only prints state and exits successfully even when HEAD, the tree, `Test-Data/`, residue or ports differ. `PRE=$(bash checks.sh ...; echo ...)` also masks a nonzero status from `checks.sh`. The post-run block prints state and exits with the runner's code regardless of a boundary failure. Replace this with explicit assertions before and after: expected HEAD; exact allowed working-tree paths (with the temporary config allowed only during the run); the exact 72-path inventory and all hashes; residue `1 0 0`; ports 5072 and 5173 free; and the source-diff hash. A failed precheck must prevent config creation and the browser run. A failed postcheck must make the final verdict nonzero and preserve the runner verdict separately. Keep the output folder new and the evidence intact.
2. **Prove a wrapped owner note.** Revision 3 verifies the note is visible and contained by the owner actions cell, but it does not establish that it wraps in any viewport. Keep the all-six containment, row-spread and table-cell checks, and add a measured assertion that the note uses more than one rendered text line in at least one narrow viewport/theme, or provide separate focused browser evidence for the wrapped case. Avoid claiming the note is below the buttons at every width.
3. **Probe the exact child wrapper.** The PowerShell helper's `Start-Process -ArgumentList` construction and the Bash driver's final-status handling have been syntax checked, but not behavior checked. Before V3, use harmless scratchpad exit-7 and exit-0 child commands through the same launch path and show the child log code and outer driver status agree. Do not start the product, database or browser for this probe.
4. **Result count is a gate.** The current Bash driver greps a summary but never checks `1 passed`, zero failures/skips/not-run in the filtered test, the child's exit line, or the wrapper status. Make these explicit stop conditions. The result remains diagnostic and separate from BR-7.

The one-file oxlint command `npx oxlint e2e/slice2-matrix-real-backend.spec.ts` may run once from `src/alveara-client`; save its full output, duration and exit code, and stop on a failure. After revising the V3 scripts and matrix assertion, show their exact files and hashes for review. No V3 Go is given here. This R52 record may be copied byte-unchanged in a later reviewed commit.
