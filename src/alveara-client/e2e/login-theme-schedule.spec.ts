import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";
import { signedInSession } from "./support/signedInSession";
import { isDesktopProject } from "./support/desktopProject";

// ALV-N029 (brief 3.10, section 7), mocked API, real browser: the schedule editor in Practice configuration -> Sign-in screen.
// - keyboard navigation (the native date field is filled programmatically): Manual -> Scheduled, add two backgrounds, move one, Random, Shuffle again, save; the PUT body is checked;
// - axe (all rules) on the tab with a scheduled random rotation holding an unavailable entry, in light and dark themes;
// - a 375 px width has no horizontal scroll.
// Runs in the desktop project only. "Today" (from the mocked server) is Wednesday 2030-01-16.

const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const bundled = (key: string, displayMode = "Fill") => ({ kind: "Bundled", bundledKey: key, addedImageId: null, displayMode });
const preview = (from: string, key: string, over: Record<string, unknown> = {}) => ({ from, ...bundled(key), isFixed: false, isFallback: false, ...over });

const manual = {
  mode: "Manual", period: null, order: null, weekStartDay: null, startDate: null, today: "2030-01-16", rotation: [], scheduledRandomOrderFrom: null,
  hasUnavailableEntry: false, preview: [preview("2030-01-16", "neon-doodle", { isFixed: true })],
};
const scheduledRandom = {
  ...manual, mode: "Scheduled", period: "Daily", order: "Random", startDate: "2030-01-10", scheduledRandomOrderFrom: "2030-01-17", hasUnavailableEntry: true,
  rotation: [{ ...bundled("teal-doodle"), usable: true }, { ...bundled("blue-doodle"), usable: true }, { kind: "Added", bundledKey: null, addedImageId: "img-2", displayMode: "Fill", usable: false }],
  preview: [preview("2030-01-16", "teal-doodle"), preview("2030-01-17", "blue-doodle"), preview("2030-01-18", "teal-doodle"), preview("2030-01-19", "blue-doodle")],
};

const presentation = (schedule: unknown) => ({
  backgroundKind: "Bundled", bundledKey: "neon-doodle", addedImageId: null, displayMode: "Fill", footerNoticeText: null, showFooterNotice: true,
  deploymentDefaultNotice: "Authorized users only.",
  bundled: [["teal-doodle", "Teal doodle"], ["blue-doodle", "Blue doodle"], ["neon-doodle", "Neon doodle"]].map(([key, displayName]) => ({ key, displayName, tileAllowed: true, suggestedDisplayMode: "Fill" })),
  added: [
    { id: "img-1", displayName: "Waiting room", width: 800, height: 600, suggestedDisplayMode: "Fill", isActive: true, addedAtUtc: "2026-11-12T00:00:00Z", rowVersion: "v1" },
    { id: "img-2", displayName: "Old lobby", width: 800, height: 600, suggestedDisplayMode: "Fill", isActive: false, addedAtUtc: "2026-11-11T00:00:00Z", rowVersion: "v2" },
  ],
  maxActiveAdded: 30, rowVersion: "s1", schedule,
});

async function mockTab(page: Page, schedule: unknown, puts: unknown[], theme: "light" | "dark" = "light") {
  await page.route("**/api/**", (route) => json(route, []));                                               // anything else the shell asks for: empty
  await page.route("**/api/auth/permissions", (route) => json(route, signedInSession({
    username: "e2e-admin", role: "Admin", permissions: ["ManagePracticeConfiguration"], accountPermissions: ["ManageLoginPresentation"],
  })));
  await page.route("**/api/auth/csrf-token", (route) => json(route, { token: "e2e-csrf" }));
  await page.route("**/api/health", (route) => json(route, { status: "ok" }));
  await page.route("**/api/config/login-presentation/backgrounds/*/image", (route) => route.fulfill({ status: 404 }));
  await page.route("**/api/config/login-presentation", (route) => {
    if (route.request().method() === "PUT") puts.push(route.request().postDataJSON());
    return json(route, presentation(schedule));
  });
  await page.addInitScript((t) => {
    localStorage.setItem("alveara-theme", t);
    document.addEventListener("DOMContentLoaded", () => document.documentElement.setAttribute("data-theme", t));
  }, theme);
}

test.beforeEach(({}, testInfo) => test.skip(!isDesktopProject(testInfo), "one browser size set per test"));

test("keyboard navigation, date field filled programmatically: switch to a scheduled random rotation, order it, shuffle again and save", async ({ page }) => {
  const puts: Record<string, unknown>[] = [];
  await mockTab(page, manual, puts);
  await page.goto("/admin/configuration?tab=sign-in-screen");
  const manualRadio = page.getByRole("radio", { name: /^Manual/ });
  await expect(manualRadio).toBeChecked();
  await manualRadio.focus();
  await page.keyboard.press("ArrowDown");                                                                    // radio group: arrow keys move and select
  await expect(page.getByRole("radio", { name: /^Scheduled/ })).toBeChecked();

  const add = page.getByRole("combobox", { name: "Add a background" });
  for (const steps of [1, 3]) {                                                                              // Teal doodle, then Waiting room (one is already listed)
    await add.focus();
    for (let i = 0; i < steps; i++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Add to rotation" })).toBeFocused();
    await page.keyboard.press("Enter");
  }
  const list = page.getByRole("list", { name: "Backgrounds in the rotation" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(add.getByRole("option", { name: "Old lobby" })).toHaveCount(0);

  await page.getByRole("button", { name: "Move Waiting room up" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Move Waiting room down" })).toBeFocused();               // focus follows the moved entry
  await expect(list.getByRole("listitem").first()).toContainText("Waiting room");

  await page.getByRole("radio", { name: /^Sequential/ }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("radio", { name: /^Random/ })).toBeChecked();
  await page.getByLabel("Start date", { exact: true }).fill("2030-01-20");                                                    // native date field: filled programmatically (not keystrokes)
  const shuffle = page.getByRole("button", { name: "Shuffle again" });
  await shuffle.focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Cancel Shuffle again" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("After you save, a new random order starts on 01/20/2030. If Shuffle again is the only change, the background shown now stays until then; other schedule changes saved with it can take effect at once.")).toBeVisible();

  await page.getByRole("button", { name: "Save" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Sign-in screen saved.")).toBeVisible();
  expect(puts).toHaveLength(1);
  expect(puts[0]).toMatchObject({
    rowVersion: "s1", mode: "Scheduled", period: "Daily", order: "Random", weekStartDay: null, startDate: "2030-01-20", newRandomOrder: true,
    rotation: [{ kind: "Added", addedImageId: "img-1" }, { kind: "Bundled", bundledKey: "teal-doodle" }],
  });
});

for (const theme of ["light", "dark"] as const) {
  test(`accessibility: the schedule editor with an unavailable entry passes axe in the ${theme} theme`, async ({ page }) => {
    await mockTab(page, scheduledRandom, [], theme);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/admin/configuration?tab=sign-in-screen");
    await expect(page.getByText("(unavailable — skipped)")).toBeVisible();
    await expect(page.getByRole("region", { name: "What the sign-in page shows" })).toContainText("A new random order starts on 01/17/2030.");
    const results = await new AxeBuilder({ page }).include(".alv-signin-config").analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
}

test("a 375 px width shows the editor without horizontal scroll", async ({ page }) => {
  await mockTab(page, scheduledRandom, []);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/admin/configuration?tab=sign-in-screen");
  await expect(page.getByRole("list", { name: "Backgrounds in the rotation" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
