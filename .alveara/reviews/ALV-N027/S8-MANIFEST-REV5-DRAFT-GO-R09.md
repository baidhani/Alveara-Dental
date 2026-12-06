# ALV-N027 slice 8 manifest revision 5 drafting decision R09

Date: 2026-12-05  
Decision: GO to draft manifest revision 5 for review. No freeze commit, campaign, push, checkpoint or closure is approved.

## Commit audit

- HEAD is `36eadde5b652ab980f50d6428761772d337f1c84`, 16 commits ahead of `origin/main`.
- The commit contains exactly 54 files. The working tree has only the two unrelated files and untracked repository `Test-Data/`.
- The stopped-campaign note's 48 committed-blob hashes were independently recomputed from `git show HEAD:<path>`; 48/48 match. The note itself is committed separately. It correctly records 47 evidence files and the source/committed line-ending difference for `chain-clock-mode.json`.

## Revision-5 drafting requirements

- Name `36eadde` as the new tree under test. The new documents-only freeze commit may contain exactly four files: the revised manifest, `TEST_DATA_INVENTORY.txt`, `K4_EXPECTED_SKIPS.txt` and PROGRESS.md. P2 must compare against `36eadde` and list those four paths.
- Keep the original revision-4 manifest, its freeze commit and the stopped campaign intact. Cite the committed `campaign-1-stopped` record as a failed first attempt; do not merge its 339/339 and 100/100 into the future campaign's results.
- Use a **new, initially nonexistent** scratchpad campaign path (for example `s8-campaign-2`) in every command, artifact path, P8 probe and evidence reference. The old `<S>/s8-campaign` contains campaign 1 and must remain untouched.
- Add the tracked Playwright spec folder inventory: 68 `e2e/*.spec.ts`, four `chain/*.spec.ts` plus `stage3-support.ts`, five `gate-a` specs and one `gate-c` spec. Explain that the seven `gate-b/tablet-generated` files are ignored generated output and not a source in the campaign. Record the three MDY assertions in `36eadde` and the server audit-text exception in bulk import.
- State that `playwright.chain.config.ts` retains a trace automatically on failure. The no-diagnostic rule still forbids requesting any extra trace, API log or rerun without approval. Preserve and cite campaign 1's automatic trace by its recorded path and hash.
- Keep the full rerun scope chosen in R06: P1–P8, build, 28 backend classes, nine walkthroughs, unfiltered chain, client checks, 65-minute cap, exact counts and stop rules. The `Test-Data/` inventory and K4 skip list remain pinned unless their bytes have actually changed, in which case return for review.

Show revision 5 and its SHA-256 before requesting the freeze commit. The full campaign needs a separate Go after the new freeze is verified.
