import { defineConfig, devices } from "@playwright/test";
import { walkthroughBaseURL, walkthroughWebServer } from "./playwright.browsers";

/**
 * ALV-N022 A2: config for finalized-encounter-real-backend.spec.ts ONLY. Same shape as playwright.clinical.config.ts: the real Vite dev server proxying /api to a real dotnet
 * API the caller already started (migrated database, AdminBootstrapSecret = E2E_BOOTSTRAP_SECRET or the "e2e-real-backend-secret" default).
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "finalized-encounter-real-backend.spec.ts",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: walkthroughBaseURL() },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: walkthroughWebServer(),   // ALV-N028 A-H1: none in host mode (the official regression); the Vite dev server only with ALV_WALKTHROUGH_SERVING=dev
});
