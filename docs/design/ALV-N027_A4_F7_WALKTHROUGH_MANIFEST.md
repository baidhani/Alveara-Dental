# ALV-N027 A4 F7: frozen walkthrough manifest

Frozen 2026-12-01 at tree 5d2540b, before the first run (owner: complete 40-spec campaign; one configuration at a time; batches of at most 10; stop at the first failure, a configuration over 5 minutes, or a batch over 20 minutes; no selector or behaviour repair without report and approval).

Runner: `scripts/Invoke-RealBackendWalkthrough.ps1 -Config <config> -SkipBuild [-InjectedClockUtc <clock>]`.

| # | Batch | Spec | Config | Clock |
|---|---|---|---|---|
| 1 | 1 | `e2e/a3-display-real-backend.spec.ts` | `playwright.a3-display.config.ts` | - |
| 2 | 1 | `e2e/auth-real-backend.spec.ts` | `playwright.auth.config.ts` | - |
| 3 | 1 | `e2e/billing-integrity-real-backend.spec.ts` | `playwright.billing-integrity.config.ts` | - |
| 4 | 1 | `e2e/billing-ledger-real-backend.spec.ts` | `playwright.billing-ledger.config.ts` | - |
| 5 | 1 | `e2e/billing-real-backend.spec.ts` | `playwright.billing.config.ts` | - |
| 6 | 1 | `e2e/billing-statements-real-backend.spec.ts` | `playwright.billing-statements.config.ts` | - |
| 7 | 1 | `e2e/bulk-import-real-backend.spec.ts` | `playwright.bulk-import.config.ts` | - |
| 8 | 1 | `e2e/calendar-real-backend.spec.ts` | `playwright.calendar.config.ts` | - |
| 9 | 1 | `e2e/clinical-companion-real-backend.spec.ts` | `playwright.clinical-companion.config.ts` | - |
| 10 | 1 | `e2e/clinical-real-backend.spec.ts` | `playwright.clinical.config.ts` | - |
| 11 | 2 | `e2e/completion-adoption-real-backend.spec.ts` | `playwright.completion-adoption.config.ts` | - |
| 12 | 2 | `e2e/completion-real-backend.spec.ts` | `playwright.completion.config.ts` | - |
| 13 | 2 | `e2e/diagnoses-real-backend.spec.ts` | `playwright.diagnoses.config.ts` | - |
| 14 | 2 | `e2e/diagnoses-structure-real-backend.spec.ts` | `playwright.diagnoses-structure.config.ts` | - |
| 15 | 2 | `e2e/documents-library-real-backend.spec.ts` | `playwright.documents-library.config.ts` | - |
| 16 | 2 | `e2e/documents-real-backend.spec.ts` | `playwright.documents.config.ts` | - |
| 17 | 2 | `e2e/encounter-chart-real-backend.spec.ts` | `playwright.encounter-chart.config.ts` | - |
| 18 | 2 | `e2e/external-cases-real-backend.spec.ts` | `playwright.external-cases.config.ts` | - |
| 19 | 2 | `e2e/finalized-encounter-real-backend.spec.ts` | `playwright.finalized-encounter.config.ts` | - |
| 20 | 2 | `e2e/follow-ups-real-backend.spec.ts` | `playwright.follow-ups.config.ts` | - |
| 21 | 3 | `e2e/forms-real-backend.spec.ts` | `playwright.forms.config.ts` | - |
| 22 | 3 | `e2e/notifications-real-backend.spec.ts` | `playwright.notifications.config.ts` | - |
| 23 | 3 | `e2e/odontogram-longitudinal-real-backend.spec.ts` | `playwright.odontogram-longitudinal.config.ts` | - |
| 24 | 3 | `e2e/odontogram-real-backend.spec.ts` | `playwright.odontogram.config.ts` | - |
| 25 | 3 | `e2e/owner-transfer-recovery-real-backend.spec.ts` | `playwright.owner-transfer.config.ts` | - |
| 26 | 3 | `e2e/patient-flow-real-backend.spec.ts` | `playwright.flow.config.ts` | 2030-01-14T13:30:00Z |
| 27 | 3 | `e2e/patient-merge-real-backend.spec.ts` | `playwright.patient-merge.config.ts` | - |
| 28 | 3 | `e2e/patient-registration-real-backend.spec.ts` | `playwright.patients.config.ts` | - |
| 29 | 3 | `e2e/patient-workspace-real-backend.spec.ts` | `playwright.workspace.config.ts` | - |
| 30 | 3 | `e2e/perio-sessions-real-backend.spec.ts` | `playwright.perio-sessions.config.ts` | - |
| 31 | 4 | `e2e/permission-policy-admin-real-backend.spec.ts` | `playwright.permission-policy-admin.config.ts` | - |
| 32 | 4 | `e2e/procedures-real-backend.spec.ts` | `playwright.procedures.config.ts` | - |
| 33 | 4 | `e2e/reports-real-backend.spec.ts` | `playwright.reports.config.ts` | - |
| 34 | 4 | `e2e/safety-real-backend.spec.ts` | `playwright.safety.config.ts` | - |
| 35 | 4 | `e2e/schedule-real-backend.spec.ts` | `playwright.schedule.config.ts` | - |
| 36 | 4 | `e2e/slice2-matrix-real-backend.spec.ts` | `playwright.slice2-matrix.config.ts` | - |
| 37 | 4 | `e2e/treatment-plan-integrity-real-backend.spec.ts` | `playwright.treatment-plan-integrity.config.ts` | - |
| 38 | 4 | `e2e/treatment-plans-complete-real-backend.spec.ts` | `playwright.treatment-plans-complete.config.ts` | - |
| 39 | 4 | `e2e/treatment-plans-real-backend.spec.ts` | `playwright.treatment-plans.config.ts` | - |
| 40 | 4 | `e2e/visit-board-real-backend.spec.ts` | `playwright.board.config.ts` | 2030-01-14T13:30:00Z |
