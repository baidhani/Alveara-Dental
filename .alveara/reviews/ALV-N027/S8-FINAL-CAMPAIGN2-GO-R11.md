# ALV-N027 slice 8 final campaign 2 Go R11

Date: 2026-12-05  
Decision: GO for one full revised campaign under frozen manifest revision 5, with the runner-copy boundary below. No push, checkpoint, archive or closure is approved.

## Freeze verified independently

- HEAD is `f7b5dbb71e87f25a1779f5f5c96ce6c307266f1d`, 17 commits ahead of `origin/main`.
- `git diff --name-only 36eadde HEAD` lists exactly the manifest and PROGRESS.md. The working tree shows only the two unrelated files and untracked repository `Test-Data/`.
- Committed-blob SHA-256: manifest `37918ce9496e90d11d5f3456db4a17c9447fffb6b64991b285ce7335ac96ab5c`; Test-Data inventory `d951027be3be0e9be9de1179c8b5726496cfe7bb891acd94a219cf166e7c4158`; K4 skip list `d1a82b4ac311094fc34aed50937611cd9889e4cc10efca21692107b9dfb467d3`.
- The reserved `s8-campaign-2` scratchpad path does not exist.

## Runner-copy boundary

Copy the campaign-1 runner without changing it. In the campaign-2 copy, change only the new scratchpad path, expected HEAD, P2's base and two-file list, and P2a's unchanged-list hash checks. Show the exact diff of the two runner files before starting P1. If any other behavior changes, stop and return for review. Keep campaign 1's runner and outputs intact. This is a review of conformance to the already granted Go, not a request for a second campaign authorization.

## Authorized campaign

After the runner diff conforms, run P1–P8 and the complete frozen order: backend build and B1–B28, W1–W9, unfiltered CH, K1, KG, K2, K3 and K4. Apply the 65-minute cap, every per-run cap, exact counts, P3/P3a tree and 72-file rehash checks, F-157 rule, chain JSON verdict and the frozen stop rules. Save full output under `s8-campaign-2`; do not merge campaign 1 results with campaign 2. Stop on a breach. No fix, rerun or additional diagnostic capture is authorized except the manifest's unchanged F-157 W3 rerun when required.
