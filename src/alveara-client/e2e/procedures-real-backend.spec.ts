import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { sqlServer } from "./support/sqlServer";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openMenuGroupOf } from "./support/shellMenu";
import { createAccount } from "./support/testAccounts";

// ALV-N005 demo, un-mocked: a real Chromium against the real Vite proxy -> real Alveara.Api -> real SQL Server.
// Excluded from the default mocked run (playwright.config.ts) and run with playwright.procedures.config.ts against an API the caller started (see docs/testing/REAL_BACKEND_E2E.md).
// It walks the acceptance items as a billing person would: add a procedure with a code, description, category, applicability and fee; see a wrong entry refused beside its field with what was typed kept;
// change a fee (a new version - the old fee stays readable); inactivate with a reason and reactivate; see who did what in the history. A dentist can read but not change, a hygienist cannot see the catalog,
// and the API refuses what the screen does not offer (role matrix, CSRF, a stale version). STORY-014 adds the failure path: when the log cannot be written nothing is saved and billing is told so.

test.describe.configure({ mode: "serial" });

const OUT = process.env.PROCEDURES_E2E_OUT ?? path.join(process.cwd(), "procedures-e2e-out");
mkdirSync(OUT, { recursive: true });
const evidence: Record<string, unknown> = { axe: {} };
const shot = (page: Page, name: string) => page.screenshot({ path: path.join(OUT, name), fullPage: true });

const PASSWORD = "proc-pass-1!";
const sessions: Record<string, { context: BrowserContext; page: Page }> = {};
let adminContext: BrowserContext;
let admin: Page;
let stamp = 0;
let billingName = "";

const csrf = async (page: Page) => (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;

async function api(page: Page, method: "post" | "put" | "get", url: string, data?: unknown, withCsrf = true) {
  const headers = method === "get" || !withCsrf ? {} : { "X-CSRF-Token": await csrf(page) };
  const response = await page.request[method](url, method === "get" ? {} : { headers, data });
  return { status: response.status(), body: (await response.json().catch(() => ({}))) as any };
}

async function createUser(role: string, username: string): Promise<string> {
  const token = await csrf(admin);
  const reg = await createAccount(admin.request, { username, password: PASSWORD, role: "Unassigned" });
  expect(reg.ok(), `register ${role}`).toBeTruthy();
  const { id } = await reg.json();
  expect((await admin.request.put(`/api/auth/${id}/role`, { headers: { "X-CSRF-Token": token }, data: { role } })).ok()).toBeTruthy();
  expect((await admin.request.put(`/api/auth/${id}/enabled`, { headers: { "X-CSRF-Token": token }, data: { enabled: true } })).ok()).toBeTruthy();
  return id as string;
}

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

async function setTheme(page: Page, theme: "light" | "dark") {
  // ALV-N027 S3-11 (A4): with a modal side panel open the page behind it is inert and its theme switch cannot be clicked; the switch only sets data-theme on
  // <html> (what the styles read), so the same attribute is set directly. Every scan ends on light, so the app's own theme state stays in step.
  if ((await page.locator("[aria-modal='true']").count()) > 0) {
    await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await page.waitForTimeout(300);
    return;
  }
  await page.getByRole("button", { name: /Light|Dark/ }).waitFor();
  if ((await page.locator("html").getAttribute("data-theme")) !== theme) await page.getByRole("button", { name: /Light|Dark/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.waitForTimeout(300);
}

async function scanBothThemes(page: Page, label: string) {
  for (const theme of ["light", "dark"] as const) {
    await setTheme(page, theme);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const blocking = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
    (evidence.axe as Record<string, unknown>)[`${label}-${theme}`] = { blocking: blocking.length, violations: results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })) };
    expect(blocking.map((v) => `${v.id}:${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`), `${label} (${theme}): critical/serious axe violations`).toEqual([]);
  }
  await setTheme(page, "light");
}

