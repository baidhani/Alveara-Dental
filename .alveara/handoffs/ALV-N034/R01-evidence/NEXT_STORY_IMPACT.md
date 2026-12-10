# ALV-N034 R01: next-story impact

- **ALV-N035 (staff profiles, U-048):** the wizard's step 2 renders `StaffTab`, and the save check is wired into its create path (per-submission key inside the wizard, `staffWithLogins` reload). Changing staff fields means updating the `submitted` field list and the comparison in `PeopleTabs.tsx`, and the W4/W5 walkthrough steps. U-108 (shared replay by key) is relevant if ALV-N035 touches `POST /api/config/staff-members`.
- **ALV-N036, ALV-N031, ALV-N032:** no direct coupling. Brief Part B's calendar confirmation (practice opening days, times and closures, D-6) may become a further wizard step; `SETUP_STEPS` and `PracticeSetupSteps.Count = 7` (server check constraint 1 to 7) would then change together, with a migration.
- **ALV-N028:**
  - Rows N34-1 to N34-4.
  - The new spec needs its own config (`playwright.practice-setup-wizard.config.ts`) and `-DatabaseState Fresh` in the consolidated run.
  - Pass `-OutputDir` as an absolute path (the runner passes it to Playwright unchanged).
- **Any tab reused elsewhere:** `useSaveGuard` is inert without `SaveGuardProvider`; only the wizard provides it.
