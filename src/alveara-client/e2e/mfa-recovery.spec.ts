import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";
import { signedInSession } from "./support/signedInSession";
import { isDesktopProject } from "./support/desktopProject";

// ALV-N033 (U-051, brief 7 and 10.1): mocked API, real Chromium, desktop project only. Both administrator dialogs (Reset MFA, Issue new recovery code)
// with the one-time code display, and both employee screens (recovery-code entry with a refusal, then the authenticator setup with the recovery notice),
// each in light and dark, driven by the keyboard, with no serious or critical axe violation (WCAG 2 A/AA). The real-backend walkthrough is a later slice.

const CODE = "K7MP-V4TX-9RDC";
const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

async function common(page: Page, theme: "light" | "dark") {
  await page.route("**/api/auth/csrf-token", (r) => json(r, { token: "tok" }));
  await page.route("**/api/health", (r) => json(r, { status: "ok" }));
  await page.route("**/api/setup/status", (r) => json(r, { mode: "normal", setupAvailable: false }));
  await page.route("**/api/public/login-presentation", (r) => json(r, { background: { kind: "bundled", key: "teal-doodle" }, displayMode: "Tile", footerNotice: null }));
  await page.addInitScript((t) => {
    localStorage.setItem("alveara-theme", t);
    document.addEventListener("DOMContentLoaded", () => document.documentElement.setAttribute("data-theme", t));
  }, theme);
}

async function mockAdministrator(page: Page, theme: "light" | "dark") {
  await common(page, theme);
  const base = { isDisabled: false, sessionTimeoutMinutes: 30, createdAtUtc: "2026-01-01T00:00:00Z", accountKind: "Staff" };
  await page.route("**/api/auth/permissions", (r) => json(r, signedInSession({ userId: "a-self", username: "office-admin", role: "Admin",
    permissions: ["ManageUsers", "ResetAccountMfa"], accountKind: "Staff" })));
  await page.route("**/api/auth/users", (r) => json(r, [
    { ...base, id: "a-self", username: "office-admin", role: "Admin", mfaEnabled: true, mfaState: "Enabled", linkedStaffDisplayName: "Olive Admin" },
    { ...base, id: "a-other", username: "second-admin", role: "Admin", mfaEnabled: true, mfaState: "Enabled", linkedStaffDisplayName: "Sam Second" },
    { ...base, id: "a-hyg", username: "hyg", role: "Hygienist", mfaEnabled: true, mfaState: "Enabled", linkedStaffDisplayName: "Hana Hyg" },
    { ...base, id: "a-fd", username: "front", role: "FrontDesk", mfaEnabled: false, mfaState: "RecoveryCodeIssued", linkedStaffDisplayName: "Fran Front" },
  ]));
  await page.route("**/api/practice-owner", (r) => json(r, { owner: null }));
  await page.route("**/api/auth/*/mfa/reset", (r) => json(r, { changed: true, recoveryCode: CODE, expiresAtUtc: "2026-12-10T18:00:00Z" }));
  await page.route("**/api/auth/*/mfa/recovery/reissue", (r) => json(r, { recoveryCode: CODE, expiresAtUtc: "2026-12-10T18:00:00Z" }));
}

async function noSeriousViolations(page: Page, where: string) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const blocking = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  expect(blocking, `${where}: ${JSON.stringify(blocking, null, 2)}`).toEqual([]);
}

/** Moves focus with Tab until the named control (by aria-label, text or label) has it (at most 60 presses), so the action is proven reachable by keyboard. */
async function tabTo(page: Page, name: string) {
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    if (await page.evaluate((n) => {
      const el = document.activeElement as HTMLInputElement | null;
      return el?.getAttribute("aria-label") === n || el?.textContent?.trim() === n || el?.labels?.[0]?.textContent?.trim().startsWith(n) === true;
    }, name)) return;
  }
  throw new Error(`${name} was not reached with Tab`);
}

