import { devices } from "@playwright/test";
import type { PlaywrightTestConfig } from "@playwright/test";

/**
 * ALV-N028 preflight G10 (OD-1: Chrome, Edge and Firefox are supported). Which browser a Playwright config runs in, chosen by ALV_E2E_BROWSER:
 *   unset or "chromium" - Chromium, exactly as before (the default runs, the chain and Stage 1 are unchanged);
 *   "firefox"           - Playwright's Firefox build;
 *   "msedge"            - the real, branded Microsoft Edge installed on the machine (channel "msedge"), not Chromium renamed;
 *   "chrome"            - the real, branded Google Chrome installed on the machine (channel "chrome").
 * Any other value fails the run at once, so a misspelt browser can never fall back silently to Chromium and be reported as another browser's pass.
 */
export type E2EBrowser = "chromium" | "firefox" | "msedge" | "chrome";

export function e2eBrowser(value: string | undefined = process.env.ALV_E2E_BROWSER): E2EBrowser {
  const v = (value ?? "").trim().toLowerCase();
  if (v === "" || v === "chromium") return "chromium";
  if (v === "firefox" || v === "msedge" || v === "chrome") return v;
  throw new Error(`ALV_E2E_BROWSER must be chromium, firefox, msedge or chrome (was "${value}").`);
}

/** The device settings for a browser (desktop). */
export function browserUse(browser: E2EBrowser = e2eBrowser()): NonNullable<PlaywrightTestConfig["use"]> {
  if (browser === "firefox") return { ...devices["Desktop Firefox"] };
  if (browser === "msedge") return { ...devices["Desktop Edge"], channel: "msedge" };
  if (browser === "chrome") return { ...devices["Desktop Chrome"], channel: "chrome" };
  return { ...devices["Desktop Chrome"] };
}

/** A real-backend config's single project: "chromium" as before, or "firefox" / "msedge". */
export function realBackendProjects(browser: E2EBrowser = e2eBrowser()): NonNullable<PlaywrightTestConfig["projects"]> {
  return [{ name: browser, use: browserUse(browser) }];
}

/**
 * ALV-N028 Amendment A-H1 (owner approval 2026-12-15): where a real-backend walkthrough's client comes from, chosen by ALV_WALKTHROUGH_SERVING:
 *   unset or "host" - the production client build served same-origin by the isolated application host at http://127.0.0.1:5072 (the runner passes
 *                     ClientBuildPath and verifies the served bytes against the build identity); no web server is started. The official regression uses only this.
 *   "dev"           - developer-only: the Vite development server on 127.0.0.1:5173 with its /api proxy, as before A-H1. Never used by the Stage 2 plan.
 * Any other value fails the run at once: there is no silent fallback from one mode to the other.
 */
export type WalkthroughServing = "host" | "dev";
export const HOST_ORIGIN = "http://127.0.0.1:5072";
export const DEV_ORIGIN = "http://127.0.0.1:5173";

export function walkthroughServing(value: string | undefined = process.env.ALV_WALKTHROUGH_SERVING): WalkthroughServing {
  const v = (value ?? "").trim().toLowerCase();
  if (v === "" || v === "host") return "host";
  if (v === "dev") return "dev";
  throw new Error(`ALV_WALKTHROUGH_SERVING must be host or dev (was "${value}").`);
}

/** The walkthrough's base URL for the chosen serving mode. */
export function walkthroughBaseURL(mode: WalkthroughServing = walkthroughServing()): string {
  return mode === "dev" ? DEV_ORIGIN : HOST_ORIGIN;
}

/** The walkthrough's web server: none in host mode (the application host serves the client), the Vite dev server in developer mode. */
export function walkthroughWebServer(mode: WalkthroughServing = walkthroughServing()): PlaywrightTestConfig["webServer"] {
  return mode === "dev" ? { command: "npm run dev -- --port 5173 --host 127.0.0.1", url: DEV_ORIGIN, reuseExistingServer: true, timeout: 30_000 } : undefined;
}
