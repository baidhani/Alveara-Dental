import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Locator, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { sqlServer } from "./support/sqlServer";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createAccount } from "./support/testAccounts";
import { auditContent, wholeNumber } from "./support/auditPrivacy.mjs";

// ALV-016-C01 demo, un-mocked: a real Chromium against the real Vite proxy -> real Alveara.Api -> real SQL Server.
// Excluded from the default mocked run (playwright.config.ts) and run with playwright.prescription-workflow.config.ts against an API the caller started (see docs/testing/REAL_BACKEND_E2E.md).
// A dentist writes a prescription as a draft (saved incomplete, kept across a reload), is told what is missing, finalizes it through a confirmation, and it is logged with who and when; a medication that matches a
// recorded allergy waits for the dentist's own words; a patient whose allergies were never reviewed gets the same; an allergy added after the draft was started is shown and must be acknowledged; an amendment
// replaces a prescription without editing it; a cancellation needs a reason; a print is issued on the server and opened as the server's PDF (ALV-N026: never the application page through
// window.print), and an ended prescription only as a record copy; when the log is unavailable nothing is finalized and the same click works once it is back;
// a hygienist reads and prints but cannot change anything; and nothing can be edited or deleted. Nothing on any screen claims interaction checking or dose appropriateness.
// ALV-N042: one Prescriptions page (the "Write a prescription" tab is retired); writing happens on prescriptions/new and prescriptions/drafts/:draftId. Added: the first save replaces /new with the draft URL
// keeping what was typed, a refresh reopens the draft, Close/Back/link navigation, the return to the list with the new record focused, the draft ownership check (another patient's, unknown and closed
// drafts, with a request log proving no write), route-change isolation with a delayed answer, the reader redirect with no draft request, the old URL redirect, and a 390 px keyboard/overflow pass.

test.describe.configure({ mode: "serial" });

const OUT = process.env.PRESCRIPTION_WORKFLOW_E2E_OUT ?? path.join(process.cwd(), "prescription-workflow-e2e-out");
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
const DENTIST_NAME = "Dr. Dana Dentist";