const statusLine = (page: Page) => page.locator("p.alv-clinical__status");
const row = (page: Page, code: string) => page.getByRole("listitem").filter({ has: page.getByText(code, { exact: true }) });
const addForm = (page: Page) => page.getByRole("form", { name: "Add a procedure" });

async function gotoCatalog(page: Page) {
  await page.goto("/procedures");
  await expect(page.getByRole("heading", { name: "Procedures and fees" })).toBeVisible();
}

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  stamp = Date.now();
  adminContext = await browser.newContext();
  admin = await adminContext.newPage();
  expect((await createAccount(admin.request, { username: `admin-${stamp}`, password: "admin-password-1!", role: "Admin" })).ok()).toBeTruthy();
  await signIn(admin, `admin-${stamp}`, "admin-password-1!");
  for (const role of ["Billing", "Dentist", "Hygienist"]) {
    const userId = await createUser(role, `${role.toLowerCase()}-${stamp}`);
    if (role === "Billing") {
      billingName = `Beth Billing ${stamp}`;
      expect((await api(admin, "post", "/api/test-support/staff-profiles", { displayName: billingName, userAccountId: userId })).status).toBe(201);
    }
    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, `${role.toLowerCase()}-${stamp}`, PASSWORD);
    sessions[role] = { context, page };
  }
  evidence.stamp = stamp;
});

test.afterAll(async () => {
  writeFileSync(path.join(OUT, "procedures-evidence.json"), JSON.stringify(evidence, null, 2));
  for (const s of Object.values(sessions)) await s.context.close();
  await adminContext?.close();
});

test("billing finds the catalog in the navigation and adds a procedure with its fee", async () => {
  const page = sessions.Billing.page;
  await openMenuGroupOf(page, "Procedures & fees");                                                  // ALV-N039 R02: groups start closed
  await page.getByRole("link", { name: "Procedures & fees" }).click();
  await expect(page.getByRole("heading", { name: "Procedures and fees" })).toBeVisible();
  await expect(page.getByText("No procedures found")).toBeVisible();

  await page.getByRole("button", { name: "Add a procedure" }).click();
  await addForm(page).getByRole("button", { name: "Add procedure" }).click();
  await expect(addForm(page).getByText("A code is required.")).toBeVisible();
  await expect(addForm(page).getByText("A fee is required (enter 0 for no charge).")).toBeVisible();

  await addForm(page).getByLabel("Code", { exact: true }).fill("D1110");
  await addForm(page).getByLabel("Description").fill("Looks like a CDT code");
  await addForm(page).getByLabel("Category").selectOption("Preventive");
  await addForm(page).getByLabel("Applies to").selectOption("WholeMouth");
  await addForm(page).getByLabel("Fee (US dollars)").fill("95");
  await addForm(page).getByRole("button", { name: "Add procedure" }).click();
  await expect(addForm(page).getByText(/must not look like a CDT code/)).toBeVisible();      // the server's refusal, beside the field
  await expect(addForm(page).getByLabel("Description")).toHaveValue("Looks like a CDT code");   // what was typed is kept
  await shot(page, "01-wrong-entry-refused.png");

  await addForm(page).getByLabel("Code", { exact: true }).fill("CLEAN-1");
  await addForm(page).getByLabel("Description").fill("Adult cleaning");
  await addForm(page).getByRole("button", { name: "Add procedure" }).click();
  await expect(statusLine(page)).toContainText("CLEAN-1 added to the catalog.");
  await expect(row(page, "CLEAN-1")).toContainText("$95.00");
  await expect(row(page, "CLEAN-1")).toContainText("Active");
  await shot(page, "02-added.png");
  await scanBothThemes(page, "catalog");
});

