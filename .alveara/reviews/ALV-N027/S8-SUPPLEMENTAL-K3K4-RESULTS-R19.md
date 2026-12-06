# ALV-N027 slice 8 — supplemental K3/K4 results review R19

Date: 2026-12-05
Decision: The separate supplemental K3/K4 run satisfies R18's run conditions. Campaign 3 remains stopped at K2, whose full client suite is 2799/2801 and not green.

## Evidence reviewed

- `s8-supplemental-k3k4/K3.log`: `npm run build`, exit 0, 14 seconds against the 120-second cap.
- `s8-supplemental-k3k4/K4.log`: `npx playwright test`, exit 0, 191 passed and 33 skipped in 26 seconds against the 120-second cap. The log contains 33 skipped test lines. `K4-skip-identity.diff` is empty; the frozen expected list has 33 entries.
- `checks.txt`: before K3, between the runs and after K4, HEAD `239a417`; exactly the two unrelated working-tree files and untracked `Test-Data/`; all 72 `Test-Data/` paths and hashes match; residue `1 0 0`. A separate repository read confirms HEAD and the same three entries.
- The `tree:` header in both run logs is empty because that particular `git -C` call failed from the client directory. The independently saved checks establish the tree at all three required boundaries. Preserve and disclose the empty headers; do not edit the logs.
- SHA-256 of the source logs: `K3.log` `23c0c6df47ef750fe2f1d7917abd72e26306b69d89884fe4b9af382744ad9bd2`; `K4.log` `f04ae71a75b02c900e3966a3c20724b5bfe92bfc962f77f8bc74ea0c2f327541`; empty skip diff `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`; `checks.txt` `b96096ad365d5e77257a9f22c2101e0769153ab09b478042cce3b780869cc824`.

## Next record

Prepare an immutable campaign 3 stopped record and a separate supplemental K3/K4 record for review before committing. Keep their source logs and all earlier campaign evidence unchanged. The note must state the K2 U-054 and U-072 failures and frozen stop, the K3/K4 supplemental status, the empty `tree:` headers, and the open U-096 finding. Use committed-blob hashes as the primary record after staging and verify them after any approved commit. Exclude the two unrelated files and `Test-Data/`.

This review authorizes preparation of the evidence and commit proposal, not the commit itself, closure, push, checkpoint or archive. Closure must explicitly reconcile the non-green K2 and open findings in a later review.
