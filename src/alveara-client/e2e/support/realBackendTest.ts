import { test as base, expect, request as playwrightRequest } from "@playwright/test";
import type { Browser } from "@playwright/test";
import { FailureDiagnostics } from "./failureDiagnostics";

// ALV-N028 (owner approval 2026-12-15): every real-backend walkthrough imports `test` (and `expect`, `request`) from here instead of "@playwright/test".
// Each browser context a spec creates (browser.newContext, browser.newPage, which goes through it, and the built-in `context`/`page` fixtures) gets the
// redacted failure-only diagnostics of support/failureDiagnostics.ts and the correlation header; so do its `context.request`, the built-in `request` fixture
// and `request.newContext()` (A-H1, review condition 2). Nothing is written for a passing test; for a failing test the recent lines, the pending requests and
// what the open pages showed are printed to the step log and attached to the test's report entry. No retry, wait or assertion is added.

export { expect };

const diagnostics = new FailureDiagnostics("walkthrough");
const wrapped = new WeakSet<Browser>();
let contexts = 0;
let apis = 0;

/** request.newContext() with the diagnostics (A-H1): same signature as Playwright's. */
export const request: typeof playwrightRequest = {
  newContext: async (options) => {
    const tag = `api${++apis}`;
    return diagnostics.wrapApi(await playwrightRequest.newContext(diagnostics.withMarker(options, tag)), tag);
  },
};

function wrap(browser: Browser) {
  if (wrapped.has(browser)) return;
  wrapped.add(browser);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options?: Parameters<Browser["newContext"]>[0]) => {
    const tag = `ctx${++contexts}`;
    const context = await newContext(diagnostics.withMarker(options, tag));
    diagnostics.attach(context, tag);
    return context;
  };
}

const failed = (t: { status?: string; expectedStatus: string }) => t.status !== t.expectedStatus;

export const test = base.extend<{ walkthroughDiagnostics: void }, { walkthroughBrowser: void }>({
  walkthroughBrowser: [async ({ browser }, provide) => { wrap(browser); await provide(); }, { scope: "worker", auto: true }],
  // The built-in context closes before the auto fixture below ends: read what its pages show first.
  context: async ({ context }, provide, testInfo) => {
    await provide(context);
    if (failed(testInfo)) await diagnostics.snapshot(context);
  },
  request: async ({ request: fixture }, provide) => {
    await provide(diagnostics.wrapApi(fixture, `api${++apis}`));
  },
  walkthroughDiagnostics: [async ({}, provide, testInfo) => {
    diagnostics.testStarted(testInfo.title);
    await provide();
    if (failed(testInfo)) await diagnostics.snapshotAll();
    const text = diagnostics.failureText(testInfo);
    if (text === null) return;
    console.log(text);
    await testInfo.attach("walkthrough-failure-diagnostics", { body: text, contentType: "text/plain" });
  }, { auto: true }],
});