test("a fee change is a new version: the old fee stays readable, and the history says who and why", async () => {
  const page = sessions.Billing.page;
  await gotoCatalog(page);
  await page.getByRole("button", { name: "Change procedure CLEAN-1" }).click();
  const form = page.getByRole("form", { name: "Change procedure CLEAN-1" });
  await form.getByLabel("Fee (US dollars)").fill("105.50");
  await form.getByRole("button", { name: "Save change" }).click();
  await expect(form.getByText("Say why.")).toBeVisible();
  await form.getByLabel("Why is this being changed?").fill("Annual fee review");
  await form.getByRole("button", { name: "Save change" }).click();
  await expect(statusLine(page)).toContainText("CLEAN-1 changed.");
  await expect(row(page, "CLEAN-1")).toContainText("$105.50");

  await row(page, "CLEAN-1").getByText("Fee and change history").click();
  const versions = page.getByRole("list", { name: "Versions of CLEAN-1" });
  await expect(versions).toContainText("Version 1: $95.00");
  await expect(versions).toContainText("Version 2: $105.50");
  await expect(versions).toContainText("Reason: Annual fee review");
  await expect(page.getByRole("list", { name: "Changes to CLEAN-1" })).toContainText(billingName);
  await shot(page, "03-fee-history.png");
  await scanBothThemes(page, "history");
});

test("inactivating needs a reason, removes it from planning, and reactivating restores it", async () => {
  const page = sessions.Billing.page;
  await gotoCatalog(page);
  await page.getByRole("button", { name: "Deactivate procedure CLEAN-1" }).click();
  const form = page.getByRole("dialog", { name: "Deactivate procedure CLEAN-1" }).getByRole("form", { name: "Deactivate procedure CLEAN-1" });   // ALV-N027 F5 (row 58): in a modal dialog
  await expect(form.getByRole("button", { name: "Deactivate procedure" })).toBeEnabled();
  await form.getByRole("button", { name: "Deactivate procedure" }).click();
  await expect(form.getByText("Say why.")).toBeVisible();
  await form.getByLabel("Why is CLEAN-1 being deactivated?").fill("No longer offered");
  await form.getByRole("button", { name: "Deactivate procedure" }).click();
  await expect(statusLine(page)).toContainText("CLEAN-1 deactivated.");
  await expect(page.getByRole("dialog", { name: "Deactivate procedure CLEAN-1" })).toHaveCount(0);   // closed after the save
  await expect(row(page, "CLEAN-1")).toContainText("Inactive");
  expect((await api(page, "get", "/api/procedures/active")).body).toEqual([]);

  await page.getByRole("button", { name: "Reactivate procedure CLEAN-1" }).click();
  await page.getByRole("dialog", { name: "Reactivate procedure CLEAN-1" }).getByRole("form", { name: "Reactivate procedure CLEAN-1" }).getByRole("button", { name: "Reactivate procedure" }).click();   // row 58: in a modal dialog
  await expect(statusLine(page)).toContainText("CLEAN-1 reactivated.");
  expect(((await api(page, "get", "/api/procedures/active")).body as any[]).map((p) => p.code)).toEqual(["CLEAN-1"]);
  await shot(page, "04-reactivated.png");
});

test("a dentist can read the catalog but is offered no way to change it", async () => {
  const page = sessions.Dentist.page;
  await gotoCatalog(page);
  await expect(row(page, "CLEAN-1")).toContainText("$105.50");
  await expect(page.getByRole("button", { name: "Add a procedure" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Change procedure|Deactivate procedure/ })).toHaveCount(0);
  await expect(statusLine(page)).toContainText("your role cannot change it");
  await shot(page, "05-dentist-read-only.png");
  await scanBothThemes(page, "read-only");
});

test("a hygienist has no catalog link and is told permission is needed at the address", async () => {
  const page = sessions.Hygienist.page;
  await expect(page.getByRole("link", { name: "Procedures & fees", includeHidden: true })).toHaveCount(0);
  await page.goto("/procedures");
  await expect(page.getByText(/permission/i).first()).toBeVisible();
  await shot(page, "06-hygienist-denied.png");
});

