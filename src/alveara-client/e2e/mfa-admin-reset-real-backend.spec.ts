import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { test, expect } from "./support/realBackendTest";
import type { Browser, Locator, Page } from "@playwright/test";
import { createAccount } from "./support/testAccounts";
import { sqlServer } from "./support/sqlServer";
import { totpCode } from "./support/totp";

// ALV-N033 (U-051, brief 10.2): administrator-assisted staff MFA reset in a real browser against the real application (ChainHost under Test, real clock, on a
// fresh AlveraWalk_* database made by scripts/Invoke-RealBackendWalkthrough.ps1). Synthetic fixture accounts only (POST /api/test-support/accounts).
// W1 a staff member enrols and keeps a recovery code; an ordinary Administrator resets them; their session ends; a repeated reset changes nothing.
// W2 context A: password sign-in, the old enrolment recovery code is refused, the administrator's code binds the session.
// W3 context B: a password sign-in after verification stays blocked and cannot use the code.
// W4 context A completes enrolment and reaches the app; context B's session has ended.
// W5 a second staff member verifies, the 30-minute binding is made to lapse, setup is refused, a reissue gives a new code that works (the old one does not).
// W6 protected targets: another Administrator and the Practice Owner (disabled, the server refuses), the actor's own row and the Deployment Administrator
//    row (no action, the server refuses).
// W7 the audit log has the recovery entries and no password, authenticator key or code.
// Secrets: passwords, authenticator keys and recovery codes live only in this process's memory. No assertion prints one (comparisons are reduced to booleans
// first), no console line names one, and every screenshot is taken when none is on screen or with the code masked. The config turns off trace, video
// and failure screenshots.
// Binding lapse (W5): the walkthrough runner's chain host has no clock-advance route, so the lapse is made by moving this handoff's BindingExpiresAtUtc
// one minute into the past in the walkthrough's OWN database (E2E_DB_NAME), the established sqlcmd fixture route. The server's own clock then finds the
// binding expired exactly as it would after 30 minutes; the 30-minute value itself is proven by the server tests with the injected clock.

test.describe.configure({ mode: "serial" });

const stamp = Date.now();
const PW = "Walkthrough-Reset-Pass-1!";
const ACCOUNTS = {
  admin: { username: `mfa-admin-${stamp}`, role: "Admin", withStaffProfile: true },
  otherAdmin: { username: `mfa-admin2-${stamp}`, role: "Admin", withStaffProfile: true },
  owner: { username: `mfa-owner-${stamp}`, role: "Admin", withStaffProfile: true },
  deploy: { username: `mfa-deploy-${stamp}`, role: "Admin", kind: "DeploymentAdministrator" as const },
  staff1: { username: `mfa-hyg-${stamp}`, role: "Hygienist", withStaffProfile: true },
  staff2: { username: `mfa-asst-${stamp}`, role: "Assistant", withStaffProfile: true },
};
type Name = keyof typeof ACCOUNTS;
const ids = {} as Record<Name, string>;

/** Every secret the walkthrough handles, for the audit and screenshot hygiene checks. Never printed. */
const secrets: string[] = [PW];
const keep = (value: string) => { secrets.push(value); secrets.push(value.replace(/[\s-]/g, "")); return value; };

let browserRef: Browser;
let admin: Page;
let adminKey = "";

function shot(page: Page, name: string, mask: Locator[] = []) {
  const dir = process.env.MFA_ADMIN_RESET_E2E_OUT ?? test.info().outputDir;
  mkdirSync(dir, { recursive: true });
  return page.screenshot({ path: path.join(dir, name), fullPage: true, mask });
}

/** One SQL statement against this walkthrough's own database (never Dev-Data or AlveraDev). */
function sql(statement: string) {
  const db = process.env.E2E_DB_NAME ?? "";
  expect(/^AlveraWalk_[A-Za-z0-9_]+$/.test(db), "E2E_DB_NAME is the walkthrough's own database").toBe(true);
  execFileSync("sqlcmd", ["-S", sqlServer, "-d", db, "-E", "-C", "-I", "-b", "-Q", statement], { stdio: "pipe", timeout: 30_000 });
}

async function newPage(): Promise<Page> {
  return (await browserRef.newContext()).newPage();
}

