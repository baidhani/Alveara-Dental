import { test, expect } from "@playwright/test";
import type { Page, Route } from "@playwright/test";
import { signedInSession } from "./support/signedInSession";

// ALV-N027 S3-11 (Amendment A4 R03, F1): real-browser proof of the shared side panel on the outside-parties page (rows 62a/62b): closed until asked,
// open/fill/save/close, Escape, the in-panel discard question, focus returning to the opener, the background inert, and a 375 px phone width with no
// horizontal scroll. API responses are mocked with the shapes the page's unit tests use.

const party = (over: Record<string, unknown> = {}) => ({ id: "pa1", kind: "ReferralProvider", name: "Dr. Rivera Endodontics", contactDetails: "555-010-0100", isActive: true, rowVersion: "P1", createdAtUtc: "2026-10-01T00:00:00Z", updatedAtUtc: "2026-10-01T00:00:00Z", ...over });
const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

async function mockPartiesPage(page: Page, posts: unknown[]) {
  const parties = [party()];
  await page.route("**/api/auth/permissions", (route) => json(route, signedInSession({ username: "e2e-manager", role: "OfficeManager", permissions: ["ManageExternalParties", "ViewExternalCases"], sessionExpiresAtUtc: new Date(Date.now() + 8 * 3600_000).toISOString() })));
  await page.route("**/api/auth/csrf-token", (route) => json(route, { token: "e2e-csrf" }));
  await page.route("**/api/health", (route) => json(route, { status: "ok" }));
  await page.route(/\/api\/external-parties(\?.*)?$/, async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      posts.push(body);
      const created = party({ id: "pa9", ...body, rowVersion: "N1" });
      parties.push(created);
      return json(route, created);
    }
    return json(route, parties);
  });
}

test("outside parties: the add form opens in a side panel, saves once, closes and returns focus", async ({ page }) => {
  const posts: unknown[] = [];
  await mockPartiesPage(page, posts);
  await page.goto("/admin/external-parties");
  const opener = page.getByRole("button", { name: "Add outside party" });
  await expect(opener).toBeVisible();
  await expect(page.getByRole("form", { name: "Add an outside party" })).toHaveCount(0);          // closed until asked

  await opener.click();
  const panel = page.getByRole("dialog", { name: "Add outside party" });
  await expect(panel).toHaveAttribute("aria-modal", "true");
  await expect(panel.getByLabel("Kind")).toBeFocused();                                             // D-4: the first field
  await expect(page.locator("#root")).toHaveAttribute("inert", "");                                // the page behind is isolated

  await panel.getByLabel(/^Name/).fill("Northside Oral Surgery");
  await panel.getByRole("button", { name: "Add the party" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByText("Added: Northside Oral Surgery.")).toBeVisible();
  await expect(page.getByText("Just saved")).toBeVisible();
  await expect(opener).toBeFocused();
  expect(posts).toEqual([{ kind: "LabVendor", name: "Northside Oral Surgery", contactDetails: null }]);
});

test("outside parties: Escape closes a clean panel; a dirty one asks inside the same panel", async ({ page }) => {
  await mockPartiesPage(page, []);
  await page.goto("/admin/external-parties");
  const opener = page.getByRole("button", { name: "Add outside party" });
  await opener.click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(opener).toBeFocused();

  await opener.click();
  await page.getByRole("dialog", { name: "Add outside party" }).getByLabel(/^Name/).fill("Half typed");
  await page.keyboard.press("Escape");
  const question = page.getByRole("alertdialog", { name: "Discard unsaved changes?" });
  await expect(question).toBeVisible();
  await expect(page.locator("[role=dialog], [role=alertdialog]")).toHaveCount(1);                  // one semantic surface
  await expect(question.getByRole("button", { name: "Keep editing" })).toBeFocused();
  await question.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByRole("dialog", { name: "Add outside party" }).getByLabel(/^Name/)).toHaveValue("Half typed");
  await page.keyboard.press("Escape");
  await page.getByRole("alertdialog").getByRole("button", { name: "Discard changes" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("outside parties: at a 375 px phone width the panel fills the screen with no horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await mockPartiesPage(page, []);
  await page.goto("/admin/external-parties");
  await page.getByRole("button", { name: "Add outside party" }).click();
  const panel = page.getByRole("dialog", { name: "Add outside party" });
  await expect(panel).toBeVisible();
  const box = await panel.boundingBox();
  expect(box?.x).toBe(0);
  expect(Math.round(box?.width ?? 0)).toBe(375);
  // The panel itself must not clip or scroll sideways. (The page behind used to overflow at this width - U-058, fixed in ALV-N028 G5; see the next test.)
  const panelOverflow = await panel.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(panelOverflow).toBeLessThanOrEqual(0);
  await expect(panel.getByRole("button", { name: "Add the party" })).toBeInViewport();
});

// ALV-N028 G5 (U-058): at 375 px the page itself does not scroll sideways; the five-column table scrolls inside its own labelled region and the Actions column is reachable there
test("outside parties: at a 375 px phone width the page does not scroll sideways; the table scrolls inside its region", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await mockPartiesPage(page, []);
  await page.goto("/admin/external-parties");
  const region = page.getByRole("region", { name: "Outside parties (table)" });
  await expect(region.getByRole("button", { name: /^Edit / }).first()).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth && getComputedStyle(el).overflowX === "auto")).toBe(true);
  await region.getByRole("button", { name: /^Edit / }).first().scrollIntoViewIfNeeded();
  await expect(region.getByRole("button", { name: /^Edit / }).first()).toBeInViewport();
});
