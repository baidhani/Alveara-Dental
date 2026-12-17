import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { test, expect } from "./support/realBackendTest";
import { completeRequiredEnrolment } from "./support/mfaEnrolment";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { createAccount, fillStaffNames } from "./support/testAccounts";

// ALV-N030 S14 (brief section 11; client slice 6): the account bootstrap in a real browser against the real application (ChainHost under Test, started by
// scripts/Invoke-RealBackendWalkthrough.ps1 on a fresh AlveraWalk_* database). The setup token comes from the product's own installer command
// (`Alveara.Api setup issue-token`) run against this walkthrough's database - never from a fixture - and is typed into the setup page; it never appears in a URL.
// ALV-N030 slice 7: the spec is run twice by the runner's -DatabaseState (E2E_DB_STATE). Fresh: a never-set-up database (Setup mode) - setup, the controlled
// restart (the runner restarts the chain host on exit code 75), the owner added by the Deployment Administrator, the forced change. SetUp (default): an
// upgraded practice - an administrator designates the Practice Owner through the transition notice.

test.describe.configure({ mode: "serial" });

const PASSWORD = "Walkthrough-Pass-1!";
const DEPLOY = { username: "deploy-admin", password: "Deployment-Admin-Pass-1" };
const stamp = Date.now();
const state = process.env.E2E_DB_STATE ?? "SetUp";
const upgradeAdmin = `upgrade-admin-${stamp}`;
const owner = { displayName: `Dr Owner ${stamp}`, username: `dr-owner-${stamp}` };

let browserRef: Browser;
let deployContext: BrowserContext;
let deploy: Page;
let adminContext: BrowserContext;
let admin: Page;
let temporaryPassword = "";

/** The installer's command, run exactly as the installer would, against this walkthrough's database. Prints the token on its own line. */
function issueSetupToken(): string {
  const database = process.env.E2E_DB_NAME ?? "";
  expect(database, "E2E_DB_NAME must be set by the runner").toMatch(/^AlveraWalk_[A-Za-z0-9_]+$/);
  const server = process.env.ALVERA_SQL_SERVER ?? ".\\SQLEXPRESS";
  const dll = path.resolve(process.cwd(), "..", "Alveara.Api", "bin", "Debug", "net10.0", "Alveara.Api.dll");
  const output = execFileSync("dotnet", [dll, "setup", "issue-token"], {
    encoding: "utf8",
    timeout: 60_000,
    env: { ...process.env, ConnectionStrings__Alveara: `Server=${server};Database=${database};Trusted_Connection=True;TrustServerCertificate=True`, ASPNETCORE_ENVIRONMENT: "Production" },
  });
  const token = output.split(/\r?\n/).map((l) => l.trim()).find((l) => /^[0-9a-f]{64}$/.test(l));
  expect(token, "the setup command printed a token").toBeTruthy();
  return token!;
}

function shot(page: Page, name: string) {
  const dir = process.env.ACCOUNT_BOOTSTRAP_E2E_OUT ?? test.info().outputDir;
  mkdirSync(dir, { recursive: true });
  return page.screenshot({ path: path.join(dir, name), fullPage: true });
}

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test.beforeAll(async ({ browser }) => {
  browserRef = browser;
  adminContext = await browser.newContext();
  admin = await adminContext.newPage();
  deployContext = await browser.newContext();
  deploy = await deployContext.newPage();
});

test.afterAll(async () => {
  await adminContext.close();
  await deployContext.close();
});

