import { R05_PASSWORD, R05_STAFF } from "./r05Accounts";
import type { R05User } from "./r05Accounts";
import fs from "node:fs";
import path from "node:path";
import { test, expect } from "./harness";   // G9 R01: every step runs under the 14.e / 14.f checks
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { createAccount } from "../e2e/support/testAccounts";
import { openMenuGroupOf, openShellMenuIfFolded } from "../e2e/support/shellMenu";

// ALV-N020 stage 1 (sign-in, accounts and session) and the minimal part of stage 2 (two patients) of the accumulated chain (R05 PKG-02/PKG-03, cases
// 1.01-1.06, 1.10-1.12, F-021, F-037, and the outage case 13.05: since R02 the runner really stops and restarts its own API on the step's request). Runs only through scripts/Invoke-AccumulatedChain.ps1, after stage 0 created
// the administrator `stage0-admin` on the run's own throw-away database. Step titles start with their source id; the evidence builder reads it.
// Cost: case 1.12 waits for a real 5-minute session (the shortest per-user timeout; PD-32: the injected clock never controls sign-in expiry), so this
// stage takes about 6-7 minutes.

test.describe.configure({ mode: "serial" });

const ADMIN = "stage0-admin";
const ADMIN_PASSWORD = "stage0-admin-password-1!";
const PASSWORD = "stage1-user-password-1!";

let browserRef: Browser;
let adminContext: BrowserContext;
let admin: Page;
const ids: Record<string, string> = {};
const patients: Record<string, string> = {};

async function csrf(page: Page): Promise<string> {
  return (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;
}

async function call(page: Page, method: "post" | "put" | "get", url: string, data?: unknown, headers: Record<string, string> = {}) {
  const h = method === "get" ? headers : { "X-CSRF-Token": await csrf(page), ...headers };
  const response = await page.request[method](url, method === "get" ? { headers: h } : { headers: h, data });
  return { status: response.status(), body: (await response.json().catch(() => ({}))) as Record<string, unknown> };
}

async function signIn(page: Page, username: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** ALV-N020 R02 (13.05): asks the chain runner to stop or start ITS OWN API (scripts/Invoke-AccumulatedChain.ps1 watches this folder) and waits for its answer. */
async function apiControl(action: "stop" | "start"): Promise<void> {
  const dir = process.env.CHAIN_API_CONTROL;
  expect(dir, "CHAIN_API_CONTROL is set by the chain runner; 13.05 runs only through it").toBeTruthy();
  const ack = path.join(dir!, action === "stop" ? "stopped.ack" : "started.ack");
  if (fs.existsSync(ack)) fs.rmSync(ack);
  const request = path.join(dir!, `${action}.request`);                                                     // G9 stage 10: written whole, then renamed, so the runner never reads a partial request
  fs.writeFileSync(`${request}.tmp`, new Date().toISOString());
  fs.renameSync(`${request}.tmp`, request);
  await expect.poll(() => fs.existsSync(ack), { timeout: 120_000, intervals: [250] }).toBe(true);
  const answer = JSON.parse(fs.readFileSync(ack, "utf8").replace(/^\uFEFF/, "")) as { ok: boolean; detail: string };
  expect(answer.ok, answer.detail).toBe(true);
}

async function newSession(username: string, password = PASSWORD): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browserRef.newContext();
  const page = await context.newPage();
  await signIn(page, username, password);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  return { context, page };
}

/** Registers an account, then (unless `keepDisabled`) gives it a role and enables it, as the administrator. */
async function createUser(username: string, role: string, keepDisabled = false): Promise<string> {
  const reg = await createAccount(admin.request, { username, password: PASSWORD, role: "Unassigned" });
  expect(reg.status(), `register ${username}`).toBe(201);
  const id = (await reg.json()).id as string;
  if (keepDisabled) {
    // Test-only repair (2026-12-03): the test-support route creates ENABLED accounts since ALV-N030 (2026-11-24), so this fixture is disabled explicitly.
    expect((await call(admin, "put", `/api/auth/${id}/enabled`, { enabled: false })).status, `disable ${username}`).toBe(200);
  } else {
    expect((await call(admin, "put", `/api/auth/${id}/role`, { role })).status).toBe(200);
    expect((await call(admin, "put", `/api/auth/${id}/enabled`, { enabled: true })).status).toBe(200);
  }
  return id;
}

test.beforeAll(async ({ browser }) => {
  browserRef = browser;
  adminContext = await browser.newContext();
  admin = await adminContext.newPage();
});

test.afterAll(async () => {
  await adminContext?.close();
});

test("[S01.0010] 1.01 a first visit to a protected page shows the plain sign-in page, never 'session expired' (F-007)", async ({ page }) => {
  await page.goto("/admin/users");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText(/your session expired/i)).toHaveCount(0);
});

