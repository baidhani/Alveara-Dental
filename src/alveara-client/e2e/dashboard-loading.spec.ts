import { test, expect } from "@playwright/test";
import type { Page, Route } from "@playwright/test";
import { signedInSession } from "./support/signedInSession";

// ALV-N028 preflight G5 (U-115 and the owner's check of 6cd2b11): dashboard widget loading in a real browser. Part of the mocked suite, so the G10
// browser coverage (Chromium, branded Edge, Firefox) runs it in each browser.
//  1. the widgets load;
//  2. a widget whose request is cut off by a full-page navigation ends up loaded after Back - whether the browser restores the same page from the
//     back/forward cache (the widget sends one new request on `pageshow`) or loads it afresh. Which of the two happened is recorded as an annotation.
// Chromium is launched by Playwright with the back/forward cache disabled; this file removes that default so a real restore can happen.
test.use({ launchOptions: { ignoreDefaultArgs: ["--disable-back-forward-cache"] } });

const emptyPage = JSON.stringify({ items: [], total: 0, page: 1, pageSize: 5 });

async function mockSignedIn(page: Page) {
  await page.route("**/api/auth/permissions", (route: Route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify(signedInSession({ username: "e2e-admin", role: "Admin", permissions: ["ManageUsers", "ManagePracticeConfiguration"], sessionExpiresAtUtc: new Date(Date.now() + 8 * 3600_000).toISOString() })),
  }));
  await page.route("**/api/auth/csrf-token", (route: Route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ token: "e2e-csrf" }) }));
  await page.route("**/api/health", (route: Route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ status: "ok" }) }));
}

const unread = (page: Page) => page.getByRole("region", { name: "Unread messages" });

test.describe("Dashboard widget loading (G10 browser coverage)", () => {
  test("the unread-messages widget loads", async ({ page }) => {
    await mockSignedIn(page);
    await page.route("**/api/messages?**", (route: Route) => route.fulfill({ status: 200, contentType: "application/json", body: emptyPage }));
    await page.goto("/");
    await expect(unread(page).getByText("No unread messages.")).toBeVisible();
  });

  test("a widget interrupted by leaving the page is loaded again after Back", async ({ page }, testInfo) => {
    await page.addInitScript(() => {
      window.addEventListener("pageshow", (e) => { (window as unknown as { __alvRestored?: boolean }).__alvRestored = (e as PageTransitionEvent).persisted; });
    });
    const warnings: string[] = [];
    page.on("console", (m) => { if (m.type() === "warning" && m.text().includes("dashboard widget")) warnings.push(m.text()); });
    await mockSignedIn(page);
    let requests = 0;
    let held = true;
    await page.route("**/api/messages?**", async (route: Route) => {
      requests += 1;
      if (held) return;   // the first request never answers: it is still in flight when the page is left
      await route.fulfill({ status: 200, contentType: "application/json", body: emptyPage });
    });
    await page.goto("/");
    await expect(unread(page).getByRole("status")).toHaveText("Loading…");
    await expect.poll(() => requests).toBeGreaterThanOrEqual(1);
    await page.goto("/showcase");   // a full-page navigation cuts the widget's request off
    held = false;
    await page.goBack({ waitUntil: "commit" });   // a back/forward-cache restore fires no "load"; the checks below wait for the loaded widget
    await expect(unread(page).getByText("No unread messages.")).toBeVisible();
    await expect(unread(page).getByText("Loading…")).toHaveCount(0);
    const restored = await page.evaluate(() => (window as unknown as { __alvRestored?: boolean }).__alvRestored ?? false);
    testInfo.annotations.push({ type: "back-forward-cache", description: restored ? "restored (same page; widget reloaded on pageshow)" : "not restored (fresh load)" });
    expect(warnings).toEqual([]);   // the cut-off request is not reported as a failure
  });
});
