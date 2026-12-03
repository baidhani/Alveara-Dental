import { defineConfig, devices } from "@playwright/test";

/**
 * ALV-N027 slice 6 Part B (Addendum 05 rev 4, section 8 "Walkthrough"): config for provider-specialty-real-backend.spec.ts ONLY. Run it with
 * scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.provider-specialty.config.ts -OutputVariable PROVIDER_SPECIALTY_E2E_OUT: the runner starts
 * ChainHost under Test on a throwaway database; Vite proxies /api to it. Set PROVIDER_SPECIALTY_PRESENTATION_SOFT=1 to make the presentation checks
 * soft (the owner-approved run on the unchanged product); business checks are always hard.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "provider-specialty-real-backend.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 300_000,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:5173", actionTimeout: 15_000 },   // a missing control fails in 15 s, not at the 5-minute test timeout
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev -- --port 5173",
    url: "http://localhost:5173",
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
