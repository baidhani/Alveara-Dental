import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { test, expect } from "./support/realBackendTest";
import type { BrowserContext, Page } from "@playwright/test";
import { completeRequiredEnrolment } from "./support/mfaEnrolment";
import { fillStaffNames } from "./support/testAccounts";
import { totpCode } from "./support/totp";

// ALV-N034 R02 follow-up (brief rev4 section 3; acceptance 3 and 5): in a real browser against the real application (ChainHost under Test on a fresh
// AlveraWalk_* database, -DatabaseState Fresh). The Practice Owner saves data, moves to a later step, signs out and back in: setup resumes at that step with
// the data intact. Then Close guided setup (Dismiss): the dashboard card disappears; Practice Configuration reopens it at the same step with the same data.
// No staff member is added here, so no temporary password other than the owner's own is ever displayed; no screenshot shows a password.

test.describe.configure({ mode: "serial" });

const stamp = Date.now();
const DEPLOY = { username: "deploy-admin", password: "Deployment-Admin-Pass-1" };
const OWNER = { displayName: `Dr Resume ${stamp}`, username: `resume-${stamp}`, password: "Owner-Chosen-Pass-1" };
const PRACTICE = { name: `Resume Practice ${stamp}`, phone: "555-0142" };
const ROOM = `Resume Room ${stamp}`;
const CLINIC = `Resume Clinic ${stamp}`;

let ownerContext: BrowserContext;
let owner: Page;
let ownerMfaKey: string | null = null;

function issueSetupToken(): string {
  const database = process.env.E2E_DB_NAME ?? "";
  expect(database, "E2E_DB_NAME must be set by the runner").toMatch(/^AlveraWalk_[A-Za-z0-9_]+$/);
  const server = process.env.ALVERA_SQL_SERVER ?? ".\\SQLEXPRESS";
  const dll = path.resolve(process.cwd(), "..", "Alveara.Api", "bin", "Debug", "net10.0", "Alveara.Api.dll");
  const output = execFileSync("dotnet", [dll, "setup", "issue-token"], {
    encoding: "utf8", timeout: 60_000,
    env: { ...process.env, ConnectionStrings__Alveara: `Server=${server};Database=${database};Trusted_Connection=True;TrustServerCertificate=True`, ASPNETCORE_ENVIRONMENT: "Production" },
  });
  const token = output.split(/\r?\n/).map((l) => l.trim()).find((l) => /^[0-9a-f]{64}$/.test(l));
  expect(token, "the setup command printed a token").toBeTruthy();
  return token!;
}

function shot(page: Page, name: string) {
  const dir = process.env.PRACTICE_SETUP_E2E_OUT ?? test.info().outputDir;
  mkdirSync(dir, { recursive: true });
  return page.screenshot({ path: path.join(dir, name), fullPage: true });
}

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

const getJson = async (page: Page, url: string) => (await page.request.get(url)).json();
const step = (page: Page, n: number) => page.getByRole("region", { name: new RegExp(`^Step ${n}:`) });
const card = (page: Page) => page.getByRole("region", { name: "Practice setup" });

async function goToStep(page: Page, n: number) {
  await page.getByRole("button", { name: new RegExp(`^${n}\\. `) }).click();
  await expect(step(page, n)).toBeVisible();
}

/** The saved data, as the wizard itself shows it: step 1's practice fields and step 4's operatory list. Leaves the wizard on step 4. */
async function expectSavedDataInWizard(page: Page) {
  await expect(step(page, 4)).toContainText(ROOM);
  await goToStep(page, 1);
  await expect(page.getByLabel("Practice name")).toHaveValue(PRACTICE.name);
  await expect(page.getByLabel("Phone")).toHaveValue(PRACTICE.phone);
  await expect(step(page, 1)).toContainText(CLINIC);
  await goToStep(page, 4);
  await expect(step(page, 4)).toContainText(ROOM);
}

async function expectSavedDataInApi(page: Page) {
  const practice = await getJson(page, "/api/config/practice");
  expect([practice.name, practice.phone]).toEqual([PRACTICE.name, PRACTICE.phone]);
  const clinics = (await getJson(page, "/api/config/locations?includeInactive=true")) as { name: string }[];
  expect(clinics.filter((l) => l.name === CLINIC)).toHaveLength(1);
  const rooms = (await getJson(page, "/api/config/operatories?includeInactive=true")) as { name: string }[];
  expect(rooms.filter((r) => r.name === ROOM)).toHaveLength(1);
}

test.afterAll(async () => { await ownerContext?.close(); });

