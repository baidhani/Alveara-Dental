import { defineConfig, devices } from "@playwright/test";
import { walkthroughBaseURL, walkthroughWebServer } from "./playwright.browsers";

/**
 * ALV-N023 (brief section 9 step 5): config for treatment-plan-integrity-real-backend.spec.ts ONLY. Same shape as
 * playwright.auth.config.ts: the real Vite dev server proxying /api to a real dotnet API the caller
 * already started (migrated database, AdminBootstrapSecret = E2E_BOOTSTRAP_SECRET or the
 * "e2e-real-backend-secret" default, AuthAttemptRateLimit__PermitLimit raised because the spec signs
 * in several accounts from one address).
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "treatment-plan-integrity-real-backend.spec.ts",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: walkthroughBaseURL() },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: walkthroughWebServer(),   // ALV-N028 A-H1: none in host mode (the official regression); the Vite dev server only with ALV_WALKTHROUGH_SERVING=dev
});
