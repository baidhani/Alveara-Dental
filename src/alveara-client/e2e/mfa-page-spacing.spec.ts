import fs from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import type { Page, Route } from "@playwright/test";
import { signedInSession } from "./support/signedInSession";
import { isDesktopProject } from "./support/desktopProject";

// ALV-N027 (U-052), mocked API, real Chromium, desktop project only (it sets its own viewports). On the standalone /enroll-mfa page, measures the three
// rendered gaps the U-052 rules create, at 1280 and 390 px in both themes:
// 1. below the amber "must set up MFA" notice (to the "How it works" section) >= --space-4;
// 2. between "Set up an authenticator app" and "Sign out" when they sit side by side (horizontal gap >= --space-3), or, when they wrap, a positive vertical gap;
// 3. below the green "MFA is now active" message (to Continue) >= --space-4.
// The token values are read from the page, so a density change moves the expectation with it. MFA_SPACING_OUT (optional, a folder) receives one JSON
// file of measurements per cell.

const OUT = process.env.MFA_SPACING_OUT;

async function mockApi(page: Page, theme: "light" | "dark") {
  let enrolled = false;
  const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  await page.route("**/api/auth/permissions", (r) => json(r, signedInSession({ userId: "u-da", username: "deploy-e2e", role: "Admin", permissions: [], accountKind: "DeploymentAdministrator", mustEnrollMfa: !enrolled })));
  await page.route("**/api/auth/csrf-token", (r) => json(r, { token: "tok" }));
  await page.route("**/api/health", (r) => json(r, { status: "ok" }));
  await page.route("**/api/setup/status", (r) => json(r, { mode: "normal", setupAvailable: false }));
  await page.route("**/api/public/login-presentation", (r) => json(r, { background: { kind: "bundled", key: "teal-doodle" }, displayMode: "Tile", footerNotice: null }));
  await page.route("**/api/auth/mfa/enroll", (r) => json(r, { base32Secret: "ABCDEFGHIJKLMNOP", otpauthUri: "otpauth://totp/DentalKeep:deploy-e2e?secret=ABCDEFGHIJKLMNOP&issuer=DentalKeep", qrSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>', recoveryCodes: ["AAAA1111"] }));
  await page.route("**/api/auth/mfa/confirm", (r) => { enrolled = true; return r.fulfill({ status: 200, body: "" }); });
  await page.addInitScript((t) => {
    localStorage.setItem("alveara-theme", t);
    document.addEventListener("DOMContentLoaded", () => document.documentElement.setAttribute("data-theme", t));
  }, theme);
}

const token = (page: Page, name: string) => page.evaluate((n) => {
  const probe = document.createElement("div");
  probe.style.height = `var(${n})`;
  document.querySelector(".alv-mfa-page")!.appendChild(probe);
  const px = probe.getBoundingClientRect().height;
  probe.remove();
  return px;
}, name);

test.beforeEach(({}, testInfo) => test.skip(!isDesktopProject(testInfo), "sets its own viewports"));   // ALV-N028 G10: runs in Firefox too (was Chromium only)

for (const width of [1280, 390]) {
  for (const theme of ["light", "dark"] as const) {
    test(`U-052 ${width} px ${theme}: gaps below the notice, between the buttons and below the success message`, async ({ page }) => {
      await mockApi(page, theme);
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/enroll-mfa");
      const notice = page.getByTestId("mfa-required-notice");
      await expect(notice).toBeVisible();
      const space3 = await token(page, "--space-3");
      const space4 = await token(page, "--space-4");

      const help = page.getByTestId("mfa-help");
      const gapBelowNotice = (await help.boundingBox())!.y - ((await notice.boundingBox())!.y + (await notice.boundingBox())!.height);

      const setUp = (await page.getByRole("button", { name: "Set up an authenticator app" }).boundingBox())!;
      const signOut = (await page.getByRole("button", { name: "Sign out" }).boundingBox())!;
      const sideBySide = Math.abs(setUp.y - signOut.y) < 2;
      const buttonGap = sideBySide ? signOut.x - (setUp.x + setUp.width) : signOut.y - (setUp.y + setUp.height);

      await page.getByRole("button", { name: "Set up an authenticator app" }).click();
      await page.getByLabel("Enter the current code from your authenticator app").fill("123456");
      await page.getByRole("button", { name: "Confirm" }).click();
      const success = page.getByText("MFA is now active on your account.");
      const cont = page.getByRole("button", { name: "Continue" });
      await expect(cont).toBeVisible();
      const s = (await success.boundingBox())!;
      const gapBelowSuccess = (await cont.boundingBox())!.y - (s.y + s.height);

      const measured = { width, theme, space3, space4, gapBelowNotice, sideBySide, buttonGap, gapBelowSuccess };
      if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, `u052-${width}-${theme}.json`), JSON.stringify(measured, null, 2)); }
      expect(gapBelowNotice, "gap below the amber notice").toBeGreaterThanOrEqual(space4 - 0.5);
      if (sideBySide) expect(buttonGap, "gap between the two buttons").toBeGreaterThanOrEqual(space3 - 0.5);
      else expect(buttonGap, "wrapped buttons do not touch").toBeGreaterThan(0);
      expect(gapBelowSuccess, "gap below the success message").toBeGreaterThanOrEqual(space4 - 0.5);
    });
  }
}
