import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { sqlServer } from "./support/sqlServer";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { seedLegacyCompletion } from "./support/legacyCompletion";
import { createAccount } from "./support/testAccounts";
import { openShellMenuIfFolded } from "./support/shellMenu";
import { openBillingSection } from "./support/billingSections";

// STORY-007 demo, un-mocked: a real Chromium against the real Vite proxy -> real Alveara.Api -> real SQL Server.
// Excluded from the default mocked run (playwright.config.ts) and run with playwright.billing.config.ts against an API the caller started (see docs/testing/REAL_BACKEND_E2E.md).
// It walks the three acceptance items as a billing person would: a completed procedure is billed and the charge carries the plan's fee, with no amount to type (1); a payment lowers the balance and the
// history keeps every entry as it was, with an over-payment refused beside its field (2); and every billing action is in the audit log with who and when (3). Then an adjustment with a reason, a payment from
// an out-of-date second screen (a conflict that changes nothing), the failure path (when the log cannot be written nothing is recorded and billing is told so, then the same save works), a dentist who can
// read but not change, a hygienist who cannot see billing, and the API refusing what the screen does not offer.

test.describe.configure({ mode: "serial" });

const OUT = process.env.BILLING_E2E_OUT ?? path.join(process.cwd(), "billing-e2e-out");
mkdirSync(OUT, { recursive: true });
const evidence: Record<string, unknown> = { axe: {} };
const shot = (page: Page, name: string) => page.screenshot({ path: path.join(OUT, name), fullPage: true });

const PASSWORD = "bill-pass-1!";
type Ctx = { context: BrowserContext; page: Page };
const sessions: Record<string, Ctx> = {};
let adminContext: BrowserContext;
let admin: Page;
let stamp = 0;
let patientId = "";
let planId = "";
let performed = "";      // the completed plan procedure
let accepted = "";       // accepted, not completed
const NAMES: Record<string, string> = { Dentist: "Dr. Dana Dentist", Billing: "Beth Billing" };