const csrf = async (page: Page) => (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;

async function api(page: Page, method: "post" | "put" | "get" | "delete", url: string, data?: unknown, headers: Record<string, string> = {}, withCsrf = true) {
  const h = method === "get" || !withCsrf ? headers : { "X-CSRF-Token": await csrf(page), ...headers };
  const response = await page.request[method](url, method === "get" || method === "delete" ? { headers: h } : { headers: h, data });
  return { status: response.status(), body: (await response.json().catch(() => ({}))) as any };
}

function sql(statement: string) {
  const db = process.env.E2E_DB_NAME;
  if (!db) throw new Error("E2E_DB_NAME must name the database the API is using (the failed-log and immutability demonstrations need it)");
  execFileSync("sqlcmd", ["-S", sqlServer, "-d", db, "-I", "-b", "-Q", statement], { stdio: "pipe" });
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

const statusLine = (page: Page) => page.locator("p.alv-clinical__status").first();
const composer = (page: Page) => page.getByRole("form", { name: "Prescription composer" });
const confirmation = (page: Page) => page.getByRole("region", { name: "Confirm finalization" });
const safetyPanel = (page: Page) => page.getByRole("complementary", { name: "Patient safety" });
const record = (page: Page, status: string, medication: string) => page.locator(`li.alv-rx__item[data-status="${status}"]`).filter({ hasText: medication });
const recordsOf = async (page: Page, patient: string) => (await api(page, "get", `/api/patients/${patient}/prescription-records`)).body.prescriptions as any[];
const auditOf = async (type: string) => ((await api(admin, "get", "/api/auth/audit-log?take=1000")).body as any[]).filter((e) => e.eventType === type);

/**
 * ALV-N026 R02 (review item 2), corrected in R03: clicks a print button and returns what the browser did. The button must issue on the server (POST .../issues) and then fetch the issue's
 * PDF; the PDF must reach the user as a new tab or a download (either is accepted - the implemented flow opens a tab and sends it to the PDF), and the application page must never call
 * window.print(). R02's version counted only tabs still open and downloads on the application page, and so missed a headless browser that turns the new tab's navigation to a PDF into a
 * download on that tab (and may close it): every tab opened during the click is now counted even if it closed, downloads are heard on every page, and where the PDF arrived is recorded.
 * R05 (owner decision 2026-11-22): the intercepted browser response is kept for diagnostics only (status, Content-Type, Content-Length if sent, and the byte count Playwright observed,
 * which can be empty once the page has taken the body as a blob). The PDF's bytes are validated from one follow-up fetch of the same, already-issued PDF through the same signed-in
 * session; an empty or non-PDF follow-up is a product failure.
 */
async function pdfFromClick(page: Page, button: Locator) {
  await page.evaluate(() => { (window as any).__printed = 0; window.print = () => { (window as any).__printed++; }; });
  const context = page.context();
  const before = new Set(context.pages());
  const arrivals: string[] = [];
  const opened: Page[] = [];
  const onAppDownload = () => { arrivals.push("download on the application page"); };
  const onPage = (tab: Page) => {
    opened.push(tab);
    arrivals.push("new tab");
    tab.on("download", () => { arrivals.push("download on the new tab"); });
  };
  page.on("download", onAppDownload);
  context.on("page", onPage);
  try {
    const issued = page.waitForResponse((r) => r.request().method() === "POST" && /\/api\/prescriptions\/[0-9a-f-]+\/issues$/.test(new URL(r.url()).pathname));
    const pdf = page.waitForResponse((r) => r.request().method() === "GET" && /\/api\/prescription-issues\/[0-9a-f-]+\/pdf$/.test(new URL(r.url()).pathname));
    await button.click();
    const issue = await issued;
    const response = await pdf;
    let observedBytes: number | string;
    try { observedBytes = (await response.body()).length; } catch (e) { observedBytes = `unavailable: ${(e as Error).message.split("\n")[0]}`; }
    const intercepted = { status: response.status(), contentType: response.headers()["content-type"] ?? "", contentLength: response.headers()["content-length"] ?? null, observedBytes };
    await expect.poll(() => arrivals.length, { message: "the PDF reached the user as a tab or a download" }).toBeGreaterThan(0);
    await page.waitForTimeout(500);                                                                                // let a tab's download, if any, be heard before recording how it arrived
    const printed = await page.evaluate(() => (window as any).__printed as number);
    for (const tab of opened) if (!tab.isClosed() && !before.has(tab)) await tab.close();
    const issueId = ((await issue.json()) as { id: string }).id;
    const followUp = await page.request.get(`/api/prescription-issues/${issueId}/pdf`);                         // the same issued PDF, once, same signed-in session
    const bytes = await followUp.body();
    return {
      issueStatus: issue.status(), issueId, status: response.status(), contentType: intercepted.contentType, intercepted,
      followUpStatus: followUp.status(), followUpContentType: followUp.headers()["content-type"] ?? "", bytes,
      tabs: opened.length, downloads: arrivals.filter((a) => a.startsWith("download")).length, arrivals: [...arrivals], printed, pageUrl: page.url(),
    };
  } finally {
    page.off("download", onAppDownload);
    context.off("page", onPage);
  }
}

/**
 * The safe server-PDF result: the user's click got a 200 application/pdf in the browser and reached a tab or a download; the same issued PDF, fetched once more through the same session,
 * is a real PDF (an empty or non-PDF follow-up is a product failure); no application page was printed; and no application address or raw server detail is inside it.
 */
function expectServerPdf(result: Awaited<ReturnType<typeof pdfFromClick>>) {
  expect(result.issueStatus).toBe(201);
  expect(result.status).toBe(200);                                                                               // the browser-side request
  expect(result.contentType).toMatch(/^application\/pdf/);
  expect(result.arrivals.length).toBeGreaterThan(0);
  expect(result.followUpStatus, "PRODUCT: the authenticated follow-up fetch of the issued PDF").toBe(200);
  expect(result.followUpContentType, "PRODUCT: the follow-up is a PDF").toMatch(/^application\/pdf/);
  expect(result.bytes.length, "PRODUCT: the follow-up PDF is not empty").toBeGreaterThan(0);
  expect(result.bytes.subarray(0, 5).toString("latin1"), "PRODUCT: the follow-up starts with the PDF signature").toBe("%PDF-");
  expect(result.printed).toBe(0);                                                                                 // the application page was never printed
  const raw = result.bytes.toString("latin1");
  expect(raw).not.toContain(new URL(result.pageUrl).host);                                                        // no app address
  expect(raw).not.toMatch(/localhost|\/api\/|Exception|stack trace/i);
}

/** ALV-N042: the one Prescriptions page of a patient. */
async function gotoList(page: Page, patient = ids.ann) {
  await page.goto(`/patients/${patient}/prescriptions`);
  await expect(page.getByRole("heading", { name: "Prescriptions", exact: true, level: 2 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Prescriptions on record" })).toBeVisible();
}
const listUrl = (patient: string) => new RegExp(`/patients/${patient}/prescriptions$`);
const draftUrl = (patient: string) => new RegExp(`/patients/${patient}/prescriptions/drafts/([0-9a-f-]{36})$`);
/** An in-app route change (no document load), the way the router itself moves: push the address and announce it. */
async function routeInApp(page: Page, url: string) {
  await page.evaluate((u) => { history.pushState(history.state, "", u); window.dispatchEvent(new PopStateEvent("popstate", { state: history.state })); }, url);
}
/** Every prescription-draft request the page makes, for the "no draft request" and "no write" proofs. */
function draftRequests(page: Page) {
  const seen: string[] = [];
  const on = (r: { method(): string; url(): string }) => { const u = new URL(r.url()).pathname; if (/prescription-drafts/.test(u)) seen.push(`${r.method()} ${u}`); };
  page.on("request", on);
  return { seen, stop: () => page.off("request", on) };
}
const noSideways = async (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

type Entry = { medication: string; dose?: string; unit?: string; frequency?: string; instructions?: string; quantity?: string; quantityUnit?: string; refills?: string };
async function fill(page: Page, e: Entry, complete = true) {
  const c = composer(page);
  await c.getByLabel("Medication").fill(e.medication);
  await c.getByLabel("Medication").press("Tab");
  await c.getByLabel("Dose", { exact: true }).fill(e.dose ?? "500");
  await c.getByLabel("Unit", { exact: true }).selectOption(e.unit ?? "mg");
  await c.getByLabel("How often").selectOption(e.frequency ?? "Three times daily");
  if (!complete) return;
  await c.getByLabel("Instructions for the patient").fill(e.instructions ?? "Take one with food until finished.");
  await c.getByLabel("Quantity", { exact: true }).fill(e.quantity ?? "21");
  await c.getByLabel("Quantity unit").selectOption(e.quantityUnit ?? "capsule");
  await c.getByLabel("Refills").fill(e.refills ?? "0");
}

async function newDraft(page: Page) {
  await page.getByRole("button", { name: "New prescription", exact: true }).click();
  await expect(page).toHaveURL(/\/prescriptions\/new$/);
  await expect(composer(page)).toBeVisible();
}

/** Finalizes the entry in the composer through the confirmation. */
async function finalize(page: Page, medication: string) {
  await composer(page).getByRole("button", { name: "Finalize…" }).click();
  await expect(confirmation(page)).toBeVisible();
  await confirmation(page).getByRole("button", { name: "Finalize prescription" }).click();
  await expect(page).toHaveURL(/\/prescriptions$/);                                                         // ALV-N042: back on the list (replace)
  await expect(statusLine(page)).toContainText(`${medication} finalized and logged.`);
}

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  stamp = Date.now();
  adminContext = await browser.newContext();
  admin = await adminContext.newPage();
  expect((await createAccount(admin.request, { username: `admin-${stamp}`, password: "admin-password-1!", role: "Admin" })).ok()).toBeTruthy();
  await signIn(admin, `admin-${stamp}`, "admin-password-1!");
  for (const role of ["Dentist", "Hygienist", "FrontDesk"]) {
    const userId = await createUser(role, `${role.toLowerCase()}-${stamp}`);
    if (role === "Dentist") {
      ids.dentistUser = userId;
      expect((await api(admin, "post", "/api/test-support/staff-profiles", { displayName: `${DENTIST_NAME} ${stamp}`, userAccountId: userId })).status, "staff profile for the dentist").toBe(201);
    }
    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, `${role.toLowerCase()}-${stamp}`, PASSWORD);
    sessions[role] = { context, page };
  }
  evidence.stamp = stamp;
});

test.afterAll(async () => {
  writeFileSync(path.join(OUT, "prescription-workflow-evidence.json"), JSON.stringify(evidence, null, 2));
  for (const s of Object.values(sessions)) await s.context.close();
  await adminContext?.close();
});

test("SETUP: Ann has her allergies reviewed (penicillin and latex); Bo's allergies were never reviewed", async () => {
  const front = sessions.FrontDesk.page;
  const dentist = sessions.Dentist.page;
  const patient = async (firstName: string, lastName: string, key: string, dob: string, phone: string, address: string) => {
    const r = await api(front, "post", "/api/patients", { firstName, lastName, dateOfBirth: dob, sex: "Female", phone, addressLine1: address, city: "Austin", state: "TX", postalCode: "78701" }, { "Idempotency-Key": `${key}-${stamp}` });
    expect(r.status).toBe(201);
    return r.body.id as string;
  };
  ids.ann = await patient("Ann", "Alder", "rxw-ann", "1985-03-09", "555-010-0100", "1 Main St");
  ids.bo = await patient("Bo", "Brandt", "rxw-bo", "1972-11-21", "555-010-0222", "9 Oak Ave");
  for (const [name, reaction, severity] of [["Penicillin", "Hives", "Severe"], ["Latex", "Rash", "Mild"]]) {
    expect((await api(dentist, "post", `/api/patients/${ids.ann}/clinical-record/items`, { kind: "Allergy", name, reaction, severity })).status, name).toBe(200);
  }
  expect((await api(dentist, "put", `/api/patients/${ids.ann}/clinical-record/sections/Allergy/review`, { state: "Reviewed" })).status).toBe(200);
  // what the shared safety framework (ALV-N011) knows besides allergies: a current medication and an active alert, shown while prescribing
  expect((await api(dentist, "post", `/api/patients/${ids.ann}/clinical-record/items`, { kind: "Medication", name: "Lisinopril", dose: "10 mg", frequency: "daily" })).status).toBe(200);
  expect((await api(dentist, "post", `/api/patients/${ids.ann}/safety/alerts`, { category: "Condition", title: "Prosthetic heart valve", severity: "High", sourceNote: "Reported by the patient" })).status).toBe(200);
});

test("THE SCREEN: a prescriber gets the composer beside the safety panel and a banner that says no drug-knowledge source is configured", async () => {
  const page = sessions.Dentist.page;
  await gotoList(page);
  await expect(page.getByRole("tab", { name: "Prescriptions" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Write a prescription" })).toHaveCount(0);                       // ALV-N042: one tab
  await expect(page.getByRole("tablist", { name: "Prescriptions sections" })).toHaveCount(0);
  await expect(page.getByRole("note").filter({ hasText: "Not configured" })).toContainText("Drug interaction checking and clinical dose-appropriateness checking are not configured");
  await scanBothThemes(page, "list-writer");
  await newDraft(page);
  await expect(page.getByRole("heading", { name: "Prescription composer", exact: true })).toBeFocused();   // focus moves to the composer when it opens
  await expect(page.getByRole("note").filter({ hasText: "Not configured" })).toBeVisible();
  const panel = safetyPanel(page);
  await expect(panel).toContainText("Penicillin (high) Hives");
  await expect(panel.getByRole("list", { name: "Current medications" })).toContainText("Lisinopril");               // current medications and ALV-N011 alerts are visible while prescribing
  await expect(panel.getByRole("list", { name: "Other active alerts" })).toContainText("Prosthetic heart valve (high)");
  await expect(panel).toContainText("Not checked: drug interactions, and whether a dose is clinically appropriate");
  await expect(composer(page)).toContainText("not checked against any clinical dose range");
  await expect(composer(page)).toContainText("no controlled-substance rule");                          // the quantity and refills limitation
  await expect(page.locator("body")).not.toContainText(/interaction check(ed|s) passed|dose is (safe|appropriate)|cleared/i);
  await shot(page, "01-composer.png");
  await scanBothThemes(page, "composer");
});

test("A DRAFT is saved incomplete, kept across a reload, and an incomplete one is not finalized (every missing part is named)", async () => {
  const page = sessions.Dentist.page;
  await gotoList(page);
  const historyBefore = await page.evaluate(() => history.length);
  await newDraft(page);
  await fill(page, { medication: "Naproxen", dose: "250" }, false);
  await composer(page).getByLabel("Instructions for the patient").fill("Typed before the first save");
  await composer(page).getByRole("button", { name: "Save draft" }).click();
  await expect(composer(page)).toContainText("Draft saved. Nothing is final until you finalize it.");
  await expect(page).toHaveURL(draftUrl(ids.ann));                                                           // ALV-N042: /new was replaced by the draft's own URL...
  expect(await page.evaluate(() => history.length)).toBe(historyBefore + 1);                                 // ...without a further history entry
  await expect(composer(page).getByLabel("Medication")).toHaveValue("Naproxen");                              // and the form kept everything typed
  await composer(page).getByLabel("Instructions for the patient").fill("");                                  // (the incomplete proof below needs it empty)
  await composer(page).getByRole("button", { name: "Save draft" }).click();
  await expect(composer(page)).toContainText("Draft saved.");
  ids.naproxenDraft = draftUrl(ids.ann).exec(page.url())![1];

  await page.reload();                                                                                       // a refresh reopens the saved draft by its URL
  await expect(composer(page).getByLabel("Medication")).toHaveValue("Naproxen");
  await expect(composer(page).getByLabel("Dose", { exact: true })).toHaveValue("250");
  await gotoList(page);
  await expect(page.getByRole("list", { name: "Open drafts" })).toContainText("Naproxen");                 // the draft survived the reload
  await page.getByRole("button", { name: "Continue draft Naproxen" }).click();
  await expect(page).toHaveURL(new RegExp(`/prescriptions/drafts/${ids.naproxenDraft}$`));
  await expect(composer(page).getByLabel("Medication")).toHaveValue("Naproxen");

  await composer(page).getByRole("button", { name: "Finalize…" }).click();
  await expect(composer(page)).toContainText("This prescription is not ready to finalize. Complete the entries marked below.");
  const problems = composer(page).getByRole("list", { name: "Entries to correct" });
  for (const text of ["Write the instructions for the patient", "Enter the quantity to dispense", "Choose the quantity unit", "Enter the number of refills"]) await expect(problems).toContainText(text);
  await expect(composer(page).getByLabel("Instructions for the patient")).toHaveAttribute("aria-invalid", "true");
  await expect(confirmation(page)).toHaveCount(0);
  expect(await recordsOf(page, ids.ann)).toHaveLength(0);
  await shot(page, "02-incomplete-not-finalized.png");
  await scanBothThemes(page, "incomplete");

  await composer(page).getByLabel("Quantity", { exact: true }).fill("a lot");
  await composer(page).getByRole("button", { name: "Save draft" }).click();
  await expect(composer(page).getByRole("list", { name: "Entries to correct" })).toContainText("Enter the quantity as a number");   // caught on the screen; nothing is sent
  evidence.draft = { savedIncomplete: true, survivedReload: true, finalizedWhileIncomplete: 0, firstSaveReplacedUrl: true, formKeptOnFirstSave: true, refreshReopened: true };
});

test("FINALIZING: a complete entry goes through a confirmation, is logged with the user and the time, and appears with its instructions, quantity and refills", async () => {
  const page = sessions.Dentist.page;
  await gotoList(page);
  await page.getByRole("button", { name: "Continue draft Naproxen" }).click();
  await composer(page).getByRole("button", { name: "Discard draft" }).click();
  await composer(page).getByLabel(/Why are you discarding this draft/).fill("Started with the wrong medication.");
  await composer(page).getByRole("button", { name: "Confirm discard" }).click();
  await expect(page).toHaveURL(listUrl(ids.ann));
  await expect(statusLine(page)).toContainText("The draft was discarded. It is kept in the record and cannot be finalized.");
  // ALV-N039 Phase B (review R01, D-1): the Prescriptions tab's open-draft count through a real finalize; the tab's accessible name stays "Prescriptions"
  const rxTab = page.getByRole("tablist", { name: "Patient workspace sections" }).getByRole("tab", { name: "Prescriptions", exact: true });
  const rxPill = rxTab.locator(".alv-tab-count");
  await expect(rxPill, "no open draft left after the discard").toHaveCount(0);
  await expect(rxTab).not.toHaveAttribute("aria-describedby", /.+/);
  // ALV-N039 Phase B (review R02): a second open draft (Cefalexin) stays open through the finalize, so the count must go 2 -> 1, not just disappear;
  // it is discarded at the end of this step so later steps keep their assumptions
  const other = await apiDraft(ids.ann, "Cefalexin");
  try {
  await gotoList(page);
  await expect(page.getByRole("list", { name: "Open drafts" })).toContainText("Cefalexin");
  await expect(rxPill, "the second open draft is counted").toHaveText("1");

  const before = (await auditOf("PrescriptionRecorded")).length;
  await newDraft(page);
  await fill(page, { medication: "Amoxicillin" });
  await expect(safetyPanel(page)).toContainText("This is a name comparison only, not a clearance.");     // amoxicillin is a penicillin; the check does not know that and says so
  await composer(page).getByRole("button", { name: "Finalize…" }).click();
  await expect(confirmation(page)).toBeVisible();
  await expect(rxPill, "the draft saved on the way to the confirmation is counted beside the other open draft").toHaveText("2");
  await expect(rxTab).toHaveAccessibleDescription("2 open prescription drafts");
  for (const text of ["Amoxicillin", "500 mg, three times daily", "Take one with food until finished.", "21 capsule", "cannot be edited afterwards", "Not checked:"]) await expect(confirmation(page)).toContainText(text);
  expect((await recordsOf(page, ids.ann)).length).toBe(0);                                                  // nothing is recorded until it is confirmed
  await shot(page, "03-confirmation.png");
  await scanBothThemes(page, "confirmation");
  await confirmation(page).getByRole("button", { name: "Finalize prescription" }).click();
  await expect(page).toHaveURL(listUrl(ids.ann));                                                            // ALV-N042: back on the verified patient's list...
  await expect(statusLine(page)).toContainText("Amoxicillin finalized and logged.");                          // ...the existing message announced (role=status)...
  await expect(statusLine(page)).toHaveAttribute("role", "status");
  await expect(record(page, "Active", "Amoxicillin").getByRole("heading", { name: "Amoxicillin" })).toBeFocused();   // ...and the new record focused
  await expect(rxPill, "finalizing refreshes the count to the one draft still open, without a reload").toHaveText("1");   // ALV-N039 Phase B: 2 -> 1; a positive 1 proves the refreshed count arrived
  await expect(rxTab).toHaveAccessibleDescription("1 open prescription draft");
  await expect(rxTab).toHaveAccessibleName("Prescriptions");
  await expect(page.getByRole("list", { name: "Open drafts" })).toContainText("Cefalexin");                  // the other draft is still open
  evidence.finalizeCount = { afterDiscard: 0, secondDraftOpen: 1, atConfirmation: 2, afterFinalize: 1, descriptions: ["2 open prescription drafts", "1 open prescription draft"], reloaded: false, nameStaysPrescriptions: true };
  await page.goBack();                                                                                       // Back does not return to the closed draft
  await expect(page).not.toHaveURL(/\/prescriptions\/(new|drafts\/)/);

  await gotoList(page);
  const item = record(page, "Active", "Amoxicillin");
  await expect(item).toContainText("Take one with food until finished.");
  await expect(item).toContainText("Quantity 21 capsule · Refills 0");
  await expect(item).toContainText(`Prescribed by ${DENTIST_NAME} ${stamp}`);
  await expect(item).toContainText("name comparison, not a clearance");
  await shot(page, "04-finalized.png");

  const rows = await recordsOf(page, ids.ann);
  expect(rows).toHaveLength(1);
  expect([rows[0].status, rows[0].instructions, rows[0].quantityValue, rows[0].refills, rows[0].hasDetails]).toEqual(["Active", "Take one with food until finished.", 21, 0, true]);
  const audit = await auditOf("PrescriptionRecorded");
  expect(audit).toHaveLength(before + 1);
  expect(audit[0].performedByUserAccountId).toBe(ids.dentistUser);
  expect(new Date(audit[0].timestampUtc).getTime()).toBeGreaterThan(Date.now() - 10 * 60_000);
  // who and when, never the contents. ALV-N028 A-H1 (owner decision 2026-12-15): checked over the content fields only, so a random audit id such as
  // 5004dc78-... is not read as a dose; the dose is matched as a whole value, so a leaked "500" or "500 mg" still fails (support/auditPrivacy.mjs).
  const content = auditContent(audit[0]);
  expect(content).not.toMatch(/Amoxicillin|Penicillin|Latex|food/);
  expect(content).not.toMatch(wholeNumber(500));
  ids.amoxicillin = rows[0].id;
  evidence.finalized = { recorded: 1, loggedWithUser: true, containsNoClinicalContent: true, returnedToList: true, newRecordFocused: true, backDidNotReopen: true };
  } finally {
    const current = (await api(page, "get", `/api/prescription-drafts/${other.id}`)).body.draft;
    expect((await api(page, "post", `/api/prescription-drafts/${other.id}/discard`, { rowVersion: current.rowVersion, reason: "N039 Phase B second-draft proof" })).status, "the second draft is discarded").toBeLessThan(300);
  }
});

test("STORY-016 CRITERION 2 IN THE COMPOSER: an incorrect dose is named beside its box with what was typed kept and the ceiling said not to be a clinical limit; correcting it saves", async () => {
  const page = sessions.Dentist.page;
  await gotoList(page);
  await newDraft(page);
  await fill(page, { medication: "Clindamycin", dose: "6000", frequency: "Three times daily", quantity: "21" });
  await composer(page).getByRole("button", { name: "Save draft" }).click();
  await expect(composer(page)).toContainText("Nothing was saved. Correct the entries marked below.");
  await expect(composer(page)).toContainText("is above the 5000 mg this screen accepts");
  await expect(composer(page)).toContainText("not a clinical dose limit");
  await expect(composer(page).getByLabel("Dose", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(composer(page).getByLabel("Dose", { exact: true })).toHaveValue("6000");                       // what was typed is still there
  await expect(composer(page).getByLabel("Medication")).toHaveValue("Clindamycin");
  await expect(page).toHaveURL(/\/prescriptions\/new$/);                                                       // nothing was saved, so no draft URL
  expect((await api(page, "get", `/api/patients/${ids.ann}/prescription-drafts`)).body.drafts.filter((d: any) => d.medication === "Clindamycin")).toHaveLength(0);
  await shot(page, "05a-incorrect-dose-refused.png");
  await composer(page).getByLabel("Dose", { exact: true }).fill("four hundred");                              // not a number: caught in the browser, nothing is sent
  await composer(page).getByRole("button", { name: "Save draft" }).click();
  await expect(composer(page)).toContainText("Enter the dose as a number, for example 500 or 2.5.");
  await composer(page).getByLabel("Dose", { exact: true }).fill("300");
  await finalize(page, "Clindamycin");
  await expect(record(page, "Active", "Clindamycin")).toContainText("300 mg");
  evidence.incorrectDose = { refusedAt: 6000, finalizedAt: 300, where: "composer" };
});

test("ALLERGY MATCH: penicillin waits for the dentist's own words, then finalizes with them kept", async () => {
  const page = sessions.Dentist.page;
  await gotoList(page);
  await newDraft(page);
  await fill(page, { medication: "Penicillin V Potassium", dose: "500", frequency: "Four times daily", quantity: "40" });
  await expect(safetyPanel(page)).toContainText("matches an allergy recorded for this patient");
  await composer(page).getByRole("button", { name: "Finalize…" }).click();
  const note = composer(page).getByLabel(/Why are you prescribing this despite the matching allergy/);
  await expect(note).toBeFocused();
  await expect(confirmation(page)).toHaveCount(0);
  expect((await recordsOf(page, ids.ann)).filter((r) => r.medication.startsWith("Penicillin"))).toHaveLength(0);
  await shot(page, "05-allergy-match-needs-review.png");
  await note.fill("Childhood rash, tolerated since; discussed with the patient today.");
  await finalize(page, "Penicillin V Potassium");
  const item = record(page, "Active", "Penicillin V Potassium");
  await expect(item).toContainText("matched a recorded allergy (Penicillin); the prescriber reviewed it");
  await expect(item).toContainText("Prescriber's review: Childhood rash, tolerated since; discussed with the patient today.");
});

test("UNREVIEWED ALLERGIES: Bo's list is never treated as clear: finalizing waits for the dentist's own words", async () => {
  const page = sessions.Dentist.page;
  await gotoList(page, ids.bo);
  await newDraft(page);
  await fill(page, { medication: "Ibuprofen", dose: "200", frequency: "Twice daily", quantity: "20", quantityUnit: "tablet" });
  await composer(page).getByRole("button", { name: "Finalize…" }).click();
  const note = composer(page).getByLabel(/allergies are not established\. Confirm in your own words/);
  await expect(note).toBeFocused();
  expect(await recordsOf(page, ids.bo)).toHaveLength(0);
  await shot(page, "06-unreviewed-allergies.png");
  await note.fill("Asked the patient today: no allergies.");
  await finalize(page, "Ibuprofen");
  await expect(record(page, "Active", "Ibuprofen")).toContainText("allergies were not established when this was prescribed");
});

test("AMENDING replaces a prescription without editing it: the original stays as it was and shows Superseded", async () => {
  const page = sessions.Dentist.page;
  await gotoList(page);
  await record(page, "Active", "Amoxicillin").getByRole("button", { name: "Amend Amoxicillin" }).click();
  await expect(page).toHaveURL(draftUrl(ids.ann));
  await expect(statusLine(page)).toContainText("An amendment was started as a draft. The original stays active until you finalize it.");
  await expect(page.getByRole("heading", { name: "Amend a prescription (draft)" })).toBeVisible();
  await expect(composer(page).getByLabel("Dose")).toHaveValue("500");                                       // prefilled from the original
  expect((await recordsOf(page, ids.ann)).find((r) => r.id === ids.amoxicillin).status).toBe("Active");        // nothing has changed yet
  await composer(page).getByLabel("Dose").fill("250");
  await composer(page).getByRole("button", { name: "Finalize…" }).click();
  await expect(confirmation(page)).toContainText("It will replace the prescription it amends");
  await confirmation(page).getByRole("button", { name: "Finalize prescription" }).click();
  await expect(page).toHaveURL(listUrl(ids.ann));
  await expect(statusLine(page)).toContainText("Amoxicillin finalized and logged.");

  await expect(record(page, "Superseded", "Amoxicillin")).toContainText("500 mg");
  await expect(record(page, "Superseded", "Amoxicillin")).toContainText("Replaced by a later amendment (listed above).");          // ALV-N042: the amendment sentences on the one list
  await expect(record(page, "Active", "Amoxicillin")).toContainText("This is an amendment; it replaces an earlier version (listed below).");
  await expect(record(page, "Active", "Amoxicillin")).toContainText("250 mg");
  await expect(record(page, "Superseded", "Amoxicillin").getByRole("button", { name: /^(Amend|Cancel|Discontinue) / })).toHaveCount(0);   // an ended prescription cannot end again
  const rows = await recordsOf(page, ids.ann);
  const old = rows.find((r) => r.id === ids.amoxicillin);
  expect([old.status, old.doseValue, old.events.map((e: any) => e.eventType)]).toEqual(["Superseded", 500, ["Finalized", "Superseded"]]);
  expect(old.supersededByPrescriptionId).toBe(rows.find((r) => r.status === "Active" && r.medication === "Amoxicillin").id);
  await shot(page, "07-amended.png");
});

test("CANCELLING needs a reason: without one nothing is recorded, with one the prescription is cancelled and says so when printed", async () => {
  const page = sessions.Dentist.page;
  await gotoList(page);
  const item = record(page, "Active", "Penicillin V Potassium");
  await item.getByRole("button", { name: "Cancel Penicillin V Potassium" }).click();
  await item.getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(item).toContainText("Nothing was recorded.");
  await expect(item).toContainText("Say why, in your own words");
  expect((await recordsOf(page, ids.ann)).find((r) => r.medication === "Penicillin V Potassium").status).toBe("Active");
  await item.getByLabel(/Why is this prescription being cancelled/).fill("Entered for the wrong patient.");
  await item.getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(statusLine(page)).toContainText("Penicillin V Potassium cancelled and logged.");
  const cancelled = record(page, "Cancelled", "Penicillin V Potassium");
  await expect(cancelled).toContainText("Cancelled: it should not be taken or dispensed");
  await expect(cancelled.getByRole("button", { name: "Print Penicillin V Potassium (PDF)" })).toHaveCount(0);       // an ended prescription is never printed to dispense
  const copy = await pdfFromClick(page, cancelled.getByRole("button", { name: "Record copy of Penicillin V Potassium (PDF)" }));
  expectServerPdf(copy);                                                                                         // its watermark text is proven on the rendered PDF server-side
  evidence.recordCopyArrivals = copy.arrivals;
  evidence.recordCopyIntercepted = copy.intercepted;                                                              // diagnostics: what Playwright saw of the browser's own response
  await expect(statusLine(page)).toContainText("A record copy dated today was issued and opened as a PDF.");
  await shot(page, "08-cancelled-record-copy.png");
  const events = (await recordsOf(page, ids.ann)).find((r) => r.medication === "Penicillin V Potassium").events;
  expect([events.at(-1).eventType, events.at(-1).reason]).toEqual(["Cancelled", "Entered for the wrong patient."]);
  const audit = (await auditOf("PrescriptionCancelled"))[0];
  expect(audit.performedByUserAccountId).toBe(ids.dentistUser);
  expect(JSON.stringify(audit)).not.toMatch(/wrong patient|Penicillin/);                                   // the reason is kept with the prescription, never in the log
});

test("PRINTING: Print (PDF) issues the prescription on the server and opens the server's PDF; the application page is never printed and each issue is logged with who and when", async () => {
  const page = sessions.Dentist.page;
  await gotoList(page);
  const item = record(page, "Active", "Amoxicillin");
  await expect(item.getByRole("button", { name: "Print", exact: true })).toHaveCount(0);                          // no in-app print preview any more
  const issuedBefore = (await auditOf("PrescriptionIssued")).length;
  const first = await pdfFromClick(page, item.getByRole("button", { name: "Print Amoxicillin (PDF)" }));
  expectServerPdf(first);
  await expect(statusLine(page)).toContainText("The prescription was issued and opened as a PDF.");
  await expect(page.getByRole("article", { name: "Prescription" })).toHaveCount(0);                               // nothing is laid out on the application page
  await shot(page, "09-print-pdf-opened.png");
  await scanBothThemes(page, "print-pdf");

  const again = await pdfFromClick(page, item.getByRole("button", { name: "Print Amoxicillin (PDF)" }));          // a second click is a second issue, also a server PDF
  expectServerPdf(again);
  expect(again.issueId).not.toBe(first.issueId);
  const pdf = await page.request.get(`/api/prescription-issues/${first.issueId}/pdf`);                          // the first issue reprints as a PDF
  expect([pdf.status(), pdf.headers()["content-type"]?.startsWith("application/pdf")]).toEqual([200, true]);
  expect((await api(page, "get", `/api/prescriptions/${ids.amoxicillin}/print`)).status).toBe(410);               // the old browser print is retired

  const issued = await auditOf("PrescriptionIssued");
  expect(issued.length).toBeGreaterThanOrEqual(issuedBefore + 2);
  expect(issued.every((e) => e.performedByUserAccountId === ids.dentistUser && !Number.isNaN(Date.parse(e.timestampUtc)))).toBe(true);
  // ALV-N028 A-H1 (owner decision 2026-12-15, U-134): content fields only (random ids can begin 250...), the dose as a whole value, bare or formatted
  for (const entry of issued) {
    const content = auditContent(entry);
    expect(content).not.toMatch(/Amoxicillin|Ann/);
    expect(content).not.toMatch(wholeNumber(250));
  }
  evidence.print = { flow: "server PDF", arrivals: { first: first.arrivals, again: again.arrivals, recordCopy: evidence.recordCopyArrivals },
    intercepted: { first: first.intercepted, again: again.intercepted, recordCopy: evidence.recordCopyIntercepted }, followUpBytes: { first: first.bytes.length, again: again.bytes.length },
    windowPrintCalls: first.printed + again.printed, issues: issued.length };
});

test("FAILURE PATH: when the log is unavailable nothing is finalized, no internals are shown, and the same finalization works once it is back", async () => {
  const page = sessions.Dentist.page;
  await gotoList(page);
  await newDraft(page);
  await fill(page, { medication: "Naproxen", dose: "250", frequency: "Twice daily", quantity: "14", quantityUnit: "tablet" });
  const before = { rows: (await recordsOf(page, ids.ann)).length, audit: (await auditOf("PrescriptionRecorded")).length };
  sql(`CREATE TRIGGER [TR_Test_RefuseRecorded] ON [AuditLogEntries] INSTEAD OF INSERT AS
BEGIN
    IF EXISTS (SELECT 1 FROM inserted WHERE EventType = 'PrescriptionRecorded') THROW 59040, 'audit unavailable', 1;
    INSERT INTO [AuditLogEntries] SELECT * FROM inserted;
END`);
  try {
    await composer(page).getByRole("button", { name: "Finalize…" }).click();
    await confirmation(page).getByRole("button", { name: "Finalize prescription" }).click();
    await expect(composer(page)).toContainText("Nothing was saved: The prescription could not be saved, so nothing was recorded.");
    await expect(composer(page)).not.toContainText(/audit|SqlException|sql/i);
    await expect(composer(page).getByLabel("Medication")).toHaveValue("Naproxen");                          // what was typed is still there
    expect((await recordsOf(page, ids.ann)).length).toBe(before.rows);
    expect((await auditOf("PrescriptionRecorded")).length).toBe(before.audit);
    await shot(page, "10-failed-log-nothing-finalized.png");
  } finally {
    sql("DROP TRIGGER [TR_Test_RefuseRecorded]");
  }
  await finalize(page, "Naproxen");
  expect((await recordsOf(page, ids.ann)).length).toBe(before.rows + 1);
  expect((await auditOf("PrescriptionRecorded")).length).toBe(before.audit + 1);
  evidence.failurePath = { finalizedWhileLogDown: 0, finalizedAfter: 1 };

  await record(page, "Active", "Naproxen").getByRole("button", { name: "Discontinue Naproxen" }).click();                // and a discontinuation records a reason
  await record(page, "Active", "Naproxen").getByLabel(/Why is this prescription being discontinued/).fill("Stopped after stomach upset.");
  await record(page, "Active", "Naproxen").getByRole("button", { name: "Confirm discontinuation" }).click();
  await expect(statusLine(page)).toContainText("Naproxen discontinued and logged.");
  await expect(record(page, "Discontinued", "Naproxen")).toContainText("Discontinued: it was stopped.");
});

test("A PRESCRIPTION SAVED BEFORE THE WORKFLOW says so, cannot be printed, and is amended by filling in the rest", async () => {
  const dentist = sessions.Dentist.page;
  const legacy = await api(dentist, "post", `/api/patients/${ids.bo}/prescriptions`, { idempotencyKey: `legacy-${stamp}`, medication: "Acetaminophen", doseValue: 500, doseUnit: "mg", frequency: "Every 6 hours", reviewNote: "Asked the patient today: no allergies." });
  expect(legacy.status).toBe(200);
  await gotoList(dentist, ids.bo);
  const item = record(dentist, "Active", "Acetaminophen");
  await expect(item).toContainText("Saved before instructions, quantity and refills were recorded. Amend it to add them; it cannot be printed until then.");
  await expect(item.getByRole("button", { name: /^Print / })).toHaveCount(0);
  expect((await api(dentist, "post", `/api/prescriptions/${legacy.body.prescription.id}/issues`, { kind: "RecordCopy", idempotencyKey: `legacy-copy-${stamp}` })).body.error).toBe("print_incomplete");
  await item.getByRole("button", { name: "Amend Acetaminophen" }).click();
  await expect(dentist).toHaveURL(draftUrl(ids.bo));
  await expect(composer(dentist).getByLabel("Instructions for the patient")).toHaveValue("");
  await composer(dentist).getByRole("button", { name: "Finalize…" }).click();
  await expect(composer(dentist)).toContainText("This prescription is not ready to finalize");
  await shot(dentist, "11-legacy-amend-needs-details.png");
});

test("READ-ONLY: a hygienist reads and prints but cannot change anything and is refused by the server; front desk has no tab and is refused", async () => {
  const hyg = sessions.Hygienist.page;
  const log = draftRequests(hyg);
  await gotoList(hyg);
  await expect(hyg.getByRole("button", { name: "New prescription", exact: true })).toHaveCount(0);
  await expect(hyg.getByRole("button", { name: /^Continue draft/ })).toHaveCount(0);
  await expect(hyg.getByRole("heading", { name: "Drafts" })).toHaveCount(0);
  await expect(safetyPanel(hyg)).toContainText("Penicillin (high) Hives");                                   // the read-only safety panel stays for readers
  await expect(hyg.getByText("You can read and print these but your role cannot prescribe.")).toBeVisible();
  const item = record(hyg, "Active", "Amoxicillin");
  await expect(item).toBeVisible();
  await expect(hyg.getByRole("button", { name: /^(Amend|Cancel|Discontinue) / })).toHaveCount(0);
  await expect(item.getByRole("button", { name: "Print Amoxicillin (PDF)" })).toBeVisible();
  await shot(hyg, "12-hygienist-read-only.png");
  await scanBothThemes(hyg, "list-reader");
  // ALV-N042: a reader on a composer URL lands on the list (replace) and no draft is ever asked for
  const openDraft = (await api(sessions.Dentist.page, "get", `/api/patients/${ids.ann}/prescription-drafts`)).body.drafts as any[];
  const someDraft = openDraft[0]?.id ?? ids.naproxenDraft;
  for (const theme of ["light", "dark"] as const) {
    await setTheme(hyg, theme);
    for (const sub of ["new", `drafts/${someDraft}`]) {
      await hyg.goto(`/patients/${ids.ann}/prescriptions/${sub}`);
      await expect(hyg).toHaveURL(listUrl(ids.ann));
      await expect(hyg.getByText("You can read and print these but your role cannot prescribe.")).toBeVisible();
      await expect(composer(hyg)).toHaveCount(0);
      await expect(hyg.getByLabel("Medication", { exact: true })).toHaveCount(0);                      // exact: the safety panel has a "Current medications" list
    }
  }
  await setTheme(hyg, "light");
  await hyg.goto(`/patients/${ids.ann}/prescription-composer`);                                                // the retired URL
  await expect(hyg).toHaveURL(listUrl(ids.ann));
  log.stop();
  expect(log.seen, "a reader never asks for a draft").toEqual([]);
  evidence.readerRedirect = { urls: ["new", "drafts/:id", "prescription-composer"], themes: ["light", "dark"], draftRequests: log.seen.length };
  const draft = { idempotencyKey: "ro", medication: "Ibuprofen", doseValue: 400, doseUnit: "mg", frequency: "Once daily", instructions: "x", quantityValue: 1, quantityUnit: "tablet", refills: 0 };
  expect((await api(hyg, "post", `/api/patients/${ids.ann}/prescription-drafts`, draft)).status).toBe(403);
  expect((await api(hyg, "post", `/api/prescriptions/${ids.amoxicillin}/cancel`, { reason: "x" })).status).toBe(403);
  expect((await api(sessions.Dentist.page, "post", `/api/patients/${ids.ann}/prescription-drafts`, draft, {}, false)).status).toBe(400);   // no CSRF token

  const front = sessions.FrontDesk.page;
  await front.goto(`/patients/${ids.ann}`);
  await expect(front.getByRole("tab", { name: "Write a prescription" })).toHaveCount(0);
  await expect(front.getByRole("tab", { name: "Prescriptions" })).toHaveCount(0);
  for (const sub of ["prescriptions", "prescriptions/new", `prescriptions/drafts/${someDraft}`, "prescription-composer"]) {                // the existing denial on every prescriptions URL
    await front.goto(`/patients/${ids.ann}/${sub}`);
    await expect(front.getByText(/don't have permission/i).first(), sub).toBeVisible();
  }
  expect((await api(front, "get", `/api/patients/${ids.ann}/prescription-records`)).status).toBe(403);
  expect((await api(front, "post", `/api/patients/${ids.ann}/prescription-drafts`, draft)).status).toBe(403);
  evidence.readOnly = { hygienistWrite: 403, frontDeskRead: 403 };
});

/** ALV-N042: a draft made through the API for one patient (for the ownership and isolation steps). */
async function apiDraft(patient: string, medication: string) {
  const r = await api(sessions.Dentist.page, "post", `/api/patients/${patient}/prescription-drafts`,
    { idempotencyKey: `n042-${medication}-${stamp}`, medication, doseValue: 100, doseUnit: "mg", frequency: "Once daily", instructions: null, quantityValue: null, quantityUnit: null, refills: null, reviewNote: null });
  expect(r.status, `draft ${medication}`).toBeLessThan(300);
  return r.body.draft as { id: string; rowVersion: string };
}

test("ALV-N042 DRAFT OWNERSHIP: another patient's, an unknown and a closed draft link show only a message and the list link, and nothing is written", async () => {
  const page = sessions.Dentist.page;
  const bos = await apiDraft(ids.bo, "Fluconazole");
  const closed = await apiDraft(ids.ann, "Metronidazole");
  expect((await api(page, "post", `/api/prescription-drafts/${closed.id}/discard`, { rowVersion: closed.rowVersion, reason: "N042 closed-draft proof" })).status).toBeLessThan(300);
  const cases: [string, string][] = [
    [bos.id, "This draft does not belong to this patient."],
    ["00000000-0000-4000-8000-000000000042", "This draft was not found."],
    [closed.id, "This draft is no longer open."],
  ];
  const log = draftRequests(page);
  for (const [draftId, message] of cases) {
    await page.goto(`/patients/${ids.ann}/prescriptions/drafts/${draftId}`);
    await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
    await expect(page.getByRole("link", { name: "Prescriptions", exact: true })).toHaveAttribute("href", `/patients/${ids.ann}/prescriptions`);
    await expect(page.getByText(/Fluconazole|Metronidazole/)).toHaveCount(0);
    await expect(composer(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^(Save draft|Finalize…|Discard draft|Close)$/ })).toHaveCount(0);       // anchored: the shell's "Close patient" is not a composer action
  }
  await shot(page, "15-draft-of-another-patient-refused.png");
  log.stop();
  expect(log.seen.filter((r) => !r.startsWith("GET ")), "no write was made to any refused draft").toEqual([]);
  expect((await api(page, "get", `/api/prescription-drafts/${bos.id}`)).body.draft.medication).toBe("Fluconazole");   // Bo's draft is untouched
  ids.boDraft = bos.id;
  evidence.ownership = { refused: cases.length, writes: 0, requests: log.seen };
});

test("ALV-N042 ROUTE-CHANGE ISOLATION: a late answer for an earlier draft never shows under a later draft's URL", async () => {
  const page = sessions.Dentist.page;
  const anns = await apiDraft(ids.ann, "Doxycycline");
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  await page.route(`**/api/prescription-drafts/${anns.id}`, async (route) => { await gate; await route.continue(); });
  try {
    await gotoList(page);
    await page.getByRole("button", { name: "Continue draft Doxycycline" }).click();                          // Ann's draft: its answer is held back
    await expect(page.getByText("Loading the draft…")).toBeVisible();
    await routeInApp(page, `/patients/${ids.bo}/prescriptions/drafts/${ids.boDraft}`);                         // in-app move to Bo's draft
    await expect(composer(page).getByLabel("Medication")).toHaveValue("Fluconazole");
    release();
    await page.waitForTimeout(1500);                                                                           // the held answer for Ann's draft arrives now
    await expect(page.getByText("Doxycycline")).toHaveCount(0);
    await expect(composer(page).getByLabel("Medication")).toHaveValue("Fluconazole");
    await expect(page).toHaveURL(new RegExp(`/patients/${ids.bo}/prescriptions/drafts/${ids.boDraft}$`));
  } finally {
    release();
    await page.unroute(`**/api/prescription-drafts/${anns.id}`);
  }
  evidence.isolation = { lateAnswerShown: false };
});

test("ALV-N042 NAVIGATION: Close and Back from a list-opened composer, Close from a direct visit, the Prescriptions link, the unsaved-edits question, and the retired URL", async () => {
  const page = sessions.Dentist.page;
  // list-opened: Close is Back, and the next Back does not reopen the composer
  await gotoList(page, ids.bo);
  await page.getByRole("button", { name: "Continue draft Fluconazole" }).click();
  await expect(composer(page)).toBeVisible();
  await composer(page).getByRole("button", { name: "Close" }).click();
  await expect(page).toHaveURL(listUrl(ids.bo));
  await page.goForward();                                                                                    // the composer's entry is ahead, not behind: Back cannot reopen it
  await expect(page).toHaveURL(draftUrl(ids.bo));
  await page.goBack();
  await expect(page).toHaveURL(listUrl(ids.bo));
  // list-opened: browser Back with unsaved edits asks first; "no" keeps the composer and what was typed
  await page.getByRole("button", { name: "Continue draft Fluconazole" }).click();
  await composer(page).getByLabel("Instructions for the patient").fill("Unsaved words");
  const answers: string[] = [];
  const onDialog = (d: import("@playwright/test").Dialog) => { answers.push(d.message()); void (answers.length === 1 ? d.dismiss() : d.accept()); };
  page.on("dialog", onDialog);
  try {
    await page.goBack();
    await expect(composer(page).getByLabel("Instructions for the patient")).toHaveValue("Unsaved words");
    await page.getByRole("link", { name: "Prescriptions", exact: true }).click();                                // the link asks too; this time the answer is yes
    await expect(page).toHaveURL(listUrl(ids.bo));
  } finally {
    page.off("dialog", onDialog);
  }
  expect(answers).toEqual(["You have unsaved changes. Discard them?", "You have unsaved changes. Discard them?"]);
  // direct visit: Close replaces the composer with that patient's list
  await page.goto(`/patients/${ids.bo}/prescriptions/drafts/${ids.boDraft}`);
  const before = await page.evaluate(() => history.length);
  await composer(page).getByRole("button", { name: "Close" }).click();
  await expect(page).toHaveURL(listUrl(ids.bo));
  expect(await page.evaluate(() => history.length)).toBe(before);
  // the retired URL replaces itself with the list
  await page.goto(`/patients/${ids.ann}/prescription-composer`);
  await expect(page).toHaveURL(listUrl(ids.ann));
  evidence.navigation = { listOpenedCloseIsBack: true, directCloseReplaces: true, unsavedQuestions: answers.length, retiredUrlRedirects: true };
});

/** ALV-N042 R02: what the user can actually see of the focused element in the live viewport: null when its top edge and centre are on screen and nothing (the sticky status line included) is drawn over them. */
async function focusObscured(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return "nothing focused";
    const r = el.getBoundingClientRect();
    for (const [x, y] of [[r.left + r.width / 2, r.top + Math.min(3, r.height / 2)], [r.left + r.width / 2, r.top + r.height / 2]]) {
      if (y < 0 || y >= window.innerHeight || x < 0 || x >= window.innerWidth) return `off screen at ${Math.round(x)},${Math.round(y)}`;
      const hit = document.elementFromPoint(x, y);
      if (!hit || !(hit === el || el.contains(hit))) return `covered by ${hit ? `${hit.tagName.toLowerCase()}.${(hit as HTMLElement).className} "${(hit.textContent ?? "").trim().slice(0, 50)}"` : "nothing"}`;
    }
    return null;
  });
}
const focusedName = (page: Page) => page.evaluate(() => { const el = document.activeElement as HTMLElement | null; return el ? (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 60) : ""; });
/** Presses Tab (or Shift+Tab) until the target has focus; returns how many presses it took, or -1. */
async function keyTo(page: Page, target: Locator, key = "Tab", max = 80) {
  for (let i = 1; i <= max; i++) {
    await page.keyboard.press(key);
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return i;
  }
  return -1;
}

test("ALV-N042 390 px: no sideways scroll on the list and the composer, keyboard order, focus on open, nothing focused is hidden by the status line, and the safeguards reached by keyboard", async () => {
  test.setTimeout(120_000);
  const page = sessions.Dentist.page;
  // Bo gets an allergy after his Fluconazole draft was saved, so the draft opens with the changed-list alert and its acknowledgement control
  expect((await api(page, "post", `/api/patients/${ids.bo}/clinical-record/items`, { kind: "Allergy", name: "Sulfonamide", reaction: "Hives", severity: "Mild" })).status).toBe(200);
  await page.setViewportSize({ width: 390, height: 844 });
  const narrow: Record<string, unknown> = { width: 390, height: 844 };
  try {
    await gotoList(page, ids.bo);
    expect(await noSideways(page), "list: no sideways scroll").toBe(true);
    await page.getByRole("button", { name: "New prescription", exact: true }).focus();
    // forward through the list to its last stop, then back: every stop is checked on screen as the browser scrolled it
    const forward: { name: string; obscured: string | null }[] = [];
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press("Tab");
      const name = await focusedName(page);
      if (!(await page.locator("section.alv-rx").evaluate((s) => s.contains(document.activeElement)))) break;
      forward.push({ name, obscured: await focusObscured(page) });
    }
    const cont = forward.findIndex((n) => n.name.startsWith("Continue draft"));
    const firstAction = forward.findIndex((n) => /^(Print|Record copy|Amend) /.test(n.name));
    expect(cont, `Tab reaches Continue draft after New prescription (${forward.map((f) => f.name).join(" | ")})`).toBeGreaterThanOrEqual(0);
    expect(firstAction, "then a record action").toBeGreaterThan(cont);
    const backward: { name: string; obscured: string | null }[] = [];
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press("Shift+Tab");
      if (!(await page.locator("section.alv-rx").evaluate((s) => s.contains(document.activeElement)))) break;
      backward.push({ name: await focusedName(page), obscured: await focusObscured(page) });
    }
    narrow.listForward = forward; narrow.listBackward = backward;
    await shot(page, "16-narrow-390-list.png");
    // "Prescriptions on record": scrolled to the top of the live viewport (the worst place for a sticky line), then its first action reached with Shift+Tab from the end of the list
    const recHeading = page.getByRole("heading", { name: "Prescriptions on record" });
    await recHeading.evaluate((h) => h.scrollIntoView({ block: "start" }));
    narrow.recordHeading = await recHeading.evaluate((h) => {
      const r = h.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + 4, r.top + r.height / 2);
      return { top: Math.round(r.top), visibleUncovered: r.top >= 0 && r.bottom <= window.innerHeight && !!hit && (hit === h || h.contains(hit)) };
    });
    await page.screenshot({ path: path.join(OUT, "16b-narrow-390-live-record-heading.png") });
    const firstRecordAction = page.getByRole("list", { name: "Prescriptions on record" }).getByRole("button").first();
    await page.getByRole("list", { name: "Prescriptions on record" }).getByRole("button").last().focus();
    expect(await keyTo(page, firstRecordAction, "Shift+Tab"), "Shift+Tab back to the first record action").toBeGreaterThan(0);
    narrow.firstRecordActionObscured = await focusObscured(page);
    await page.screenshot({ path: path.join(OUT, "16c-narrow-390-live-first-record-action.png") });
    expect(narrow.recordHeading, "the record heading is on screen and uncovered").toEqual({ top: expect.any(Number), visibleUncovered: true });
    expect(narrow.firstRecordActionObscured, "the first record action is on screen and uncovered when focused").toBeNull();
    expect([...forward, ...backward].filter((f) => f.obscured), "no focused list control is hidden by the status line or off screen").toEqual([]);

    await page.getByRole("button", { name: "Continue draft Fluconazole" }).click();
    await expect(page.getByRole("heading", { name: "Prescription composer", exact: true })).toBeFocused();
    expect(await noSideways(page), "composer: no sideways scroll").toBe(true);
    await expect(page.getByRole("note").filter({ hasText: "Not configured" })).toBeVisible();
    await expect(safetyPanel(page)).toContainText("Not checked: drug interactions");
    // the safety acknowledgement control, reached by Tab from the focused heading and pressed with Enter
    const changed = page.getByRole("alert").filter({ hasText: "changed since you last looked" });
    await expect(changed).toContainText("Allergy: Sulfonamide");
    const ack = changed.getByRole("button", { name: "I have read the changes" });
    const ackPresses = await keyTo(page, ack);
    expect(ackPresses, "Tab reaches I have read the changes").toBeGreaterThan(0);
    const ackObscured = await focusObscured(page);
    await page.screenshot({ path: path.join(OUT, "17a-narrow-390-ack-focused.png") });
    await page.keyboard.press("Enter");
    await expect(composer(page)).toContainText("You have acknowledged the allergy and medication lists as they are now.");
    await expect(changed).toHaveCount(0);
    // Finalize… by keyboard: Bo's allergies are not established, so the own-words box appears (with the missing parts of this incomplete draft); reach it with Tab
    const finalizeBtn = composer(page).getByRole("button", { name: "Finalize…" });
    expect(await keyTo(page, finalizeBtn), "Tab reaches Finalize…").toBeGreaterThan(0);
    await page.keyboard.press("Enter");
    const ownWords = composer(page).getByLabel(/allergies are not established\. Confirm in your own words/);
    await expect(ownWords).toBeVisible();
    await page.getByRole("heading", { name: "Prescription composer", exact: true }).focus();
    const ownPresses = await keyTo(page, ownWords);
    expect(ownPresses, "Tab reaches the own-words box").toBeGreaterThan(0);
    const ownObscured = await focusObscured(page);
    await page.screenshot({ path: path.join(OUT, "17b-narrow-390-own-words-focused.png") });
    await page.keyboard.type("Asked the patient at the chair.");
    await expect(ownWords).toHaveValue("Asked the patient at the chair.");
    await ownWords.fill("");                                                                                     // leave nothing unsaved for the next step
    expect(await noSideways(page), "composer with the safeguards showing: no sideways scroll").toBe(true);
    await shot(page, "17-narrow-390-composer-problems.png");
    narrow.composer = { ackTabPresses: ackPresses, ackObscured, ownWordsTabPresses: ownPresses, ownWordsObscured: ownObscured };
    expect(ackObscured, "the acknowledgement control is on screen and uncovered when focused").toBeNull();
    expect(ownObscured, "the own-words box is on screen and uncovered when focused").toBeNull();
  } finally {
    evidence.narrow = { ...narrow, sidewaysScroll: false };
    await page.setViewportSize({ width: 1280, height: 720 });                                                   // Desktop Chrome, as the project starts
  }
  await scanBothThemes(page, "composer-problems");                                                              // the theme switch is in the collapsed menu at 390 px: scanned at the desktop size, same screen
});

test("NOTHING CAN BE EDITED OR DELETED: no route does it and the database refuses it too", async () => {
  const dentist = sessions.Dentist.page;
  for (const verb of ["put", "delete"] as const) {
    expect([404, 405], `${verb} must not be routed`).toContain((await api(dentist, verb, `/api/prescriptions/${ids.amoxicillin}`, { medication: "x" })).status);
  }
  expect([404, 405], "a draft is never deleted").toContain((await api(dentist, "delete", `/api/prescription-drafts/${ids.amoxicillin}`)).status);
  for (const statement of ["UPDATE [Prescriptions] SET [DoseValue] = 1", "DELETE FROM [Prescriptions]", "UPDATE [PrescriptionDetails] SET [Refills] = 5", "DELETE FROM [PrescriptionDetails]",
    "UPDATE [PrescriptionEvents] SET [Reason] = 'x'", "DELETE FROM [PrescriptionEvents]", "DELETE FROM [PrescriptionDrafts]", "UPDATE [PrescriptionDrafts] SET [Medication] = 'x' WHERE [Status] <> 'Draft'"])
    expect(() => sql(statement), statement).toThrow();
  const old = (await recordsOf(dentist, ids.ann)).find((r) => r.id === ids.amoxicillin);
  expect([old.doseValue, old.refills]).toEqual([500, 0]);
});

test("AN ALLERGY ADDED AFTER THE DRAFT WAS STARTED is shown and must be acknowledged before the prescription can be finalized", async () => {
  const page = sessions.Dentist.page;
  await gotoList(page);
  await newDraft(page);
  await fill(page, { medication: "Cephalexin", dose: "250", frequency: "Four times daily", quantity: "28" });
  await composer(page).getByRole("button", { name: "Save draft" }).click();
  await expect(composer(page)).toContainText("Draft saved.");
  expect((await api(sessions.Dentist.page, "post", `/api/patients/${ids.ann}/clinical-record/items`, { kind: "Allergy", name: "Codeine", reaction: "Nausea", severity: "Mild" })).status).toBe(200);

  await gotoList(page);
  await page.getByRole("button", { name: "Continue draft Cephalexin" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "changed since you last looked" });
  await expect(alert).toContainText("Allergy: Codeine");
  await shot(page, "13-allergy-added-after-draft.png");
  await scanBothThemes(page, "list-changed");

  await composer(page).getByRole("button", { name: "Finalize…" }).click();
  await expect(composer(page)).toContainText("Read the changes below, then continue.");
  await expect(confirmation(page)).toHaveCount(0);                                                        // a change is never overridden silently
  expect((await recordsOf(page, ids.ann)).filter((r) => r.medication === "Cephalexin")).toHaveLength(0);

  await alert.getByRole("button", { name: "I have read the changes" }).click();
  await expect(composer(page)).toContainText("You have acknowledged the allergy and medication lists as they are now.");
  await expect(alert).toHaveCount(0);
  await composer(page).getByRole("button", { name: "Finalize…" }).click();
  const note = composer(page).getByLabel(/allergies are not established\. Confirm in your own words/);       // an allergy was added after the list was confirmed, so it needs the dentist's words too
  await expect(note).toBeFocused();
  await note.fill("Reviewed the new codeine allergy with the patient; no conflict.");
  await finalize(page, "Cephalexin");
  evidence.staleLists = { acknowledged: true, finalized: 1 };
});

test("TRUST: every finalized prescription is in the audit log with the dentist's id and a time, and none of it names a medication, a dose or an allergy", async () => {
  const dentist = sessions.Dentist.page;
  const finalized = (await recordsOf(dentist, ids.ann)).length + (await recordsOf(dentist, ids.bo)).length;
  const audit = await auditOf("PrescriptionRecorded");
  expect(audit).toHaveLength(finalized);                                                                    // one per prescription, the one saved through STORY-016's route included
  expect(audit.every((e) => e.performedByUserAccountId === ids.dentistUser && !Number.isNaN(Date.parse(e.timestampUtc)) && e.correlationId)).toBe(true);
  const all = [...await auditOf("PrescriptionDraftCreated"), ...await auditOf("PrescriptionDraftChanged"), ...await auditOf("PrescriptionDraftDiscarded"), ...await auditOf("PrescriptionDraftSafetyAcknowledged"),
    ...await auditOf("PrescriptionAmendmentStarted"), ...await auditOf("PrescriptionSuperseded"), ...await auditOf("PrescriptionCancelled"), ...await auditOf("PrescriptionDiscontinued"), ...audit];
  expect(JSON.stringify(all)).not.toMatch(/Amoxicillin|Penicillin|Latex|Codeine|Naproxen|Cephalexin|Ibuprofen|Acetaminophen|wrong patient|upset/);
  evidence.trust = { finalized, auditEntries: audit.length, clinicalContentInLog: false };
  await gotoList(dentist);
  await shot(dentist, "14-final-list.png");
});
