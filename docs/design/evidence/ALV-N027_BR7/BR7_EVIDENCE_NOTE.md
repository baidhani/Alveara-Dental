# ALV-N027 BR-7 (frontend breadth): evidence note

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-05 (the run, 23:52:25–23:55:52 local); note written 2026-12-06
- **Authority:**
  - the frozen manifest `docs/design/ALV-N027_BR7_MANIFEST.md` revision 2 (SHA-256 `015ed04f3b94d36689ab1edd861399b3dfb1797ee1340c975a959031c941155c`), frozen in `eb7439a` (review R08, after R07);
  - run Go R09 (`ed986ffa…69df`);
  - results review R10 (`7b274a27…8c1e`).
- **Result:** **BR-7 met the frozen manifest's result rules on its first attempt.**
  - B passed.
  - M: **191 passed, 33 skipped**, with all 33 matching by identity.
  - X: **10/10**, with every evidence check passing.
  - Total time: 207 s (cap 600 s).
  - It is frontend regression only, as the brief defines BR-7. **ALV-N027 remains open:** the owner walkthrough, the final package review, the `DEFERRED_TO_ALV-N028` record, the handoff, the status files and the ZIP are outstanding.

## Tree

- **HEAD:** `eb7439ae9a68f6ede1bbffc7ed0db3f5e43075e0`, the manifest freeze.
- **Source pin (P2a):** its only `src/` or `scripts/` difference from the slice 8 closure tree `4c971ad` is the test-5 repair of `src/alveara-client/e2e/slice2-matrix-real-backend.spec.ts` (blob `a42a63c0…05da`; R02, R03).
- **No product code changed.** The post-run tree is still at the frozen commit.

## Results (`br7.progress.txt`, `logs/`)

| Step | Result | Time (cap) |
|---|---|---|
| P1–P7 (read-only, from the repository root) | all passed: HEAD `eb7439a`; two-file diff from `0e73e8a`; source pin; skip list pinned (`d1a82b4a…`); three tree entries; `Test-Data/` 72 files rehashed; residue `1 0 0`; output folder new; nothing listening on port 5173 | — |
| P8 (wrapper probe) | log and wrapper status both 7 | — |
| **B** `npm run build` | exit 0 | 13 s (120) |
| **M** `npx playwright test` | exit 0; **33 skipped; 191 passed (25.8 s)**; no failed, flaky or not-run line. The 33 skipped lines equal `K4_EXPECTED_SKIPS.txt` line for line (`M-skip-identity.diff` is empty), including the four `server-states-real-backend` skips | 28 s (120) |
| P7 again before X | port 5173 free | — |
| **X** visual matrix (wrapper; chain host built from the tree; real clock; throwaway database) | wrapper status 0; log ends `exit code: 0`; **10 passed (1.9 m)** | 160 s (300) |
| Boundary checks after B, M and X | the three tree entries only (no tracked file changed); `Test-Data/` 72 files rehashed; residue `1 0 0` | — |

**Total:** 207 s.

### X: the matrix evidence (`slice2-matrix-evidence.json`)

| Viewport | Theme | `05-configuration/<vp>/<theme>/form-top-px` (range) | `05-configuration-add-location/<vp>/<theme>` axe `blocking` |
|---|---|---|---|
| 1280 | light | 59 (−1 ≤ v < 800) | 0 |
| 1280 | dark | 59 (< 800) | 0 |
| 390 | light | 59 (< 844) | 0 |
| 390 | dark | 59 (< 844) | 0 |
| zoom200 | light | 59 (< 400) | 0 |
| zoom200 | dark | 59 (< 400) | 0 |

- All six required measurements and all six Add location axe entries are present. So test 5's required branch ran in every viewport and theme.
- No `05-configuration/*/*/add-location` (skipped-branch) key appears.
- All 84 axe entries have `blocking = 0`. There are 204 measurement entries in total.
- Results review R10 checked the JSON directly.

## Files

