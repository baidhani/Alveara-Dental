import { defineConfig, devices } from "@playwright/test";
import { walkthroughBaseURL, walkthroughWebServer } from "./playwright.browsers";

/**
 * ALV-N031 S4: config for confirmation-reminders-real-backend.spec.ts ONLY. Runs through the walkthrough runner with an injected clock it may move forward:
 *   .\scripts\Invoke-RealBackendWalkthrough.ps1 -Config playwright.confirmation-reminders.config.ts -OutputVariable CONFIRM_E2E_OUT
 *     -InjectedClockUtc 2030-01-14T13:30:00Z -ClockControl -ConfirmationReminderPollSeconds 3
 * The checks build on each other, so the first failure stops the run (maxFailures 1, serial).
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "confirmation-reminders-real-backend.spec.ts",
  fullyParallel: false,
  workers: 1,
  maxFailures: 1,
  timeout: 90_000,
  reporter: [["list"]],
  use: { baseURL: walkthroughBaseURL() },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: walkthroughWebServer(),   // ALV-N028 A-H1: none in host mode (the official regression); the Vite dev server only with ALV_WALKTHROUGH_SERVING=dev
});
