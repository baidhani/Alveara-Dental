# ALV-N034 R01: test results

Every run's command and full output are committed under `docs/design/evidence/ALV-N034/` (`.gitattributes` `-text`, so bytes are as written). The SHA-256 values below are of those committed files. Failed runs are kept unchanged.

## Server (implementation slice `532a7b3`)

| Run | Command file | Output SHA-256 | Result |
|---|---|---|---|
| G1-1 | `server/G1-1_failed_compile_command.txt` | `a32e719e…4e0d0b` | **compile failure**, no tests ran: CS0019, `i % 3 switch` needed brackets in a test. Test-only fix |
| G1-2 | `server/G1-2_command.txt` | `c05a5afb…af87fa` | **38/38 passed, exit 0, wall 69 s** (`Total tests: 38`, `Passed: 38`, output lines 224-225) |

G1-2 composition:
- `PracticeSetupRulesTests` (pure rules): 20 cases.
  - `Visit_starts_resumes_or_moves_the_step` ×4
  - `Finish_completes_once` ×3
  - `A_repeated_finish_changes_nothing`
  - `Dismiss_keeps_the_progress_and_never_undoes_completion` ×4
  - `Visit_refuses_a_step_outside_one_to_seven` ×4
  - `An_unknown_action_is_refused` ×4
- `PracticeSetupWizardApiTests` (real app, test database): 9 cases.
  - `The_owner_starts_moves_and_reads_back_the_wizard_and_the_start_is_audited_once`
  - `Anyone_but_the_owner_is_refused_and_audited_and_nothing_changes` ×3: an Administrator, the Deployment Administrator, a front-desk user
  - `Dismiss_keeps_progress_and_reopening_resumes_at_the_same_step`
  - `Finish_completes_once_and_nothing_afterwards_undoes_it`
  - `Malformed_changes_are_refused_without_a_write_and_the_change_route_needs_the_csrf_token`
  - `After_an_ownership_transfer_the_new_owner_continues_and_the_former_owner_is_refused`
  - `Concurrent_requests_leave_one_consistent_row_and_one_audit_row_per_event`
- `ExportDomainCatalogTests`: 9 cases, collateral. The new table must be catalogued exactly once.

The "Failed to determine the https port" lines in the output are host log noise, not test failures.

## Client (implementation `35e0d0b`)

| Run | Command file | Output SHA-256 | Result |
|---|---|---|---|
| C-1 | `client/C-1_command.txt` | `479c4048…acda7b` | **`tsc -p tsconfig.app.json` clean; vitest 12 files, 174/174, exit 0, wall 30 s** |

C-1 files: `services/saveReconcile.test.ts` (new), `pages/setup/PracticeSetupWizardPage.test.tsx` (new), `pages/AccountBootstrap.test.tsx`, `pages/ConfigurationHubPage.test.tsx`, `pages/DashboardPage.test.tsx`, `pages/configuration/{accountPermissionGating, ProvidersTab, SignInScreenTab.schedule, SignInScreenTab, StaffLoginDialogs}.test.tsx`, `pages/configuration/themeScheduleDraft.test.ts`, `pages/dashboard/AddPracticeOwnerPanel.test.tsx`. The vitest log prints totals only (non-TTY reporter); the list comes from `vitest list --filesOnly` with the same filters.

New client tests:
- **`saveReconcile.test.ts`:**
  - the classifier for every outcome row;
  - field-by-field compare;
  - definite answer returned unchanged;
  - refusal not reloaded;
  - stale retry of a succeeded PUT is a confirmed save;
  - change made elsewhere is a conflict with both values;
  - lost create not found means not saved;
  - failed reload means not confirmed;
  - an unshowable key conflict keeps the server's answer;
  - lost answer plus failed reload stays pending: the next Save re-checks, sends no write, and compares against the original submission.
- **`PracticeSetupWizardPage.test.tsx`:** the real tabs inside the real wizard page, against a stateful fake server.
  - Lost operatory answer: reload after the POST, one write, shown saved.
  - The same tab in manual configuration: old message, no reload.
  - Not found, then retry.
  - Lost answer and failed reload: pending, no second write.
  - Same name with different details: conflict.
  - Staff lost request: reload before the retry, same per-submission key.
  - Same owner, same username, different details: new key, conflict, nothing created.
  - Manual configuration keeps the username key.
  - Resume at the server's last step.
  - Non-owner refusal.
  - Dashboard opens the wizard while NotStarted.
  - Continue card while InProgress.
  - "Open guided setup" after a dismissal.
  - Finish.

Ad hoc earlier runs (not evidence, superseded by C-1): the same group at 170/170 and 172/172 during development, and an `oxlint` run with no new errors (two `only-export-components` warnings in new files, a kind already present in the codebase).

## Real-backend walkthrough (`e2e/practice-setup-wizard-real-backend.spec.ts`, config `playwright.practice-setup-wizard.config.ts`, runner `scripts/Invoke-RealBackendWalkthrough.ps1 -DatabaseState Fresh`, fresh `AlveraWalk_*` database each run, dropped afterwards)

| Run | Output SHA-256 | Result | Kept as |
|---|---|---|---|
| W-1 | `279feed8…a7b150` | W0, W1 passed; **W2 failed**: the direct visit-workflow probe expected 409 and got 200; 7 did not run; exit 1 | failed run. The test assumption was corrected and the brief wording corrected |
| W-2 | `9eb66774…54f10b` | W0 to W5 passed; **W6 failed**: W5's Cancel on a form with unsaved input opened the product's "Discard unsaved changes?" dialog, which the test did not answer; it blocked step navigation until the 30 s timeout; 3 did not run; exit 1, wall 77 s | failed run. Test-only fix (`cancelDiscarding`); the guard is unchanged |
| W-3 | `d91dc4b5…6f6a9a` | **10/10 passed, exit 0, wall 50 s** (tests 25.5 s) | final result |

W-3 run-log check (client console lines `setup_save_reconciled` captured by the dev server):
- 10 `confirmed_save` with `SaveOutcomeUnknown`: practice information, location ×2, visit workflow, staff member, provider, operatory, appointment type, availability.
- 9 `conflict`:
  - `KeyConflictOnSave`: operatory, appointment type, provider, staff member.
  - `StaleOnSave`: practice information ×2, location, availability.
- 1 `not_found` (`SaveOutcomeUnknown`, staff member).

Screenshot output paths:
- The runner hands `-OutputDir` to Playwright unchanged, and Playwright runs in `src/alveara-client`. W-1 and W-2 were given relative paths, so their images were written under `src/alveara-client/docs/...`.
- Those images were moved unchanged into `walkthrough/W-1_screens` and `W-2_screens`.
- W-3 used an absolute path (`walkthrough/W-3_screens`).
