import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { sqlServer } from "./support/sqlServer";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createAccount } from "./support/testAccounts";

// ALV-N015 demo, un-mocked: a real Chromium against the real Vite proxy -> real Alveara.Api (with its real background consumer) -> real SQL Server.
// Excluded from the default mocked run and run with playwright.notifications.config.ts against an API the caller started (see docs/testing/REAL_BACKEND_E2E.md).
// A dentist writes a Normal then an Urgent message to the front desk through the screen; the bell counts them, only the Urgent one raises the generic banner, the banner can be dismissed, opening a message
// shows the sender a read receipt, a read notice is hidden from the front desk's history yet stays in the administrator's metadata history (which never shows text), a patient link opens only through the
// server, a confirmed duplicate document import is delivered to the administrator and the office manager exactly once by the background consumer (and not to the dentist), and the administrator opens one
// message only with a reason and a confirmation, every attempt audited, with no message text in the audit log. Both themes are scanned for accessibility.

test.describe.configure({ mode: "serial" });

const OUT = process.env.NOTIFICATIONS_E2E_OUT ?? path.join(process.cwd(), "notifications-e2e-out");
mkdirSync(OUT, { recursive: true });
const evidence: Record<string, unknown> = { axe: {} };
const shot = (page: Page, name: string) => page.screenshot({ path: path.join(OUT, name), fullPage: true });

const PASSWORD = "plan-pass-1!";
type Ctx = { context: BrowserContext; page: Page };
const sessions: Record<string, Ctx> = {};
let adminContext: BrowserContext;
let admin: Page;
let stamp = 0;
const ids: Record<string, string> = {};
const names: Record<string, string> = {};

const PNG_1X1 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const RADIOGRAPH = "d0c00000-0000-0000-0000-000000000001";

const csrf = async (page: Page) => (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;

async function api(page: Page, method: "post" | "put" | "get" | "delete", url: string, data?: unknown, headers: Record<string, string> = {}) {
  const h = method === "get" ? headers : { "X-CSRF-Token": await csrf(page), ...headers };
  const response = await page.request[method](url, method === "get" || method === "delete" ? { headers: h } : { headers: h, data });
  return { status: response.status(), body: (await response.json().catch(() => ({}))) as any };
}

function sql(statement: string) {
  const db = process.env.E2E_DB_NAME;
  if (!db) throw new Error("E2E_DB_NAME must name the database the API is using");
  return execFileSync("sqlcmd", ["-S", sqlServer, "-d", db, "-I", "-b", "-h", "-1", "-W", "-Q", statement], { stdio: "pipe" }).toString();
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

/** Writes a message through the compose form the way a person does. */
async function compose(page: Page, to: string, subject: string, body: string, priority: "Normal" | "Important" | "Urgent") {
  await page.goto("/messages");
  await page.getByRole("button", { name: "New message" }).click();
  await page.getByLabel("Find a person").fill(to);
  await page.getByRole("checkbox", { name: new RegExp(to) }).check();
  await page.getByLabel("Subject").fill(subject);
  await page.getByLabel(/Message \(plain text/).fill(body);
  await page.getByLabel("Priority").selectOption(priority);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("heading", { name: subject })).toBeVisible();
}

const bellOf = (page: Page, text: string | RegExp) => page.getByRole("link", { name: text });

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  stamp = Date.now();
  adminContext = await browser.newContext();
  admin = await adminContext.newPage();
  expect((await createAccount(admin.request, { username: `admin-${stamp}`, password: "admin-password-1!", role: "Admin" })).ok()).toBeTruthy();
  await signIn(admin, `admin-${stamp}`, "admin-password-1!");
  for (const role of ["OfficeManager", "Dentist", "FrontDesk"]) {
    ids[`${role}User`] = await createUser(role, `${role.toLowerCase()}-${stamp}`);
    names[role] = `${role} ${stamp}`;
    expect((await api(admin, "post", "/api/test-support/staff-profiles", { displayName: names[role], userAccountId: ids[`${role}User`] })).status, `staff profile for ${role}`).toBe(201);
    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, `${role.toLowerCase()}-${stamp}`, PASSWORD);
    sessions[role] = { context, page };
  }
  evidence.stamp = stamp;
});

test.afterAll(async () => {
  writeFileSync(path.join(OUT, "notifications-evidence.json"), JSON.stringify(evidence, null, 2));
  for (const s of Object.values(sessions)) await s.context.close();
  await adminContext?.close();
});

