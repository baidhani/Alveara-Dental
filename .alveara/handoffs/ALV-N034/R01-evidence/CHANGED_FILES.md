# ALV-N034 R01: changed files

Baseline `c6316d3b9975cb537da9c565e83906ad4faee9b3` → implementation `35e0d0b0d9a5d0e3fb9d57d447ed7ae909038887` (server slice `532a7b3f0629c915bed1832dd2492fe457411b5d`, then client and walkthrough `35e0d0b`). 68 paths in total, 33 of them under `src/` (with line counts below); the others are evidence, the brief, `.gitattributes` and `PROGRESS.md`.

## Server (`532a7b3`)
| Path | +/- | What |
|---|---|---|
| `src/Alveara.Api/Architecture/Configuration/PracticeSetupWizard.cs` | +177 | entity, states, steps, actions, pure `PracticeSetupRules`, `PracticeSetupWizardService` (owner check, audit, capped retry) |
| `src/Alveara.Api/Controllers/PracticeSetupWizardController.cs` | +47 | `GET/PUT /api/setup-wizard`, CSRF on PUT, `no-store`, 403 `not_practice_owner` |
| `src/Alveara.Api/Architecture/Identity/AuditLogEntry.cs` | +7 | five audit event types |
| `src/Alveara.Api/Data/AlveraDbContext.cs` | +14 | DbSet and configuration (check constraints) |
| `src/Alveara.Api/Migrations/20261210181828_AddPracticeSetupProgress.cs` (+ `.Designer.cs`, snapshot) | +43 / +11548 / +40 | create-only migration |
| `src/Alveara.Api/Architecture/Patients/Portability/Package/ExportDomainCatalog.cs` | +1 -1 | table in the excluded practice-configuration group |
| `src/Alveara.Api/Program.cs` | +1 | service registration |
| `src/Alveara.Api.Tests/PracticeSetupRulesTests.cs` | +78 | new |
| `src/Alveara.Api.Tests/PracticeSetupWizardApiTests.cs` | +277 | new |

## Client (`35e0d0b`)
| Path | +/- | What |
|---|---|---|
| `src/alveara-client/src/services/saveReconcile.ts` | +129 | classifier, compare, reconcile, pending check |
| `src/alveara-client/src/components/SaveGuardContext.tsx` | +29 | wizard-only provider, `useSaveGuard`, `useInSaveGuard` |
| `src/alveara-client/src/services/setupWizardApi.ts` | +20 | route client |
| `src/alveara-client/src/pages/setup/PracticeSetupWizardPage.tsx` / `.css` | +130 / +42 | wizard page |
| `src/alveara-client/src/pages/setup/SetupReview.tsx` | +52 | step 7 |
| `src/alveara-client/src/pages/setup/SetupEntry.tsx`, `usePracticeSetup.ts` | +29 / +23 | dashboard entry, card, "Open guided setup" |
| `src/alveara-client/src/pages/configuration/SimpleTabs.tsx`, `PeopleTabs.tsx`, `PracticeTab.tsx`, `VisitWorkflowPanel.tsx`, `AvailabilityTab.tsx` | +19-6, +37-5, +6-1, +5-2, +9-5 | each save wrapped in `useSaveGuard` (no effect outside the wizard); staff key per wizard submission |
| `src/alveara-client/src/services/accountsApi.ts` | +3 -2 | optional Idempotency-Key argument (default unchanged) |
| `src/alveara-client/src/App.tsx`, `pages/DashboardPage.tsx`, `pages/ConfigurationHubPage.tsx` | +9, +2, +2 | route and entry points |
| `src/alveara-client/src/pages/dashboard/PracticeOwnerNotice.tsx` | +1 -1 | notice wording |
| `src/alveara-client/src/services/saveReconcile.test.ts`, `pages/setup/PracticeSetupWizardPage.test.tsx` | +103, +271 | new tests |
| `src/alveara-client/e2e/practice-setup-wizard-real-backend.spec.ts`, `playwright.practice-setup-wizard.config.ts` | +437, +24 | real-backend walkthrough |

## Documents and evidence
- `docs/design/PRE_ALV-N028_COMBINED_BRIEF.md`: two passages in section 3 (see `BRIEF_CORRECTION.md`).
- `docs/design/evidence/ALV-N034/`: `server/` (G1-1, G1-2), `client/` (C-1), `walkthrough/` (W-1, W-2, W-3 with screenshots), `BRIEF_CORRECTION.md`.
- `.gitattributes`: `docs/design/evidence/ALV-N034/** -text`.
- `PROGRESS.md`: two entries (session `CC-20261123-q4vn`).