test("the API refuses what the screen does not offer", async () => {
  const dentist = sessions.Dentist.page;
  const hygienist = sessions.Hygienist.page;
  const billing = sessions.Billing.page;
  const list = (await api(billing, "get", "/api/procedures")).body as any[];
  const clean = list.find((p) => p.code === "CLEAN-1");

  expect((await api(dentist, "post", "/api/procedures", { codeSystem: "Local", code: "NOPE-1", description: "x", category: "Other", scope: "WholeMouth", fee: 1 })).status).toBe(403);
  expect((await api(hygienist, "get", "/api/procedures")).status).toBe(403);
  expect((await api(billing, "post", "/api/procedures", { codeSystem: "Local", code: "NOCSRF-1", description: "x", category: "Other", scope: "WholeMouth", fee: 1 }, false)).status).toBe(400);

  const revise = (fee: number, rowVersion: string) => api(billing, "post", `/api/procedures/${clean.id}/revise`, {
    codeSystem: "Local", code: "CLEAN-1", description: "Adult cleaning", category: "Preventive", scope: "WholeMouth", fee, reason: "Check", rowVersion });
  expect((await revise(110, clean.rowVersion)).status).toBe(200);
  expect((await revise(120, clean.rowVersion)).status).toBe(409);                      // the copy read before the change is stale
  const dup = await api(billing, "post", "/api/procedures", { codeSystem: "Local", code: "CLEAN-1", description: "Different", category: "Other", scope: "WholeMouth", fee: 1 });
  expect([dup.status, dup.body.error]).toEqual([409, "procedure_exists"]);
  const audit = (await api(admin, "get", "/api/auth/audit-log")).body as any;
  expect(JSON.stringify(audit)).toContain("ProcedureDefinition");
});

test("a CDT code must name the licensed source it came from: refused without one on screen and at the API, accepted with one", async () => {
  const page = sessions.Billing.page;
  const body = { codeSystem: "CDT", code: "D1110", description: "Practice wording for a cleaning", category: "Preventive", scope: "WholeMouth", fee: 95 };
  const refused = await api(page, "post", "/api/procedures", body);
  expect([refused.status, refused.body.error]).toEqual([400, "validation_failed"]);
  expect(refused.body.fieldErrors.sourceName).toContain("Name the source");

  await gotoCatalog(page);
  await page.getByRole("button", { name: "Add a procedure" }).click();
  await addForm(page).getByLabel("Code system").selectOption("CDT");
  await addForm(page).getByLabel("Code", { exact: true }).fill("D1110");
  await addForm(page).getByLabel("Description").fill("Practice wording for a cleaning");
  await addForm(page).getByLabel("Category").selectOption("Preventive");
  await addForm(page).getByLabel("Applies to").selectOption("WholeMouth");
  await addForm(page).getByLabel("Fee (US dollars)").fill("95");
  await addForm(page).getByRole("button", { name: "Add procedure" }).click();
  await expect(addForm(page).getByText("Name the source of this code set.")).toBeVisible();
  await shot(page, "07-cdt-needs-source.png");

  await addForm(page).getByLabel("Source of the code set").fill("Licensed code set held by the practice");
  await addForm(page).getByLabel("Edition or version (optional)").fill("2026");
  await addForm(page).getByRole("button", { name: "Add procedure" }).click();
  await expect(statusLine(page)).toContainText("D1110 added to the catalog.");
  await expect(row(page, "D1110")).toContainText("CDT code (Licensed code set held by the practice, 2026)");
  await shot(page, "08-cdt-added.png");
  await scanBothThemes(page, "cdt-added");
});

function sql(statement: string) {
  const db = process.env.E2E_DB_NAME;
  if (!db) throw new Error("E2E_DB_NAME must name the database the API is using (the failed-log demonstration needs it)");
  execFileSync("sqlcmd", ["-S", sqlServer, "-d", db, "-I", "-b", "-Q", statement], { stdio: "pipe" });
}

