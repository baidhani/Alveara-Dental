# ALV-N027 slice 7 final verification manifest — review R01

- Date: 2026-12-04
- Reviewed draft: `docs/design/ALV-N027_S7_FINAL_VERIFICATION_MANIFEST.md`
- Reviewed SHA-256: `1491bbcd1ee77092ba4279334f92471daa1af5a69f41f6d8f1a8611decfcfbc9`
- Decision: **CHANGES REQUIRED before freeze.** No campaign run is approved by this review.

## Blocking finding — the chain must build its host

The draft's chain command is `Invoke-AccumulatedChain.ps1 -SkipBuild`. The runner uses `-SkipBuild` to skip `dotnet build` of `Alveara.Api.ChainHost`, then starts the existing `Alveara.Api.ChainHost.dll` from `bin/Debug/net10.0`. The one backend build in the manifest builds `Alveara.Api.Tests`, not necessarily that ChainHost DLL. An old host binary could therefore serve the chain even though the empty database receives the new migration. That would make the claimed final-tree end-to-end proof unreliable.

Keep the unfiltered chain, but remove `-SkipBuild` from its command so the runner builds ChainHost and its API dependencies before migrating and starting its fresh database. Update the chain estimate and the campaign total to include that build; keep the eight-minute chain cap only if the revised estimate leaves a reasonable margin, otherwise propose a cap adjustment before freeze. The chain's default injected clock and lack of `-OnlyStage` remain correct.

## Other checks

The nine backend classes cover the slice 7 migration, inventory, owner tests, reports and case 12.02. The reports walkthrough includes the F-157 validity and rerun rule. The client known-failure signatures and the pre-run tree, model, guard and residue checks are specific. The once-only BR-7 frontend run remains correctly assigned to the final tree after slice 8.

After this command and estimate correction, send a new manifest hash for review. Do not freeze or start the campaign yet. Push and checkpoint remain separate decisions.