test("[S01.0020] 1.02 a wrong password and an unknown name get the same plain refusal", async ({ page }) => {
  for (const name of [ADMIN, "no-such-user"]) {
    await signIn(page, name, "wrong-password");
    await expect(page.getByText("Invalid username or password.")).toBeVisible();
  }
});

test("[S01.0030] 1.03 the administrator signs in (with spaces around the name, F-151) and sees the admin menu", async () => {
  await signIn(admin, `  ${ADMIN} `, ADMIN_PASSWORD);
  await expect(admin.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await openShellMenuIfFolded(admin);                               // ALV-N039: the menu groups load closed; the entry sits in Administration
  await openMenuGroupOf(admin, "Security administration");
  await expect(admin.getByRole("link", { name: "Security Administration" })).toBeVisible();
  ids.dentist = await createUser("chain-dentist", "Dentist");
  ids.front = await createUser("chain-front", "FrontDesk");
  ids.billing = await createUser("chain-billing", "Billing");
  ids.pending = await createUser("chain-pending", "Dentist", true);
});

test("[S01.0040] 1.04 an account that is still disabled cannot sign in", async ({ page }) => {
  await signIn(page, "chain-pending", PASSWORD);
  await expect(page.getByText(/this account has been disabled/i)).toBeVisible();
});

test("[S01.0050] 1.05 disabling billing1 refuses its sign-in; enabling it again lets it in", async ({ page }) => {
  expect((await call(admin, "put", `/api/auth/${ids.billing}/enabled`, { enabled: false })).status).toBe(200);
  await signIn(page, "chain-billing", PASSWORD);
  await expect(page.getByText(/this account has been disabled/i)).toBeVisible();
  expect((await call(admin, "put", `/api/auth/${ids.billing}/enabled`, { enabled: true })).status).toBe(200);
  await signIn(page, "chain-billing", PASSWORD);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
});

test("[S01.0060] 1.06 revoking a signed-in user's sessions signs that browser out on its next action, with the expiry notice", async () => {
  const front = await newSession("chain-front");
  expect((await call(admin, "post", `/api/auth/${ids.front}/revoke-sessions`)).status).toBe(200);
  await front.page.getByRole("link", { name: "Patients" }).click();
  await expect(front.page.getByText(/your session expired/i)).toBeVisible();
  await front.context.close();
});

test("[S01.0070] 2.01 two synthetic patients are registered by the front desk (minimal stage 2)", async () => {
  const front = await newSession("chain-front");
  for (const [key, firstName, lastName, dob] of [["brian", "Brian", "Baker", "1979-11-02"], ["alice", "Alice", "Anderson", "1985-03-14"]] as const) {
    const r = await call(front.page, "post", "/api/patients",
      { firstName, lastName, dateOfBirth: dob, sex: "Male", phone: "555-010-0102", addressLine1: "1 Main St", city: "Springfield", state: "IL", postalCode: "62701" },
      { "Idempotency-Key": `chain-stage1-${key}` });
    expect(r.status, `register ${firstName}`).toBe(201);
    patients[key] = r.body.id as string;
  }
  await front.context.close();
});

test("[S01.0080] F-037 after the front desk signs out on a patient page, the next person lands on the dashboard with no patient shown", async () => {
  const shared = await browserRef.newContext();                                                           // one browser window used by two people
  const page = await shared.newPage();
  await signIn(page, "chain-front", PASSWORD);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();                       // the sign-in has finished before the patient page opens
  await page.goto(`/patients/${patients.brian}`);
  await expect(page.getByText("Brian Baker").first()).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  await signIn(page, ADMIN, ADMIN_PASSWORD);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Brian Baker")).toHaveCount(0);
  await shared.close();
});

test("[S01.0090] 1.10 after sign-out the browser Back button shows the sign-in page and no patient information", async () => {
  const { context, page } = await newSession("chain-front");
  await page.goto(`/patients/${patients.alice}`);
  await expect(page.getByText("Alice Anderson").first()).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText("Alice Anderson")).toHaveCount(0);
  await expect(page.getByText("03/14/1985")).toHaveCount(0);   // ALV-N027 slice 8 (R06): the date of birth as the screen shows it (MDY), so the absence check still proves something
  await context.close();
});