test("STORY-014 failure path: when the change cannot be logged nothing is saved and billing is told so, what was typed is kept, and the same save works once the log is back", async () => {
  const page = sessions.Billing.page;
  await gotoCatalog(page);
  sql(`CREATE TRIGGER [TR_E2E_RefuseCatalogAudit] ON [AuditLogEntries] INSTEAD OF INSERT AS BEGIN IF EXISTS (SELECT 1 FROM inserted WHERE EntityType = 'ProcedureDefinition') THROW 59020, 'audit unavailable', 1; INSERT INTO [AuditLogEntries] SELECT * FROM inserted; END`);
  let dropped = false;
  try {
    await page.getByRole("button", { name: "Add a procedure" }).click();
    await addForm(page).getByLabel("Code", { exact: true }).fill("FAIL-1");
    await addForm(page).getByLabel("Description").fill("Saved only when the log works");
    await addForm(page).getByLabel("Category").selectOption("Diagnostic");
    await addForm(page).getByLabel("Applies to").selectOption("WholeMouth");
    await addForm(page).getByLabel("Fee (US dollars)").fill("40");
    await addForm(page).getByRole("button", { name: "Add procedure" }).click();
    await expect(statusLine(page)).toContainText("Not saved: The procedure could not be saved, so nothing was recorded.");
    await expect(statusLine(page)).not.toContainText(/audit|sql/i);                                   // no internals reach the person
    await expect(addForm(page).getByLabel("Description")).toHaveValue("Saved only when the log works"); // what was typed is kept
    await expect(row(page, "FAIL-1")).toHaveCount(0);
    expect((await api(page, "get", "/api/procedures")).body.map((p: { code: string }) => p.code)).not.toContain("FAIL-1"); // nothing was stored
    await shot(page, "09-save-failed-nothing-recorded.png");
    await scanBothThemes(page, "save-failed");

    sql("DROP TRIGGER [TR_E2E_RefuseCatalogAudit]");
    dropped = true;
    await addForm(page).getByRole("button", { name: "Add procedure" }).click();
    await expect(statusLine(page)).toContainText("FAIL-1 added to the catalog.");
    await expect(row(page, "FAIL-1")).toContainText("$40.00");
    await shot(page, "10-saved-once-the-log-is-back.png");
  } finally {
    if (!dropped) sql("DROP TRIGGER [TR_E2E_RefuseCatalogAudit]");
  }
});

// ALV-N027 slice 6 Part C (F-027 fixed by 1a93e6a; F-028; owner Go 2026-12-03): "Add a procedure" sits above the list, and a duplicate code is refused naming the
// code system as the screens do. The refusal and the unchanged catalog are hard; the wording and position are soft on the baseline.
test("PART C: Add a procedure sits above the list; a duplicate code is refused naming the code system as the form does", async () => {
  const page = sessions.Billing.page;
  const partC: Record<string, unknown> = {};
  await gotoCatalog(page);
  const addBox = await page.getByRole("button", { name: "Add a procedure" }).boundingBox();
  const firstRow = await row(page, "CLEAN-1").boundingBox();
  partC.addAboveList = !!addBox && !!firstRow && addBox.y + addBox.height <= firstRow.y;
  expect.soft(partC.addAboveList, "Add a procedure is above the list").toBe(true);

  await page.getByRole("button", { name: "Add a procedure" }).click();
  await addForm(page).getByLabel("Code", { exact: true }).fill("CLEAN-1");
  await addForm(page).getByLabel("Description").fill("Duplicate of the cleaning");
  await addForm(page).getByLabel("Category").selectOption("Preventive");
  await addForm(page).getByLabel("Applies to").selectOption("WholeMouth");
  await addForm(page).getByLabel("Fee (US dollars)").fill("95");
  await addForm(page).getByRole("button", { name: "Add procedure" }).click();
  await expect(addForm(page).getByText("That code is already used in this code system.")).toBeVisible();   // business: refused beside the field
  const banner = page.getByRole("alert").filter({ hasText: "Not saved:" });
  await expect(banner).toBeVisible();
  const text = (await banner.textContent()) ?? "";
  partC.bannerNamesPracticeCode = text.includes("Practice code");
  expect.soft(partC.bannerNamesPracticeCode, "the banner names the code system as the form does").toBe(true);
  partC.bannerHidesInternalName = !/\bLocal\b/.test(text);
  expect.soft(partC.bannerHidesInternalName, "the internal name Local is not shown").toBe(true);
  const listed = await api(page, "get", "/api/procedures?search=CLEAN-1");
  expect((listed.body as { code: string }[]).filter((p) => p.code === "CLEAN-1")).toHaveLength(1);   // business: nothing added
  await shot(page, "11-duplicate-code-named.png");
  console.log(`PART C PROCEDURES ${JSON.stringify(partC)}`);
  await page.getByRole("button", { name: "Cancel" }).click();
  const discard = page.getByRole("button", { name: "Discard changes" });
  if (await discard.isVisible().catch(() => false)) await discard.click();
});

