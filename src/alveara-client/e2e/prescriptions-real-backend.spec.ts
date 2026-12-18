import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { sqlServer } from "./support/sqlServer";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createAccount } from "./support/testAccounts";
import { auditContent, wholeNumber } from "./support/auditPrivacy.mjs";

// STORY-016 demo, un-mocked: a real Chromium against the real Vite proxy -> real Alveara.Api -> real SQL Server.
// Excluded from the default mocked run (playwright.config.ts) and run with playwright.prescriptions.config.ts against an API the caller started (see docs/testing/REAL_BACKEND_E2E.md).
// A dentist prescribes for a patient whose allergies are recorded: a correct entry is saved and logged with who and when; an incorrect dose is refused beside its box with what was typed kept and the message
// saying the ceiling is not a clinical limit; a medication that matches a recorded allergy is refused until the dentist gives their own words, and is then saved with them; a patient whose allergies were never
// reviewed gets the same treatment, never "clear"; when the log is unavailable nothing is saved and the same click works once it is back; a replay changes nothing; a hygienist reads and cannot prescribe.
// ALV-N042 (OD-1): the quick form is retired from the screen; its API, its records and STORY-016's criteria stay. This spec is now the LEGACY-API proof: saving through POST /api/patients/{id}/prescriptions
// is checked, logged with the user and the time (TRUST), replay-safe and append-only, and saves nothing when the log is unavailable; what it saved appears on the one Prescriptions list as an entry saved
// before the workflow. The screen proofs of STORY-016's criteria (allergy check, own words, an incorrect dose corrected) moved to the composer in prescription-workflow-real-backend.spec.ts.

test.describe.configure({ mode: "serial" });

const OUT = process.env.PRESCRIPTIONS_E2E_OUT ?? path.join(process.cwd(), "prescriptions-e2e-out");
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
  if (!db) throw new Error("E2E_DB_NAME must name the database the API is using (the failed-log demonstration needs it)");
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
const safetyPanel = (page: Page) => page.getByRole("complementary", { name: "Patient safety" });
const list = (page: Page) => page.getByRole("list", { name: "Prescriptions on record" });
const prescriptionsOf = async (page: Page, patient: string) => (await api(page, "get", `/api/patients/${patient}/prescriptions`)).body.prescriptions as any[];
const recordedAudit = async () => ((await api(admin, "get", "/api/auth/audit-log?take=500")).body as any[]).filter((e) => e.eventType === "PrescriptionRecorded");
const legacySave = (page: Page, patient: string, key: string, e: { medication: string; doseValue: number; frequency: string; reviewNote?: string | null }) =>
  api(page, "post", `/api/patients/${patient}/prescriptions`, { idempotencyKey: `${key}-${stamp}`, doseUnit: "mg", reviewNote: null, ...e });

