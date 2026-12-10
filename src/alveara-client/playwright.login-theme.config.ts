import { defineConfig, devices } from "@playwright/test";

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
    baseURL: "http://localhost:5173",
    trace: "off",
    video: "off",
    screenshot: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev -- --port 5173",
    url: "http://localhost:5173",
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
