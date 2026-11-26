import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { totpCode } from "./totp";

// ALV-N030-C02 Stage 2 (brief 19.5): a newly created or recovered Deployment Administrator is sent to /enroll-mfa after signing in and must enrol before
// anything else. Test code only: reads the key the page shows (standing in for a phone), confirms with a computed code, then Continue. Returns the key so the
// caller can produce later codes (MFA sign-in, the transfer step-up).

export async function completeRequiredEnrolment(page: Page): Promise<string> {
  await expect(page).toHaveURL(/\/enroll-mfa$/);
  await expect(page.getByTestId("mfa-required-notice")).toBeVisible();
  await page.getByRole("button", { name: "Set up an authenticator app" }).click();
  const key = ((await page.getByTestId("mfa-secret").textContent()) ?? "").trim();
  expect(key).toMatch(/^([A-Z2-7]{4} )+[A-Z2-7]{1,4}$/);
  await page.getByLabel("Enter the current code from your authenticator app").fill(totpCode(key));
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("MFA is now active on your account.")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  return key;
}

/** Password sign-in for an account with MFA: the password, then a code from its key, then the dashboard. */
export async function signInWithCode(page: Page, username: string, password: string, key: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Authentication or recovery code").fill(totpCode(key));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}
