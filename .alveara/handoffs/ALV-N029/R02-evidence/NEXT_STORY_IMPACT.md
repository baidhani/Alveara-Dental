# ALV-N029 R02: next-story impact (ALV-N028)

## Owed to ALV-N028 (broad regression and preflight)
- **Full backend suite** including the six ALV-N029 test classes and the kept-green groups; the long run needs its own approval.
- **Full client suite** (vitest); only the sign-in page's own files ran here (V3).
- **All mocked Playwright projects** (desktop, tablet, dev) and **the other real-backend walkthroughs and chain stages**, now with `login-theme-rotation-real-backend.spec.ts` listed in `REAL_BACKEND_SPECS`.
- **Populated upgrade:** migration `20261209220618_AddLoginThemeRotation` has run only on test databases; `AlveraDev` and an upgraded copy are not migrated.

## Preflight findings to settle first
- **U-105:** stale `PermissionPolicyWriteTests` ImportDocuments test (fix the test, keep the Dentist permission).
- **U-106:** stale bundled-logo metadata test.
- **U-107:** `MfaRecoveryHandoffs` and `UserPreferences` export classifications; resolve before freezing the ALV-N028 candidate.

## Non-blocking limitation (review R01)
- AC-6: a test for `rotation_tile_not_allowed`, possible once a bundled background forbids Tile (or with a test-only catalog).

## Contract notes
- New public behaviour: the image route answers `no-store` (was `public, max-age=31536000, immutable`), including on 404, and serves only the current and previous period's resolved images; anything else 404.
- New admin GET field `schedule`; PUT accepts optional schedule fields (omitting `mode` keeps the stored schedule; R02: while a saved Random rotation has not started, a fixed-background change re-points the first order's predecessor, keeping seed, list and start date).
- Export catalog gains `LoginThemeRotationEntries` and `LoginThemeRotationEpochs`; migration inventory count 48.
