# ALV-N028 preflight G8 exit gate - checks

Session CC-20261123-q4vn, 2026-12-13. Tree: after G7 closure `30bdb78`. Each run below was within the 10-minute rule; logs in this folder.

| Check | Command | Expected | Actual | Result |
|---|---|---|---|---|
| Client build type-check | `npx tsc -b` (src/alveara-client) | < 1 min | 13 s | PASS, exit 0 (`G8_tsc_build.log`) |
| App type-check | `npx tsc -p tsconfig.app.json --noEmit` | < 1 min | 11 s | PASS (`G8_tsc_app.log`) |
| Production build | `npx vite build` (to a scratch folder) | < 1 min | 2 s | PASS (`G8_vite_build.log`; chunk-size warning only) |
| Lint | `npx oxlint` | < 1 min | 2 s | PASS: 0 errors, 115 warnings (`G8_lint.log`). One warning is new since G9 began: unused `planNamed` in `chain/stage-07.spec.ts:32` (fdd1511). Left unchanged so the qualified chain specs stay as run; non-blocking, for the owner's disposition |
| Repository checks | `node --test tests/*.test.mjs` | about 1 min | 2 s | first run FAIL 3 of 58 (pre-existing, unrecorded; see below); after the fixes 58/58 PASS (`G8_repository_checks.log` holds the first run) |
| Stabilization checks | `node --test tests/stabilization/*.mjs` | about 2.5 min | 137 s | PASS 128, fail 0, skipped 1 (`G8_stabilization_checks.log`) |
| Full vitest | `npx vitest run` | about 3.7 min | 222 s | PASS: 232 files, 3006 tests (`G8_vitest_full.log`) |
| Focused backend group 1: migrations and schema (11 classes) | `dotnet test --no-build --filter <classes>` | <= 10 min | 6 m 49 s | FAIL 3 of 84 -> fixed (below); rerun of the two failing classes 8/8 PASS in 37 s (`G8_backend_G1.log`, `G8_backend_G1_rerun.log`) |
| Focused backend group 2: export, package and readable-record classes (14) | same | <= 10 min | 10 m 46 s | PASS 129/129 (`G8_backend_G2.log`) - over the 10-minute estimate, see disclosure |
| Focused backend group 3: other G2/G5 classes + TreatmentPlanCompleteAccepted (16) | same | <= 10 min | 10 m 46 s | PASS 175/175 (`G8_backend_G3.log`) - over the estimate |
| Focused backend group 4: G9 backend changes (10 classes) | same | <= 10 min | 10 m 45 s | PASS 146/146 (`G8_backend_G4.log`) - over the estimate |
| U-103 390 px check of the five related tables, light and dark | `npx playwright test e2e/u103-narrow-tables.spec.ts --project desktop` (viewport 390 x 844) | < 2 min | 3.6 s | first run FAIL (all five overflow: page 397 px / 115 px sideways); after the fix 4/4 PASS; negative control with the fix removed fails every table in both themes |

## Pre-existing repository-check failures found and fixed (current failures, kept apart from history)

1. `tests/brand-inventory.test.mjs` "no live product source says Alveara": `src/alveara-client/src/test/backupFixtures.tsx:28` used the file name `alveara-backup-1.abk` (since 9948940, 2026-11-30). The product names backups `dentalkeep-backup-...` (`BackupService.cs:269`). Fixed: fixture renamed to `dentalkeep-backup-1.abk`; no test asserts that name; backup vitest 70/70.
2. `tests/practice-time-guard.test.mjs` "stale allowlist entry" (two tests): six allowlist entries named expressions removed by ALV-N027 slice 8 (`016ee81`, client date-format foundation) in `dateOnly.ts` (2), `externalCaseFormat.ts`, `procedureText.ts`, `treatmentPlanRules.ts`, `treatmentPlanLayout.ts`. The guard requires stale entries to be removed; each was checked absent from its file before removal. No rule or remaining entry changed.

## Focused backend failures found and fixed (group 1)

3. `RealMigrationInventoryTests` (two tests): four classes that call the migrator were missing from `RealMigrationInventory.cs`: my G9 classes `HistoryRecordSequenceMigrationTests` (U-123) and `RepairMergeGuardDriftMigrationTests` (U-125), which use the real create-and-migrate fixture, and `ConfirmationReminderSchemaTests` (ALV-N031, 2e41954) and `LateNoShowSchemaTests` (ALV-N032, aed3fd1), which roll back and forward on a template clone. All four listed in their groups; the pinned group counts updated with notes (3 -> 5, 50 -> 52), as the established procedure requires.
4. `ReversibleNotificationVisibilityMigrationTests.After_Up_...`: it pinned `TR_Notifications_Guard` to ALV-N032's exact text. U-125's `RepairMergeGuardDrift` (owner decision 2026-12-13) puts the patient-merge stand-aside line back straight after the trigger's `AS`, so the text changed by design. The test now requires exactly ALV-N032's text plus that one line, once, at that position (no other difference allowed); the second-rule and behaviour assertions are unchanged.

Root cause for 3 and 4: G9's focused proof for U-123/U-125 ran the new classes but not the inventory and the older trigger-text test; G8's broader groups caught it. Neither touches a qualifying-chain assertion (test code only).

## U-103 (five related tables)

Each of `ArchivePanel.tsx`, `BackupLists.tsx` (history and drills), `AvailabilityTab.tsx` (blocked time) and `BlockOverlapNotice.tsx` now wraps its table in the approved `.alv-table-scroll` region (role region, label "... (table)", tabIndex 0), the same pattern as the Staff list (ALV-N027 R02). Labels avoid the section names so existing region look-ups stay unique. Unit tests for the touched pages 168/168; app type-check clean.

## Disclosures

- Groups 2 to 4 each took about 10 m 46 s, over the 10-minute estimate. The machine was also running the U-103 browser checks and client builds at the time. Each group printed its complete summary (all passed); the 11-minute `timeout` guard then ended each `dotnet test` process during shutdown (exit 124 after the summary). No group was rerun.
- The U-103 fix changes client markup on pages the qualifying chain visits (backup page; Availability). No chain assertion targets these regions, but the qualifying run predates the change; Stage 2 re-proves the chain on the frozen candidate.

## Final-tree client gates (after U-103, on 50c8e33 plus the fix below)

- `tsc -b` exit 0, `vite build` exit 0, lint 0 errors / 115 warnings (unchanged), repository checks 58/58 (`G8_final_*.log`).
- Full vitest first run: 3005/3006 (`G8_final_vitest_full.log`). The failure, `MfaRecoveryVerifyPage.test.tsx` "a correct code (keyboard only) ...", is a pre-existing test race (ALV-N033, c919363), not touched by this session: alone it failed 7 of 20 runs. Cause: the page shows the recovery notice while it still loads its status and renders "Set up an authenticator app" only once idle; the test read the button synchronously right after the notice. Fixed by waiting for the same button (`findByRole`; no assertion removed or weakened): 20 of 20 alone.
- Full vitest second run on the final tree: **232 files, 3006 tests, all passed** in 222 s (`G8_final_vitest_full_2.log`). This is the G8 full client run on the final preflight tree.
