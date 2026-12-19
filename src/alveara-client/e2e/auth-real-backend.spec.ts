import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { createAccount, staffMemberNames, fillStaffNames } from "./support/testAccounts";
import { afterLoadsSettle } from "./support/loadsSettle";

// ALV-001-C01 R02 (review finding ALV-001-C01-R01-05): unlike every other e2e spec in this
// directory, this file deliberately does NOT mock the API via page.route() - the reviewer's
// finding was specifically that component tests and route-mocked "real browser" tests do not
// satisfy "exercise the actual rendered application in a real browser against the real
// API/database." Every request here is a genuine network call from a real Chromium instance to a
// real running Alveara.Api process backed by a real (migrated) SQL Server database.
//
// This spec is NOT wired into playwright.config.ts's default `npm test:e2e` run, because that
// config's webServer only starts the built static client (`vite preview`), with no backend behind
// it - the existing specs are deliberately backend-independent via mocking. Running this file
// requires both a real API (ALV-N030: ChainHost under the Test environment with test support, as the
// runners start it) and the Vite dev server (which proxies /api to it - see vite.config.ts) already running; see
// docs/testing/REAL_BACKEND_E2E.md for the exact commands. Evidence of an actual run is at
// .alveara/handoffs/ALV-001-C01/R02-evidence/artifacts/playwright-real-backend/.

test.describe.configure({ mode: "serial" });

let adminUsername: string;
let mfaSecret: string;
let context: BrowserContext;
let page: Page;

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  adminUsername = `admin-${Date.now()}`;
  // A single shared context/page across every test below (Playwright's documented pattern for a
  // session-like flow): each test() normally gets its own isolated, cookie-free context, which
  // would silently drop the login from one step before the next step ever runs.
  context = await browser.newContext();
  page = await context.newPage();
});

test.afterAll(async () => {
  await context.close();
});

