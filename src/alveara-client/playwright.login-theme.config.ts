import { defineConfig, devices } from "@playwright/test";
import { walkthroughBaseURL, walkthroughWebServer } from "./playwright.browsers";

/**
 * ALV-N029 (brief AC-9): config for login-theme-rotation-real-backend.spec.ts only (scheduled sign-in theme rotation against the real application).
 * Run it with scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.login-theme.config.ts -OutputVariable LOGIN_THEME_E2E_OUT
 * -InjectedClockUtc 2030-01-15T18:00:00Z: the runner starts ChainHost under Test on a fresh database with "now" fixed (Tuesday 2030-01-15, noon in Chicago);
 * Vite proxies /api to it. Serial, one worker: every step builds on the one before.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "login-theme-rotation-real-backend.spec.ts",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  timeout: 120_000,
  use: {
    baseURL: walkthroughBaseURL(),
    trace: "off",
    video: "off",
    screenshot: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: walkthroughWebServer(),   // ALV-N028 A-H1: none in host mode (the official regression); the Vite dev server only with ALV_WALKTHROUGH_SERVING=dev
});
