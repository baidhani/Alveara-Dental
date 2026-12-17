import { defineConfig, devices } from "@playwright/test";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { browserUse, e2eBrowser } from "./playwright.browsers";

// Declared viewports for ALV-N001's "usable at agreed desktop and tablet
// widths" acceptance item (N001-R01-02). These are the two widths every
// e2e.spec.ts test runs at.
export const DESKTOP_VIEWPORT = { width: 1280, height: 800 };
export const TABLET_VIEWPORT = { width: 768, height: 1024 };

// ALV-N021 A2 (F-064): the Component Showcase exists only in a development build, so the two specs that drive it run against the
// development server; every other spec stays on the production build (which e2e/production-build.spec.ts checks has no showcase).
// The real-backend specs need a real API + database (their own configs); a project-level testIgnore REPLACES this list, so each project repeats it.
// ALV-N028 preflight G6 (C01-4, U-109): derived from the files, so a new real-backend spec can never run in the mocked suite by being left off a hand-kept list
// (server-states-real-backend.spec.ts was). Every e2e file named *-real-backend.spec.ts needs a real API and database and has its own config.
const REAL_BACKEND_SPECS = readdirSync(fileURLToPath(new URL("./e2e/", import.meta.url))).filter((f) => f.endsWith("-real-backend.spec.ts")).sort();
const DEV_ONLY_SPECS = ["shell.spec.ts", "notification-contrast.spec.ts"];
const DEV_URL = "http://localhost:4174";
const BROWSER = e2eBrowser();

export default defineConfig({
  testDir: "./e2e",
  // auth-real-backend.spec.ts needs a real API + database and runs via playwright.auth.config.ts (docs/testing/REAL_BACKEND_E2E.md); the rest run against the static build with mocked, authenticated API responses.
  testIgnore: REAL_BACKEND_SPECS,
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4173",
  },
  // ALV-N028 G10 (OD-1): ALV_E2E_BROWSER=firefox or msedge runs the same suite at the desktop width in that browser instead; unset, the projects below are unchanged
  projects: BROWSER !== "chromium" ? [
    { name: `${BROWSER}-desktop`, testIgnore: [...REAL_BACKEND_SPECS, ...DEV_ONLY_SPECS], use: { ...browserUse(BROWSER), viewport: DESKTOP_VIEWPORT } },
    { name: `${BROWSER}-desktop-dev`, testMatch: DEV_ONLY_SPECS, use: { ...browserUse(BROWSER), viewport: DESKTOP_VIEWPORT, baseURL: DEV_URL } },
  ] : [
    {
      name: "desktop",
      testIgnore: [...REAL_BACKEND_SPECS, ...DEV_ONLY_SPECS],
      use: { ...devices["Desktop Chrome"], viewport: DESKTOP_VIEWPORT },
    },
    {
      name: "tablet",
      testIgnore: [...REAL_BACKEND_SPECS, ...DEV_ONLY_SPECS],
      use: { ...devices["Desktop Chrome"], viewport: TABLET_VIEWPORT },
    },
    {
      name: "desktop-dev",
      testMatch: DEV_ONLY_SPECS,
      use: { ...devices["Desktop Chrome"], viewport: DESKTOP_VIEWPORT, baseURL: DEV_URL },
    },
    {
      name: "tablet-dev",
      testMatch: DEV_ONLY_SPECS,
      use: { ...devices["Desktop Chrome"], viewport: TABLET_VIEWPORT, baseURL: DEV_URL },
    },
  ],
  webServer: [
    {
      command: "npm run preview -- --port 4173",
      url: "http://localhost:4173",
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: "npm run dev -- --port 4174 --strictPort",
      url: DEV_URL,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
