import { defineConfig, devices } from "@playwright/test";

/**
 * ALV-N034: config for practice-setup-wizard-resume-real-backend.spec.ts only (R02 follow-up: resume after sign-out and after Close guided setup;
 * brief rev4 acceptance 3 and 5). Run it with scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.practice-setup-wizard-resume.config.ts
 * -OutputVariable PRACTICE_SETUP_E2E_OUT -DatabaseState Fresh: the runner starts ChainHost under Test on a fresh database; Vite proxies /api to it.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "practice-setup-wizard-resume-real-backend.spec.ts",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:5173",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev -- --port 5173",
    url: "http://localhost:5173",
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