test("SETUP: a patient exists", async () => {
  const r = await api(sessions.FrontDesk.page, "post", "/api/patients", { firstName: "Ann", lastName: "Alder", dateOfBirth: "1985-03-09", sex: "Female", phone: "555-010-0100", addressLine1: "1 Main St", city: "Austin", state: "TX", postalCode: "78701" }, { "Idempotency-Key": `notif-ann-${stamp}` });
  expect(r.status).toBe(201);
  ids.ann = r.body.id as string;
});

test("BELL: a Normal message is counted by the bell and raises no banner", async () => {
  const dentist = sessions.Dentist.page;
  const desk = sessions.FrontDesk.page;
  await compose(dentist, names.FrontDesk, "Room 3 setup", "Please set up room 3 for the 2 pm crown.", "Normal");
  await shot(dentist, "01-message-sent.png");
  await desk.goto("/");
  await expect(bellOf(desk, "Notifications, 1 unread")).toBeVisible();
  await expect(desk.getByText(/important notification|urgent notification/)).toHaveCount(0);
  await shot(desk, "02-bell-normal.png");
  evidence.bell = { unread: 1, banner: false };
});

test("BANNER: an Urgent message raises a generic, dismissible banner that carries no subject and returns after sign-in", async () => {
  const dentist = sessions.Dentist.page;
  const desk = sessions.FrontDesk.page;
  await compose(dentist, names.FrontDesk, "Confidential-urgent-subject", "Confidential-urgent-body.", "Urgent");
  await desk.goto("/");
  await expect(bellOf(desk, "Notifications, 2 unread")).toBeVisible();
  const banner = desk.getByRole("alert").filter({ hasText: "urgent notification" });
  await expect(banner).toBeVisible();
  await expect(banner).not.toContainText(/Confidential|Dentist|Ann|Alder/);
  await shot(desk, "03-banner-urgent.png");
  await banner.getByRole("button", { name: "Dismiss" }).click();
  await expect(banner).toHaveCount(0);
  await desk.reload();                                                                   // a new page load is a new sign-in view: the unread urgent notice is shown again
  await expect(desk.getByRole("alert").filter({ hasText: "urgent notification" })).toBeVisible();
  evidence.banner = { generic: true, dismissible: true, returnsAfterReload: true };
});

test("RECEIPT: opening a message shows the sender when it was read, and the message stays unchanged", async () => {
  const desk = sessions.FrontDesk.page;
  const dentist = sessions.Dentist.page;
  await desk.goto("/messages");
  await desk.getByRole("link", { name: "Room 3 setup" }).click();
  await expect(desk.getByText("Please set up room 3 for the 2 pm crown.")).toBeVisible();
  await expect(desk.getByText(/not read yet|read \d/)).toHaveCount(0);                    // the receipt is for the sender only
  await dentist.goto("/messages");
  await dentist.getByRole("tab", { name: "Sent" }).click();
  await dentist.getByRole("link", { name: "Room 3 setup" }).click();
  await expect(dentist.getByText(new RegExp(`${names.FrontDesk}: read `))).toBeVisible();
  await shot(dentist, "04-read-receipt.png");
  evidence.receipt = { senderSeesRead: true, recipientSeesReceipt: false };
});

test("HISTORY: a read notice moves to history, can be hidden, and stays in the administrator's metadata history without any text", async () => {
  const desk = sessions.FrontDesk.page;
  await desk.goto("/notifications");
  await expect(desk.getByText("Loading notifications…")).toHaveCount(0);
  await expect(desk.getByRole("listitem").filter({ hasText: "New message" })).toHaveCount(1);   // only the Urgent one is unread; the read one is in history
  await desk.getByRole("tab", { name: "History" }).click();
  const row = desk.getByRole("listitem").filter({ hasText: "New message" });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Hide" }).click();
  await expect(desk.getByRole("listitem").filter({ hasText: "New message" })).toHaveCount(0);
  await shot(desk, "05-history-hidden.png");

  await admin.goto("/admin/notifications");
  await admin.getByLabel("Status").selectOption("Hidden");
  await expect(admin.getByRole("table")).toContainText(names.FrontDesk);
  await expect(admin.getByRole("table")).toContainText("Hidden");
  await expect(admin.getByRole("table")).not.toContainText(/Room 3|Confidential|crown/);
  await shot(admin, "06-admin-history.png");
  evidence.history = { hiddenByRecipient: true, adminSeesHidden: true, adminSeesText: false };
});

