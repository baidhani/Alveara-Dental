import { defineConfig } from "@playwright/test";
import { realBackendProjects, walkthroughBaseURL, walkthroughWebServer } from "./playwright.browsers";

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
    baseURL: walkthroughBaseURL(),
    trace: "off",
    video: "off",
    screenshot: "off",
  },
  projects: realBackendProjects(),   // ALV-N028 G10: chromium unless ALV_E2E_BROWSER says firefox or msedge
  webServer: walkthroughWebServer(),   // ALV-N028 A-H1: none in host mode (the official regression); the Vite dev server only with ALV_WALKTHROUGH_SERVING=dev
});