async function gotoTab(page: Page, patient = ids.ann) {
  await page.goto(`/patients/${patient}/prescriptions`);
  await expect(page.getByRole("heading", { name: "Prescriptions", exact: true, level: 2 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Prescriptions on record" })).toBeVisible();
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
  writeFileSync(path.join(OUT, "prescriptions-evidence.json"), JSON.stringify(evidence, null, 2));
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
  ids.ann = await patient("Ann", "Alder", "rx-ann", "1985-03-09", "555-010-0100", "1 Main St");
  ids.bo = await patient("Bo", "Brandt", "rx-bo", "1972-11-21", "555-010-0222", "9 Oak Ave");
  for (const [name, reaction, severity] of [["Penicillin", "Hives", "Severe"], ["Latex", "Rash", "Mild"]]) {
    expect((await api(dentist, "post", `/api/patients/${ids.ann}/clinical-record/items`, { kind: "Allergy", name, reaction, severity })).status, name).toBe(200);
  }
  expect((await api(dentist, "put", `/api/patients/${ids.ann}/clinical-record/sections/Allergy/review`, { state: "Reviewed" })).status).toBe(200);
});

test("THE LIST: the one Prescriptions page has no quick form; the safety panel says what is recorded and what is NOT checked; an empty list says what that means", async () => {
  const page = sessions.Dentist.page;
  await gotoTab(page);
  await expect(page.getByRole("form", { name: "Prescribe a medication" })).toHaveCount(0);                     // ALV-N042 OD-1: retired from the screen
  await expect(page.getByRole("button", { name: "New prescription", exact: true })).toBeVisible();
  const panel = safetyPanel(page);
  await expect(panel).toContainText("Penicillin (high) Hives");
  await expect(panel).toContainText("Latex (low) Rash");
  await expect(panel).toContainText("Not checked: drug interactions, and whether a dose is clinically appropriate");
  await expect(page.getByText(/means none has been recorded here, not that none was ever given/)).toBeVisible();
  await shot(page, "01-prescriptions-list.png");
  await scanBothThemes(page, "prescriptions-list");
});

test("CRITERION 1 and TRUST (legacy API): a correct entry is checked for allergies, saved, logged with the user and the time, and listed on the one Prescriptions page", async () => {
  const page = sessions.Dentist.page;
  const before = (await recordedAudit()).length;
  const saved = await legacySave(page, ids.ann, "rx-ibuprofen", { medication: "Ibuprofen", doseValue: 400, frequency: "Three times daily" });
  expect([saved.status, saved.body.replayed]).toEqual([200, false]);
  const rows = await prescriptionsOf(page, ids.ann);
  expect(rows).toHaveLength(1);
  expect([rows[0].medication, rows[0].doseValue, rows[0].doseUnit, rows[0].frequency, rows[0].allergyOutcome]).toEqual(["Ibuprofen", 400, "mg", "Three times daily", "NoRecordedMatch"]);
  const audit = await recordedAudit();
  expect(audit).toHaveLength(before + 1);
  const entry = audit[0];
  expect(entry.performedByUserAccountId).toBe(ids.dentistUser);
  expect(entry.targetUserAccountId).toBe(rows[0].id);
  expect(new Date(entry.timestampUtc).getTime()).toBeGreaterThan(Date.now() - 10 * 60_000);
  // the log names who and when, never the medication, the dose or an allergy. ALV-N028 U-138 (owner decision 2026-12-16): checked over the content
  // fields only, and the dose as a whole value (support/auditPrivacy.mjs, as W47)
  const content = auditContent(entry);
  expect(content).not.toMatch(/Ibuprofen|Penicillin|Latex/);
  expect(content).not.toMatch(wholeNumber(400));

  await gotoTab(page);                                                                                         // the quick entry is on the one list, amendable and not printable
  const item = list(page).getByRole("listitem").filter({ hasText: "Ibuprofen" }).first();
  await expect(item).toContainText(`Prescribed by ${DENTIST_NAME} ${stamp}`);
  await expect(item).toContainText("No recorded allergy matched this medication's name. That is a name comparison, not a clearance.");
  await expect(item).toContainText("Saved before instructions, quantity and refills were recorded. Amend it to add them; it cannot be printed until then.");
  await expect(item.getByRole("button", { name: /PDF/ })).toHaveCount(0);
  await expect(item.getByRole("button", { name: "Amend Ibuprofen" })).toBeVisible();
  await shot(page, "02-legacy-entry-listed.png");
  evidence.audit = { events: audit.length, performedBy: "dentist", containsNoClinicalContent: true, savedThrough: "POST /api/patients/{id}/prescriptions" };
});

test("ALLERGY RULES (legacy API): a match or an unreviewed list is refused until the prescriber's own words are given, then saved with them", async () => {
  const page = sessions.Dentist.page;
  const refused = await legacySave(page, ids.ann, "rx-pen", { medication: "Penicillin V Potassium", doseValue: 500, frequency: "Four times daily" });
  expect([refused.status, refused.body.error]).toEqual([409, "allergy_review_required"]);
  expect((await prescriptionsOf(page, ids.ann)).filter((r) => r.medication.startsWith("Penicillin"))).toHaveLength(0);
  const reviewed = await legacySave(page, ids.ann, "rx-pen-2", { medication: "Penicillin V Potassium", doseValue: 500, frequency: "Four times daily", reviewNote: "Childhood rash, tolerated since." });
  expect(reviewed.status).toBe(200);
  expect([reviewed.body.prescription.allergyOutcome, reviewed.body.prescription.allergyMatches]).toEqual(["RecordedAllergyMatch", "Penicillin"]);
  const unreviewed = await legacySave(page, ids.bo, "rx-bo", { medication: "Ibuprofen", doseValue: 200, frequency: "Twice daily" });
  expect([unreviewed.status, unreviewed.body.error]).toEqual([409, "allergy_review_required"]);
  expect(await prescriptionsOf(page, ids.bo)).toHaveLength(0);
  const over = await legacySave(page, ids.ann, "rx-over", { medication: "Amoxicillin", doseValue: 6000, frequency: "Three times daily" });     // CRITERION 2 on the legacy route
  expect([over.status, over.body.error]).toEqual([400, "validation_failed"]);
  expect(JSON.stringify(over.body.problems)).toContain("not a clinical dose limit");
  evidence.allergyRules = { matchRefused: 409, unreviewedRefused: 409, overCeilingRefused: 400 };
});

test("FAILURE PATH (legacy API): when the log is unavailable nothing is saved and no internals are returned, and the same request works once it is back", async () => {
  const page = sessions.Dentist.page;
  const before = { rows: (await prescriptionsOf(page, ids.ann)).length, audit: (await recordedAudit()).length };
  sql(`CREATE TRIGGER [TR_Test_RefusePrescriptionAudit] ON [AuditLogEntries] INSTEAD OF INSERT AS
BEGIN
    IF EXISTS (SELECT 1 FROM inserted WHERE EventType = 'PrescriptionRecorded') THROW 59040, 'audit unavailable', 1;
    INSERT INTO [AuditLogEntries] SELECT * FROM inserted;
END`);
  const entry = { medication: "Naproxen", doseValue: 250, frequency: "Twice daily" };
  try {
    const refused = await legacySave(page, ids.ann, "rx-naproxen", entry);
    expect([refused.status, refused.body.error]).toEqual([503, "save_failed"]);
    expect(refused.body.message).toContain("The prescription could not be saved, so nothing was recorded.");
    expect(JSON.stringify(refused.body)).not.toMatch(/audit|SqlException|sql/i);
    expect(await prescriptionsOf(page, ids.ann)).toHaveLength(before.rows);
    expect(await recordedAudit()).toHaveLength(before.audit);
  } finally {
    sql("DROP TRIGGER [TR_Test_RefusePrescriptionAudit]");
  }
  const again = await legacySave(page, ids.ann, "rx-naproxen", entry);                                        // the same request, the same save key
  expect(again.status).toBe(200);
  expect(await prescriptionsOf(page, ids.ann)).toHaveLength(before.rows + 1);
  expect(await recordedAudit()).toHaveLength(before.audit + 1);
  evidence.failurePath = { savedWhileLogDown: 0, savedAfter: 1, through: "API" };
});

test("REPLAY and APPEND-ONLY: the same request again changes nothing, a changed one under the same key is a conflict, and a prescription can be neither changed nor deleted", async () => {
  const dentist = sessions.Dentist.page;
  const body = { idempotencyKey: `replay-${stamp}`, medication: "Acetaminophen", doseValue: 500, doseUnit: "mg", frequency: "Every 6 hours", reviewNote: null };
  const before = (await prescriptionsOf(dentist, ids.ann)).length;
  const first = await api(dentist, "post", `/api/patients/${ids.ann}/prescriptions`, body);
  const again = await api(dentist, "post", `/api/patients/${ids.ann}/prescriptions`, body);
  expect([first.status, first.body.replayed, again.status, again.body.replayed, again.body.prescription.id]).toEqual([200, false, 200, true, first.body.prescription.id]);
  const other = await api(dentist, "post", `/api/patients/${ids.ann}/prescriptions`, { ...body, medication: "Naproxen" });
  expect([other.status, other.body.error]).toEqual([409, "idempotency_key_reused"]);
  expect(await prescriptionsOf(dentist, ids.ann)).toHaveLength(before + 1);

  const id = first.body.prescription.id;
  for (const verb of ["put", "delete"] as const) expect([404, 405], `${verb} must not be routed`).toContain((await api(dentist, verb, `/api/patients/${ids.ann}/prescriptions/${id}`, { medication: "x" })).status);   // there is no route that changes or deletes one
  expect(() => sql("UPDATE [Prescriptions] SET [DoseValue] = 1")).toThrow();                                // and the database refuses it too
  expect(() => sql("DELETE FROM [Prescriptions]")).toThrow();
  expect((await prescriptionsOf(dentist, ids.ann)).find((p) => p.id === id).doseValue).toBe(500);
});

test("READ-ONLY: a hygienist reads the prescriptions and the safety panel on the one list, cannot prescribe and is refused by the server; front desk has no tab and is refused", async () => {
  const hyg = sessions.Hygienist.page;
  await gotoTab(hyg);
  await expect(hyg.getByRole("form")).toHaveCount(0);
  await expect(hyg.getByRole("button", { name: "New prescription", exact: true })).toHaveCount(0);
  await expect(hyg.getByText("You can read and print these but your role cannot prescribe.")).toBeVisible();
  await expect(safetyPanel(hyg)).toContainText("Penicillin (high) Hives");
  await expect(list(hyg)).toContainText("Ibuprofen");
  await shot(hyg, "08-hygienist-read-only.png");
  const body = { idempotencyKey: "ro", medication: "Ibuprofen", doseValue: 400, doseUnit: "mg", frequency: "Once daily", reviewNote: null };
  expect((await api(hyg, "post", `/api/patients/${ids.ann}/prescriptions`, body)).status).toBe(403);
  expect((await api(hyg, "post", `/api/patients/${ids.ann}/prescriptions/check`, body)).status).toBe(403);
  expect((await api(sessions.Dentist.page, "post", `/api/patients/${ids.ann}/prescriptions`, body, {}, false)).status).toBe(400);   // no CSRF token

  const front = sessions.FrontDesk.page;
  await front.goto(`/patients/${ids.ann}`);
  await expect(front.getByRole("tab", { name: "Prescriptions" })).toHaveCount(0);
  expect((await api(front, "get", `/api/patients/${ids.ann}/prescriptions`)).status).toBe(403);
  expect((await api(front, "post", `/api/patients/${ids.ann}/prescriptions`, body)).status).toBe(403);
  evidence.readOnly = { hygienistWrite: 403, frontDeskRead: 403 };
});

test("TRUST: every saved prescription is in the audit log with the dentist's id and a time, and none of it names a medication, a dose or an allergy", async () => {
  const audit = await recordedAudit();
  const saved = (await prescriptionsOf(sessions.Dentist.page, ids.ann)).length + (await prescriptionsOf(sessions.Dentist.page, ids.bo)).length;
  expect(audit).toHaveLength(saved);
  expect(audit.every((e) => e.performedByUserAccountId === ids.dentistUser && !Number.isNaN(Date.parse(e.timestampUtc)) && e.correlationId)).toBe(true);
  expect(JSON.stringify(audit)).not.toMatch(/Ibuprofen|Amoxicillin|Penicillin|Naproxen|Acetaminophen|Latex/);
  evidence.trust = { prescriptions: saved, auditEntries: audit.length };
  await gotoTab(sessions.Dentist.page);
  await shot(sessions.Dentist.page, "09-final-list.png");
  await expect(statusLine(sessions.Dentist.page)).toContainText("Nothing is final until you finalize a draft.");
});