test("LINK: a patient link resolves through the server and opens the patient", async () => {
  const dentist = sessions.Dentist.page;
  const desk = sessions.FrontDesk.page;
  const sent = await api(dentist, "post", "/api/messages", { recipientUserIds: [ids.FrontDeskUser], subject: "About a patient", body: "Please call about the estimate.", priority: "Normal", relatedPatientId: ids.ann }, { "Idempotency-Key": `link-${stamp}` });
  expect(sent.status).toBe(201);
  const list = await api(desk, "get", "/api/messages?box=inbox");
  const raw = JSON.stringify((await api(desk, "get", "/api/notifications?status=unread")).body) + JSON.stringify((await api(desk, "get", "/api/notifications?status=history")).body);
  expect(raw).not.toMatch(/subject|About a patient|Room 3|Confidential/i);                 // R02: no notification-list payload carries a subject
  expect(JSON.stringify(list.body)).not.toContain(ids.ann);                              // no list carries the patient id
  await desk.goto("/messages");
  await desk.getByRole("link", { name: "About a patient" }).click();
  await desk.getByRole("button", { name: "Open patient" }).click();
  await expect(desk).toHaveURL(new RegExp(`/patients/${ids.ann}`));
  evidence.link = { listHasPatientId: false, opensPatient: true };
});

test("DUPLICATE: a confirmed duplicate import reaches the administrator and the office manager exactly once, and not the dentist", async () => {
  const upload = async (confirm?: string) => {
    const multipart: Record<string, unknown> = { file: { name: "bitewing.png", mimeType: "image/png", buffer: PNG_1X1 }, categoryId: RADIOGRAPH, documentDate: "2026-10-01", description: "Bitewing." };
    if (confirm) multipart.confirmDuplicateOf = confirm;
    const r = await admin.request.post(`/api/patients/${ids.ann}/documents`, { headers: { "X-CSRF-Token": await csrf(admin), "Idempotency-Key": `dup-${confirm ? "b" : "a"}-${stamp}` }, multipart: multipart as never });
    return { status: r.status(), body: (await r.json().catch(() => ({}))) as any };
  };
  const first = await upload();
  expect(first.status).toBe(201);
  const second = await upload(first.body.document.id);
  expect(second.status).toBe(201);

  const manager = sessions.OfficeManager.page;
  await expect.poll(async () => (await api(manager, "get", "/api/notifications/summary")).body.unreadImportant, { timeout: 40_000, intervals: [1000] }).toBe(1);
  await expect.poll(async () => (await api(admin, "get", "/api/notifications/summary")).body.unreadImportant, { timeout: 40_000, intervals: [1000] }).toBe(1);
  await new Promise((r) => setTimeout(r, 12_000));                                         // two more consumer rounds: still exactly one each
  for (const page of [manager, admin]) expect((await api(page, "get", "/api/notifications/summary")).body.unreadImportant).toBe(1);
  expect((await api(sessions.Dentist.page, "get", "/api/notifications/summary")).body.unreadImportant).toBe(0);

  await manager.goto("/");
  await expect(manager.getByRole("status").filter({ hasText: "important notification" })).toBeVisible();
  await manager.goto("/notifications");
  const item = manager.getByRole("listitem").filter({ hasText: "A duplicate document was added" });
  await expect(item).toBeVisible();
  await expect(item).not.toContainText(/bitewing|Alder|Ann/i);
  await shot(manager, "07-duplicate-notification.png");
  await item.getByRole("button", { name: "Open patient" }).click();
  await expect(manager).toHaveURL(new RegExp(`/patients/${ids.ann}/documents`));
  const rows = sql("SET NOCOUNT ON; SELECT COUNT(*) FROM Notifications WHERE Kind = 'document.duplicate_added'").trim();
  expect(rows).toBe("2");
  evidence.duplicate = { adminUnreadImportant: 1, officeManagerUnreadImportant: 1, dentist: 0, rowsInDatabase: 2, textInNotice: false };
});

