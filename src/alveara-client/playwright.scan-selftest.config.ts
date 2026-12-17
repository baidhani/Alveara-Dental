import { defineConfig, devices } from "@playwright/test";
import { tmpdir } from "node:os";
import path from "node:path";

const out = path.join(tmpdir(), "alveara-scan-selftest");
process.env.CHAIN_OUT = out;   // the harness fixture's records go to a temporary folder, never into the repository

/**
 * ALV-N028 G9 R01 (14.e / 14.f): the chain harness's own self-test. No API, no dev server, no database: every response is fabricated with page.route,
 * so violations can be injected on purpose. Run: npx playwright test --config=playwright.scan-selftest.config.ts
 */
export default defineConfig({
  testDir: "./chain/selftest",
  testMatch: "*.selftest.ts",
  workers: 1,
  reporter: [["list"]],
  outputDir: path.join(out, "artifacts"),
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