// ALV-N027 slice 6 Part E (brief section 9 Amendment 01; owner 2026-12-03). O-E8a: the "must not look like a CDT code" hint shows only for Practice code. O-E8c: a numeric negative fee is refused with
// "The fee cannot be negative. Enter 0 for no charge." on screen and at the API; "-abc" keeps the format message. Business checks are hard (refused, nothing saved); the wording and the hint are soft
// (they record the unchanged screen on the baseline run).
test("PART E: the CDT hint follows the code system; a negative fee is refused with its own message on screen and at the API", async () => {
  const page = sessions.Billing.page;
  const partE: Record<string, unknown> = {};
  const hintText = /A practice code must not look like a CDT code/;
  await gotoCatalog(page);
  await page.getByRole("button", { name: "Add a procedure" }).click();
  const form = addForm(page);
  partE.hintForPractice = (await form.getByText(hintText).count()) === 1;
  expect.soft(partE.hintForPractice, "the hint shows for Practice code").toBe(true);
  await form.getByLabel("Code system").selectOption({ label: "CDT code" });
  partE.hintForCdt = (await form.getByText(hintText).count()) === 1;
  expect.soft(partE.hintForCdt, "the hint is hidden for CDT code").toBe(false);
  await form.getByLabel("Code system").selectOption({ label: "Practice code" });

  await form.getByLabel("Code", { exact: true }).fill("NEG-1");
  await form.getByLabel("Description").fill("Negative fee check");
  await form.getByLabel("Category").selectOption("Other");
  await form.getByLabel("Applies to").selectOption("WholeMouth");
  for (const [typed, key] of [["-5", "minus5"], ["$-5", "dollarMinus5"], ["-abc", "minusAbc"]] as const) {
    await form.getByLabel("Fee (US dollars)").fill(typed);
    await form.getByRole("button", { name: "Add procedure" }).click();
    const message = form.locator(".alv-form-field__error").filter({ hasText: /fee|amount/i });
    await expect(message).toBeVisible();                                                                   // business: refused beside the field
    partE[key] = (await message.textContent())?.trim();
  }
  expect.soft([partE.minus5, partE.dollarMinus5], "a numeric negative fee gets its own message").toEqual(["The fee cannot be negative. Enter 0 for no charge.", "The fee cannot be negative. Enter 0 for no charge."]);
  expect.soft(partE.minusAbc, "-abc keeps the format message").toBe("Enter an amount in dollars with at most two decimals, such as 95 or 95.50.");
  await shot(page, "12-negative-fee.png");
  await form.getByRole("button", { name: "Cancel" }).click();
  const discard = page.getByRole("button", { name: "Discard changes" });
  if (await discard.isVisible().catch(() => false)) await discard.click();

  const refused = await api(page, "post", "/api/procedures", { codeSystem: "Local", code: "NEG-2", description: "x", category: "Other", scope: "WholeMouth", fee: -5 });
  expect(refused.status).toBe(400);                                                                        // business: the API refuses a negative fee
  partE.apiMessage = JSON.stringify(refused.body);
  expect.soft(String(partE.apiMessage), "the API says the same sentence").toContain("The fee cannot be negative. Enter 0 for no charge.");
  const listed = (await api(page, "get", "/api/procedures")).body as { code: string }[];
  expect(listed.filter((p) => p.code === "NEG-1" || p.code === "NEG-2")).toHaveLength(0);                   // business: nothing saved
  evidence.partE = partE;
  console.log(`PART E PROCEDURES ${JSON.stringify(partE)}`);
});

