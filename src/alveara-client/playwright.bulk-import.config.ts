import { defineConfig, devices } from "@playwright/test";
import { walkthroughBaseURL, walkthroughWebServer } from "./playwright.browsers";

/**
 * ALV-018-C02: config for bulk-import-real-backend.spec.ts ONLY. Same shape as playwright.patient-export-package.config.ts: the real Vite dev server proxying /api to a real dotnet API the caller already
 * started (migrated database with snapshot isolation on, AdminBootstrapSecret = E2E_BOOTSTRAP_SECRET or the "e2e-real-backend-secret" default, AuthAttemptRateLimit__PermitLimit raised because the spec signs in
 * several accounts from one address). Run it with scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.bulk-import.config.ts -OutputVariable BULK_IMPORT_E2E_OUT.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "bulk-import-real-backend.spec.ts",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  // U-068: a single step may wait at most 60 s (a stale selector used to hang until the 5-minute test limit); the commit waits keep their own explicit COMMIT_WAIT
  use: { baseURL: walkthroughBaseURL(), actionTimeout: 60_000 },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: walkthroughWebServer(),   // ALV-N028 A-H1: none in host mode (the official regression); the Vite dev server only with ALV_WALKTHROUGH_SERVING=dev
});