const csrf = async (page: Page) => (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;

async function api(page: Page, method: "post" | "put" | "get", url: string, data?: unknown, headers: Record<string, string> = {}, withCsrf = true) {
  const h = method === "get" || !withCsrf ? headers : { "X-CSRF-Token": await csrf(page), ...headers };
  const response = await page.request[method](url, method === "get" ? { headers: h } : { headers: h, data });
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
  await openShellMenuIfFolded(page);                                                               // ALV-N027 slice 2 (F-161): folded behind "Menu" at tablet width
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

function sql(statement: string) {
  const db = process.env.E2E_DB_NAME;
  if (!db) throw new Error("E2E_DB_NAME must name the database the API is using (the failed-log demonstration needs it)");
  execFileSync("sqlcmd", ["-S", sqlServer, "-d", db, "-I", "-b", "-Q", statement], { stdio: "pipe" });
}

const statusLine = (page: Page) => page.locator("p.alv-clinical__status");
const paymentForm = (page: Page) => page.getByRole("form", { name: "Record a payment" });
const adjustmentForm = (page: Page) => page.getByRole("form", { name: "Record an adjustment" });
const ledger = (page: Page) => page.getByRole("table", { name: "Account history" });
const account = async (page: Page) => (await api(page, "get", `/api/patients/${patientId}/billing`)).body as any;

async function gotoBilling(page: Page) {
  await page.goto(`/patients/${patientId}/billing`);
  await expect(page.getByRole("heading", { name: "Billing", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Account history" })).toBeVisible();
}

async function pay(page: Page, amount: string, method = "Cash", note = "") {
  await openBillingForm(page, "Record a payment");                                   // A4 F2i
  await paymentForm(page).getByLabel(/^Amount/).fill(amount);
  await paymentForm(page).getByLabel("How it was received").selectOption(method);
  if (note) await paymentForm(page).getByLabel("Note (optional)").fill(note);
  await paymentForm(page).getByRole("button", { name: "Record payment" }).click();
}

/** ALV-N027 S3-11 (A4 F2i): the payment, adjustment and responsibility forms open from a button in a side panel; opened here when not open yet. */
const BILLING_OPENER: Record<string, string> = { "Record a payment": "Record a payment", "Record an adjustment": "Record an adjustment", "Record who is responsible": "Change responsibility" };
async function openBillingForm(page: Page, form: string) {
  if ((await page.getByRole("form", { name: form }).count()) > 0) return;
  await page.getByRole("button", { name: BILLING_OPENER[form], exact: true }).click();
  await expect(page.getByRole("form", { name: form })).toBeVisible();
}
test.beforeAll(async ({ browser }: { browser: Browser }) => {
  stamp = Date.now();
  adminContext = await browser.newContext();
  admin = await adminContext.newPage();
  expect((await createAccount(admin.request, { username: `admin-${stamp}`, password: "admin-password-1!", role: "Admin" })).ok()).toBeTruthy();
  await signIn(admin, `admin-${stamp}`, "admin-password-1!");
  for (const role of ["Dentist", "Hygienist", "Billing", "FrontDesk"]) {
    const userId = await createUser(role, `${role.toLowerCase()}-${stamp}`);
    if (NAMES[role]) {
      expect((await api(admin, "post", "/api/test-support/staff-profiles", { displayName: `${NAMES[role]} ${stamp}`, userAccountId: userId })).status, `staff profile for ${role}`).toBe(201);
      NAMES[role] = `${NAMES[role]} ${stamp}`;
    }
    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, `${role.toLowerCase()}-${stamp}`, PASSWORD);
    sessions[role] = { context, page };
  }
  evidence.stamp = stamp;
});

test.afterAll(async () => {
  writeFileSync(path.join(OUT, "billing-evidence.json"), JSON.stringify(evidence, null, 2));
  for (const s of Object.values(sessions)) await s.context.close();
  await adminContext?.close();
});

test("SETUP: a patient whose dentist has completed one procedure of a plan and accepted another", async () => {
  const front = sessions.FrontDesk.page;
  const dentist = sessions.Dentist.page;
  const p = await api(front, "post", "/api/patients", { firstName: "Ann", lastName: "Alder", dateOfBirth: "1985-03-09", sex: "Female", phone: "555-010-0100", addressLine1: "1 Main St", city: "Austin", state: "TX", postalCode: "78701" }, { "Idempotency-Key": `bill-ann-${stamp}` });
  expect(p.status).toBe(201);
  patientId = p.body.id;
  const e = await api(dentist, "post", `/api/patients/${patientId}/encounters`, {}, { "Idempotency-Key": `bill-enc-${stamp}` });
  expect([200, 201]).toContain(e.status);
  const d = await api(dentist, "post", `/api/patients/${patientId}/diagnoses`, { idempotencyKey: `bill-dx-${stamp}`, encounterId: e.body.id, label: "Chronic periodontitis", toothKey: null, notes: null, treatmentPlanReference: null });
  expect(d.status).toBe(200);
  const a = await api(admin, "post", "/api/procedures", { codeSystem: "Local", code: "PERIO-1", description: "Periodontal maintenance", category: "Periodontic", scope: "WholeMouth", fee: 120 });
  const b = await api(admin, "post", "/api/procedures", { codeSystem: "Local", code: "SCALE-1", description: "Scaling", category: "Periodontic", scope: "WholeMouth", fee: 70 });
  expect([a.status, b.status]).toEqual([200, 200]);
  const plan = await api(dentist, "post", `/api/patients/${patientId}/treatment-plans`, {
    idempotencyKey: `bill-plan-${stamp}`, title: "Gum health plan",
    items: [a, b].map((x) => ({ diagnosisId: d.body.id, procedureId: x.body.summary.id, toothKey: null, surface: null })),
  });
  expect(plan.status).toBe(200);
  planId = plan.body.id;
  performed = plan.body.items[0].id;
  accepted = plan.body.items[1].id;
  let step = await api(dentist, "post", `/api/treatment-plans/${planId}/items/${performed}/decision`, { decision: "Accepted", rowVersion: plan.body.rowVersion });
  step = await api(dentist, "post", `/api/treatment-plans/${planId}/items/${accepted}/decision`, { decision: "Accepted", rowVersion: step.body.rowVersion });
  expect(step.status).toBe(200);
  seedLegacyCompletion(planId, performed);                // completed the old way: the route is retired (410), so it is seeded (see support/legacyCompletion.ts)
});

test("ACCEPTANCE 1: a completed procedure is billed and the charge is recorded at the plan's fee, with no amount to type", async () => {
  const page = sessions.Billing.page;
  await gotoBilling(page);
  await expect(page.getByText("Balance owed: $0.00")).toBeVisible();
  await expect(page.getByText(/Nothing has been billed to this patient yet/)).toBeVisible();
  await expect(page.getByRole("form", { name: "Record a payment" })).toHaveCount(0);        // nothing to pay yet, so no payment or adjustment form
  await expect(page.getByRole("form", { name: "Record an adjustment" })).toHaveCount(0);    // (ALV-N024 Q-5bf: who is responsible may be recorded before anything is billed, so that form may be here)
  await openBillingSection(page, "Procedures to bill");                                    // ALV-N027 slice 4: billing is done on its own sub-tab
  const ready = page.getByRole("list", { name: "Completed procedures ready to bill" });
  await expect(ready).toContainText("PERIO-1");
  await expect(ready).toContainText("$120.00");
  await expect(ready).not.toContainText("SCALE-1");                  // accepted but not completed: not offered
  await shot(page, "01-ready-to-bill.png");

  await page.getByRole("button", { name: "Bill PERIO-1" }).click();
  await expect(statusLine(page)).toContainText("PERIO-1 billed for $120.00. Balance owed is now $120.00.");
  await expect(page.getByText("No completed procedure is waiting to be billed.")).toBeVisible();
  await openBillingSection(page, "Account");                                               // slice 4: the balance and the history are on Account
  await expect(page.getByText("Balance owed: $120.00")).toBeVisible();
  const row = ledger(page).getByRole("row").nth(1);
  await expect(row).toContainText("Charge");
  await expect(row).toContainText("PERIO-1 Periodontal maintenance");
  await expect(row).toContainText(NAMES.Billing);
  await shot(page, "02-charged.png");
  await scanBothThemes(page, "charged");

  const a = await account(page);
  expect(a.entries[0]).toMatchObject({ kind: "Charge", amount: 120, planItemId: performed, procedureCode: "PERIO-1" });
  evidence.acceptance1 = { entry: a.entries[0] };
});

test("the API refuses billing what the plan has not completed and billing it twice", async () => {
  const page = sessions.Billing.page;
  const notCompleted = await api(page, "post", `/api/patients/${patientId}/billing/charges`, { planItemId: accepted, idempotencyKey: `nc-${stamp}` });
  expect([notCompleted.status, notCompleted.body.error]).toEqual([409, "not_completed"]);
  const twice = await api(page, "post", `/api/patients/${patientId}/billing/charges`, { planItemId: performed, idempotencyKey: `again-${stamp}` });
  expect([twice.status, twice.body.error]).toEqual([409, "already_billed"]);
  const tampered = await api(page, "post", `/api/patients/${patientId}/billing/charges`, { planItemId: performed, idempotencyKey: `tamper-${stamp}`, amount: 1 });
  expect(tampered.status).toBe(409);                                  // an amount in the request changes nothing: the plan's fee is the only amount
  expect((await account(page)).entries).toHaveLength(1);
});

test("ACCEPTANCE 2: a payment lowers the balance and the history keeps every entry as it was; an over-payment is refused beside its field", async () => {
  const page = sessions.Billing.page;
  await gotoBilling(page);
  await pay(page, "50", "Card", "Front desk");
  await expect(statusLine(page)).toContainText("Payment of $50.00 recorded. Balance owed is now $70.00.");
  await expect(page.getByText("Balance owed: $70.00")).toBeVisible();
  const rows = ledger(page).getByRole("row");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText("$120.00");                 // the charge is exactly as it was
  await expect(rows.nth(2)).toContainText("Payment");
  await expect(rows.nth(2)).toContainText("Card - Front desk");
  await expect(rows.nth(2)).toContainText("-$50.00");
  await expect(rows.nth(2)).toContainText("$70.00");
  await shot(page, "03-payment-recorded.png");

  await pay(page, "500", "Cash");
  await expect(paymentForm(page).getByText(/A payment cannot be more than the balance owed \(70\.00 USD\)/)).toBeVisible();
  await expect(paymentForm(page).getByLabel(/^Amount/)).toHaveValue("500");     // what was typed is kept
  await expect(page.getByText("Balance owed: $70.00")).toBeVisible();
  await shot(page, "04-over-payment-refused.png");
  await scanBothThemes(page, "payment-refused");
  evidence.acceptance2 = { entries: (await account(page)).entries.map((e: any) => ({ n: e.entryNumber, kind: e.kind, amount: e.amount, balanceAfter: e.balanceAfter })) };
});

test("an adjustment corrects the balance with a reason and is added to the history", async () => {
  const page = sessions.Billing.page;
  await gotoBilling(page);
  await openBillingForm(page, "Record an adjustment");                                // A4 F2i
  await adjustmentForm(page).getByLabel(/^Amount/).fill("-10");
  await adjustmentForm(page).getByRole("button", { name: "Record adjustment" }).click();
  await expect(adjustmentForm(page).getByText("An adjustment needs a reason, so the history explains it.")).toBeVisible();   // named before anything is sent
  await adjustmentForm(page).getByLabel("Reason").fill("Courtesy discount");
  await adjustmentForm(page).getByRole("button", { name: "Record adjustment" }).click();
  await expect(statusLine(page)).toContainText("Adjustment of -$10.00 recorded. Balance owed is now $60.00.");
  await expect(ledger(page).getByRole("row")).toHaveCount(4);
  await expect(ledger(page).getByRole("row").nth(3)).toContainText("Courtesy discount");
  await shot(page, "05-adjustment.png");
  await scanBothThemes(page, "adjusted");
});

test("a payment made from an out-of-date second screen is a conflict that changes nothing", async () => {
  const stale = admin;
  await gotoBilling(stale);                                             // a second person has the account open, balance $60.00
  await expect(stale.getByText("Balance owed: $60.00")).toBeVisible();
  const billing = sessions.Billing.page;
  const current = await account(billing);
  const other = await api(billing, "post", `/api/patients/${patientId}/billing/payments`, { amount: 10, method: "Cash", note: null, rowVersion: current.rowVersion, idempotencyKey: `other-${stamp}` });
  expect(other.status).toBe(200);                                       // the first person records $10: balance $50.00

  await pay(stale, "5");
  await expect(paymentForm(stale).getByRole("alert")).toContainText("Not recorded: someone else changed this account");
  await expect(stale.getByRole("dialog", { name: "Record a payment" }).getByText("Someone else changed this while you were editing")).toBeVisible();     // and the shared conflict banner (A4 F2i: repeated inside the open panel)
  await shot(stale, "06-stale-conflict.png");
  expect((await account(billing)).balanceOwed).toBe(50);                // the stale payment recorded nothing
  await stale.getByRole("dialog", { name: "Record a payment" }).getByRole("button", { name: /reload/i }).click();
  await expect(stale.getByText("Balance owed: $50.00")).toBeVisible();
  await pay(stale, "5");
  await expect(stale.locator("p.alv-clinical__status")).toContainText("Payment of $5.00 recorded. Balance owed is now $45.00.");
});

test("ACCEPTANCE 3: every billing action is in the audit log with who and when", async () => {
  const entries = (await account(sessions.Billing.page)).entries as any[];
  expect(entries.map((e) => e.kind)).toEqual(["Charge", "Payment", "Adjustment", "Payment", "Payment"]);
  entries.forEach((e, i) => {
    expect(e.recordedByName, "who").toBe(i < 4 ? NAMES.Billing : `admin-${stamp}`);    // the last payment was made by the administrator, who has no staff profile: ALV-N025 one actor-name rule names the account
    expect(Date.parse(e.recordedAtUtc), "when").toBeGreaterThan(0);
  });
  const audit = (await api(admin, "get", "/api/auth/audit-log")).body as any;
  const log = JSON.stringify(audit);
  for (const type of ["BillingChargeRecorded", "BillingPaymentRecorded", "BillingAdjustmentRecorded"]) expect(log).toContain(type);
  expect(log).not.toContain("Ann");                                      // no patient name in the audit text
  evidence.acceptance3 = { entries: entries.map((e) => ({ n: e.entryNumber, kind: e.kind, by: e.recordedByName, at: e.recordedAtUtc })), auditHasBillingEvents: true };
});

test("FAILURE PATH: when the log cannot be written nothing is recorded and billing is told so, then the same save works", async () => {
  const page = sessions.Billing.page;
  await gotoBilling(page);
  sql(`CREATE TRIGGER [TR_E2E_RefuseBillingAudit] ON [AuditLogEntries] INSTEAD OF INSERT AS BEGIN IF EXISTS (SELECT 1 FROM inserted WHERE EntityType = 'BillingAccount') THROW 59030, 'audit unavailable', 1; INSERT INTO [AuditLogEntries] SELECT * FROM inserted; END`);
  let dropped = false;
  try {
    const before = (await account(page)).balanceOwed;
    await pay(page, "7", "Check");
    await expect(page.getByRole("alert").first()).toContainText("Not recorded: The entry could not be saved, so nothing was recorded.");
    await expect(page.getByRole("alert").first()).not.toContainText(/audit|sql/i);        // no internals reach the person
    await expect(paymentForm(page).getByLabel(/^Amount/)).toHaveValue("7");                // what was typed is kept
    expect((await account(page)).balanceOwed).toBe(before);                                // nothing was recorded
    await shot(page, "07-save-failed-nothing-recorded.png");
    await scanBothThemes(page, "save-failed");

    sql("DROP TRIGGER [TR_E2E_RefuseBillingAudit]");
    dropped = true;
    await paymentForm(page).getByRole("button", { name: "Record payment" }).click();
    await expect(statusLine(page)).toContainText("Payment of $7.00 recorded.");
    expect((await account(page)).balanceOwed).toBe(before - 7);                            // recorded once, not twice
    await shot(page, "08-saved-once-the-log-is-back.png");
  } finally {
    if (!dropped) sql("DROP TRIGGER [TR_E2E_RefuseBillingAudit]");
  }
});

test("a dentist can read the account but is offered no way to change it, and a hygienist has no billing tab", async () => {
  const dentist = sessions.Dentist.page;
  await gotoBilling(dentist);
  await expect(dentist.getByText(/Balance owed: \$/)).toBeVisible();
  await expect(ledger(dentist).getByRole("row").first()).toBeVisible();
  await expect(dentist.getByRole("form")).toHaveCount(0);
  await expect(dentist.getByRole("button", { name: /^Bill |Record/ })).toHaveCount(0);
  await expect(statusLine(dentist)).toContainText("You can read this but your role cannot change it.");
  await shot(dentist, "09-dentist-read-only.png");
  expect((await api(dentist, "post", `/api/patients/${patientId}/billing/payments`, { amount: 1, method: "Cash", note: null, rowVersion: "AAAA", idempotencyKey: `d-${stamp}` })).status).toBe(403);

  const hygienist = sessions.Hygienist.page;
  await hygienist.goto(`/patients/${patientId}/billing`);
  await expect(hygienist.getByRole("heading", { name: "Billing", exact: true })).toHaveCount(0);
  expect((await api(hygienist, "get", `/api/patients/${patientId}/billing`)).status).toBe(403);
  expect((await api(hygienist, "post", `/api/patients/${patientId}/billing/charges`, { planItemId: performed, idempotencyKey: `h-${stamp}` })).status).toBe(403);
});

test("the API refuses a missing CSRF token, an unknown patient and a bad amount", async () => {
  const page = sessions.Billing.page;
  const current = await account(page);
  expect((await api(page, "post", `/api/patients/${patientId}/billing/payments`, { amount: 1, method: "Cash", note: null, rowVersion: current.rowVersion, idempotencyKey: `c-${stamp}` }, {}, false)).status).toBe(400);
  expect((await api(page, "get", `/api/patients/00000000-0000-0000-0000-000000000000/billing`)).status).toBe(404);
  const bad = await api(page, "post", `/api/patients/${patientId}/billing/payments`, { amount: 10.005, method: "Barter", note: null, rowVersion: current.rowVersion, idempotencyKey: `b-${stamp}` });
  expect([bad.status, bad.body.error]).toEqual([400, "validation_failed"]);
  expect(Object.keys(bad.body.fieldErrors).sort()).toEqual(["amount", "method"]);
});

// ALV-N027 slice 4 (N27-S4-01, D-09): the Billing tab in sub-tabs, each at its own address. Hard checks are business facts that hold before and after the change
// (the server's balance is the one shown, moving between sub-tabs records nothing, a reader still gets no controls); soft checks (expect.soft) are the new presentation,
// which the product before slice 4 does not have. Kept last: a failing soft check must not skip the older tests.
test("SLICE 4: the Billing sub-tabs each have their own address, show the same account and record nothing by being opened", async () => {
  test.setTimeout(120_000);                // on the product before slice 4 each soft check waits out its 5 s timeout; the hard checks at the end must still run
  const page = sessions.Billing.page;
  const before = await account(page);
  const sections = page.getByRole("tablist", { name: "Billing sections" });
  const tab = (name: string) => sections.getByRole("tab", { name, exact: true });

  // the plain address: the account, with the server's balance (hard); it is the Account sub-tab (soft)
  await gotoBilling(page);
  await expect(page.getByText(`Balance owed: $${before.balanceOwed.toFixed(2)}`)).toBeVisible();
  await expect(ledger(page).getByRole("row")).toHaveCount(before.entries.length + 1);
  await expect.soft(sections.getByRole("tab")).toHaveText(["Account", "Procedures to bill", "Statements & receipts", "Timeline"]);
  await expect.soft(tab("Account")).toHaveAttribute("aria-current", "page");
  await expect.soft(page.getByRole("heading", { name: "Statements and receipts" }), "statements are on their own sub-tab").toHaveCount(0);
  await shot(page, "10-slice4-account.png");

  // each sub-tab through its link, as a person would (soft: the links do not exist before slice 4)
  if (await tab("Procedures to bill").count()) {
    await tab("Procedures to bill").click();
    await expect.soft(page).toHaveURL(new RegExp(`/patients/${patientId}/billing/procedures$`));
    await expect.soft(page.getByRole("heading", { name: "Completed procedures ready to bill" })).toBeVisible();
    await expect.soft(page.getByRole("heading", { name: "Account history" })).toHaveCount(0);
    await tab("Statements & receipts").click();
    await expect.soft(page.getByRole("heading", { name: "Statements and receipts" })).toBeVisible();
    await tab("Timeline").click();
    await expect.soft(page.getByRole("button", { name: "Show the timeline" })).toBeVisible();
    await shot(page, "11-slice4-timeline.png");
  }

  // deep links and an unknown address (soft); the Billing heading of the workspace tab is there either way after the redirect (soft before slice 4)
  await page.goto(`/patients/${patientId}/billing/statements`);
  await expect.soft(page.getByRole("heading", { name: "Statements and receipts" })).toBeVisible();
  await expect.soft(tab("Statements & receipts")).toHaveAttribute("aria-current", "page");
  await page.goto(`/patients/${patientId}/billing/no-such-section`);
  await expect.soft(page).toHaveURL(new RegExp(`/patients/${patientId}/billing$`));
  await expect.soft(page.getByRole("heading", { name: "Account history" })).toBeVisible();

  // the receipt of a payment opens on Statements & receipts (soft); previewing it issues nothing (hard, below)
  await gotoBilling(page);
  const payment = before.entries.find((e: any) => e.kind === "Payment");
  await page.getByRole("button", { name: `Receipt for payment ${payment.entryNumber}` }).click();
  await expect.soft(page).toHaveURL(new RegExp(`/patients/${patientId}/billing/statements$`));
  await expect.soft(page.getByRole("heading", { name: "Statements and receipts" })).toBeVisible();
  await shot(page, "12-slice4-receipt-handoff.png");

  // a reader: the same sub-tabs, and still no way to change anything on any of them (hard: no form and no Bill/Record button on the page)
  const dentist = sessions.Dentist.page;
  for (const path of ["", "/procedures", "/statements", "/timeline"]) {
    await dentist.goto(`/patients/${patientId}/billing${path}`);
    if (path === "") await expect(dentist.getByRole("heading", { name: "Billing", exact: true })).toBeVisible();
    else await expect.soft(dentist.getByRole("heading", { name: "Billing", exact: true }), `${path} is a Billing sub-tab`).toBeVisible();   // the sub-addresses exist only from slice 4
    await expect(dentist.getByRole("form")).toHaveCount(0);
    await expect(dentist.getByRole("button", { name: /^Bill |^Record/ })).toHaveCount(0);
  }

  // opening sub-tabs and previewing a receipt recorded nothing (hard)
  const after = await account(page);
  expect(after.entries).toEqual(before.entries);
  expect(after.balanceOwed).toBe(before.balanceOwed);
  expect(after.rowVersion).toBe(before.rowVersion);
  evidence.slice4 = { entries: after.entries.length, balanceOwed: after.balanceOwed, unchanged: true };
});

// ALV-N027 slice 4 Part 3 (N27-S4-03, D-10, Addendum 01 approved in review R01): the read-only Guarantor account sub-tab. Ann (billed above) becomes Gus's dependent:
// billing records Gus as responsible for her account. Hard checks are business facts true before and after Part 3 (the server's summary for Gus names Ann with her
// balance; looking records nothing); soft checks (expect.soft) are the new sub-tab, which the product before Part 3 does not have. Kept last.
test("SLICE 4 PART 3: a dependent and their guarantor each see the guarantor's whole summary, read-only, with MRNs as text and links to each patient's Billing", async () => {
  test.setTimeout(120_000);                // before Part 3 each soft check waits out its 5 s timeout; the hard checks at the end must still run
  const billing = sessions.Billing.page;
  const front = sessions.FrontDesk.page;
  const g = await api(front, "post", "/api/patients", { firstName: "Gus", lastName: "Garner", dateOfBirth: "1960-02-02", sex: "Male", phone: "555-010-0200", addressLine1: "2 Main St", city: "Austin", state: "TX", postalCode: "78701" }, { "Idempotency-Key": `bill-gus-${stamp}` });
  const n = await api(front, "post", "/api/patients", { firstName: "Nia", lastName: "Noguard", dateOfBirth: "1990-04-04", sex: "Female", phone: "555-010-0300", addressLine1: "3 Main St", city: "Austin", state: "TX", postalCode: "78701" }, { "Idempotency-Key": `bill-nia-${stamp}` });
  expect([g.status, n.status]).toEqual([201, 201]);
  const gusId = g.body.id as string;
  const niaId = n.body.id as string;
  const annMrn = (await api(front, "get", `/api/patients/${patientId}`)).body.mrn as number;
  expect(Number.isSafeInteger(annMrn)).toBe(true);
  const before = await account(billing);
  const recorded = await api(billing, "post", `/api/patients/${patientId}/billing/responsibility`, { responsiblePatientId: gusId, reason: "Gus pays for Ann", rowVersion: before.rowVersion });
  expect(recorded.status).toBe(200);
  const atStart = await account(billing);

  // the server's summary for the guarantor (hard: unchanged by Part 3 except the added mrn field)
  const summary = (await api(billing, "get", `/api/patients/${gusId}/billing/guarantor-summary`)).body;
  expect(summary.guarantorPatientId).toBe(gusId);
  expect(summary.accounts.map((a: any) => a.patientId)).toContain(patientId);
  expect(summary.accounts.find((a: any) => a.patientId === patientId).balanceOwed).toBe(atStart.balanceOwed);
  expect.soft(summary.accounts.find((a: any) => a.patientId === patientId).mrn, "the summary carries Ann's MRN").toBe(annMrn);

  const section = (page: Page) => page.locator("section[aria-labelledby='alv-bill-guarantor-title']");
  const tab = (page: Page) => page.getByRole("tablist", { name: "Billing sections" }).getByRole("tab", { name: "Guarantor account", exact: true });
  async function checkSummary(page: Page, label: string) {
    await expect.soft(tab(page), `${label}: the Guarantor account sub-tab is offered`).toBeVisible();
    if (!(await tab(page).count())) return;
    await tab(page).click();
    await expect.soft(page).toHaveURL(new RegExp(`/billing/guarantor$`));
    const table = section(page).getByRole("table", { name: "Accounts this guarantor is responsible for" });
    await expect.soft(section(page)).toContainText("Gus Garner");                                         // the guarantor is named
    await expect.soft(table).toContainText("Ann Alder");                                                   // the whole summary: the dependent's own row too
    await expect.soft(table).toContainText(String(annMrn));                                                // the MRN as text
    const link = table.getByRole("link", { name: /Ann Alder/ });
    await expect.soft(link).toHaveAttribute("href", `/patients/${patientId}/billing`);                    // the link uses that row's patient id ...
    const hrefs = await section(page).getByRole("link").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
    expect.soft(hrefs.some((h) => h.includes(String(annMrn))), `${label}: no MRN in any link`).toBe(false);   // ... and never the MRN
    expect.soft(hrefs.every((h) => /^\/patients\/[0-9a-f-]{36}\/billing$/.test(h)), `${label}: every link goes to a patient's Billing`).toBe(true);
    const text = (await section(page).innerText()) ?? "";
    expect.soft(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(text), `${label}: no patient id shown as text`).toBe(false);
    await expect.soft(section(page).getByRole("button")).toHaveCount(0);                                  // read-only
    await expect.soft(section(page).locator("input, select, textarea, form")).toHaveCount(0);
  }

  // the dependent's Billing: the guarantor's whole summary (soft); the Account sub-tab no longer shows it (soft)
  await billing.goto(`/patients/${patientId}/billing`);
  await expect(billing.getByRole("heading", { name: "Billing", exact: true })).toBeVisible();
  await checkSummary(billing, "dependent");
  await shot(billing, "13-slice4-guarantor-dependent.png");

  // the guarantor's own Billing (soft); following the dependent's link opens Ann's Billing (soft)
  await billing.goto(`/patients/${gusId}/billing`);
  await expect(billing.getByRole("heading", { name: "Billing", exact: true })).toBeVisible();
  await expect.soft(billing.getByRole("table", { name: "Accounts this patient is responsible for" }), "the summary is no longer on Account").toHaveCount(0);
  await checkSummary(billing, "guarantor");
  if (await tab(billing).count()) {
    await section(billing).getByRole("link", { name: /Ann Alder/ }).click();
    await expect.soft(billing).toHaveURL(new RegExp(`/patients/${patientId}/billing$`));
  }

  // a patient with no guarantor and responsible for nobody: no sub-tab, and its address opens Account (soft)
  await billing.goto(`/patients/${niaId}/billing`);
  await expect(billing.getByRole("heading", { name: "Billing", exact: true })).toBeVisible();
  await expect.soft(billing.getByRole("tablist", { name: "Billing sections" }).getByRole("tab")).toHaveCount(4);
  await billing.goto(`/patients/${niaId}/billing/guarantor`);
  await expect.soft(billing).toHaveURL(new RegExp(`/patients/${niaId}/billing$`));
  await expect.soft(billing.getByRole("heading", { name: "Account history" })).toBeVisible();

  // a reader without billing powers sees the same read-only summary (soft); the API still refuses a hygienist (hard)
  await checkSummary(await (async () => { const d = sessions.Dentist.page; await d.goto(`/patients/${patientId}/billing`); await expect(d.getByRole("heading", { name: "Billing", exact: true })).toBeVisible(); return d; })(), "reader");
  const refused = await api(sessions.Hygienist.page, "get", `/api/patients/${gusId}/billing/guarantor-summary`);
  expect(refused.status).toBe(403);
  expect(JSON.stringify(refused.body)).not.toContain(String(annMrn));

  // looking recorded nothing (hard)
  const after = await account(billing);
  expect([after.entries.length, after.balanceOwed, after.rowVersion]).toEqual([atStart.entries.length, atStart.balanceOwed, atStart.rowVersion]);
  evidence.slice4part3 = { annMrn, guarantorAccounts: summary.accounts.length, unchanged: true };
});
