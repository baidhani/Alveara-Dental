import { defineConfig, devices } from "@playwright/test";

/**
 * ALV-N030-C02 Stage 1 (S48): config for mfa-qr-enrolment-real-backend.spec.ts only (MFA enrolment with the QR).
 * Run it with scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.mfa-qr.config.ts
 * -OutputVariable MFA_QR_E2E_OUT: the runner starts ChainHost under Test on a fresh database; Vite proxies /api to it.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "mfa-qr-enrolment-real-backend.spec.ts",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:5173",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev -- --port 5173",
    url: "http://localhost:5173",
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