test("R0 fresh practice: the Practice Owner's first sign-in and password change opens the wizard at step 1", async ({ browser }) => {
  test.setTimeout(180_000);
  const deployContext = await browser.newContext();
  const deploy = await deployContext.newPage();
  const token = issueSetupToken();
  await deploy.goto("/setup");
  await deploy.getByLabel("Setup token").fill(token);
  await deploy.getByLabel("Username").fill(DEPLOY.username);
  await deploy.getByLabel(/^Password/).fill(DEPLOY.password);
  await deploy.getByLabel("Confirm the password").fill(DEPLOY.password);
  await deploy.getByRole("button", { name: "Create the Deployment Administrator" }).click();
  await expect(deploy).toHaveURL(/\/login\?setup=complete$/, { timeout: 90_000 });
  await signIn(deploy, DEPLOY.username, DEPLOY.password);
  await completeRequiredEnrolment(deploy);
  await deploy.goto("/admin/configuration?tab=staff");
  await deploy.getByRole("button", { name: "Add staff member" }).click();
  await fillStaffNames(deploy, OWNER.displayName);   // ALV-N035: separate names and phone
  await deploy.getByLabel("Username").fill(OWNER.username);
  await deploy.getByLabel("Make this person the Practice Owner").check();
  await deploy.getByRole("button", { name: "Add staff member" }).last().click();
  const temporary = (await deploy.getByTestId("temporary-password").textContent())!.trim();
  await deployContext.close();

  ownerContext = await browser.newContext();
  owner = await ownerContext.newPage();
  await signIn(owner, OWNER.username, temporary);
  await expect(owner).toHaveURL(/\/change-password$/);
  await owner.getByLabel("Temporary password").fill(temporary);
  await owner.getByLabel(/^New password/).fill(OWNER.password);
  await owner.getByLabel("Confirm the new password").fill(OWNER.password);
  await owner.getByRole("button", { name: "Save my new password" }).click();
  if (await owner.getByText(/authenticator/i).first().isVisible().catch(() => false)) ownerMfaKey = await completeRequiredEnrolment(owner);
  await expect(owner).toHaveURL(/\/setup-wizard$/);
  await expect(step(owner, 1)).toBeVisible();
});

test("R1 save data, move to step 4, sign out and back in: setup resumes at step 4 with the saved data intact", async () => {
  await owner.getByLabel("Practice name").fill(PRACTICE.name);
  await owner.getByLabel("Phone").fill(PRACTICE.phone);
  await owner.getByRole("button", { name: "Save practice information" }).click();
  await expect(owner.getByText("Practice information saved.")).toBeVisible();
  await owner.getByRole("button", { name: "Add location" }).first().click();       // operatories need an active location first
  const locationForm = owner.getByRole("form", { name: "Add location" });
  await locationForm.getByLabel(/Location name/).fill(CLINIC);
  await locationForm.getByRole("button", { name: "Add location" }).click();
  await expect(owner.getByText("Added the location.")).toBeVisible();
  await goToStep(owner, 4);
  await owner.getByRole("button", { name: "Add operatory" }).first().click();
  const form = owner.getByRole("form", { name: "Add operatory" });
  await form.getByLabel(/Operatory name/).fill(ROOM);
  await form.getByRole("button", { name: "Add operatory" }).click();
  await expect(owner.getByText("Added the operatory.")).toBeVisible();
  await expect(step(owner, 4)).toContainText(ROOM);
  expect(await getJson(owner, "/api/setup-wizard")).toMatchObject({ state: "InProgress", lastStep: 4 });
  await shot(owner, "R1-01-step4-saved.png");

  await owner.getByRole("button", { name: "Sign out" }).click();
  await expect(owner).toHaveURL(/\/login/);
  expect((await owner.request.get("/api/setup-wizard")).status()).toBe(401);       // the session really ended

  await signIn(owner, OWNER.username, OWNER.password);
  if (ownerMfaKey) {
    await owner.getByLabel("Authentication or recovery code").fill(totpCode(ownerMfaKey));
    await owner.getByRole("button", { name: "Verify" }).click();
  }
  await expect(owner.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(card(owner)).toContainText("Practice setup is not finished yet (you stopped at step 4 of 7).");
  await shot(owner, "R1-02-dashboard-after-sign-in.png");
  await card(owner).getByRole("link", { name: "Continue practice setup" }).click();
  await expect(owner).toHaveURL(/\/setup-wizard$/);
  await expect(step(owner, 4)).toBeVisible();                                       // resumed at the later step, not step 1
  await expect(owner.getByRole("button", { name: /^4\. / })).toHaveAttribute("aria-current", "step");
  await shot(owner, "R1-03-resumed-step4.png");
  await expectSavedDataInWizard(owner);
  await expectSavedDataInApi(owner);
  expect(await getJson(owner, "/api/setup-wizard")).toMatchObject({ state: "InProgress", lastStep: 4 });
});

test("R2 Close guided setup: the dashboard card disappears; Practice Configuration reopens at the same step with the same data", async () => {
  await owner.getByRole("button", { name: "Close guided setup" }).click();
  await expect(owner.getByText("Guided setup closed. Your progress is kept; reopen it from Practice Configuration.")).toBeVisible();
  await expect(owner.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(card(owner)).toHaveCount(0);
  await expect(owner.getByRole("link", { name: "Continue practice setup" })).toHaveCount(0);
  const dismissed = await getJson(owner, "/api/setup-wizard");
  expect(dismissed).toMatchObject({ state: "Dismissed", lastStep: 4 });
  expect(dismissed.dismissedAtUtc).toBeTruthy();
  await shot(owner, "R2-01-dashboard-no-card.png");
  await owner.reload();                                                             // a fresh load of the dashboard: still no card, no redirect
  await expect(owner.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(card(owner)).toHaveCount(0);
  await expect(owner).not.toHaveURL(/\/setup-wizard/);

  await owner.goto("/admin/configuration");
  await shot(owner, "R2-02-configuration-open-link.png");
  await owner.getByRole("link", { name: "Open guided setup" }).click();
  await expect(owner).toHaveURL(/\/setup-wizard$/);
  await expect(step(owner, 4)).toBeVisible();
  await expect(owner.getByRole("button", { name: /^4\. / })).toHaveAttribute("aria-current", "step");
  await shot(owner, "R2-03-reopened-step4.png");
  await expectSavedDataInWizard(owner);
  await expectSavedDataInApi(owner);
  expect(await getJson(owner, "/api/setup-wizard")).toMatchObject({ state: "InProgress", lastStep: 4 });
});