async function passwordSignIn(page: Page, username: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(PW);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Voluntary enrolment at /settings/mfa; keeps the key and the first MFA recovery code (both stay in memory). */
async function enrol(page: Page): Promise<{ key: string; recoveryCode: string }> {
  await page.goto("/settings/mfa");
  await page.getByRole("button", { name: "Set up an authenticator app" }).click();
  return confirmEnrolment(page);
}

async function confirmEnrolment(page: Page): Promise<{ key: string; recoveryCode: string }> {
  const key = keep(((await page.getByTestId("mfa-secret").textContent()) ?? "").trim());
  const recoveryCode = keep(((await page.getByTestId("mfa-recovery-codes").locator("li").first().textContent()) ?? "").trim());
  await page.getByLabel("Enter the current code from your authenticator app").fill(totpCode(key));
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("MFA is now active on your account.")).toBeVisible();
  return { key, recoveryCode };
}

/** A JSON call from the page's own signed-in session (cookies and the CSRF token). */
async function call(page: Page, method: string, url: string, body?: unknown) {
  const csrf = (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;
  return page.request.fetch(url, { method, headers: { "X-CSRF-Token": csrf, "Content-Type": "application/json" }, data: body === undefined ? undefined : JSON.stringify(body) });
}

const stepUp = () => ({ currentPassword: PW, mfaCode: totpCode(adminKey), reasonCode: "DeviceLostOrStolen", verificationMethod: "InPersonPhotoId" });

const userRow = (username: string) => admin.getByRole("row").filter({ hasText: username });
const mfaCell = (username: string) => userRow(username).locator("td").nth(3);

/** Runs Reset MFA or Issue new recovery code in the UI as the administrator; returns the one-time code (kept in memory, masked in the screenshot). */
async function adminAction(target: Name, action: "Reset MFA" | "Issue new recovery code", screenshot: string): Promise<string> {
  const username = ACCOUNTS[target].username;
  await admin.goto("/admin/users");
  await admin.getByRole("button", { name: `${action} for ${username}` }).click();
  const dialog = admin.getByRole("dialog", { name: action });
  await dialog.getByLabel("Reason").selectOption("DeviceLostOrStolen");
  await dialog.getByLabel("How you verified the employee").selectOption("InPersonPhotoId");
  await dialog.getByLabel(/Your password/).fill(PW);
  await dialog.getByLabel(/Authenticator code/).fill(totpCode(adminKey));
  await dialog.getByRole("button", { name: action === "Reset MFA" ? "Reset MFA" : "Issue new code" }).click();
  const codeDialog = admin.getByRole("dialog", { name: "One-time recovery code" });
  const codeEl = codeDialog.getByTestId("mfa-recovery-code");
  await expect(codeEl).toBeVisible();
  const code = keep(((await codeEl.textContent()) ?? "").trim());
  expect(/^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/.test(code), "the code has the documented shape").toBe(true);
  await shot(admin, screenshot, [codeEl]);
  await codeDialog.getByRole("checkbox").check();
  await codeDialog.getByRole("button", { name: "Done, hide the code" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);
  return code;
}

async function enterRecoveryCode(page: Page, code: string) {
  await expect(page).toHaveURL(/\/verify-mfa-recovery$/);
  await page.getByLabel(/Recovery code/).fill(code);
  await page.getByRole("button", { name: "Continue" }).click();
}

async function finishRecoveryEnrolment(page: Page) {
  await expect(page).toHaveURL(/\/enroll-mfa$/);
  await expect(page.getByTestId("mfa-required-notice")).toContainText("An administrator reset your multi-factor authentication.");
  await page.getByRole("button", { name: "Set up an authenticator app" }).click();
  await confirmEnrolment(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

const staffPages = {} as Record<"staff1" | "staff2", Page>;

test.beforeAll(async ({ browser }) => {
  browserRef = browser;
});

test.afterAll(async () => {
  for (const page of [admin, ...Object.values(staffPages)]) await page?.context().close();
});

test("W0 fixture: accounts, Practice Owner, the administrator and both staff members enrol MFA", async ({ request }) => {
  for (const [name, account] of Object.entries(ACCOUNTS) as [Name, (typeof ACCOUNTS)[Name]][]) {
    const res = await createAccount(request, { ...account, password: PW });
    expect(res.status(), `fixture account ${name}`).toBe(201);
    ids[name] = ((await res.json()) as { id: string }).id;
  }
  // the Deployment Administrator designates the Practice Owner (the owner row is then protected)
  const deploy = await newPage();
  await passwordSignIn(deploy, ACCOUNTS.deploy.username);
  await expect(deploy.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  const staff = (await (await deploy.request.get("/api/config/staff")).json()) as { id: string; displayName: string; userAccountId?: string }[];
  const ownerProfile = staff.find((s) => s.userAccountId === ids.owner) ?? staff.find((s) => s.displayName === ACCOUNTS.owner.username);
  expect(ownerProfile, "the owner's staff profile").toBeTruthy();
  expect((await call(deploy, "POST", "/api/practice-owner/initial", { staffProfileId: ownerProfile!.id, confirm: true })).status()).toBe(201);
  await deploy.context().close();

  admin = await newPage();
  await passwordSignIn(admin, ACCOUNTS.admin.username);
  await expect(admin.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  adminKey = (await enrol(admin)).key;

  // the other Administrator and the Practice Owner set MFA up too, so their rows show the (disabled) Reset MFA action
  for (const name of ["otherAdmin", "owner"] as const) {
    const page = await newPage();
    await passwordSignIn(page, ACCOUNTS[name].username);
    // ALV-N028 G10: the Practice Owner of a practice whose setup has not started is taken from the dashboard to the setup wizard (ALV-N034 D-1), so the
    // dashboard heading shows only for a moment; waiting for it raced the redirect (failed 2 of 4 runs in Firefox). Wait for where each person really lands.
    if (name === "owner") await expect(page).toHaveURL(/\/setup-wizard$/);
    else await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await enrol(page);
    await page.context().close();
  }

  for (const name of ["staff1", "staff2"] as const) {
    staffPages[name] = await newPage();
    await passwordSignIn(staffPages[name], ACCOUNTS[name].username);
    await expect(staffPages[name].getByRole("heading", { name: "Dashboard" })).toBeVisible();
  }
});

let staff1OldRecoveryCode = "";
let staff1Code = "";

test("W1 an ordinary Administrator resets a staff member's MFA; their session ends; a repeated reset changes nothing", async () => {
  staff1OldRecoveryCode = (await enrol(staffPages.staff1)).recoveryCode;
  await shot(staffPages.staff1, "01-staff-enrolled.png", [staffPages.staff1.getByTestId("mfa-secret"), staffPages.staff1.getByTestId("mfa-recovery-codes")]);

  await admin.goto("/admin/users");
  await expect(mfaCell(ACCOUNTS.staff1.username)).toHaveText("Enabled");
  await shot(admin, "02-list-before-reset.png");
  staff1Code = await adminAction("staff1", "Reset MFA", "03-one-time-code-masked.png");
  await expect(mfaCell(ACCOUNTS.staff1.username)).toHaveText("Recovery code issued");
  await expect(admin.getByRole("button", { name: `Issue new recovery code for ${ACCOUNTS.staff1.username}` })).toBeEnabled();
  await shot(admin, "04-list-after-reset.png");

  // the staff member's open session ended
  await staffPages.staff1.goto("/patients");
  await expect(staffPages.staff1).toHaveURL(/\/login/);

  // a repeated reset on an account in recovery returns changed:false and no code (the first code stays valid: W2 uses it)
  const repeat = await call(admin, "POST", `/api/auth/${ids.staff1}/mfa/reset`, stepUp());
  expect(repeat.status()).toBe(200);
  expect(await repeat.json()).toEqual({ changed: false });
});

let contextA: Page;
let contextB: Page;

test("W2 context A: password sign-in, the old recovery code is refused, the administrator's code binds this session", async () => {
  contextA = await newPage();
  await passwordSignIn(contextA, ACCOUNTS.staff1.username);
  await expect(contextA.getByRole("heading", { name: "Enter your recovery code" })).toBeVisible();
  // a deep link also lands here
  await contextA.goto("/patients");
  await expect(contextA).toHaveURL(/\/verify-mfa-recovery$/);
  await shot(contextA, "05-recovery-code-screen.png");

  await enterRecoveryCode(contextA, staff1OldRecoveryCode);
  await expect(contextA.getByRole("alert")).toContainText("That recovery code is not correct.");
  await expect(contextA.getByLabel(/Recovery code/)).toHaveValue("");
  await shot(contextA, "06-old-code-refused.png");

  await enterRecoveryCode(contextA, staff1Code);
  await expect(contextA).toHaveURL(/\/enroll-mfa$/);
  await expect(contextA.getByTestId("mfa-required-notice")).toContainText("An administrator reset your multi-factor authentication.");
  await shot(contextA, "07-bound-enrolment-start.png");
});

test("W3 context B: a password sign-in after verification stays blocked and cannot use the code", async () => {
  contextB = await newPage();
  await passwordSignIn(contextB, ACCOUNTS.staff1.username);
  await expect(contextB.getByRole("heading", { name: "Enter your recovery code" })).toBeVisible();
  await contextB.goto("/enroll-mfa");
  await expect(contextB).toHaveURL(/\/verify-mfa-recovery$/);
  const blocked = await contextB.request.get("/api/patients");
  expect(blocked.status()).toBe(403);
  expect(((await blocked.json()) as { error?: string }).error).toBe("mfa_recovery_verification_required");
  const enrolAttempt = await call(contextB, "POST", "/api/auth/mfa/enroll", { currentPassword: null });
  expect(enrolAttempt.status()).toBe(403);

  await enterRecoveryCode(contextB, staff1Code);
  await expect(contextB.getByRole("alert")).toContainText("can no longer be used here");
  await shot(contextB, "08-second-context-blocked.png");
});

test("W4 context A completes enrolment and reaches the app; context B's session has ended", async () => {
  await finishRecoveryEnrolment(contextA);
  await shot(contextA, "09-recovered-dashboard.png");

  await contextB.goto("/patients");
  await expect(contextB).toHaveURL(/\/login/);

  await admin.goto("/admin/users");
  await expect(mfaCell(ACCOUNTS.staff1.username)).toHaveText("Enabled");
  await shot(admin, "10-list-after-recovery.png");
});

test("W5 a reissue after the binding lapses gives a new code that works; the old code does not", async () => {
  await enrol(staffPages.staff2);
  const firstCode = await adminAction("staff2", "Reset MFA", "11-staff2-code-masked.png");

  const c = await newPage();
  try {
    await passwordSignIn(c, ACCOUNTS.staff2.username);
    await enterRecoveryCode(c, firstCode);
    await expect(c).toHaveURL(/\/enroll-mfa$/);
    await admin.goto("/admin/users");
    await expect(mfaCell(ACCOUNTS.staff2.username)).toHaveText("Recovery in progress");

    // the 30-minute binding lapses (see the header): only this account's current handoff, in this walkthrough's own database
    // exactly one current, verified handoff of this synthetic account, or the statement throws (sqlcmd -b exits non-zero) and nothing is changed
    expect(/^[0-9a-f-]{36}$/.test(ids.staff2), "the synthetic account id is a GUID").toBe(true);
    sql(`SET XACT_ABORT ON; BEGIN TRANSACTION;
      UPDATE dbo.MfaRecoveryHandoffs SET BindingExpiresAtUtc = DATEADD(minute, -1, SYSUTCDATETIME())
        WHERE UserAccountId = '${ids.staff2}' AND CompletedAtUtc IS NULL AND VoidedAtUtc IS NULL AND VerifiedAtUtc IS NOT NULL;
      IF @@ROWCOUNT <> 1 BEGIN ROLLBACK TRANSACTION; THROW 50001, 'Expected exactly one current, verified handoff.', 1; END;
      COMMIT TRANSACTION;`);
    await c.getByRole("button", { name: "Set up an authenticator app" }).click();
    await expect(c.getByRole("alert")).toContainText("the 30 minutes after your recovery code have passed");
    await shot(c, "12-lapsed-binding-refused.png");

    const secondCode = await adminAction("staff2", "Issue new recovery code", "13-reissued-code-masked.png");
    expect(secondCode === firstCode, "the reissued code differs from the first").toBe(false);
    await expect(mfaCell(ACCOUNTS.staff2.username)).toHaveText("Recovery code issued");

    // the reissue ended the lapsed session
    await c.goto("/patients");
    await expect(c).toHaveURL(/\/login/);
    await passwordSignIn(c, ACCOUNTS.staff2.username);
    // brief 5.4: the current handoff is now the reissued one (Issued), so the old code is simply a wrong code for it (counted and audited)
    await enterRecoveryCode(c, firstCode);
    await expect(c.getByRole("alert")).toContainText("That recovery code is not correct.");
    await enterRecoveryCode(c, secondCode);
    await finishRecoveryEnrolment(c);
    await shot(c, "14-staff2-recovered.png");
  } finally {
    await c.context().close();
  }
});

test("W6 protected targets: disabled or hidden in the list, and refused by the server", async () => {
  await admin.goto("/admin/users");
  for (const name of ["otherAdmin", "owner"] as const) {
    const button = admin.getByRole("button", { name: `Reset MFA for ${ACCOUNTS[name].username}` });
    await expect(button).toBeDisabled();
    await expect(button).toHaveAccessibleDescription("Only the Deployment Administrator can reset MFA for an Administrator or the Practice Owner.");
  }
  await expect(admin.getByRole("button", { name: `Reset MFA for ${ACCOUNTS.admin.username}` })).toHaveCount(0);
  await expect(admin.getByRole("button", { name: `Reset MFA for ${ACCOUNTS.deploy.username}` })).toHaveCount(0);
  await expect(userRow(ACCOUNTS.owner.username)).toContainText("Practice Owner");
  await shot(admin, "15-protected-rows.png");

  const refusals: [Name, string][] = [
    ["otherAdmin", "mfa_reset_requires_deployment_administrator"],
    ["owner", "mfa_reset_requires_deployment_administrator"],
    ["admin", "self_mfa_reset"],
    ["deploy", "deployment_administrator_console_recovery_only"],
  ];
  for (const [target, rule] of refusals) {
    const res = await call(admin, "POST", `/api/auth/${ids[target]}/mfa/reset`, stepUp());
    expect(res.status(), `reset ${target}`).toBe(403);
    expect(await res.json()).toMatchObject({ error: "account_target_not_allowed", rule });
  }
  // nothing changed on those rows
  await admin.goto("/admin/users");
  for (const name of ["otherAdmin", "owner", "admin"] as const) await expect(mfaCell(ACCOUNTS[name].username)).toHaveText("Enabled");
  await expect(mfaCell(ACCOUNTS.deploy.username)).toHaveText("Not set up");
});

test("W7 the audit log has the recovery entries and no password, authenticator key or code", async () => {
  const res = await admin.request.get("/api/auth/audit-log?take=500");
  expect(res.ok()).toBe(true);
  const text = await res.text();
  const rows = JSON.parse(text) as { eventType: string; details: string; targetUserAccountId: string }[];
  const count = (type: string, target?: string) => rows.filter((r) => r.eventType === type && (!target || r.targetUserAccountId === target)).length;
  expect(count("MfaResetByAdministrator", ids.staff1)).toBe(1);   // the repeated reset wrote nothing
  expect(count("MfaResetByAdministrator", ids.staff2)).toBe(1);
  expect(count("MfaRecoveryHandoffReissued", ids.staff2)).toBe(1);
  expect(count("MfaRecoveryVerified", ids.staff1)).toBe(1);
  expect(count("MfaRecoveryVerified", ids.staff2)).toBe(2);
  expect(count("MfaRecoveryVerifyFailed", ids.staff1)).toBeGreaterThanOrEqual(1);
  expect(count("MfaRecoveryVerifyFailed", ids.staff2)).toBeGreaterThanOrEqual(1);   // W5: the old code against the reissued handoff
  expect(count("MfaRecoveryCompleted")).toBe(2);
  expect(rows.filter((r) => r.eventType === "AccountActionRefused" && /mfa_reset|console_recovery/.test(r.details)).length).toBeGreaterThanOrEqual(4);

  // no secret anywhere in the log, in any form (compared as booleans so a failure never prints one)
  const leaked = secrets.filter((s) => s.length >= 6).filter((s) => text.includes(s)).length;
  expect(leaked, "secrets found in the audit log").toBe(0);

  await admin.goto("/admin/audit-log");
  await expect(admin.getByRole("heading", { name: /audit/i }).first()).toBeVisible();
  const pageText = (await admin.locator("body").textContent()) ?? "";
  expect(secrets.filter((s) => s.length >= 6).filter((s) => pageText.includes(s)).length, "secrets on the audit page").toBe(0);
  await shot(admin, "16-audit-log.png");
});