test("BREAK-GLASS: one message opens only with a reason and a confirmation, every attempt is audited, and no text reaches the audit log", async () => {
  const sent = await api(sessions.Dentist.page, "get", "/api/messages?box=sent");
  const urgent = (sent.body.items as any[]).find((m) => m.subject === "Confidential-urgent-subject");
  await admin.goto("/admin/notifications");
  await admin.getByRole("button", { name: "Open a message for review…" }).click();                  // ALV-N027 F5 part 14 (row 76): the form is in a dialog
  await admin.getByLabel("Message id").fill(urgent.id);
  await admin.getByRole("button", { name: "Open", exact: true }).click();
  await expect(admin.getByRole("alert").filter({ hasText: /reason/i })).toBeVisible();
  await expect(admin.getByText("Confidential-urgent-body.")).toHaveCount(0);
  await admin.getByLabel("Reason (required)").fill("Complaint review 42");
  await admin.getByRole("button", { name: "Open", exact: true }).click();
  await expect(admin.getByRole("alert").filter({ hasText: /confirm/i })).toBeVisible();
  await expect(admin.getByText("Confidential-urgent-body.")).toHaveCount(0);
  await admin.getByLabel(/I confirm I am opening private messages/).check();
  await admin.getByRole("button", { name: "Open", exact: true }).click();
  await expect(admin.getByText("Confidential-urgent-body.")).toBeVisible();
  await shot(admin, "08-break-glass.png");

  const audit = (await api(admin, "get", "/api/auth/audit-log?take=1000")).body as any[];
  const of = (t: string) => audit.filter((e) => e.eventType === t);
  expect(of("MessageBreakGlassAttempted").length).toBe(3);
  expect(of("MessageBreakGlassRefused").length).toBe(2);
  expect(of("MessageBreakGlassSucceeded").length).toBe(1);
  const text = JSON.stringify(audit.filter((e) => /^(Message|Notification)/.test(e.eventType)));         // this feature's own entries
  expect(JSON.parse(text).length).toBeGreaterThanOrEqual(6);
  expect(text).not.toMatch(/Confidential-urgent|Room 3|crown|bitewing|Alder/i);
  expect(text).not.toContain(ids.ann);
  const dentistTry = await api(sessions.Dentist.page, "post", "/api/admin/messages/break-glass", { messageId: urgent.id, reason: "x", confirmed: true });
  expect(dentistTry.status).toBe(403);
  evidence.breakGlass = { attempted: 3, refused: 2, succeeded: 1, textInAudit: false, nonAdmin: 403 };
});