test("[S01.0100] F-021 inactivating a staff profile disables its login and ends its session; reactivating the profile does not re-enable it", async () => {
  const created = await call(admin, "post", "/api/test-support/staff-profiles", { displayName: "Dr. Chain Dentist", jobTitle: "Dentist", userAccountId: ids.dentist });
  expect(created.status).toBe(201);
  const dentist = await newSession("chain-dentist");

  const inactivated = await call(admin, "put", `/api/config/staff/${created.body.id}/active`, { isActive: false, rowVersion: created.body.rowVersion });
  expect(inactivated.status).toBe(200);

  await dentist.page.getByRole("link", { name: "Patients" }).click();                                   // the open session ends on its next action
  await expect(dentist.page.getByText(/your session expired/i)).toBeVisible();
  await signIn(dentist.page, "chain-dentist", PASSWORD);
  await expect(dentist.page.getByText(/this account has been disabled/i)).toBeVisible();

  const reactivated = await call(admin, "put", `/api/config/staff/${created.body.id}/active`, { isActive: true, rowVersion: inactivated.body.rowVersion });
  expect(reactivated.status).toBe(200);
  await signIn(dentist.page, "chain-dentist", PASSWORD);
  await expect(dentist.page.getByText(/this account has been disabled/i)).toBeVisible();          // still disabled: only an administrator re-enables it
  await dentist.context.close();
});

test("[S01.0110] 1.11 starting MFA enrolment without finishing leaves password sign-in unchanged", async () => {
  const { context, page } = await newSession("chain-billing");
  expect((await call(page, "post", "/api/auth/mfa/enroll", { currentPassword: PASSWORD })).status).toBe(200);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();                           // the sign-out has finished before signing in again
  await signIn(page, "chain-billing", PASSWORD);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();                         // no MFA prompt: enrolment was never confirmed
  await context.close();
});

test("[S01.0120] 13.05 when the runner really stops its own API, the signed-in screen and the dirty form stay; after the restart it recovers without signing in again (F-155)", async () => {
  test.setTimeout(4 * 60_000);
  const { context, page } = await newSession("chain-front");
  await page.goto("/patients/register");
  await page.getByLabel("First name").fill("Typed During Outage");

  await apiControl("stop");                                                                              // the runner stopped the API process it owns
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));                                  // the session check now fails (no API)
  await expect(page.getByText("Local server unavailable.")).toBeVisible({ timeout: 30_000 });           // the reconnecting state (health check)
  await expect(page.getByRole("heading", { name: "Sign in" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/patients\/register$/);
  await expect(page.getByLabel("First name")).toHaveValue("Typed During Outage");

  await apiControl("start");                                                                             // same host, database and key ring: the session cookie is still valid
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("Local server unavailable.")).toHaveCount(0, { timeout: 30_000 });
  expect((await page.request.get("/api/auth/permissions")).status()).toBe(200);                         // still signed in on the server: no new sign-in
  await expect(page).toHaveURL(/\/patients\/register$/);
  await expect(page.getByLabel("First name")).toHaveValue("Typed During Outage");
  await expect(page.getByText(/your session expired/i)).toHaveCount(0);
  await context.close();
});

// ALV-N028 G9 (manifest S01.0130, register F-014, ALV-N020 acceptance): signing in while the runner's own API is stopped says the server cannot be reached and
// never "Invalid username or password."; nothing is signed in; after the restart the same credentials work. The live 500 vs unreachable distinction is the mapped
// lower-level substitution (loginOutcome.test, LoginPage.test F-014 cases): a live 500 would need a product fault hook, which the chain does not add.
test("[S01.0130] F-014 signing in while the server is stopped says the server cannot be reached, never that the password is wrong; after the restart the sign-in works", async () => {
  test.setTimeout(4 * 60_000);
  const context = await browserRef.newContext();
  const page = await context.newPage();
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  await apiControl("stop");
  await page.getByLabel("Username").fill("chain-front");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "The server cannot be reached, so you cannot sign in right now. Try again when it is back." })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Invalid username or password.")).toHaveCount(0);
  await expect(page).toHaveURL(/\/login/);

  await apiControl("start");
  expect((await page.request.get("/api/auth/permissions")).status(), "nothing was signed in during the outage").toBe(401);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible({ timeout: 30_000 });
  await context.close();
});