// ALV-N027 slice 6 Part F (PD-34; owner 2026-12-03): the screen says Deactivate and Deactivated; the route, the audit event name and the stored history value stay as they were. Business and
// identifier checks are hard; the wording is soft. The opener is found by either wording, so the identifier checks run on any build.
test("PART F: deactivating through the screen keeps the /inactivate route, the ProcedureInactivated audit name and the stored Inactivated value", async () => {
  const page = sessions.Billing.page;
  const partF: Record<string, unknown> = {};
  await gotoCatalog(page);
  const opener = page.getByRole("button", { name: /^(Deactivate|Inactivate) procedure CLEAN-1$/ });
  partF.openerText = (await opener.textContent())?.trim();
  expect.soft(partF.openerText, "the row action says Deactivate").toBe("Deactivate");
  await opener.click();
  const dialog = page.getByRole("dialog", { name: /^(Deactivate|Inactivate) procedure CLEAN-1$/ });
  partF.dialogTitle = await dialog.getAttribute("aria-label") ?? (await dialog.getByRole("heading").first().textContent())?.trim();
  await dialog.getByLabel(/^Why is CLEAN-1 being (de|in)activated\?$/).fill("Part F check");
  const posted = page.waitForRequest((r) => r.method() === "POST" && /\/api\/procedures\/[^/]+\/(in|de)activate$/.test(r.url()));
  await dialog.getByRole("button", { name: /^(Deactivate|Inactivate) procedure$/ }).click();
  const request = await posted;
  partF.route = new URL(request.url()).pathname.replace(/[0-9a-f-]{36}/, "{id}");
  expect(partF.route).toBe("/api/procedures/{id}/inactivate");                                                   // hard: the route is unchanged
  await expect(row(page, "CLEAN-1")).toContainText("Inactive");                                                  // hard: it is inactive
  partF.notice = (await statusLine(page).textContent())?.trim();
  expect.soft(partF.notice, "the notice says deactivated").toContain("CLEAN-1 deactivated.");

  const id = ((await api(page, "get", "/api/procedures")).body as any[]).find((p) => p.code === "CLEAN-1").id;
  const history = (await api(page, "get", `/api/procedures/${id}/history`)).body as { changeType: string }[];
  expect(history.map((h) => h.changeType)).toContain("Inactivated");                                             // hard: the stored value is unchanged
  const audit = JSON.stringify((await api(admin, "get", "/api/auth/audit-log?take=500")).body);
  expect(audit).toContain("ProcedureInactivated");                                                               // hard: the audit event name is unchanged
  await row(page, "CLEAN-1").getByText("Fee and change history").click();
  const changes = page.getByRole("list", { name: "Changes to CLEAN-1" });
  await expect(changes).toBeVisible();
  partF.historyShowsDeactivated = (await changes.textContent())?.includes("Deactivated");
  expect.soft(partF.historyShowsDeactivated, "the history shows Deactivated for the stored Inactivated").toBe(true);
  await shot(page, "13-part-f-deactivated.png");
  evidence.partF = partF;
  console.log(`PART F PROCEDURES ${JSON.stringify(partF)}`);
});