// ALV-N027 S3-11 (A4 F5 part 14, row 76; owner 2026-11-30): opening a private message for review through a dialog. Hard (business): nothing private shows
// before the server authorizes; a refusal and a success are each audited once; Cancel sends nothing; the opened message is shown once (replaced, never
// accumulated). Soft (A4 presentation, recorded on the unchanged product): the opener "Open a message for review…", a modal dialog, the refusal said inside,
// Escape with a reason asks, after success the dialog closes, its fields are cleared and focus is on the "Opened for review: message …" heading.
test("BREAK-GLASS DIALOG: the review opens through a dialog; a refusal is said inside; Escape asks; the result shows on the page once", async () => {
  const outcome: Record<string, unknown> = {};
  const sent = await api(sessions.Dentist.page, "get", "/api/messages?box=sent");
  const urgent = (sent.body.items as any[]).find((m) => m.subject === "Confidential-urgent-subject");
  const auditCount = async () => {
    const audit = (await api(admin, "get", "/api/auth/audit-log?take=1000")).body as any[];
    return (t: string) => audit.filter((e) => e.eventType === t).length;
  };
  const before = await auditCount();
  // F5 part 14 test-only repair (owner 2026-11-30): wait for the page and the panel before looking for the opener (a count does not wait for the render)
  await admin.goto("/admin/notifications");
  await expect(admin).toHaveURL(/\/admin\/notifications$/);
  await expect(admin.getByRole("heading", { name: "Notification history" })).toBeVisible();
  await expect(admin.getByRole("heading", { name: "Open a private message (audited)" })).toBeVisible();
  const opener = admin.getByRole("button", { name: "Open a message for review…" });
  await expect(opener).toBeVisible();
  outcome.opener = true;
  const openDialog = async () => { await expect(opener).toBeVisible(); await opener.click(); };
  await openDialog();
  const dialog = admin.getByRole("dialog", { name: /^Open a message for review/ });
  outcome.modal = (await dialog.count()) === 1 && (await dialog.getAttribute("aria-modal")) === "true";
  expect.soft(outcome.modal, "a modal dialog 'Open a message for review…'").toBe(true);

  // 1. a reason, Escape asks, Keep editing keeps it
  await admin.getByLabel("Message id").fill(urgent.id);
  await admin.getByLabel("Reason (required)").fill("Complaint review 43");
  await admin.keyboard.press("Escape");
  outcome.escapeAsks = (await admin.getByRole("button", { name: "Keep editing" }).count()) === 1;
  expect.soft(outcome.escapeAsks, "Escape with entered values asks first").toBe(true);
  if (outcome.escapeAsks) await admin.getByRole("button", { name: "Keep editing" }).click();
  outcome.reasonKept = (await admin.getByLabel("Reason (required)").inputValue()) === "Complaint review 43";
  expect.soft(outcome.reasonKept, "Keep editing keeps the reason").toBe(true);

  // 2. not confirmed: refused by the server, nothing private shows
  await admin.getByRole("button", { name: "Open", exact: true }).click();
  await expect(admin.getByRole("alert").filter({ hasText: /confirm/i })).toBeVisible();
  await expect(admin.getByText("Confidential-urgent-body.")).toHaveCount(0);
  outcome.refusalInside = (await dialog.getByRole("alert").filter({ hasText: /confirm/i }).count()) === 1
    && (await admin.getByRole("alert").filter({ hasText: /confirm/i }).count()) === 1;
  expect.soft(outcome.refusalInside, "the refusal is said once, inside the dialog").toBe(true);

  // 3. confirmed: opened once, shown on the page
  await admin.getByLabel(/I confirm I am opening private messages/).check();
  await admin.getByRole("button", { name: "Open", exact: true }).click();
  await expect(admin.getByText("Confidential-urgent-body.")).toHaveCount(1);
  outcome.dialogClosed = (await dialog.count()) === 0;
  expect.soft(outcome.dialogClosed, "after success the dialog closes").toBe(true);
  const heading = admin.getByRole("heading", { name: /^Opened for review: message/ });
  outcome.focusOnResultHeading = await expect(heading).toBeFocused({ timeout: 3000 }).then(() => true, () => false);
  expect.soft(outcome.focusOnResultHeading, "focus is on the 'Opened for review: message …' heading").toBe(true);

  // 4. open it again: the dialog starts empty; the result is replaced, not added to
  await openDialog();
  outcome.fieldsCleared = (await admin.getByLabel("Message id").inputValue()) === "" && (await admin.getByLabel("Reason (required)").inputValue()) === ""
    && !(await admin.getByLabel(/I confirm I am opening private messages/).isChecked());
  expect.soft(outcome.fieldsCleared, "after success the dialog's id, reason and confirmation are cleared").toBe(true);
  await admin.getByLabel("Message id").fill(urgent.id);
  await admin.getByLabel("Reason (required)").fill("Complaint review 43, second look");
  if (!(await admin.getByLabel(/I confirm I am opening private messages/).isChecked())) await admin.getByLabel(/I confirm I am opening private messages/).check();
  await admin.getByRole("button", { name: "Open", exact: true }).click();
  await expect(admin.getByRole("article", { name: /^Message from/ })).toHaveCount(1);
  await expect(admin.getByText("Confidential-urgent-body.")).toHaveCount(1);                        // replaced, never accumulated

  // 5. Cancel sends nothing
  await openDialog();
  if (outcome.opener) {
    await admin.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    await expect(admin.getByRole("dialog")).toHaveCount(0);
  }
  await shot(admin, "08b-break-glass-dialog.png");

  const after = await auditCount();
  expect(after("MessageBreakGlassAttempted") - before("MessageBreakGlassAttempted")).toBe(3);
  expect(after("MessageBreakGlassRefused") - before("MessageBreakGlassRefused")).toBe(1);
  expect(after("MessageBreakGlassSucceeded") - before("MessageBreakGlassSucceeded")).toBe(2);
  console.log(`BREAK-GLASS DIALOG outcome ${JSON.stringify(outcome)}`);
});

test("DB: the database itself refuses to change or delete a message or a notification, and to hide an unread one", async () => {
  const refused = (statement: string) => { try { sql(statement); return false; } catch (e) { return true; } };
  expect(refused("UPDATE Messages SET Body = N'changed'")).toBe(true);
  expect(refused("DELETE FROM Messages")).toBe(true);
  expect(refused("DELETE FROM Notifications")).toBe(true);
  expect(refused("UPDATE Notifications SET Priority = 'Normal'")).toBe(true);
  expect(refused("UPDATE Notifications SET DeletedAtUtc = SYSDATETIMEOFFSET() WHERE ReadAtUtc IS NULL")).toBe(true);
  evidence.database = { updateMessage: "refused", deleteMessage: "refused", deleteNotification: "refused", changePriority: "refused", hideUnread: "refused" };
});

