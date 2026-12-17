import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { test, expect } from "./support/realBackendTest";
import type { Page } from "@playwright/test";
import { totpCode } from "./support/totp";

// ALV-N030-C02 Stage 1, S48 (brief 19.4): MFA enrolment with the QR in a real browser against the real application (ChainHost under Test on a fresh,
// set-up AlveraWalk_* database). A Deployment Administrator is created through the product's own recovery command (as in the C01 walkthrough), then:
// start enrolment, the QR is visible, read the key from the page, compute a code (standing in for a phone), confirm, sign out, sign in with a code.
// The real phone scan is the owner's separate walkthrough (19.4a step 3). Screenshots never show the QR or the key: they are taken before enrolment
// starts and after it is confirmed.
// ALV-N030-C02 Stage 2, S52 (brief 19.6): the recovered Deployment Administrator is now required to enrol. After sign-in the real permissions call sends
// it to /enroll-mfa with the notice; a deep link to another page lands there too; after confirming, Continue opens the dashboard.

test.describe.configure({ mode: "serial" });

const stamp = Date.now();
const USER = { username: `mfa-qr-${stamp}`, password: "Mfa-Qr-Walkthrough-1" };

function issueRecoveryToken(): string {
  const database = process.env.E2E_DB_NAME ?? "";
  expect(database, "E2E_DB_NAME must be set by the runner").toMatch(/^AlveraWalk_[A-Za-z0-9_]+$/);
  const server = process.env.ALVERA_SQL_SERVER ?? ".\\SQLEXPRESS";
  const dll = path.resolve(process.cwd(), "..", "Alveara.Api", "bin", "Debug", "net10.0", "Alveara.Api.dll");
  const output = execFileSync("dotnet", [dll, "recovery", "issue-token"], {
    encoding: "utf8",
    timeout: 60_000,
    env: { ...process.env, ConnectionStrings__Alveara: `Server=${server};Database=${database};Trusted_Connection=True;TrustServerCertificate=True`, ASPNETCORE_ENVIRONMENT: "Production" },
  });
  const token = output.split(/\r?\n/).map((l) => l.trim()).find((l) => /^[0-9a-f]{64}$/.test(l));
  expect(token, "the recovery command printed a token").toBeTruthy();
  return token!;
}

function shot(page: Page, name: string) {
  const dir = process.env.MFA_QR_E2E_OUT ?? test.info().outputDir;
  mkdirSync(dir, { recursive: true });
  return page.screenshot({ path: path.join(dir, name), fullPage: true });
}

async function signInPassword(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(USER.username);
  await page.getByLabel("Password").fill(USER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("S48/S52 a recovered Deployment Administrator must enrol with the QR, then signs in with a code", async ({ page, browser }) => {
  // A Deployment Administrator from the product's own console recovery (no MFA yet).
  const token = issueRecoveryToken();
  await page.goto("/recovery");
  await page.getByLabel("Recovery token").fill(token);
  await page.getByLabel("Username").fill(USER.username);
  await page.getByLabel(/^New password/).fill(USER.password);
  await page.getByLabel("Confirm the new password").fill(USER.password);
  await page.getByRole("button", { name: "Recover the Deployment Administrator" }).click();
  await expect(page.getByText(new RegExp(`The Deployment Administrator "${USER.username}" was created`))).toBeVisible();

  await signInPassword(page);
  // S52: the required enrolment page, from the real permissions call (mustEnrollMfa), with the notice; never the dashboard.
  const notice = "Your Deployment Administrator account must set up multi-factor authentication before you continue.";
  await expect(page).toHaveURL(/\/enroll-mfa$/);
  await expect(page.getByTestId("mfa-required-notice")).toHaveText(notice);
  await page.goto("/patients");                                                     // a deep link cannot get past it
  await expect(page).toHaveURL(/\/enroll-mfa$/);
  await expect(page.getByTestId("mfa-required-notice")).toBeVisible();
  // Screenshot only once the page has loaded (the button and the R17 guidance are on screen), never while it still says "Loading...".
  const start = page.getByRole("button", { name: "Set up an authenticator app" });
  await expect(start).toBeVisible();
  await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();
  await shot(page, "01-mfa-page-before.png");
  await start.click();

  // The QR: an <img> from an SVG data URL, actually rendered (non-zero natural size), with its alternative text.
  const qr = page.getByRole("img", { name: "QR code for your authenticator app" });
  await expect(qr).toBeVisible();
  await expect(qr).toHaveAttribute("src", /^data:image\/svg\+xml;charset=utf-8,/);
  expect(await qr.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(page.getByText(/Scan this QR code with your authenticator app\. If you cannot scan it, type the key below\./)).toBeVisible();
  await expect(page.getByTestId("mfa-account")).toContainText("DentalKeep");
  await expect(page.getByTestId("mfa-account")).toContainText(USER.username);

  // The key as shown (grouped in fours), typed into the "phone".
  const shown = (await page.getByTestId("mfa-secret").textContent()) ?? "";
  expect(shown).toMatch(/^([A-Z2-7]{4} )+[A-Z2-7]{1,4}$/);
  await page.getByLabel("Enter the current code from your authenticator app").fill(totpCode(shown));
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("MFA is now active on your account.")).toBeVisible();
  await expect(page.getByTestId("mfa-required-notice")).toHaveCount(0);
  await shot(page, "02-mfa-confirmed.png");
  await page.getByRole("button", { name: "Continue" }).click();                    // S52: a normal page now loads
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  // Sign out (a fresh browser context), then sign in: the password is not enough; a code completes it.
  const next = await (await browser.newContext()).newPage();
  try {
    await signInPassword(next);
    const codeField = next.getByLabel("Authentication or recovery code");
    await expect(codeField).toBeVisible();
    await codeField.fill(totpCode(shown));
    await next.getByRole("button", { name: "Verify" }).click();
    await expect(next.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await shot(next, "03-signed-in-with-code.png");
  } finally {
    await next.context().close();
  }
});
