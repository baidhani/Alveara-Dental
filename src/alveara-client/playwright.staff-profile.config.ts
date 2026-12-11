import { defineConfig, devices } from "@playwright/test";

/**
 * ALV-N035 W2: config for staff-profile-real-backend.spec.ts only (staff profile fields, private-field permissions, legacy completion,
 * photos, duplicate names, My profile). Run it with scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.staff-profile.config.ts
 * -OutputVariable STAFF_PROFILE_E2E_OUT: the runner starts ChainHost under Test on a fresh database; Vite proxies /api to it.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "staff-profile-real-backend.spec.ts",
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
