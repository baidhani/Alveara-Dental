// ALV-N027 U-104 DIAGNOSTIC COPY of playwright.slice2-matrix.config.ts (committed blob 215ae066...): selects only the diagnostic spec.
import { defineConfig, devices } from "@playwright/test";

/**
 * ALV-N027 slice 2: config for slice2-matrix-real-backend.spec.ts ONLY - the fixed 10-page visual matrix (docs/design/ALV-N027_SLICE2_VISUAL_MATRIX.md),
 * in both themes, at 1280 px, 390 px and 200 % zoom. Run it with scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.slice2-matrix.config.ts
 * -OutputVariable SLICE2_MATRIX_E2E_OUT: the runner starts ChainHost under Test on a throwaway database; Vite proxies /api to it.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "diag-u104-patient-load.spec.ts",   // U-104 diagnostic: this one spec only
  fullyParallel: false,
  workers: 1,
  timeout: 180_000,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:5173" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev -- --port 5173",
    url: "http://localhost:5173",
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
