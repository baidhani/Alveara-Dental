import { defineConfig, devices } from "@playwright/test";

/**
 * ALV-N035 R02 follow-up: config for staff-profile-followup-real-backend.spec.ts only (legacy provider booking, own photo on My profile).
 * Run it with scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.staff-profile-followup.config.ts
 * -OutputVariable STAFF_PROFILE_FU_E2E_OUT: the runner starts ChainHost under Test on a fresh database; Vite proxies /api to it.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "staff-profile-followup-real-backend.spec.ts",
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
