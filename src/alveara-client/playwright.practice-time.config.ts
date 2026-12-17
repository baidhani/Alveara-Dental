import { defineConfig } from "@playwright/test";
import { realBackendProjects, walkthroughBaseURL, walkthroughWebServer } from "./playwright.browsers";

/**
 * ALV-N021 A3: config for practice-time-zones-real-backend.spec.ts ONLY (one Chicago practice, browser contexts in two zones). Same shape as
 * playwright.auth.config.ts: the real Vite dev server proxying /api to a real dotnet API the caller
 * already started (migrated database, AdminBootstrapSecret = E2E_BOOTSTRAP_SECRET or the
 * "e2e-real-backend-secret" default, AuthAttemptRateLimit__PermitLimit raised because the spec signs
 * in several accounts from one address).
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "practice-time-zones-real-backend.spec.ts",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: walkthroughBaseURL() },
  projects: realBackendProjects(),   // ALV-N028 G10: chromium unless ALV_E2E_BROWSER says firefox or msedge
  webServer: walkthroughWebServer(),   // ALV-N028 A-H1: none in host mode (the official regression); the Vite dev server only with ALV_WALKTHROUGH_SERVING=dev
});
