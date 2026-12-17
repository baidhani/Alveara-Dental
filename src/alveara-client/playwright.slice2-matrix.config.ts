import { defineConfig, devices } from "@playwright/test";
import { walkthroughBaseURL, walkthroughWebServer } from "./playwright.browsers";

/**
 * ALV-N027 slice 2: config for slice2-matrix-real-backend.spec.ts ONLY - the fixed 10-page visual matrix (docs/design/ALV-N027_SLICE2_VISUAL_MATRIX.md),
 * in both themes, at 1280 px, 390 px and 200 % zoom. Run it with scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.slice2-matrix.config.ts
 * -OutputVariable SLICE2_MATRIX_E2E_OUT: the runner starts ChainHost under Test on a throwaway database; Vite proxies /api to it.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "slice2-matrix-real-backend.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 180_000,
  reporter: [["list"]],
  use: { baseURL: walkthroughBaseURL() },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: walkthroughWebServer(),   // ALV-N028 A-H1: none in host mode (the official regression); the Vite dev server only with ALV_WALKTHROUGH_SERVING=dev
});