test("S14-a an administrator of an upgraded practice designates the Practice Owner through the transition notice", async () => {
  test.skip(state !== "SetUp", "the upgraded-practice case runs on a set-up database");
  // an existing administrator with no Deployment Administrator and no owner: the state an upgraded installation is in
  expect((await createAccount(admin.request, { username: upgradeAdmin, password: PASSWORD, role: "Admin", withStaffProfile: true })).ok()).toBeTruthy();
  const ownerName = `upgrade-owner-${stamp}`;
  // ALV-N030-C01 (brief 18.3 E1): the Practice Owner signs in as an Administrator; a Dentist login is listed but cannot be chosen
  expect((await createAccount(admin.request, { username: ownerName, password: PASSWORD, role: "Admin", withStaffProfile: true })).ok()).toBeTruthy();
  const dentistName = `upgrade-dentist-${stamp}`;
  expect((await createAccount(admin.request, { username: dentistName, password: PASSWORD, role: "Dentist", withStaffProfile: true })).ok()).toBeTruthy();
  await signIn(admin, upgradeAdmin, PASSWORD);
  await expect(admin.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await admin.getByRole("button", { name: "Designate the Practice Owner" }).click();
  await shot(admin, "01-upgrade-notice.png");
  const select = admin.getByRole("combobox", { name: "Practice Owner" });
  // the option carries the native disabled attribute (Playwright's toBeDisabled does not report a disabled <option>, so the attribute is checked directly)
  await expect(select.locator("option", { hasText: dentistName })).toHaveAttribute("disabled", "");
  await expect(select.locator("option", { hasText: dentistName })).toContainText("change this person's role to Administrator first");
  await select.selectOption({ label: ownerName });
  await expect(admin.getByRole("button", { name: "Designate", exact: true })).toBeDisabled();     // the confirmation comes first
  await admin.getByLabel(/I confirm this person is the Practice Owner/).check();
  await admin.getByRole("button", { name: "Designate", exact: true }).click();
  await expect(admin.getByRole("region", { name: "Practice Owner" })).toHaveCount(0);                // an owner exists now: the whole notice is gone
  const current = await (await admin.request.get("/api/practice-owner")).json();
  expect(current.owner?.displayName).toBe(ownerName);
  await admin.goto("/admin/users");
  await expect(admin.getByRole("row").filter({ hasText: ownerName })).toContainText("Practice Owner");
  await shot(admin, "01b-owner-designated.png");
});

test("S14-b first-run setup: the installer's token on the setup page creates the Deployment Administrator, the server restarts, then sign-in", async () => {
  test.skip(state !== "Fresh", "first-run setup runs on a never-set-up database");
  test.setTimeout(150_000);                                                                       // includes the controlled restart
  const token = issueSetupToken();
  await deploy.goto("/setup");
  await expect(deploy.getByRole("heading", { name: "First-run setup" })).toBeVisible();
  await deploy.getByLabel("Setup token").fill(token);
  await deploy.getByLabel("Username").fill(DEPLOY.username);
  await deploy.getByLabel(/^Password/).fill(DEPLOY.password);
  await deploy.getByLabel("Confirm the password").fill(DEPLOY.password);
  await shot(deploy, "02-setup-page.png");
  await deploy.getByRole("button", { name: "Create the Deployment Administrator" }).click();
  await expect(deploy.getByText("Setup is complete. DentalKeep is restarting…")).toBeVisible();
  await shot(deploy, "02b-restarting.png");
  await expect(deploy).toHaveURL(/\/login\?setup=complete$/, { timeout: 90_000 });            // the runner restarts the host on exit code 75; the page waits for Normal mode
  expect(deploy.url()).not.toContain(token);
  await expect(deploy.getByText("Setup is complete.")).toBeVisible();

  await signIn(deploy, DEPLOY.username, DEPLOY.password);
  await completeRequiredEnrolment(deploy);                                                        // ALV-N030-C02 Stage 2: the new Deployment Administrator enrols MFA first
  await expect(deploy.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(deploy.getByText(/No Practice Owner has been created yet\. This deployment account is intended to create the first Practice Owner\./)).toBeVisible();
  await shot(deploy, "03-deployment-administrator-notice.png");
});

test("S14-c the setup page refuses once setup is complete", async () => {
  test.skip(state !== "Fresh", "runs after first-run setup");
  const page = await (await browserRef.newContext()).newPage();
  await page.goto("/setup");
  await expect(page.getByText("This installation has already been set up.")).toBeVisible();
  await expect(page.getByLabel("Setup token")).toHaveCount(0);
  await page.context().close();
});

test("S14-d the Deployment Administrator adds the Practice Owner as a staff member and gets a temporary password once", async () => {
  test.skip(state !== "Fresh", "runs after first-run setup");
  await deploy.goto("/admin/configuration");
  await deploy.getByRole("tab", { name: "Staff" }).click();
  await deploy.getByRole("button", { name: "Add staff member" }).click();
  await expect(deploy.getByLabel(/Login account/)).toHaveCount(0);                               // no "link an existing account" picker
  await fillStaffNames(deploy, owner.displayName);   // ALV-N035: separate names and phone
  await deploy.getByLabel("Job title").fill("Dentist");
  await deploy.getByLabel("Username").fill(owner.username);
  await deploy.getByLabel("Role").selectOption("Dentist");
  await deploy.getByLabel("Make this person the Practice Owner").check();
  // ALV-N030-C01 (brief 18.8): the owner box presets and locks the role to Administrator, and says why
  await expect(deploy.getByLabel("Role")).toHaveValue("Admin");
  await expect(deploy.getByLabel("Role")).toBeDisabled();
  await expect(deploy.getByText(/The Practice Owner signs in with the Administrator role/)).toBeVisible();
  await deploy.getByRole("button", { name: "Add staff member" }).last().click();
  const shown = deploy.getByTestId("temporary-password");
  await expect(shown).toHaveText(/^[A-Z][a-z]{3,5}-[A-Z][a-z]{3,6}-[0-9]{3}$/);   // ALV-N027 (U-047): Adjective-Noun-NNN
  temporaryPassword = (await shown.textContent())!.trim();
  await expect(deploy.getByText("Give this password to the person; they must change it when they first sign in.")).toBeVisible();
  await shot(deploy, "04-temporary-password.png");
  await deploy.getByRole("button", { name: "Done, hide the password" }).click();
  await expect(deploy.getByTestId("temporary-password")).toHaveCount(0);

  await deploy.goto("/");
  await expect(deploy.getByText(/No Practice Owner has been created yet/)).toHaveCount(0);   // an owner exists now

  await deploy.goto("/admin/users");
  const deployRow = deploy.getByRole("row").filter({ hasText: DEPLOY.username });
  await expect(deployRow).toContainText("Deployment Administrator");
  const ownerRow = deploy.getByRole("row").filter({ hasText: owner.username });
  await expect(ownerRow).toContainText("Practice Owner");
  await expect(ownerRow).toContainText("Must change password");
  await shot(deploy, "05-security-administration-labels.png");
});

test("S14-e the new staff member's first sign-in requires choosing a password, then the app opens", async () => {
  test.skip(state !== "Fresh", "runs after first-run setup");
  const context = await browserRef.newContext();
  const page = await context.newPage();
  try {
    await signIn(page, owner.username, temporaryPassword);
    await expect(page).toHaveURL(/\/change-password$/);
    await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
    await page.goto("/patients");                                                                  // every other page sends it back
    await expect(page).toHaveURL(/\/change-password$/);
    await shot(page, "06-choose-a-new-password.png");
    await page.getByLabel("Temporary password").fill(temporaryPassword);
    await page.getByLabel(/^New password/).fill("Owner-Chosen-Pass-1");
    await page.getByLabel("Confirm the new password").fill("Owner-Chosen-Pass-1");
    await page.getByRole("button", { name: "Save my new password" }).click();
    // ALV-N028 A-H1 (owner decision 2026-12-15): the app opens at the intended destination. This Practice Owner's practice has not started guided setup, so
    // the dashboard hands over to the setup wizard at once (ALV-N034 D-1); asserting the dashboard heading caught only that brief moment (missed in host mode).
    await expect(page).toHaveURL(/\/setup-wizard$/);
    await expect(page.getByRole("heading", { name: "Practice setup", level: 1 })).toBeVisible();
    await shot(page, "07-dashboard-after-change.png");
  } finally {
    await context.close();
  }
});
