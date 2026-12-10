# ALV-N029 R02: open findings

| Id | State | Origin | Relevance to ALV-N029 | Owed by |
|---|---|---|---|---|
| U-106 | OPEN | G3: `LoginBackgroundCatalogTests.The_bundled_logo_carries_no_metadata_chunks` fails; reproduced 0/2 with U-107 on unchanged `9c552b6` | Pre-existing; not caused by this story | Before the ALV-N028 full backend run |
| U-107 | OPEN | G3: `ExportDomainCatalogTests.Every_table_of_the_model_is_named_in_the_catalog_exactly_once` lists `MfaRecoveryHandoffs`, `UserPreferences`; reproduced on `9c552b6` | Pre-existing; ALV-N029's two tables are named. Both tables' export classifications stay pending review | Resolve before freezing the ALV-N028 candidate |
| U-105 | OPEN | ALV-N033: stale `PermissionPolicyWriteTests` ImportDocuments test | Not touched | ALV-N028 preflight |

Acceptance limitation (accepted as non-blocking by review R01): AC-6's `rotation_tile_not_allowed` refusal is unreachable with the current catalog (every bundled background allows Tile) and untested. The first draft's five gaps were closed by the focused follow-up (G4, V3).
