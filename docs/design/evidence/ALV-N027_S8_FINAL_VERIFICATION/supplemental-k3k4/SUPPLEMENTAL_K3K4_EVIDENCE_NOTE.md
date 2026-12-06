# ALV-N027 slice 8 supplemental K3/K4 run: evidence note

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-05
- **Authority:** K2 stop review R18 (`c0da38b4…de0`) authorised K3 and K4 as a **separate supplemental run** on frozen HEAD `239a417`. Supplemental results review R19 (`581006b4…c736`) accepted the results.
- **Status:** this is **not** a continuation of campaign 3 and not a replacement campaign.
  - Campaign 3 stays stopped at K2, with a client suite of **2799/2801, not green** (`../campaign-3-stopped/`).
  - The verdicts are not merged: this record proves K3 and K4 only.

## Results

| Run | Command (frozen manifest revision 6, §1) | Result | Time (cap) |
|---|---|---|---|
| K3 | `npm run build`, in `src/alveara-client` | exit 0 | 14 s (120 s) |
| K4 | `npx playwright test`, in `src/alveara-client` | exit 0; exactly **191 passed and 33 skipped**; no failed, flaky or not-run line | 26 s (120 s) |
| K4 skips by identity | the 33 skipped lines, normalised and sorted, compared with `../K4_EXPECTED_SKIPS.txt` | identical; `K4-skip-identity.diff` is empty | — |

**Checks** (`checks.txt`): before K3, between K3 and K4, and after K4.
- HEAD `239a417`;
- exactly the three expected working-tree entries (the two unrelated files and untracked `Test-Data/`);
- all 72 `Test-Data/` paths and hashes matching the frozen inventory;
- residue `1 0 0`.

No diagnostic capture was enabled. K2 was not rerun.

## Disclosure: empty `tree:` header lines

- **What:** the `tree:` line in the headers of `K3.log` and `K4.log` is empty.
- **Why:** the runner's `git -C` call for that line failed from the client folder ("not a git repository").
- **Effect:** the logs are preserved unedited (R19). The independent checks in `checks.txt` establish HEAD `239a417` at all three boundaries.

## Files in this folder

| File | Source SHA-256 (as recorded in R19) |
|---|---|
| `K3.log` | `23c0c6df47ef750fe2f1d7917abd72e26306b69d89884fe4b9af382744ad9bd2` |
| `K4.log` | `f04ae71a75b02c900e3966a3c20724b5bfe92bfc962f77f8bc74ea0c2f327541` |
| `K4-skip-identity.diff` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` (empty) |
| `checks.txt` | `b96096ad365d5e77257a9f22c2101e0769153ab09b478042cce3b780869cc824` |
| this note | — |

**Total: 5 files.** The copies are byte-identical to the sources in `…\scratchpad\s8-supplemental-k3k4\`.

## Committed-blob hashes (primary)

SHA-256 of each file's blob as committed (`git show <commit>:<path>`), taken from the staged index before the commit and re-verified after it. These files contain no CR, so each committed blob equals its source hash above.

| File | Committed-blob SHA-256 |
|---|---|
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/supplemental-k3k4/K3.log` | `23c0c6df47ef750fe2f1d7917abd72e26306b69d89884fe4b9af382744ad9bd2` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/supplemental-k3k4/K4.log` | `f04ae71a75b02c900e3966a3c20724b5bfe92bfc962f77f8bc74ea0c2f327541` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/supplemental-k3k4/K4-skip-identity.diff` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/supplemental-k3k4/checks.txt` | `b96096ad365d5e77257a9f22c2101e0769153ab09b478042cce3b780869cc824` |

Review records, committed byte-unchanged in `.alveara/reviews/ALV-N027/`: S8-SUPPLEMENTAL-K3K4-RESULTS-R19 (`581006b4…c736`) and S8-CAMPAIGN3-EVIDENCE-COMMIT-R20 (`21157b1e…7d68`).

**Commit count (R20): 8 files.** These are the 5 files of this folder, R19, R20 and PROGRESS.md.
