import { test, expect } from "@playwright/test";
import type { Page, Route } from "@playwright/test";
import { signedInSession } from "./support/signedInSession";

// ALV-N027 S3-11 (Amendment A4 R03, F6): real-browser proof of the own-page pattern, against mocked API responses with the shapes the unit tests use.
// Row 60, the form template editor: opened from the list and by a direct load or refresh of its address; save returns to the list with focus on the
// row; Cancel returns focus to the opener; the router asks before unsaved typing is lost; a 375 px width has no horizontal scroll.

const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const version = (n: number, title: string) => ({ id: `v${n}`, versionNumber: n, title, body: "We protect your information.", fields: [], contentHash: `h${n}`, changeNote: null, createdAtUtc: "2026-10-01T00:00:00Z", integrityVerified: true });

async function mockTemplates(page: Page, puts: unknown[]) {
  let current = version(1, "Privacy notice");
  let count = 1;
  const summary = () => ({ id: "t1", key: "privacy-notice", category: "Privacy", isActive: true, rowVersion: `r${count}`, current, versionCount: count, createdAtUtc: "2026-10-01T00:00:00Z", updatedAtUtc: null, requiredAtCheckIn: false });
  await page.route("**/api/auth/permissions", (route) => json(route, signedInSession({ username: "e2e-manager", role: "OfficeManager", permissions: ["ManageFormTemplates"], sessionExpiresAtUtc: new Date(Date.now() + 8 * 3600_000).toISOString() })));
  await page.route("**/api/auth/csrf-token", (route) => json(route, { token: "e2e-csrf" }));
  await page.route("**/api/health", (route) => json(route, { status: "ok" }));
  await page.route(/\/api\/forms\/templates(\?.*)?$/, (route) => json(route, [summary()]));
  await page.route(/\/api\/forms\/templates\/t1$/, async (route) => {
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as { title: string };
      puts.push(body);
      count += 1;
      current = version(count, body.title);
    }
    return json(route, { template: summary(), versions: [current] });
  });
}

test("template editor page: opened from the list, published once, back on the list with focus on the row", async ({ page }) => {
  const puts: unknown[] = [];
  await mockTemplates(page, puts);
  await page.goto("/admin/form-templates");
  const row = page.getByRole("button", { name: /^Privacy notice/ });
  await expect(row).toBeVisible();
  await expect(page.getByLabel("Title *")).toHaveCount(0);                                              // the list holds no editor
  await row.click();
  await expect(page).toHaveURL(/\/admin\/form-templates\/t1$/);
  await page.getByLabel("Title *").fill("Privacy notice (revised)");
  await page.getByRole("button", { name: "Publish new version" }).click();
  await expect(page.getByText("Version 2 published.")).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/form-templates$/);
  await expect(page.getByRole("button", { name: /^Privacy notice \(revised\)/ })).toBeFocused();
  expect(puts).toHaveLength(1);
});

test("template editor page: a direct load and a refresh read the template; Cancel returns focus to the row; unsaved typing asks first", async ({ page }) => {
  const puts: unknown[] = [];
  await mockTemplates(page, puts);
  await page.goto("/admin/form-templates/t1");
  await expect(page.getByLabel("Title *")).toHaveValue("Privacy notice");
  await page.reload();
  await expect(page.getByLabel("Title *")).toHaveValue("Privacy notice");

  await page.getByLabel("Title *").fill("Half typed");
  // the leave question is raised after the click (the router guard's effect): wait for it, then answer it
  let question = page.waitForEvent("dialog");
  await page.getByRole("button", { name: "Cancel" }).click();
  await (await question).dismiss();                                                                     // decline: stay
  await expect(page).toHaveURL(/\/admin\/form-templates\/t1$/);
  await expect(page.getByLabel("Title *")).toHaveValue("Half typed");
  question = page.waitForEvent("dialog");
  await page.getByRole("button", { name: "Cancel" }).click();
  await (await question).accept();                                                                      // discard
  const row = page.getByRole("button", { name: /^Privacy notice/ });
  await expect(row).toBeVisible();
  await expect(row).toBeFocused();
  expect(puts).toHaveLength(0);
});

test("template editor page: New template opens its own page and Cancel focuses New template", async ({ page }) => {
  await mockTemplates(page, []);
  await page.goto("/admin/form-templates");
  await page.getByRole("button", { name: "New template" }).click();
  await expect(page).toHaveURL(/\/admin\/form-templates\/new$/);
  await expect(page.getByRole("heading", { level: 1, name: "New template" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  const opener = page.getByRole("button", { name: "New template" });
  await expect(opener).toBeVisible();
  await expect(opener).toBeFocused();
});

test("template editor page: at a 375 px phone width there is no horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await mockTemplates(page, []);
  await page.goto("/admin/form-templates/t1");
  await expect(page.getByLabel("Title *")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
