# ALV-N027 slice 8 final campaign 3 Go R17

Date: 2026-12-05  
Decision: GO for one full campaign under frozen manifest revision 6. No push, checkpoint, archive, API-log capture or closure is approved.

## Freeze and runner verified independently before P1

- HEAD is `239a4178967b51183f549fe92ea646aba851f60f`, 19 commits ahead of `origin/main`. `git diff --name-only ad5081b HEAD` lists exactly the manifest and PROGRESS.md. The working tree shows only the two unrelated files and repository `Test-Data/`.
- Committed-blob SHA-256: revision-6 manifest `91c4892bded252504210b611d545acc71abde5932ffc6a2074d90cfda55c4576`; Test-Data inventory `d951027be3be0e9be9de1179c8b5726496cfe7bb891acd94a219cf166e7c4158`; K4 skip list `d1a82b4ac311094fc34aed50937611cd9889e4cc10efca21692107b9dfb467d3`.
- The reserved `s8-campaign-3` scratchpad path does not exist.
- The campaign-3 runner copy is SHA-256 `bad59382863f330ff7083a96df2886a8d559b14917426a7bb042666dbafd0667`. Its diff from the committed campaign-2 runner changes only its header, `S`/`SW` scratchpad path, P1 expected HEAD and P2 base/message. P2a and every other behavior line are unchanged. This diff was shown and reviewed in this separate step, before P1, as revision 6 requires.

## Authorized run

Start P1–P8, then execute the complete frozen order: backend build and B1–B28, W1–W9, unfiltered CH, K1, KG, K2, K3 and K4. Apply the exact counts, per-run caps, 65-minute campaign cap, 72-file `Test-Data/` rehash, tree and residue checks, F-157 rule, chain JSON verdict, K4 skip identities, known-failure signatures and all stop rules. Save full outputs under `s8-campaign-3`. Do not merge results from campaigns 1 or 2.

If W1 fails again, stop at once and preserve its automatic failure context byte-identically before any other Playwright run. No further rerun or new diagnostic capture is authorized. The only unchanged rerun authorized by the manifest is W3 if F-157's threshold requires it. Keep all previous campaign outputs and the open U-096 record intact.