test("[S01.0140] 1.12 a short per-user timeout: a really dirty form is guarded and kept through the warning, then expiry signs out with the expiry message and clears it (fixed expiry unchanged)", async () => {
  test.setTimeout(9 * 60_000);
  expect((await call(admin, "put", `/api/auth/${ids.front}/session-timeout`, { sessionTimeoutMinutes: 5 })).status).toBe(200);
  const { context, page } = await newSession("chain-front");
  await page.goto("/patients/register");
  await page.getByLabel("First name").fill("Unsaved");

  // The form is really dirty: leaving it through the menu asks first (the app's unsaved-changes guard); declining keeps the page and the text.
  const prompts: string[] = [];
  page.on("dialog", (dialog) => { prompts.push(dialog.message()); void dialog.dismiss(); });
  await page.getByRole("link", { name: "Patients" }).click();
  await expect.poll(() => prompts.length).toBe(1);
  expect(prompts[0]).toBe("You have unsaved changes. Discard them?");
  await expect(page).toHaveURL(/\/patients\/register$/);
  await expect(page.getByLabel("First name")).toHaveValue("Unsaved");

  // The warning comes first, and the unsaved text is still there while it shows.
  await expect(page.getByRole("alert").filter({ hasText: "Your session will expire soon. Save your work and sign in again to continue." })).toBeVisible({ timeout: 4 * 60_000 });
  await expect(page.getByLabel("First name")).toHaveValue("Unsaved");

  // At expiry the sign-out goes through at once (no prompt can hold it, ALV-N003 R02) and the protected page, draft included, is gone.
  await expect(page.getByText(/your session expired/i)).toBeVisible({ timeout: 3 * 60_000 });
  await expect(page).toHaveURL(/\/login\?reason=expired/);
  expect(prompts).toHaveLength(1);                                                                        // only the one prompt we caused ourselves
  await expect(page.getByLabel("First name")).toHaveCount(0);
  await expect(page.getByText("Unsaved", { exact: true })).toHaveCount(0);
  await context.close();
});

// ALV-N028 G9 (manifest S01.0150; R05 D1-D6, raw log 113 and 117): the six R05 staff logins start disabled with no role (done by API, as R05 says), then the
// administrator gives each its role and enables it, and the Security administration list shows both (role, Enabled).
test("[S01.0150] D1 to D6 the six staff logins start disabled with no role; once given a role and enabled, the user list shows the role and Enabled", async () => {
  if (!(await admin.request.get("/api/auth/whoami")).ok()) await signIn(admin, ADMIN, ADMIN_PASSWORD);
  const created: Record<string, string> = {};
  for (const username of Object.keys(R05_STAFF) as R05User[]) {
    const reg = await createAccount(admin.request, { username, password: R05_PASSWORD, role: "Unassigned" });
    expect(reg.status(), `register ${username}`).toBe(201);
    created[username] = (await reg.json()).id as string;
    expect((await call(admin, "put", `/api/auth/${created[username]}/enabled`, { enabled: false })).status, `disable ${username}`).toBe(200);
  }
  const listed = async () => ((await (await admin.request.get("/api/auth/users")).json()) as { username: string; role: string; isDisabled: boolean }[]);
  for (const u of (await listed()).filter((x) => x.username in R05_STAFF)) expect([u.username, u.role, u.isDisabled]).toEqual([u.username, "Unassigned", true]);
  const disabled = await browserRef.newContext();
  const probe = await disabled.newPage();
  await probe.goto("/login");
  await probe.getByLabel("Username").fill("frontdesk1");
  await probe.getByLabel("Password").fill(R05_PASSWORD);
  await probe.getByRole("button", { name: "Sign in" }).click();
  await expect(probe.getByRole("alert").filter({ hasText: "This account has been disabled. Contact an administrator." })).toBeVisible();     // a disabled login cannot sign in
  await expect(probe).toHaveURL(/\/login/);
  await disabled.close();

  for (const [username, role] of Object.entries(R05_STAFF)) {
    expect((await call(admin, "put", `/api/auth/${created[username]}/role`, { role })).status, `role ${username}`).toBe(200);
    expect((await call(admin, "put", `/api/auth/${created[username]}/enabled`, { enabled: true })).status, `enable ${username}`).toBe(200);
  }
  await admin.goto("/admin/users");
  const table = admin.getByRole("region", { name: "User accounts (table)" });
  for (const [username, role] of Object.entries(R05_STAFF)) {
    const row = table.getByRole("row").filter({ has: admin.getByLabel(`Role for ${username}`, { exact: true }) });
    await expect(row.getByLabel(`Role for ${username}`)).toHaveValue(role);
    await expect(row.getByText("Enabled", { exact: true })).toBeVisible();
  }
  const signedIn = await browserRef.newContext();
  const pg = await signedIn.newPage();
  await signIn(pg, "manager1", R05_PASSWORD);
  await expect(pg.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await signedIn.close();
});
