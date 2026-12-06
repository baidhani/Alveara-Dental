# ALV-N027 BR-7 manifest review R07

**Decision:** Revise the draft before freezing. The scope, counts, six F-020 measurements, skip identities, output separation, and stop rules are sound. The corrections below are needed to ensure the matrix uses the intended client and the manifest describes actual writes accurately. No freeze, build, or browser run is authorized by this review.

**Reviewed:** `docs/design/ALV-N027_BR7_MANIFEST.md` revision 1, SHA-256 `b2d32719039217824336bff3ea4b9650d8762f10780c1481f571ad64ef57414f`; HEAD `0e73e8a96905f3d460ff46edd24ce958924ffc54`; matrix spec, `playwright.slice2-matrix.config.ts`, `playwright.config.ts`, `package.json`, walkthrough runner, and Git ignore rules.

## Required corrections

1. **Port 5173 and the final tree.** The matrix config has `reuseExistingServer: true` for the Vite dev server on port 5173. The walkthrough runner checks port 5072 but does not check 5173. Add a pre-run check that port 5173 is free, and stop if it is occupied, so the matrix cannot silently reuse a server started from another tree. Keep the config unchanged. Identify this as the source-tree safeguard for X.
2. **Repository writes.** The manifest says “Nothing is written to the repository during the run.” `npm run build` executes `vite build` and writes the ignored `src/alveara-client/dist/`; Playwright may write ignored `test-results/`. State instead that no **tracked** repository file is intentionally changed, and that the P3 `git status` check detects tracked or unignored drift. The build/browser outputs inside the checkout are ignored artifacts; the run logs and matrix evidence go to the external scratchpad.
3. **Pre-run label.** P8 creates a log in `<S>` and is not read-only. Label P1–P6 as read-only checks and P8 as a harmless wrapper probe that writes only to `<S>`. Specify that the T-check runs from the repository root, so `find Test-Data` resolves the intended folder.
4. **Axe evidence presence.** §4 requires `blocking = 0` for every present axe entry, but this is vacuously true if an entry is missing. Require all six `05-configuration-add-location/<vp>/<theme>` axe keys to exist with `blocking = 0`, alongside the six required `form-top-px` measurements. Keep the existing check for any other axe entry that is present.

Preserve the two-file freeze design, the one-attempt runs, the 33 skip identities (including four `server-states` skips), and the 10-minute total cap. Return the corrected manifest hash for review before a freeze commit.