test("ACCESSIBILITY: the bell, notifications, messages, thread, compose and administrator screens pass an axe scan in both themes", async () => {
  const desk = sessions.FrontDesk.page;
  await desk.goto("/notifications");
  await expect(desk.getByRole("heading", { name: "Notifications", exact: true })).toBeVisible();
  await scanBothThemes(desk, "notifications");
  await desk.goto("/messages");
  await expect(desk.getByRole("heading", { name: "Messages", exact: true })).toBeVisible();
  await desk.getByRole("button", { name: "New message" }).click();
  await scanBothThemes(desk, "messages-compose");
  await desk.keyboard.press("Escape");                                                             // ALV-N027 F4 (row 41): close the empty New message panel before using the list
  await expect(desk.getByRole("dialog", { name: "New message" })).toHaveCount(0);
  await desk.getByRole("link", { name: "About a patient" }).click();
  await expect(desk.getByRole("button", { name: "Reply" })).toBeVisible();
  await scanBothThemes(desk, "message-thread");
  await admin.goto("/admin/notifications");
  await expect(admin.getByRole("heading", { name: "Notification history" })).toBeVisible();
  await expect(admin.getByRole("table")).toBeVisible();
  await scanBothThemes(admin, "admin-history-break-glass");
  expect((await api(sessions.Dentist.page, "post", "/api/messages", { recipientUserIds: [ids.OfficeManagerUser], subject: "Heads up", body: "Important heads up.", priority: "Important" }, { "Idempotency-Key": `banner-${stamp}` })).status).toBe(201);
  await sessions.OfficeManager.page.goto("/");
  await expect(sessions.OfficeManager.page.getByRole("status").filter({ hasText: "important notification" })).toBeVisible();
  await scanBothThemes(sessions.OfficeManager.page, "banner");
});

// ALV-N027 slice 5 Part A (Addendum 02, review R01): who a sent message went to and who read it, Reply addressed to the sender, and the thread as a
// conversation. Hard: the business facts that hold before and after (delivery, counts, reading); soft (expect.soft): the new contract and presentation,
// which the product before Part A does not have. After Part A every check passes. Kept last.
test("SLICE 5 PART A: the Sent row names recipients and readers, Reply is addressed to the sender, and the thread reads as a conversation", async () => {
  const dentist = sessions.Dentist.page;
  const desk = sessions.FrontDesk.page;
  const subject = `Part A ${stamp}`;
  const sent = await api(dentist, "post", "/api/messages", { recipientUserIds: [ids.OfficeManagerUser, ids.FrontDeskUser], subject, body: "Please check room 2.", priority: "Normal" }, { "Idempotency-Key": `parta-${stamp}` });
  expect(sent.status).toBe(201);
  const messageId = sent.body.message?.id ?? sent.body.id;
  expect((await api(desk, "get", `/api/messages/${messageId}`)).status).toBe(200);              // the front desk reads it

  // hard: delivered to two, read by one (today's counts); soft: the named recipients and readers (new)
  const sentRow = ((await api(dentist, "get", "/api/messages?box=sent")).body.items as any[]).find((m) => m.id === messageId);
  expect([sentRow.recipientCount, sentRow.readCount]).toEqual([2, 1]);
  expect(sentRow.recipients?.map((r: any) => r.name), "Sent row names its recipients in order").toEqual([names.FrontDesk, names.OfficeManager].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "accent" })));
  expect(sentRow.recipients?.filter((r: any) => r.readAtUtc).map((r: any) => r.name), "Sent row names its reader").toEqual([names.FrontDesk]);
  const inboxRow = ((await api(desk, "get", "/api/messages?box=inbox")).body.items as any[]).find((m) => m.id === messageId);
  expect(inboxRow).toBeTruthy();
  expect(inboxRow.recipients, "an Inbox row carries no recipients").toEqual([]);

  await dentist.goto("/messages");
  await dentist.getByRole("tab", { name: "Sent" }).click();
  const row = dentist.getByRole("listitem").filter({ has: dentist.getByRole("link", { name: subject }) });
  await expect(row).toBeVisible();
  await expect(row).toContainText(names.FrontDesk);
  await expect(row).toContainText(names.OfficeManager);
  await expect(row).toContainText(`read by ${names.FrontDesk}`);
  expect(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(await row.innerText()), "no id as text").toBe(false);
  await shot(dentist, "20-parta-sent-row.png");

  // Reply from the front desk: addressed to the dentist (soft before Part A: today the writer picks recipients again)
  await desk.goto(`/messages/${messageId}`);
  await desk.getByRole("button", { name: "Reply" }).click();
  const reply = desk.getByRole("form", { name: "Reply" });
  await expect(reply).toBeVisible();
  await expect(reply.getByRole("list", { name: "Selected" })).toContainText(names.Dentist);
  await reply.getByLabel(/Message \(plain text/).fill("Done, room 2 is ready.");
  const before = ((await api(dentist, "get", "/api/messages?box=inbox")).body.total as number);
  await reply.getByRole("button", { name: "Send" }).click();
  await expect.poll(async () => (await api(dentist, "get", "/api/messages?box=inbox")).body.total as number, { message: "the reply reached the original sender", timeout: 10_000 }).toBe(before + 1);

  // the thread as a conversation (soft): the front desk's own messages are marked as theirs
  await desk.goto(`/messages/${messageId}`);
  await expect(desk.getByRole("article").first()).toBeVisible();
  await expect(desk.locator("article[data-mine='true']").first()).toBeVisible();
  await expect(desk.locator("article[data-mine='false']").first()).toContainText(names.Dentist);
  await shot(desk, "21-parta-thread.png");
  evidence.partA = { messageId, recipientCount: sentRow.recipientCount, readCount: sentRow.readCount };
});