test.beforeEach(({}, testInfo) => test.skip(!isDesktopProject(testInfo), "one desktop project per run"));   // ALV-N028 G10: runs in Firefox too (was desktop Chromium only)

for (const theme of ["light", "dark"] as const) {
  for (const action of [
    { opener: "Reset MFA for hyg", title: "Reset MFA", submit: "Reset MFA" },
    { opener: "Issue new recovery code for front", title: "Issue new recovery code", submit: "Issue new code" },
  ]) {
    test(`${action.title} dialog and one-time code, keyboard, ${theme}`, async ({ page }) => {
      await mockAdministrator(page, theme);
      await page.goto("/admin/users");
      await expect(page.getByRole("button", { name: action.opener })).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await noSeriousViolations(page, "account list");

      await tabTo(page, action.opener);
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: action.title });
      await expect(dialog).toBeVisible();
      await noSeriousViolations(page, `${action.title} dialog`);

      await dialog.getByLabel("Reason").selectOption("DeviceReplacedOrReset");
      await dialog.getByLabel("How you verified the employee").selectOption("InPersonKnownToAdministrator");
      await dialog.getByLabel(/Your password/).fill("admin-password");
      await dialog.getByLabel(/Authenticator code/).fill("123456");
      await dialog.getByLabel(/Authenticator code/).press("Enter");

      const codeDialog = page.getByRole("dialog", { name: "One-time recovery code" });
      await expect(codeDialog.getByTestId("mfa-recovery-code")).toHaveText(CODE);
      await noSeriousViolations(page, "one-time code");
      // the code cannot be selected for copying, and is not printed
      expect(await codeDialog.getByTestId("mfa-recovery-code").evaluate((el) => getComputedStyle(el).userSelect)).toBe("none");
      await page.emulateMedia({ media: "print" });
      await expect(codeDialog.getByTestId("mfa-recovery-code")).toBeHidden();
      await page.emulateMedia({ media: "screen" });
      // Escape does not close it; the handover is confirmed with the keyboard
      await page.keyboard.press("Escape");
      await expect(codeDialog).toBeVisible();
      await codeDialog.getByRole("checkbox").focus();
      await page.keyboard.press("Space");
      await codeDialog.getByRole("button", { name: "Done, hide the code" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByText(CODE)).toHaveCount(0);
      expect(await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))).not.toContain("K7MP");
    });
  }

  test(`employee: recovery-code entry with a refusal, then the authenticator setup, keyboard, ${theme}`, async ({ page }) => {
    await common(page, theme);
    let verified = false;
    await page.route("**/api/auth/permissions", (r) => json(r, signedInSession({ userId: "a-hyg", username: "hyg", role: "Hygienist", permissions: [],
      accountKind: "Staff", mustEnrollMfa: true, mustVerifyMfaRecovery: !verified })));
    await page.route("**/api/auth/mfa/recovery/verify", (r) => {
      const code = (JSON.parse(r.request().postData() ?? "{}") as { code: string }).code;
      if (code !== CODE) return json(r, { error: "mfa_recovery_code_invalid" }, 400);
      verified = true;
      return json(r, { verified: true });
    });

    await page.goto("/patients");
    await expect(page).toHaveURL(/\/verify-mfa-recovery$/);
    await expect(page.getByRole("heading", { name: "Enter your recovery code" })).toBeVisible();
    await noSeriousViolations(page, "recovery-code entry");

    await tabTo(page, "Recovery code");
    await page.keyboard.type("AAAA-BBBB-CCCC");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toContainText("That recovery code is not correct.");
    await noSeriousViolations(page, "recovery-code refusal");

    await page.getByLabel(/Recovery code/).focus();
    await page.keyboard.type(CODE);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/enroll-mfa$/);
    await expect(page.getByTestId("mfa-required-notice")).toContainText("An administrator reset your multi-factor authentication.");
    await noSeriousViolations(page, "authenticator setup in recovery");
  });
}
