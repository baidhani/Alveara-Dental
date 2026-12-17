import { defineConfig } from "@playwright/test";
import { e2eBrowser, browserUse } from "../../playwright.browsers";

const BROWSER = e2eBrowser();

// ALV-N028 A-H1: runs only the diagnostics control (diagnostics.ctl.ts), which fails on purpose; never part of a suite or the Stage 2 plan.
// The mocked suites cannot pick it up: they match *.spec.ts only.
export default defineConfig({
  testDir: ".",
  testMatch: "diagnostics.ctl.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "line",
  use: { ...browserUse(BROWSER) },
  projects: [{ name: BROWSER }],
});