// ALV-N027 slice 5 Part B (Addendum 03 rev 2, review R02; F-134; Q-5bx): hidden notices can be listed and shown again (audited, ids only), Clear history
// asks first, the bell follows the page's own actions at once, and the help text says a due follow-up does not repeat. Hard: the business rules that hold
// before and after (only read notices are hidden, Clear history leaves unread ones, nothing is deleted, a hidden time is never re-dated). The new contract
// and presentation were soft checks on the product before Part B (13 soft failures, every hard check passed); after Part B every check is hard. Kept last.
test("SLICE 5 PART B: hidden notices are listed and shown again, Clear history asks first, and the bell follows the page at once", async () => {
  const dentist = sessions.Dentist.page;
  const desk = sessions.FrontDesk.page;
  const send = async (subject: string) => {
    const r = await api(dentist, "post", "/api/messages", { recipientUserIds: [ids.FrontDeskUser], subject, body: "Part B check.", priority: "Normal" }, { "Idempotency-Key": `partb-${subject.replace(/\W/g, "")}` });
    expect(r.status).toBe(201);
    return (r.body.message?.id ?? r.body.id) as string;
  };
  const noticeOf = async (status: string, messageId: string) => ((await api(desk, "get", `/api/notifications?status=${status}&pageSize=100`)).body.items as any[] | undefined)?.find((n) => n.messageId === messageId);
  const unread = async () => (await api(desk, "get", "/api/notifications/summary")).body.unread as number;
  const historyTotal = async () => (await api(desk, "get", "/api/notifications?status=history")).body.total as number;
  const hiddenTotal = async () => (await api(desk, "get", "/api/notifications?status=hidden")).body.total as number;
  const bellZero = bellOf(desk, "Notifications, 0 unread");

  const a = await send(`Part B A ${stamp}`);
  const b = await send(`Part B B ${stamp}`);
  expect((await api(desk, "get", `/api/messages/${a}`)).status).toBe(200);                    // A read; B unread

  // F-134: Mark all read on the page; hard: the server count is 0; the bell says so at once (well inside the 60-second poll)
  await desk.goto("/notifications");
  await expect(desk.getByText("Loading notifications…")).toHaveCount(0);
  await desk.getByRole("button", { name: "Mark all read" }).click();
  await expect.poll(unread, { message: "Mark all read reached the server" }).toBe(0);
  await expect(bellZero, "the bell drops to 0 straight after Mark all read").toBeVisible({ timeout: 5_000 });

  // hide (existing, hard) and the hidden list
  const nA = (await noticeOf("history", a)).id as string;
  const nB = (await noticeOf("history", b)).id as string;
  expect((await api(desk, "delete", `/api/notifications/${nA}`)).body.changed).toBe(1);
  expect(await noticeOf("history", a)).toBeUndefined();
  const hiddenA = await noticeOf("hidden", a);
  expect(hiddenA, "the Hidden list holds the hidden notice").toBeTruthy();
  expect(typeof hiddenA?.hiddenAtUtc, "the Hidden list says when it was hidden").toBe("string");

  // Unhide over the API: a shown notice is quiet, a hidden one comes back once
  const unhide = async (id: string) => api(desk, "post", `/api/notifications/${id}/unhide`, {});
  expect((await unhide(nB)).body.changed, "Unhide of a shown notice changes nothing").toBe(0);
  expect((await api(desk, "delete", `/api/notifications/${nB}`)).body.changed).toBe(1);
  expect((await unhide(nB)).body.changed, "Unhide of a hidden notice shows it again").toBe(1);
  expect((await unhide(nB)).body.changed, "a repeat Unhide is quiet").toBe(0);
  expect(await noticeOf("history", b), "the shown-again notice is back in history, still read").toBeTruthy();

  // the Hidden view and Show again
  await desk.goto("/notifications");
  const hiddenTab = desk.getByRole("tab", { name: "Hidden" });
  await expect(hiddenTab, "a Hidden view").toBeVisible({ timeout: 5_000 });
  await hiddenTab.click();
  const showAgain = desk.getByRole("button", { name: "Show again" });
  await expect(showAgain.first(), "each hidden notice offers Show again").toBeVisible();
  const before = await hiddenTotal();
  await showAgain.first().click();
  await expect.poll(hiddenTotal, { message: "Show again moved one notice out of Hidden" }).toBe(before - 1);
  await shot(desk, "22-partb-hidden.png");

  // Clear history asks first; hard: it hides only read notices and the unread one stays
  const c = await send(`Part B C ${stamp}`);
  expect(await noticeOf("unread", c)).toBeTruthy();
  await desk.goto("/notifications");
  await desk.getByRole("tab", { name: "History" }).click();
  await expect(desk.getByText("Loading notifications…")).toHaveCount(0);
  const beforeClear = await historyTotal();
  expect(beforeClear).toBeGreaterThan(0);
  await desk.getByRole("button", { name: "Clear history" }).click();
  const dialog = desk.getByRole("alertdialog");
  await expect(dialog, "Clear history asks first").toBeVisible({ timeout: 5_000 });
  await expect(dialog, "the dialog says nothing is deleted").toContainText(/nothing is deleted/i);
  await shot(desk, "23-partb-clear-confirm.png");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  expect(await historyTotal(), "Cancel sends nothing").toBe(beforeClear);
  await desk.getByRole("button", { name: "Clear history" }).click();
  await desk.getByRole("alertdialog").getByRole("button", { name: "Clear history" }).click();
  await expect.poll(historyTotal, { message: "Clear history hid every read notice" }).toBe(0);
  expect(await noticeOf("unread", c), "Clear history leaves an unread notice alone").toBeTruthy();

  // Q-5bx help text
  await expect(desk.getByText(/does not repeat/), "the help text says a due follow-up does not repeat").toBeVisible({ timeout: 5_000 });

  // F-134 from the page's Open message: hard: the server marks it read and the message opens; the bell follows at once
  await desk.goto("/notifications");
  await expect(desk.getByText("Loading notifications…")).toHaveCount(0);
  await expect(bellOf(desk, /Notifications, [1-9]\d* unread/)).toBeVisible();
  await desk.getByRole("listitem").filter({ hasText: "New message" }).getByRole("button", { name: "Open message" }).first().click();
  await expect(desk.getByRole("heading", { name: `Part B C ${stamp}` })).toBeVisible();
  await expect.poll(unread, { message: "opening the message read its notice" }).toBe(0);
  await expect(bellZero, "the bell drops to 0 straight after Open message").toBeVisible({ timeout: 5_000 });

  // the database (hard, before and after): nothing is deleted, and a hidden time is never re-dated
  const refused = (statement: string) => { try { sql(statement); return false; } catch { return true; } };
  expect(refused("DELETE FROM Notifications")).toBe(true);
  expect(refused(`UPDATE Notifications SET DeletedAtUtc = DATEADD(minute, 1, DeletedAtUtc) WHERE Id = '${nA}'`)).toBe(true);

  // the audit: Hide and Unhide are recorded; no notification audit entry carries message text
  const count = (event: string) => Number(sql(`SET NOCOUNT ON; SELECT COUNT(*) FROM AuditLogEntries WHERE EventType = '${event}' AND PerformedByUserAccountId = '${ids.FrontDeskUser}'`).trim());
  expect(count("NotificationHidden"), "Hide is audited").toBeGreaterThanOrEqual(2);
  expect(count("NotificationUnhidden"), "Unhide is audited").toBeGreaterThanOrEqual(1);
  const details = sql(`SET NOCOUNT ON; SELECT Details FROM AuditLogEntries WHERE EventType LIKE 'Notification%' AND PerformedByUserAccountId = '${ids.FrontDeskUser}'`);
  expect(details).not.toContain("Part B");
  evidence.partB = { a, b, c, nA, nB };
});
