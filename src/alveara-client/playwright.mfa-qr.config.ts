import { defineConfig } from "@playwright/test";
import { realBackendProjects, walkthroughBaseURL, walkthroughWebServer } from "./playwright.browsers";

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
    baseURL: walkthroughBaseURL(),
  },
  projects: realBackendProjects(),   // ALV-N028 G10: chromium unless ALV_E2E_BROWSER says firefox or msedge
  webServer: walkthroughWebServer(),   // ALV-N028 A-H1: none in host mode (the official regression); the Vite dev server only with ALV_WALKTHROUGH_SERVING=dev
});
