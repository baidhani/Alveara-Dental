# ALV-N027 BR-7 manifest review R08

**Decision:** APPROVED for a two-file, local documents-only freeze commit of the reviewed manifest revision 2 and a session-tagged `PROGRESS.md` entry. This review does not authorize the BR-7 build or browser runs, push, or checkpoint.

**Reviewed:** `docs/design/ALV-N027_BR7_MANIFEST.md` revision 2, SHA-256 `015ed04f3b94d36689ab1edd861399b3dfb1797ee1340c975a959031c941155c`, on HEAD `0e73e8a96905f3d460ff46edd24ce958924ffc54`.

The R07 corrections are present: P7 checks that port 5173 is free both before the run and immediately before X; the manifest distinguishes ignored build/browser outputs from tracked-file drift; P1–P7 are read-only from the repository root while P8 writes only its scratchpad probe log; and §4 requires all six Add location axe keys with `blocking = 0` as well as all six form-position measurements. The matrix remains ten tests, the mocked suite requires 191 passed plus the 33 frozen skip identities, and each run has one attempt with individual and 10-minute total caps.

**Freeze conditions:** stage only `docs/design/ALV-N027_BR7_MANIFEST.md` and `PROGRESS.md`. Verify the manifest's staged and committed blob equals the reviewed hash, the diff from `0e73e8a` lists exactly those two paths, and the sole `src/` or `scripts/` difference from `4c971ad` remains the matrix spec at its pinned blob. Keep R07 and this R08 record out of the freeze commit so P2 remains true; preserve them for the later result/evidence record. Leave the unrelated files, `Test-Data/`, and OneDrive checkpoint untouched. Return the freeze commit and checks for a separate run Go.
