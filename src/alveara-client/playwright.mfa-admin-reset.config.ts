import { defineConfig, devices } from "@playwright/test";

/**
 * ALV-N033 (U-051, brief 10.2): config for mfa-admin-reset-real-backend.spec.ts only (administrator-assisted staff MFA reset).
 * Run it with scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.mfa-admin-reset.config.ts
 * -OutputVariable MFA_ADMIN_RESET_E2E_OUT: the runner starts ChainHost under Test on a fresh database; Vite proxies /api to it.
 * No trace, video or automatic failure screenshot: the walkthrough handles passwords, authenticator keys and recovery codes, and its own screenshots mask them.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "mfa-admin-reset-real-backend.spec.ts",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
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