test.describe("Real backend — no sign-up, forced password change, login, MFA, security administration", () => {
  test("sign-up and the old first-admin bootstrap are gone, and the sign-in page offers no way to choose a role", async () => {
    // ALV-N030: there is no self-service sign-up and no static-secret bootstrap any more (404, or 405 from the client fallback)
    for (const url of ["/api/auth/register", "/api/auth/bootstrap-admin"]) {
      const response = await page.request.post(url, { data: { username: `nobody-${Date.now()}`, password: "irrelevant-1!", secret: "irrelevant" } });
      expect([404, 405], `${url} answered ${response.status()}`).toContain(response.status());
    }
    await page.goto("/login");
    await expect(page.getByLabel("Username")).toBeVisible();
    await expect(page.locator("select, input").filter({ hasText: /role/i })).toHaveCount(0);
  });

  test("an administrator (test fixture) signs in", async () => {
    const response = await createAccount(page.request, { username: adminUsername, password: "admin-password-1!", role: "Admin" });
    expect(response.ok()).toBeTruthy();

    await page.goto("/login");
    await page.getByLabel("Username").fill(adminUsername);
    await page.getByLabel("Password").fill("admin-password-1!");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  });

  test("a staff member added with a temporary password must change it before using anything else (real API)", async ({ browser }: { browser: Browser }) => {
    const { token: csrf } = await (await page.request.get("/api/auth/csrf-token")).json();
    const username = `newstaff-${Date.now()}`;
    const added = await page.request.post("/api/config/staff-members", {
      headers: { "X-CSRF-Token": csrf, "Idempotency-Key": `add-${username}` },
      data: { ...staffMemberNames(`New Staff ${Date.now()}`), jobTitle: "Front desk", username, role: "FrontDesk" },
    });
    expect(added.status()).toBe(201);
    const { temporaryPassword } = await added.json();
    expect(temporaryPassword).toMatch(/^[A-Z][a-z]{3,5}-[A-Z][a-z]{3,6}-[0-9]{3}$/);   // ALV-N027 (U-047): Adjective-Noun-NNN

    const newcomer = await browser.newContext();
    try {
      const request = newcomer.request;
      expect((await request.post("/api/auth/login", { data: { username, password: temporaryPassword } })).ok()).toBeTruthy();
      expect((await (await request.get("/api/auth/permissions")).json()).mustChangePassword).toBe(true);
      const gated = await request.get("/api/patients");
      expect(gated.status()).toBe(403);
      expect((await gated.json()).error).toBe("password_change_required");

      const { token } = await (await request.get("/api/auth/csrf-token")).json();
      const changed = await request.post("/api/auth/password/change", { headers: { "X-CSRF-Token": token }, data: { currentPassword: temporaryPassword, newPassword: "Chosen-Front-Desk-1!" } });
      expect(changed.status()).toBe(200);
      expect((await (await request.get("/api/auth/permissions")).json()).mustChangePassword).toBe(false);
      expect((await request.get("/api/patients")).status()).not.toBe(403);
    } finally {
      await newcomer.close();
    }
  });

  test("enrolls a real TOTP factor and completes an MFA challenge end to end", async () => {
    await page.goto("/settings/mfa");
    await page.getByRole("button", { name: "Set up an authenticator app" }).click();

    const secret = await page.getByTestId("mfa-secret").innerText();
    expect(secret.length).toBeGreaterThan(0);
    mfaSecret = secret;
    const recoveryCodesText = await page.getByTestId("mfa-recovery-codes").innerText();
    expect(recoveryCodesText.split("\n").filter(Boolean).length).toBe(10);

    const code = await computeTotp(secret);
    await page.getByLabel(/current code from your authenticator/i).fill(code);
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText("MFA is now active on your account.")).toBeVisible();

    // Clear the session cookie directly (equivalent to a real sign-out, which ALV-N009 exercises
    // separately at the end of this file) so the next login is genuinely unauthenticated.
    await context.clearCookies();
    await page.goto("/login");
    await page.getByLabel("Username").fill(adminUsername);
    await page.getByLabel("Password").fill("admin-password-1!");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/mfa-challenge/);
    const challengeCode = await computeTotp(secret);
    await page.getByLabel(/authentication or recovery code/i).fill(challengeCode);
    await page.getByRole("button", { name: "Verify" }).click();

    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  });

  test("replaying the exact same successful MFA challenge submission is rejected, not accepted twice", async () => {
    // R03 (review finding ALV-001-C01-R02-01): the reviewer's own live reproduction submitted an
    // identical challenge-token/code body twice via direct HTTP calls and got 200 both times.
    // This test reproduces that exact shape against the real API and asserts it's now fixed.
    await context.clearCookies();
    const loginResponse = await page.request.post("/api/auth/login", {
      data: { username: adminUsername, password: "admin-password-1!" },
    });
    expect(loginResponse.status()).toBe(202); // MFA required
    const { challengeToken } = await loginResponse.json();

    // Re-derive the active secret via a fresh enrollment replacement isn't needed here - the
    // account's current factor is still the one from the previous test, so recompute its code
    // from the same secret captured in that test's closure.
    const code = await computeTotp(mfaSecret);

    const first = await page.request.post("/api/auth/mfa/challenge", {
      data: { challengeToken, code },
    });
    expect(first.status()).toBe(200);

    const second = await page.request.post("/api/auth/mfa/challenge", {
      data: { challengeToken, code },
    });
    expect(second.status()).not.toBe(200);
  });

  test("security administration: list users, view detail, change role, set session timeout", async () => {
    await page.goto("/admin/users");
    await expect(page.getByRole("heading", { name: "Security administration" })).toBeVisible();
    // ALV-N028 R8: the username also shows in the header's account menu, so an unscoped getByText matched two elements once the
    // table had loaded (strict-mode violation, Window 1 R7). The check now targets the user's own table cell: its name starts with
    // the escaped username, followed by the account labels (e.g. "Legacy") or nothing.
    const escapedUsername = adminUsername.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    await expect(page.getByRole("cell", { name: new RegExp(`^${escapedUsername}(\\s|$)`) })).toBeVisible();

    await page.getByRole("link", { name: "View" }).first().click();
    await expect(page.getByRole("heading", { name: "User details" })).toBeVisible();

    const timeoutInput = page.getByLabel("Session timeout (minutes)");
    await timeoutInput.fill("45");
    await page.getByRole("button", { name: "Update timeout" }).click();
    await expect(page.getByText("Session timeout updated.")).toBeVisible();

    // ALV-N028 R9 (F3): the message alone does not prove 45 was stored, so it is read back from the server twice: the users API, and
    // a fresh visit to the detail URL. (The View link hands the page its user in the navigation state, which a browser reload keeps,
    // so only a direct visit makes the page load the saved data; in dev mode it loads twice, hence afterLoadsSettle.)
    const userId = new URL(page.url()).pathname.split("/").pop();
    const users = await page.request.get("/api/auth/users");
    expect(users.status()).toBe(200);
    expect((await users.json() as { id: string; sessionTimeoutMinutes: number }[]).find((u) => u.id === userId)?.sessionTimeoutMinutes).toBe(45);
    await afterLoadsSettle(page, "/api/auth/users", async () => {
      await page.goto("about:blank"); // a new history entry: going to the same URL keeps the navigation state in Chromium
      await page.goto(`/admin/users/${userId}`);
      await expect(page.getByRole("heading", { name: "User details" })).toBeVisible();
      await expect(timeoutInput).toBeVisible();
    });
    await expect(timeoutInput).toHaveValue("45");
  });

  test("permission matrix is visible to the admin and shows every role", async () => {
    await page.goto("/admin/permissions");
    await expect(page.getByRole("heading", { name: "Permission matrix" })).toBeVisible();
    for (const role of ["Dentist", "Hygienist", "Assistant", "FrontDesk", "Billing", "OfficeManager", "Admin"]) {
      await expect(page.getByRole("columnheader", { name: role })).toBeVisible();
    }
  });

  // ALV-002-C01 (review finding ALV-002-C01-R01-01): real-browser verification of the new
  // permission-aware audit viewer, reading genuine audit entries this session's own earlier
  // actions already produced against the real API/database (bootstrap, login, and the session
  // timeout change from the previous test) - not fixture data.
  test("the audit log page shows real audit entries this session produced, as the admin", async () => {
    await page.goto("/admin/audit-log");
    await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "SessionTimeoutChanged" }).first()).toBeVisible(); // from the previous test (U-040: the table cell, not the event-type filter option ALV-N025 added)
    await expect(page.getByRole("cell", { name: "LoginSucceeded" }).first()).toBeVisible(); // from this very session's own sign-ins (U-040: the table cell)
    // ALV-002-C01 R03 (review finding R02-01): the shared entity metadata must actually reach the
    // viewer. The SessionTimeoutChanged row was written through the shared AuditService with
    // EntityType = "UserAccount"; its row must show that, not a dash.
    const timeoutRow = page.getByRole("row").filter({ hasText: "SessionTimeoutChanged" }).first();
    await expect(timeoutRow).toContainText("User account");                                    // ALV-N025 slice 1: the audit page names the entity type in words
    await expect(page.getByText(/don't have permission/i)).toHaveCount(0);
  });

  // ---------- ALV-N003: practice, staff, provider, operatory, and scheduling configuration ----------

  test("practice configuration: set up the practice end to end, see it in the scheduling preview, and find it in the audit log", async () => {
    // ALV-N028 R9: typing waits until the practice-information loads have settled (afterLoadsSettle); then the entered value and
    // the enabled Save are asserted before the click.
    await afterLoadsSettle(page, "/api/config/practice", async () => {
      await page.goto("/admin/configuration");
      await expect(page.getByRole("heading", { name: "Practice configuration" })).toBeVisible();
      await expect(page.getByLabel("Practice name")).toBeVisible();
    });

    // Practice information (time zone/currency are reflected read-only from the deployment).
    await expect(page.getByLabel("Time zone")).toHaveValue("America/Chicago");
    await expect(page.getByLabel("Currency")).toHaveValue("USD");
    await page.getByLabel("Practice name").fill("E2E Dental");
    await expect(page.getByLabel("Practice name")).toHaveValue("E2E Dental");
    await expect(page.getByRole("button", { name: "Save practice information" })).toBeEnabled();
    await page.getByRole("button", { name: "Save practice information" }).click();
    await expect(page.getByText("Practice information saved.")).toBeVisible();

    // The one active location, then what hangs off it.
    await page.getByRole("button", { name: "Add location" }).click();
    await page.getByLabel("Location name").fill("Main Office");
    await page.getByRole("button", { name: "Add location" }).last().click();
    await expect(page.getByText("Added the location.")).toBeVisible();

    await page.getByRole("tab", { name: "Appointment types" }).click();
    await page.getByRole("button", { name: "Add appointment type" }).click();
    await page.getByLabel("Appointment type name").fill("E2E Exam");
    await page.getByLabel("Default duration (minutes)").fill("45");
    await page.getByRole("button", { name: "Add appointment type" }).last().click();
    await expect(page.getByRole("cell", { name: "45 min", exact: true })).toBeVisible();

    await page.getByRole("tab", { name: "Operatories" }).click();
    await page.getByRole("button", { name: "Add operatory" }).click();
    await page.getByLabel("Operatory name").fill("E2E Op 1");
    await page.getByRole("button", { name: "Add operatory" }).last().click();
    await expect(page.getByRole("cell", { name: /^E2E Op 1( Just saved)?$/ })).toBeVisible();   // ALV-N027 F3c (A4 D-10): the saved row carries "Just saved" for a few seconds

    // Staff -> provider -> weekly hours (practice-local wall clock).
    // ALV-N030: staff are added with their login ("Add staff member"); the temporary password is shown once, then hidden.
    await page.getByRole("tab", { name: "Staff" }).click();
    await page.getByRole("button", { name: "Add staff member" }).click();
    await fillStaffNames(page, "Dr. E2E");   // ALV-N035: separate names and phone
    await page.getByLabel("Job title").fill("Dentist");
    await page.getByLabel("Username").fill(`dr-e2e-${Date.now()}`);
    await page.getByLabel("Role").selectOption("Dentist");
    await page.getByRole("button", { name: "Add staff member" }).last().click();
    await expect(page.getByTestId("temporary-password")).toHaveText(/^[A-Z][a-z]{3,5}-[A-Z][a-z]{3,6}-[0-9]{3}$/);
    await page.getByRole("button", { name: "Done, hide the password" }).click();
    await expect(page.getByTestId("temporary-password")).toHaveCount(0);
    await expect(page.getByRole("cell", { name: /^Dr\. E2E( Just saved)?$/ })).toBeVisible();

    await page.getByRole("tab", { name: "Providers" }).click();
    await page.getByRole("button", { name: "Add provider" }).click();
    await page.getByLabel("Staff member").selectOption({ label: "Dr. E2E" });
    await page.getByLabel("Specialty").selectOption({ label: "General Dentistry" });   // U-090 test-only (2026-12-03): Specialty is the catalogue select since slice 6 Part B (a70d04d)
    await page.getByRole("button", { name: "Add provider" }).last().click();
    await expect(page.getByRole("cell", { name: "General Dentistry", exact: true })).toBeVisible();

    await page.getByRole("tab", { name: "Availability" }).click();
    await page.getByLabel("Provider", { exact: true }).selectOption({ label: "Dr. E2E - General Dentistry" });
    await page.getByRole("button", { name: "Add window" }).click();
    await page.getByRole("button", { name: "Save weekly hours" }).click();
    await expect(page.getByText("Weekly availability saved.")).toBeVisible();

    // Immediately consumable: the scheduling preview reads the same read model scheduling uses.
    await page.getByRole("tab", { name: "Scheduling preview" }).click();
    await expect(page.getByText(/Active location: Main Office - times in America\/Chicago/)).toBeVisible();
    await expect(page.getByText(/Dr\. E2E/)).toBeVisible();
    await expect(page.getByText(/Monday 09:00-17:00/)).toBeVisible();
    await expect(page.getByText("E2E Op 1")).toBeVisible();
    await expect(page.getByText("E2E Exam - 45 min")).toBeVisible();

    // Inactivating an operatory removes it from scheduling but keeps it resolvable (Show inactive).
    await page.getByRole("tab", { name: "Operatories" }).click();
    await page.getByRole("button", { name: "Deactivate E2E Op 1" }).click();
    await expect(page.getByText("Deactivated the operatory.")).toBeVisible();
    await page.getByLabel("Show inactive").check();
    await expect(page.getByRole("row").filter({ hasText: "E2E Op 1" })).toContainText("Inactive");
    await page.getByRole("tab", { name: "Scheduling preview" }).click();
    await expect(page.getByText("E2E Exam - 45 min")).toBeVisible();
    await expect(page.getByText("E2E Op 1")).toHaveCount(0);

    // Material changes were audited through the shared audit path, with their entity type.
    await page.goto("/admin/audit-log");
    await expect(page.getByRole("row").filter({ hasText: "Operatory" }).filter({ hasText: "ConfigurationCreated" }).first()).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: "Operatory" }).filter({ hasText: "ConfigurationInactivated" }).first()).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: "ProviderAvailabilityReplaced" }).first()).toBeVisible();
  });

  // ALV-N003 R02 (review finding ALV-N003-R01-03): a real browser, real dialog. Main-shell navigation
  // must ask before discarding a dirty configuration draft; declining keeps the page and the text.
  test("unsaved configuration edits survive an attempt to leave through the main navigation", async () => {
    const name = page.getByLabel("Practice name");
    await afterLoadsSettle(page, "/api/config/practice", async () => {   // ALV-N028 R9 (F2): a second dev-mode load reset the edit below
      await page.goto("/admin/configuration");
      await expect(name).toBeVisible();
    });
    await expect(name).toHaveValue("E2E Dental"); // saved by the previous test
    await name.fill("E2E Dental - unsaved edit");

    const dialogs: string[] = [];
    page.once("dialog", (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss(); // refuse to discard
    });
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Dashboard" }).click();
    await expect.poll(() => dialogs.length).toBe(1);
    expect(dialogs[0]).toMatch(/unsaved changes/i);
    await expect(page).toHaveURL(/\/admin\/configuration$/);
    await expect(name).toHaveValue("E2E Dental - unsaved edit");

    page.once("dialog", (dialog) => void dialog.accept()); // now agree to discard
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Dashboard" }).click();
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  });

  // ALV-N027 S3-11 (Amendment A4 R03, F5, rows 49-50; owner 2026-11-29): a disposable staff member with its own login (never the signed-in administrator,
  // the Deployment Administrator, the Practice Owner or the last administrator) is inactivated through the shared confirmation dialog, which says the login is
  // disabled too; then the login is unlinked through its dialog. The end state is read from the screen and from the normal users API, not from the dialogs closing.
  test("a staff member's inactivation confirms in the shared dialog and disables the login; unlinking the login works through its dialog", async () => {
    const leaver = `leaver-${Date.now()}`;
    await page.goto("/admin/configuration");
    await page.getByRole("tab", { name: "Staff" }).click();
    await page.getByRole("button", { name: "Add staff member" }).click();
    await fillStaffNames(page, "E2E Leaver");   // ALV-N035: separate names and phone
    await page.getByLabel("Username").fill(leaver);
    await page.getByLabel("Role").selectOption("Hygienist");
    await page.getByRole("button", { name: "Add staff member" }).last().click();
    await page.getByRole("button", { name: "Done, hide the password" }).click();
    const leaverRow = page.getByRole("row").filter({ hasText: "E2E Leaver" });
    await expect(leaverRow).toContainText("Has a login");
    const usersNow = async () => ((await (await page.request.get("/api/auth/users")).json()) as { username: string; isDisabled: boolean; linkedStaffDisplayName?: string | null; linkedStaffIsActive?: boolean | null }[]).find((u) => u.username === leaver)!;
    expect(await usersNow()).toMatchObject({ isDisabled: false, linkedStaffDisplayName: "E2E Leaver", linkedStaffIsActive: true });

    // 1-3: Inactivate opens the shared confirmation dialog, which says the login is disabled too; confirming inactivates the profile and disables the login
    await page.getByRole("button", { name: "Deactivate E2E Leaver" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Deactivate E2E Leaver?" });
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText("also disables their login (has a login) and signs them out everywhere");
    await expect(confirm.getByRole("button", { name: "Keep active" })).toBeFocused();                 // the safe answer has the first focus
    await confirm.getByRole("button", { name: "Deactivate and disable login" }).click();
    await expect(page.getByText("Deactivated the staff member.")).toBeVisible();
    await expect(confirm).toHaveCount(0);
    await page.getByLabel("Show inactive").check();
    await expect(leaverRow).toContainText("Inactive");
    expect(await usersNow()).toMatchObject({ isDisabled: true, linkedStaffIsActive: false });          // the login is disabled (normal API response)

    // 4-5: Unlink opens its dialog (a reason is required, as before) and succeeds; the record then has no login
    await page.getByRole("button", { name: "Unlink login from E2E Leaver" }).click();
    const unlink = page.getByRole("dialog", { name: "Unlink login from E2E Leaver" });
    await expect(unlink).toBeVisible();
    await unlink.getByRole("button", { name: "Unlink", exact: true }).click();
    await expect(unlink.getByRole("alert")).toContainText("Say why the login is being unlinked.");
    await unlink.getByLabel("Reason").fill("Left the practice; the login is kept disabled for the record.");
    await unlink.getByRole("button", { name: "Unlink", exact: true }).click();
    await expect(page.getByText("Unlinked the login from E2E Leaver.")).toBeVisible();
    await expect(unlink).toHaveCount(0);
    await expect(leaverRow).toContainText("Legacy record without a login");
    const after = await usersNow();
    expect(after.isDisabled).toBe(true);                                                                // still disabled
    expect(after.linkedStaffDisplayName ?? null).toBeNull();                                            // no longer linked to the staff record
  });

  // ---------- ALV-N004: encrypted backup, verification, and restore into an isolated target ----------

  test("backup & recovery: set up the recovery key, run a real backup, and restore it into an isolated target", async () => {
    test.setTimeout(90_000); // the default 30 s test budget must also cover a slow server-side key generation (see the bounded wait below)
    await page.goto("/admin/backup");
    await expect(page.getByRole("heading", { name: "Backup & recovery" })).toBeVisible();
    await expect(page.getByText("No recovery key is set up")).toBeVisible();
    await expect(page.getByRole("button", { name: "Run backup now" })).toBeDisabled();

    // ALV-N027 S3-11 (A4 F5 part 15, row 81; owner 2026-11-30): the recovery key in one modal dialog with two steps. Hard (business): a wrong password
    // creates no key; the key is shown once and Escape never takes it away; Done clears it. Soft (A4 presentation, recorded on the unchanged product): the
    // modal dialog, the refusal said inside with the password cleared and focused, Escape with a typed password asking, the "Your recovery key" heading
    // focused, focus back on the opener after Done. The key and the passphrase are checked by pattern only and never printed; no screenshot while shown.
    const a4: Record<string, unknown> = {};
    const keyConfigured = async () => ((await (await page.request.get("/api/backup/status")).json()) as { settings: { recoveryKeyConfigured: boolean } }).settings.recoveryKeyConfigured;

    // Recovery key: shown once, acknowledged, then gone from the screen.
    const keyOpener = page.getByRole("button", { name: "Set up recovery key" });
    await keyOpener.click();
    await expect(page.getByLabel("Recovery passphrase")).toHaveCount(0); // the server generates the passphrase; the user never chooses a weak one
    const keyDialog = page.getByRole("dialog", { name: "Set up recovery key" });
    a4.keyModal = (await keyDialog.count()) === 1 && (await keyDialog.getAttribute("aria-modal")) === "true";
    expect.soft(a4.keyModal, "the recovery key setup is a modal dialog").toBe(true);
    const keyPassword = page.getByLabel("Your current password");
    await keyPassword.fill("not-the-admin-password");
    await page.getByRole("button", { name: "Create recovery key" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Your current password was not accepted." })).toBeVisible();
    expect(await keyConfigured()).toBe(false);                                                 // a wrong password creates no key
    a4.keyRefusalInside = (await keyDialog.getByText("Your current password was not accepted.").count()) === 1;
    expect.soft(a4.keyRefusalInside, "the refusal is said inside the dialog").toBe(true);
    a4.keyPasswordCleared = (await keyPassword.inputValue()) === "";
    expect.soft(a4.keyPasswordCleared, "a refused password is cleared").toBe(true);
    a4.keyPasswordFocused = await expect(keyPassword).toBeFocused({ timeout: 3000 }).then(() => true, () => false);
    expect.soft(a4.keyPasswordFocused, "focus is back on the password").toBe(true);
    await keyPassword.fill("typed-before-escape");
    await page.keyboard.press("Escape");
    a4.keyEscapeAsks = (await page.getByRole("button", { name: "Keep editing" }).count()) === 1;
    expect.soft(a4.keyEscapeAsks, "Escape with a typed password asks first").toBe(true);
    if (a4.keyEscapeAsks) await page.getByRole("button", { name: "Keep editing" }).click();
    a4.keyKept = (await keyPassword.count()) === 1 && (await keyPassword.inputValue()) === "typed-before-escape";
    expect.soft(a4.keyKept, "Keep editing keeps the typed password").toBe(true);
    if ((await keyPassword.count()) === 0) await keyOpener.click();
    await keyPassword.fill("admin-password-1!");
    await page.getByRole("button", { name: "Create recovery key" }).click();
    const keyBox = page.getByLabel("Recovery key file contents");
    // Gate B stabilization (review condition on the ALV-N004 R06 / Gate B reviews): the key box appears only after the SERVER has generated an RSA-3072
    // OpenPGP key, whose time varies. Measured on this machine against the real API (18 samples idle: 0.7-4.6 s, three above 4.3 s; 18 samples under CPU load:
    // 2.0-6.6 s, two above 5 s) and the 5 s default assertion timeout failed this exact step in 5 of 6 loaded runs. 30 s is 4.5x the worst measured latency and
    // still bounds a genuinely stuck request; the expectation passes the moment the box appears.
    await expect(keyBox).toBeVisible({ timeout: 30_000 });
    const recoveryKey = await keyBox.inputValue();
    expect(recoveryKey).toContain("BEGIN PGP PRIVATE KEY BLOCK"); // a standard OpenPGP key block, restorable with stock tooling
    const passphrase = await page.getByLabel("Recovery passphrase (generated)").inputValue();
    expect(passphrase.length).toBeGreaterThanOrEqual(24);
    const shownDialog = page.getByRole("dialog", { name: "Your recovery key" });
    a4.keyShownModal = (await shownDialog.count()) === 1 && (await shownDialog.getAttribute("aria-modal")) === "true";
    expect.soft(a4.keyShownModal, "the key is shown in the modal dialog 'Your recovery key'").toBe(true);
    a4.keyHeadingFocused = await expect(page.getByRole("heading", { name: "Your recovery key" })).toBeFocused({ timeout: 3000 }).then(() => true, () => false);
    expect.soft(a4.keyHeadingFocused, "focus is on the 'Your recovery key' heading").toBe(true);
    await page.keyboard.press("Escape");
    await expect(keyBox).toBeVisible();                                                        // Escape never takes the one-time key away
    expect((await keyBox.inputValue()).length).toBe(recoveryKey.length);
    await page.getByLabel(/I have stored the recovery key file/).check();
    await page.getByRole("button", { name: /Done - clear the key/ }).click();
    await expect(keyBox).toHaveCount(0);
    await expect(page.getByText("No recovery key is set up")).toHaveCount(0);
    a4.keyDoneFocus = await expect(page.getByRole("button", { name: "Replace recovery key" })).toBeFocused({ timeout: 3000 }).then(() => true, () => false);
    expect.soft(a4.keyDoneFocus, "after Done focus is on the opener (now Replace recovery key)").toBe(true);

    // A real SQL Server backup of the real database, encrypted to the recovery key.
    await page.getByRole("button", { name: "Run backup now" }).click();
    await expect(page.getByText("Backup completed.", { exact: true })).toBeVisible();   // U-042: the notification, not the "The backup completed." status line ALV-N026 S3 added
    const historyRow = page.getByRole("row").filter({ hasText: "Manual" }).first();
    await expect(historyRow).toContainText("Succeeded");
    await expect(historyRow).toContainText("File hash verified only"); // backed up != proven restorable
    await expect(historyRow).toContainText("Database, Deployment settings, Documents, Sign-in backgrounds, Encryption keys");   // ALV-N020-C01 added the loginBackgrounds class
    await expect(page.getByLabel("Asset coverage")).toContainText("includes every managed asset class");

    // The restore wizard: explicit recovery material, compatibility checks, then an ISOLATED restore.
    await historyRow.getByRole("button", { name: /Verify or restore/ }).click();
    const wizard = page.getByRole("region", { name: "Restore wizard" })   /* ALV-N027 F6 row 82: the wizard is its own page; Close returns to /admin/backup */;
    await expect(wizard).toContainText("never overwrites your live data");
    await wizard.getByLabel("Or paste the key file contents").fill(recoveryKey);
    await wizard.getByLabel("Recovery passphrase").fill(passphrase);
    await wizard.getByLabel("Your current password").fill("admin-password-1!");
    await wizard.getByRole("button", { name: "Check compatibility and recovery material" }).click();
    await expect(wizard).toContainText("The recovery key and passphrase match this backup.");
    await wizard.getByLabel(/I understand a restore drill creates a new isolated database/).check();
    await wizard.getByRole("button", { name: "Restore into an isolated target" }).click();
    await expect(wizard.getByText("Restore drill succeeded")).toBeVisible({ timeout: 120_000 });
    await expect(wizard).toContainText("AlveraRestore_");
    await expect(wizard).toContainText("Your live data was not touched");
    await wizard.getByRole("button", { name: "Close" }).click();
    await expect(page).toHaveURL(/\/admin\/backup$/);   // ALV-N027 F6 row 82: Close returns to the Backup & recovery page

    // The drill counts as full verification; the isolated copy can then be removed (with the password).
    await expect(page.getByRole("row").filter({ hasText: "Manual" }).first()).toContainText("Fully verified (restorable)");
    // ALV-N027 S3-11 (A4 F5 part 15, row 83; owner 2026-11-30): removing the isolated target in a modal dialog. Hard (business): a wrong password drops
    // nothing (the drill still lists its target); the correct one removes it once. Soft (A4 presentation): the row action named by the drill's start time, the
    // modal dialog naming the database it drops, the refusal said inside with the password cleared and focused, Escape asking, focus on "Restore drills".
    const drillsSection = page.getByRole("region", { name: "Restore drills" });
    const removeTarget = drillsSection.getByRole("button", { name: /^(Remove target…|Remove restored copy from drill started .+)$/ });
    await expect(removeTarget).toHaveCount(1);
    a4.targetNamed = /^Remove restored copy from drill started \d{1,2} [A-Z][a-z]{2} \d{4} at \d{1,2}:\d{2} [AP]M$/.test((await removeTarget.getAttribute("aria-label")) ?? (await removeTarget.textContent()) ?? "");
    expect.soft(a4.targetNamed, "the row action is named by the drill's displayed start time").toBe(true);
    await removeTarget.click();
    const targetDialog = page.getByRole("alertdialog", { name: /^Remove the restored copy from the drill started / });
    a4.targetModal = (await targetDialog.count()) === 1 && (await targetDialog.getAttribute("aria-modal")) === "true"
      && /This permanently drops database AlveraRestore_[0-9a-f]{32}\./.test((await targetDialog.textContent()) ?? "");
    expect.soft(a4.targetModal, "a modal dialog naming the drill and the exact database it drops").toBe(true);
    const targetPassword = page.getByLabel("Your current password");
    await targetPassword.fill("not-the-admin-password");
    await page.getByRole("button", { name: "Remove the restored copy" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Your current password was not accepted." })).toBeVisible();
    const drillsNow = (await (await page.request.get("/api/backup/restore-drills?take=50")).json()) as { outcome: string; targetRemoved: boolean }[];
    expect(drillsNow.filter((d) => d.outcome === "Succeeded" && !d.targetRemoved)).toHaveLength(1);   // a wrong password dropped nothing
    a4.targetRefusalInside = (await targetDialog.getByText("Your current password was not accepted.").count()) === 1;
    expect.soft(a4.targetRefusalInside, "the refusal is said inside the dialog").toBe(true);
    a4.targetPasswordCleared = (await targetPassword.inputValue()) === "";
    expect.soft(a4.targetPasswordCleared, "a refused password is cleared").toBe(true);
    a4.targetPasswordFocused = await expect(targetPassword).toBeFocused({ timeout: 3000 }).then(() => true, () => false);
    expect.soft(a4.targetPasswordFocused, "focus is back on the password").toBe(true);
    await targetPassword.fill("typed-before-escape");
    await page.keyboard.press("Escape");
    a4.targetEscapeAsks = (await page.getByRole("button", { name: "Keep editing" }).count()) === 1;
    expect.soft(a4.targetEscapeAsks, "Escape with a typed password asks first").toBe(true);
    if (a4.targetEscapeAsks) await page.getByRole("button", { name: "Keep editing" }).click();
    await targetPassword.fill("admin-password-1!");
    await page.getByRole("button", { name: "Remove the restored copy" }).click();
    await expect(page.getByText("The isolated restore target was removed.")).toBeVisible();
    a4.targetDoneFocus = await expect(drillsSection.getByRole("heading", { name: "Restore drills" })).toBeFocused({ timeout: 3000 }).then(() => true, () => false);
    expect.soft(a4.targetDoneFocus, "after the removal focus is on the 'Restore drills' heading").toBe(true);
    console.log(`BACKUP DIALOGS outcome ${JSON.stringify(a4)}`);

    // Disaster recovery: the retained file is discoverable and restorable WITHOUT using the backup history at all.
    const archivePanel = page.getByRole("region", { name: "Recover from a retained backup file" });
    await expect(archivePanel).toContainText(".abk");
    await archivePanel.getByRole("button", { name: /Restore from dentalkeep-backup-/ }).first().click();
    const archiveWizard = page.getByRole("region", { name: "Restore wizard" })   /* ALV-N027 F6 row 82: the wizard is its own page; Close returns to /admin/backup */;
    await expect(archiveWizard).toContainText("retained backup file");
    await archiveWizard.getByLabel("Or paste the key file contents").fill(recoveryKey);
    await archiveWizard.getByLabel("Recovery passphrase").fill(passphrase);
    await archiveWizard.getByLabel("Your current password").fill("admin-password-1!");
    await archiveWizard.getByRole("button", { name: "Check compatibility and recovery material" }).click();
    await expect(archiveWizard).toContainText("The backup file is present.");
    await expect(archiveWizard.getByRole("button", { name: /Verify only/ })).toHaveCount(0);
    await archiveWizard.getByLabel(/I understand a restore drill creates a new isolated database/).check();
    await archiveWizard.getByRole("button", { name: "Restore into an isolated target" }).click();
    await expect(archiveWizard.getByText("Restore drill succeeded")).toBeVisible({ timeout: 120_000 });
    await expect(archiveWizard).toContainText("deployment settings the data was created under");
    await archiveWizard.getByRole("button", { name: "Close" }).click();
    await expect(page).toHaveURL(/\/admin\/backup$/);   // ALV-N027 F6 row 82: Close returns to the Backup & recovery page

    // This walkthrough owns the second isolated copy too: it removes it the same way as the first, so a run leaves no AlveraRestore_ database behind (TESTSPEED-P2 Gate 2 review).
    // ALV-N027 F5 part 15 (row 83, test-only repair): the archive drill's row is found by its displayed target database, then its action by the name pattern
    // (no first(), fixed ordinal or exact time: the ordinal can change once another row is removed); the password goes into the dialog.
    const archiveDrill = ((await (await page.request.get("/api/backup/restore-drills?take=50")).json()) as { sourceKind: string; targetRemoved: boolean; targetDatabase: string | null }[])
      .find((d) => d.sourceKind === "Archive" && !d.targetRemoved);
    expect(archiveDrill?.targetDatabase).toMatch(/^AlveraRestore_[0-9a-f]{32}$/);
    const archiveRow = page.getByRole("region", { name: "Restore drills" }).getByRole("row").filter({ hasText: archiveDrill!.targetDatabase! });
    await archiveRow.getByRole("button", { name: /^Remove restored copy from drill started / }).click();
    const archiveRemoval = page.getByRole("alertdialog", { name: /^Remove the restored copy from the drill started / });
    await expect(archiveRemoval).toContainText(`This permanently drops database ${archiveDrill!.targetDatabase}.`);
    await archiveRemoval.getByLabel("Your current password").fill("admin-password-1!");
    await archiveRemoval.getByRole("button", { name: "Remove the restored copy" }).click();
    await expect(page.getByRole("cell", { name: "removed", exact: true })).toHaveCount(2);   // BOTH drills now show their target as removed (the toast text alone is still on the page from the first removal)

    // Audited through the shared audit path.
    await page.goto("/admin/audit-log");
    for (const eventType of ["RecoveryKeyConfigured", "BackupCreated", "RestoreDrillCompleted", "RestoreTargetRemoved"])
      await expect(page.getByRole("row").filter({ hasText: eventType }).first()).toBeVisible();
  });


  // ---------- ALV-N009: authorization-aware navigation, session UX, identity context ----------

  test("a caller without ManageUsers/ViewPermissionMatrix never sees those nav links and is denied the pages directly, against the real API", async () => {
    // Create and sign in as a limited-permission (Dentist) user, while still holding the admin's
    // authenticated session/CSRF token from the tests above.
    const csrfResponse = await page.request.get("/api/auth/csrf-token");
    const { token: csrf } = await csrfResponse.json();
    const limitedUsername = `dentist-${Date.now()}`;
    const registerResponse = await createAccount(page.request, { username: limitedUsername, password: "dentist-password-1!", role: "Unassigned" });   // ALV-N030: test fixture
    expect(registerResponse.ok()).toBeTruthy();
    const { id: limitedUserId } = await registerResponse.json();
    const roleResponse = await page.request.put(`/api/auth/${limitedUserId}/role`, {
      headers: { "X-CSRF-Token": csrf },
      data: { role: "Dentist" },
    });
    expect(roleResponse.ok()).toBeTruthy();
    const enableResponse = await page.request.put(`/api/auth/${limitedUserId}/enabled`, {
      headers: { "X-CSRF-Token": csrf },
      data: { enabled: true },
    });
    expect(enableResponse.ok()).toBeTruthy();

    await context.clearCookies();
    await page.goto("/login");
    await page.getByLabel("Username").fill(limitedUsername);
    await page.getByLabel("Password").fill("dentist-password-1!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

    // Real server-derived nav filtering, not a hard-coded client assumption: this account holds
    // neither ManageUsers, ViewPermissionMatrix, nor ViewAuditLog, so none of those links render.
    await expect(page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Security administration", includeHidden: true })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Permission matrix", includeHidden: true })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Audit log", includeHidden: true })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Practice configuration", includeHidden: true })).toHaveCount(0); // ALV-N003
    await expect(page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Backup & recovery", includeHidden: true })).toHaveCount(0); // ALV-N004

    // Direct URL to each hidden route is still denied server-authoritatively - the client-side
    // guard shows permission-denied before the page's own protected data fetch even starts, and
    // the server itself would reject the underlying API calls regardless of what the client shows.
    await page.goto("/admin/users");
    await expect(page.getByText(/don't have permission/i)).toBeVisible();
    await page.goto("/admin/permissions");
    await expect(page.getByText(/don't have permission/i)).toBeVisible();
    await page.goto("/admin/audit-log");
    await expect(page.getByText(/don't have permission/i)).toBeVisible();
    await page.goto("/admin/configuration"); // ALV-N003: the same guard protects the configuration hub
    await expect(page.getByText(/don't have permission/i)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Practice configuration" })).toHaveCount(0);
    await page.goto("/admin/backup"); // ALV-N004
    await expect(page.getByText(/don't have permission/i)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Backup & recovery" })).toHaveCount(0);
  });

  test("the account menu shows the signed-in identity, and sign-out clears the session so protected routes are denied again", async () => {
    await page.goto("/");
    await expect(page.getByText("Dentist", { exact: true })).toBeVisible(); // role, shown in the sidebar account area

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

    // UI-state clearing: a direct URL to a protected route after sign-out is denied again, not
    // served from any stale client-held state.
    // ALV-N020 (F-007): a fresh page load after an explicit sign-out has no ended session in it, so the sign-in page is neutral (no "session expired").
    await page.goto("/admin/users");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page.getByText(/your session expired/i)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Security administration" })).toHaveCount(0);
  });
  /**
   * ALV-N027 S3-11 (A4 R03 F6, row 82; Addendum 01 approved 2026-11-30): the restore wizard on its own page, /admin/backup/restore?backupId= or ?archiveRef=.
   * Hard checks are business facts: nothing in this scenario starts a restore drill or a verification. Soft checks record the A4 differences (the URL, a
   * refresh reloading the source, the invalid-source page, focus on return, the new source endpoint, 375 px).
   */
  test("RESTORE PAGE: the wizard is its own page; refresh reloads the source; invalid sources start nothing; focus returns to the opener", async ({ browser }: { browser: Browser }) => {
    // runs last (a soft difference fails a serial test and would skip those after it); the shared page is signed out by then, so this scenario uses its own
    // context and a second administrator, created and signed in exactly as the first one; the backup and the retained file from the backup test are reused
    const ownContext = await browser.newContext();
    const page = await ownContext.newPage();
    const restoreAdmin = `admin2-${Date.now()}`;
    expect((await createAccount(page.request, { username: restoreAdmin, password: "admin-password-1!", role: "Admin" })).ok()).toBeTruthy();
    await page.goto("/login");
    await page.getByLabel("Username").fill(restoreAdmin);
    await page.getByLabel("Password").fill("admin-password-1!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    const outcome: Record<string, unknown> = {};
    const drills = async () => ((await (await page.request.get("/api/backup/restore-drills?take=200")).json()) as unknown[]).length;
    const before = await drills();
    const backupId = ((await (await page.request.get("/api/backup/history?take=50")).json()) as { id: string; kind: string; status: string }[])
      .find((r) => r.kind === "Manual" && r.status === "Succeeded")!.id;

    // 1. From the history row: its own address, reloadable
    await page.goto("/admin/backup");
    const historyRow = page.getByRole("row").filter({ hasText: "Manual" }).first();
    const opener = historyRow.getByRole("button", { name: /Verify or restore/ });
    await opener.click();
    const url = new URL(page.url());
    outcome.ownUrl = url.pathname === "/admin/backup/restore" && [...url.searchParams.keys()].join(",") === "backupId" && url.searchParams.get("backupId") === backupId;
    expect.soft(outcome.ownUrl, "the wizard opens /admin/backup/restore?backupId={id}").toBe(true);
    if (outcome.ownUrl) {
      await page.reload();
      outcome.refresh = await page.getByRole("heading", { name: /Restore wizard - backup of / }).waitFor({ timeout: 5000 }).then(() => true, () => false);
      expect.soft(outcome.refresh, "a refresh reloads the backup source").toBe(true);
      await page.getByRole("button", { name: "Cancel" }).click();
      const back = page.getByRole("row").filter({ hasText: "Manual" }).first().getByRole("button", { name: /Verify or restore/ });
      await expect(back).toBeVisible();
      outcome.cancelFocus = await expect(back).toBeFocused().then(() => true, () => false);
      expect.soft(outcome.cancelFocus, "Cancel returns to /admin/backup with focus on the row's action").toBe(true);
    }

    // 2. The source endpoint: minimal, not cached
    const src = await page.request.get(`/api/backup/backups/${backupId}`);
    outcome.sourceEndpoint = src.status() === 200 && src.headers()["cache-control"] === "no-store"
      && JSON.stringify(Object.keys(await src.json()).sort()) === JSON.stringify(["completedAtUtc", "id", "kind", "restoreProven", "startedAtUtc", "status", "verificationStatus"]);
    expect.soft(outcome.sourceEndpoint, "GET /api/backup/backups/{id}: 200, no-store, exactly the minimal fields").toBe(true);

    // 3. Invalid and unknown sources: an explanation, nothing started
    for (const [name, query] of [["duplicate", `backupId=${backupId}&backupId=${backupId}`], ["both", `backupId=${backupId}&archiveRef=x`], ["neither", ""],
      ["malformed", "backupId=not-a-guid"], ["unknown", "backupId=00000000-0000-0000-0000-000000000001"]] as const) {
      await page.goto(`/admin/backup/restore${query ? `?${query}` : ""}`);
      const shown = await page.getByText(/not available|cannot be restored from|not a valid/i).first().waitFor({ timeout: 5000 }).then(() => true, () => false);
      outcome[`invalid_${name}`] = shown && (await page.getByLabel("Recovery passphrase").count()) === 0;
      expect.soft(outcome[`invalid_${name}`], `${name}: the source is explained as unavailable and no wizard is offered`).toBe(true);
    }

    // 4. From a retained archive: its own address; Cancel returns focus to its action
    await page.goto("/admin/backup");
    const archiveOpener = page.getByRole("region", { name: "Recover from a retained backup file" }).getByRole("button", { name: /Restore from dentalkeep-backup-/ }).first();
    const archiveName = (await archiveOpener.getAttribute("aria-label"))!;   // its accessible name, "Restore from {file name}"
    await archiveOpener.click();
    const aUrl = new URL(page.url());
    outcome.archiveUrl = aUrl.pathname === "/admin/backup/restore" && [...aUrl.searchParams.keys()].join(",") === "archiveRef";
    expect.soft(outcome.archiveUrl, "the archive wizard opens /admin/backup/restore?archiveRef={ref}").toBe(true);
    if (outcome.archiveUrl) {
      await page.reload();
      outcome.archiveRefresh = await page.getByRole("heading", { name: /Restore wizard - retained backup file / }).waitFor({ timeout: 5000 }).then(() => true, () => false);
      expect.soft(outcome.archiveRefresh, "a refresh reloads the archive source").toBe(true);
      await page.getByRole("button", { name: "Cancel" }).click();
      const back = page.getByRole("region", { name: "Recover from a retained backup file" }).getByRole("button", { name: archiveName, exact: true });
      await expect(back).toBeVisible();
      outcome.archiveCancelFocus = await expect(back).toBeFocused().then(() => true, () => false);
      expect.soft(outcome.archiveCancelFocus, "Cancel returns focus to the archive's action").toBe(true);
    } else {
      await page.getByRole("button", { name: "Cancel" }).click();
    }

    // 5. 375 px: no horizontal scroll on the wizard page
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(`/admin/backup/restore?backupId=${backupId}`);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    outcome.narrow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect.soft(outcome.narrow, "no horizontal scroll at 375 px").toBe(true);
    await page.setViewportSize({ width: 1280, height: 720 });

    expect(await drills(), "nothing in this scenario started a restore drill").toBe(before);
    console.log(`RESTORE PAGE outcome ${JSON.stringify(outcome)}`);
    await ownContext.close();
  });

  /**
   * ALV-N027 slice 6 Part C (F-025, O-E6b, F-026 / N27-7; owner Go 2026-12-03). Runs last, in its own context with its own administrator (a soft difference fails
   * a serial test and would skip those after it); it reuses Dr. E2E, the provider the configuration test created. Hard checks are business facts (the blocks are
   * saved; nothing is saved from an invalid row); soft checks record the Part C differences on the unchanged product.
   */
  test("PART C: a row error shows as the row changes and Save waits for valid rows; the preview shows blocked time today through day 13, labels and local times only", async ({ browser }: { browser: Browser }) => {
    const ownContext = await browser.newContext();
    const page = await ownContext.newPage();
    const partCAdmin = `admin3-${Date.now()}`;
    expect((await createAccount(page.request, { username: partCAdmin, password: "admin-password-1!", role: "Admin" })).ok()).toBeTruthy();
    await page.goto("/login");
    await page.getByLabel("Username").fill(partCAdmin);
    await page.getByLabel("Password").fill("admin-password-1!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    const partC: Record<string, unknown> = {};
    const puts: string[] = [];
    page.on("request", (r) => { if (r.method() === "PUT" && r.url().includes("/availability")) puts.push(r.url()); });

    await page.goto("/admin/configuration?tab=availability");
    await page.getByLabel("Provider", { exact: true }).selectOption({ label: "Dr. E2E - General Dentistry" });
    await expect(page.getByLabel("End time for window 1")).toHaveValue("17:00");
    await page.getByRole("button", { name: "Add window" }).click();
    const end2 = page.getByLabel("End time for window 2");
    await end2.fill("08:00");
    partC.errorWhileTyping = await page.getByText("A window must end after it starts.").isVisible();
    expect.soft(partC.errorWhileTyping, "the row error shows as the row changes").toBe(true);
    partC.saveDisabledWhileInvalid = await page.getByRole("button", { name: "Save weekly hours" }).isDisabled();
    expect.soft(partC.saveDisabledWhileInvalid, "Save is disabled while a row is invalid").toBe(true);
    await end2.fill("17:00");
    await page.getByRole("button", { name: "Remove window 2" }).click();
    partC.errorGoneAfterRevert = (await page.getByText("A window must end after it starts.").count()) === 0;
    expect.soft(partC.errorGoneAfterRevert, "the row error leaves when the rows are back to valid").toBe(true);
    await expect(page.getByRole("button", { name: "Save weekly hours" })).toBeDisabled();   // back to the saved hours: nothing to save
    expect(puts, "nothing was saved from the invalid rows").toEqual([]);

    const mdy = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;   // ALV-N027 slice 8 step 5: a day as the screens show it (the practice date format, default MDY); inputs stay ISO
    const practiceDate = (offsetDays: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date(Date.now() + offsetDays * 86_400_000));
    const addBlock = async (day: string, label: string) => {
      await page.getByRole("button", { name: "Add blocked time" }).click();
      const form = page.getByRole("form", { name: "Add blocked time" });
      await form.getByLabel("Blocked from").fill(`${day}T12:00`);
      await form.getByLabel("Blocked until").fill(`${day}T13:00`);
      await form.getByLabel("Shown on the calendar as *").selectOption({ label });
      await form.getByLabel(/Private reason/).fill("Private E2E reason");
      await form.getByRole("button", { name: "Add blocked time" }).click();
      await expect(page.getByRole("cell", { name: new RegExp(`^${mdy(day)} 12:00`) })).toBeVisible();   // business: the block was saved (shown in the practice date format, default MDY, since ALV-N027 slice 8)
    };
    const inside = practiceDate(13), outside = practiceDate(14);   // day 13 is the last shown, day 14 the first not shown
    await addBlock(inside, "Meeting");
    await addBlock(outside, "Training");

    await page.getByRole("tab", { name: "Scheduling preview" }).click();
    await expect(page.getByText(/Dr\. E2E/).first()).toBeVisible();
    // the blocked time is a second read: wait (bounded) for its note; on the unchanged product it never comes, and the soft checks below record that
    await page.getByText(/^Blocked time is shown for 14 days/).waitFor({ timeout: 5_000 }).catch(() => undefined);
    partC.previewShowsBlock = await page.getByText(`${mdy(inside)} 12:00-13:00 Meeting`).isVisible();   // ALV-N027 slice 8 step 5 (R14): MDY
    expect.soft(partC.previewShowsBlock, "the preview shows blocked time within the 14 practice days, with label and local times").toBe(true);
    partC.previewOmitsLater = (await page.getByText(`${mdy(outside)} 12:00-13:00 Training`).count()) === 0;   // R14: the full Training line, as it would read if shown, is absent
    expect.soft(partC.previewOmitsLater, "blocked time after day 13 is not shown").toBe(true);
    partC.previewOmitsReason = (await page.getByText("Private E2E reason").count()) === 0;
    expect.soft(partC.previewOmitsReason, "the private reason is never shown in the preview").toBe(true);
    console.log(`PART C AUTH ${JSON.stringify(partC)}`);
    await ownContext.close();
  });
});

/** RFC 6238 TOTP, computed independently of the application's own Otp.NET-backed implementation -
 *  proves interoperability rather than the app merely agreeing with itself. No network call. */
async function computeTotp(base32Secret: string): Promise<string> {
  const key = base32Decode(base32Secret);
  const counter = Math.floor(Date.now() / 1000 / 30);
  const counterBytes = new Uint8Array(8);
  let c = BigInt(counter);
  for (let i = 7; i >= 0; i--) {
    counterBytes[i] = Number(c & 0xffn);
    c >>= 8n;
  }
  const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const hmac = new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, counterBytes));
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binCode =
    ((hmac[offset] & 0x7f) << 24) | ((hmac[offset + 1] & 0xff) << 16) | ((hmac[offset + 2] & 0xff) << 8) | (hmac[offset + 3] & 0xff);
  return String(binCode % 1_000_000).padStart(6, "0");
}

function base32Decode(input: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of input.toUpperCase()) {
    const idx = alphabet.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes);
}