| File | What | Source SHA-256 (in `…\scratchpad\br7-run\`, or the runner in `…\scratchpad\`; preserved) |
|---|---|---|
| `logs/B.log` | build output | `daff574177e8d3a9e116c0a3c7334acbaca12b6df630458a9df134390017d248` |
| `logs/M.log` | the mocked suite, full list-reporter output | `ef556975f677d0b0f4f326c8510775efec192197224666607ce324ef9fe5d6f2` |
| `logs/M-skip-identity.diff` | the skip-identity comparison (empty) | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `logs/X.log` | the matrix wrapper output (CRLF in places: 10 CR bytes) | `432b7c7102ece4e1364cbfbd288d6c449759ebbf99bdecbb13ed9fab6931c43a` |
| `logs/P8.log` | the wrapper probe | `880d4d08f743af401224ae58da1d19518065db70987505775ab41a8226616727` |
| `slice2-matrix-evidence.json` | the matrix's own evidence | `167000c480cb3d458e3443105be285d08d5e477c256d6290f6c6bbc119839e34` |
| `br7.progress.txt` | the runner's progress record (source `br7.progress`) | `516bb6127c0f9f1ea01babf2114bdd39b0a9a129e1040f627510d26543723459` |
| `br7run.sh` | the exact runner script as it ran | `248dedcca01461c39e390e7edacc006851944bd4c88d699acaef0bc8f1149b09` |
| this note | — | — |

**Total: 9 files.**
- The copies are byte-identical to their sources, checked with `cmp`.
- Seven files contain no CR. `X.log` has 10 CR bytes, so its committed blob is stored with LF (`core.autocrlf=true`), and its source hash above is kept.
- **The 84 screenshots** stay at their external location under the manifest: `…\scratchpad\br7-run\X-matrix\` (85 files with the JSON). They are not committed.
- **Evidence scan:** no secrets and no patient data. The only match is a test title mentioning the password field.

## Committed-blob hashes (primary)

SHA-256 of each file's blob as committed (`git show <commit>:<path>`), taken from the staged index before the commit and re-verified after it.
- Seven blobs equal their source hashes.
- `logs/X.log`'s blob is LF-normalised. The content is identical apart from its 10 CR bytes. Its source hash `432b7c71…c43a` is kept in the table above.

| File | Committed-blob SHA-256 |
|---|---|
| `docs/design/evidence/ALV-N027_BR7/logs/B.log` | `daff574177e8d3a9e116c0a3c7334acbaca12b6df630458a9df134390017d248` |
| `docs/design/evidence/ALV-N027_BR7/logs/M.log` | `ef556975f677d0b0f4f326c8510775efec192197224666607ce324ef9fe5d6f2` |
| `docs/design/evidence/ALV-N027_BR7/logs/M-skip-identity.diff` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `docs/design/evidence/ALV-N027_BR7/logs/X.log` | `8bba9fde4fa1705e026be364804595c587c8462e1a6b7a152053a348bdcfd60a` |
| `docs/design/evidence/ALV-N027_BR7/logs/P8.log` | `880d4d08f743af401224ae58da1d19518065db70987505775ab41a8226616727` |
| `docs/design/evidence/ALV-N027_BR7/slice2-matrix-evidence.json` | `167000c480cb3d458e3443105be285d08d5e477c256d6290f6c6bbc119839e34` |
| `docs/design/evidence/ALV-N027_BR7/br7.progress.txt` | `516bb6127c0f9f1ea01babf2114bdd39b0a9a129e1040f627510d26543723459` |
| `docs/design/evidence/ALV-N027_BR7/br7run.sh` | `248dedcca01461c39e390e7edacc006851944bd4c88d699acaef0bc8f1149b09` |

Review records, committed byte-unchanged in `.alveara/reviews/ALV-N027/`: BR7-TEST-COMMIT-R06 (`31268511…f0bc`), BR7-MANIFEST-R07 (`a10163ea…d898`), BR7-MANIFEST-R08 (`2e547eaf…97df`), BR7-RUN-GO-R09 (`ed986ffa…69df`), BR7-RESULTS-R10 (`7b274a27…8c1e`), BR7-EVIDENCE-COMMIT-R11 (`d2e0bc0d…9880`).

**Commit count (R11): 16 files.** These are the 9 evidence files, R06–R11 and PROGRESS.md.
