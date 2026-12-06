# ALV-N027 BR-7 run Go R09

**Decision:** GO for the one-attempt BR-7 run under the frozen manifest at `eb7439ae9a68f6ede1bbffc7ed0db3f5e43075e0`. This authorizes only the manifest's prechecks, build B, mocked suite M, and matrix X, in that order. It does not authorize a retry, fix, broadened capture, evidence commit, push, checkpoint, or ALV-N027 closure.

**Reviewed freeze:** HEAD is `eb7439ae9a68f6ede1bbffc7ed0db3f5e43075e0`. The commit has exactly `docs/design/ALV-N027_BR7_MANIFEST.md` and `PROGRESS.md`. Its diff from `0e73e8a` lists exactly those two paths. The sole `src/` or `scripts/` diff from `4c971ad` is `src/alveara-client/e2e/slice2-matrix-real-backend.spec.ts`. The manifest working-copy SHA-256 is `015ed04f3b94d36689ab1edd861399b3dfb1797ee1340c975a959031c941155c`; the frozen skip-list working-copy SHA-256 is `d1a82b4ac311094fc34aed50937611cd9889e4cc10efca21692107b9dfb467d3`. The working tree shows only the two unrelated files and `Test-Data/`.

**Execution:** perform P1–P7 first, including all 72 `Test-Data/` hashes, residue `1 0 0`, and port 5173 free. If any fails, stop before a run. Then perform P8 and require both status and log footer 7. Run B, M, X once each, with the manifest's 120 s, 120 s, 300 s individual caps and 10-minute total cap. Check P3–P5 between runs and after X, and P7 again immediately before X. Keep full logs and matrix artifacts in the fresh external scratchpad folder. Require M at 191 passed plus 33 frozen skip identities, and X at 10 passed with all six F-020 measurements and all six Add location axe entries. Any failure or drift stops the sequence; preserve output and report before any change or rerun.

The deferred OneDrive sync and `Test-Data/` archive remain untouched. ALV-N027 remains open regardless of the run result.
