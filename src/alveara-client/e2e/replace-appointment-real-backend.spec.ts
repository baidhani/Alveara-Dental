import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createAccount, staffMemberNames } from "./support/testAccounts";

// ALV-N036 (OD-33; brief rev3 section 11), un-mocked: a real Chromium against the real Vite proxy -> real Alveara.Api -> real SQL Server.
// Excluded from the default mocked run (REAL_BACKEND_SPECS in playwright.config.ts); run with playwright.replace-appointment.config.ts through
// scripts/Invoke-RealBackendWalkthrough.ps1. An Office Manager replaces a Confirmed exam with a longer crown prep for another provider in the same slot and room;
// both appointments show the link and the history; a refused replacement (the room is taken by another booking) leaves the original intact; the Front Desk
// (no ReassignAppointmentProvider) is offered no Replace and is refused 403; the cancellations report shows the replaced line and counts no cancellation.
// Screenshots show the calendar drawer and the report only: no sign-in, password or token screen is ever captured.

test.describe.configure({ mode: "serial" });

const OUT = process.env.REPLACE_E2E_OUT ?? path.join(process.cwd(), "replace-e2e-out");
mkdirSync(OUT, { recursive: true });
const evidence: Record<string, unknown> = { axe: {} };
const shot = (page: Page, name: string) => page.screenshot({ path: path.join(OUT, name), fullPage: true });

const PASSWORD = "replace-pass-1!";
const DAY = "2030-01-14";   // a Monday far in the future
let adminContext: BrowserContext, managerContext: BrowserContext, deskContext: BrowserContext;
let admin: Page, manager: Page, desk: Page;
let stamp = 0;
const ids: Record<string, string> = {};

const csrf = async (page: Page) => (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;
async function call(page: Page, method: "post" | "put" | "get", url: string, data?: unknown, headers: Record<string, string> = {}) {
  const h = method === "get" ? headers : { "X-CSRF-Token": await csrf(page), ...headers };
  const response = await page.request[method](url, method === "get" ? { headers: h } : { headers: h, data });
  return { status: response.status(), body: (await response.json().catch(() => ({}))) as Record<string, unknown> };
}

async function createUser(role: string, username: string) {
  const token = await csrf(admin);
  const reg = await createAccount(admin.request, { username, password: PASSWORD, role: "Unassigned" });
  expect(reg.ok(), `register ${role}`).toBeTruthy();
  const { id } = await reg.json();
  expect((await admin.request.put(`/api/auth/${id}/role`, { headers: { "X-CSRF-Token": token }, data: { role } })).ok()).toBeTruthy();
  expect((await admin.request.put(`/api/auth/${id}/enabled`, { headers: { "X-CSRF-Token": token }, data: { enabled: true } })).ok()).toBeTruthy();
}

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

async function scanBothThemes(page: Page, label: string) {
  for (const theme of ["light", "dark"] as const) {
    await page.getByRole("button", { name: /Light|Dark/ }).waitFor();
    if ((await page.locator("html").getAttribute("data-theme")) !== theme) await page.getByRole("button", { name: /Light|Dark/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await page.waitForTimeout(300);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const blocking = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
    (evidence.axe as Record<string, unknown>)[`${label}-${theme}`] = { blocking: blocking.length, passes: results.passes.length };
    expect(blocking.map((v) => `${v.id}:${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`), `${label} (${theme}): critical/serious axe violations`).toEqual([]);
  }
}

type Appt = { id: string; rowVersion: string; status: string; cancelCategory?: string | null; replacesAppointmentId?: string | null; replacedByAppointmentId?: string | null;
  providerId: string; operatoryId: string; startLocal: string; durationMinutes: number; appointmentTypeName: string; flowState?: string };

async function book(page: Page, patient: string, provider: string, operatory: string, startLocal: string, key: string, type = "exam") {
  const r = await call(page, "post", "/api/appointments", { patientId: patient, providerId: provider, operatoryId: operatory, appointmentTypeId: ids[type], startLocal }, { "Idempotency-Key": key });
  expect(r.status, `book ${startLocal}: ${JSON.stringify(r.body)}`).toBe(201);
  return r.body as unknown as Appt;
}
const get = async (page: Page, id: string) => (await call(page, "get", `/api/appointments/${id}`)).body as unknown as Appt;

async function openInCalendar(page: Page, id: string) {
  await page.goto("/calendar");
  await expect(page.getByRole("heading", { name: "Calendar", exact: true })).toBeVisible();
  await page.getByLabel("Date", { exact: true }).fill(DAY);
  await page.locator(`[data-appointment="${id}"]`).click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  stamp = Date.now();
  adminContext = await browser.newContext();
  admin = await adminContext.newPage();
  expect((await createAccount(admin.request, { username: `admin-${stamp}`, password: "admin-password-1!", role: "Admin" })).ok()).toBeTruthy();
  await signIn(admin, `admin-${stamp}`, "admin-password-1!");
  await createUser("OfficeManager", `manager-${stamp}`);
  await createUser("FrontDesk", `desk-${stamp}`);
  managerContext = await browser.newContext();
  manager = await managerContext.newPage();
  await signIn(manager, `manager-${stamp}`, PASSWORD);
  deskContext = await browser.newContext();
  desk = await deskContext.newPage();
  await signIn(desk, `desk-${stamp}`, PASSWORD);
  evidence.stamp = stamp;
});

test.afterAll(async () => {
  writeFileSync(path.join(OUT, "replace-e2e.json"), JSON.stringify(evidence, null, 2));
  await adminContext.close();
  await managerContext.close();
  await deskContext.close();
});

test("SETUP: two providers, two rooms, an exam and a crown prep type, two patients; Ann's 09:00 exam confirmed, Bo booked in Op 2 at 11:00", async () => {
  expect((await call(admin, "post", "/api/config/locations", { name: "Main Office" })).status).toBe(201);
  ids.op1 = (await call(admin, "post", "/api/config/operatories", { name: "Op 1" })).body.id as string;
  ids.op2 = (await call(admin, "post", "/api/config/operatories", { name: "Op 2" })).body.id as string;
  ids.exam = (await call(admin, "post", "/api/config/appointment-types", { name: "Exam", defaultDurationMinutes: 60 })).body.id as string;
  ids.crown = (await call(admin, "post", "/api/config/appointment-types", { name: "Crown prep", defaultDurationMinutes: 90 })).body.id as string;
  for (const [key, name] of [["rivera", "Dr. Rivera"], ["patel", "Dr. Patel"]] as const) {
    const staff = await call(admin, "post", "/api/config/staff-members", { ...staffMemberNames(name), jobTitle: "Dentist", username: `staff-${crypto.randomUUID()}`, role: "Dentist" }, { "Idempotency-Key": crypto.randomUUID() });
    ids[key] = (await call(admin, "post", "/api/config/providers", { staffProfileId: staff.body.staffProfileId, specialty: "General dentistry" })).body.id as string;
    const current = (await (await admin.request.get(`/api/config/providers/${ids[key]}/availability`)).json()) as { revision: number };
    const windows = [1, 2, 3, 4, 5].map((d) => ({ dayOfWeek: d, startLocal: "08:00", endLocal: "17:00" }));
    expect((await call(admin, "put", `/api/config/providers/${ids[key]}/availability`, { windows, revision: current.revision })).status).toBe(200);
  }
  for (const [first, dob, phone] of [["Ann", "1985-03-09", "555-010-0101"], ["Bo", "1990-01-01", "555-020-0202"]] as const) {
    const r = await call(desk, "post", "/api/patients", { firstName: first, lastName: "Replace", dateOfBirth: dob, sex: "Female", phone, addressLine1: "1 Main St", city: "Austin", state: "TX", postalCode: "78701" },
      { "Idempotency-Key": `rep-${first}-${stamp}` });
    expect(r.status).toBe(201);
    ids[first.toLowerCase()] = r.body.id as string;
  }
  const exam = await book(desk, ids.ann, ids.rivera, ids.op1, `${DAY}T09:00`, `rep-a1-${stamp}`);
  const confirmed = await call(desk, "post", `/api/visits/${exam.id}/state`, { target: "Confirmed", rowVersion: exam.rowVersion });
  expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
  ids.original = exam.id;
  ids.bo1 = (await book(desk, ids.bo, ids.patel, ids.op2, `${DAY}T11:00`, `rep-b1-${stamp}`)).id;
});

test("FRONT DESK: no Replace action is offered and the route refuses 403 replace_not_permitted, leaving the original as it was", async () => {
  await openInCalendar(desk, ids.original);
  const drawer = desk.getByRole("dialog");
  await expect(drawer.getByRole("button", { name: "Reschedule" })).toBeVisible();
  await expect(drawer.locator('[data-action="replace"]')).toHaveCount(0);
  const before = await get(desk, ids.original);
  const r = await call(desk, "post", `/api/appointments/${ids.original}/replace`,
    { rowVersion: before.rowVersion, appointmentTypeId: ids.crown, providerId: ids.patel, reason: "Front desk try" }, { "Idempotency-Key": `rep-desk-${stamp}` });
  expect([r.status, r.body.error]).toEqual([403, "replace_not_permitted"]);
  const after = await get(desk, ids.original);
  expect([after.status, after.rowVersion, after.flowState]).toEqual([before.status, before.rowVersion, "Confirmed"]);
  evidence.frontDesk = { offered: false, status: r.status };
});

test("REFUSED: a crown prep for Dr. Patel running into Bo's 11:00 in Op 2 is refused inside the step and the original stays Confirmed", async () => {
  await openInCalendar(manager, ids.original);
  const drawer = manager.getByRole("dialog");
  await drawer.locator('[data-action="replace"]').click();
  await expect(drawer.getByRole("heading", { name: "Replace the appointment for Ann Replace" })).toBeVisible();
  await drawer.getByLabel("Appointment type *").selectOption({ label: "Crown prep (90 min)" });
  await drawer.getByLabel("Provider *").selectOption({ label: "Dr. Patel" });
  await drawer.getByLabel("Operatory *").selectOption({ label: "Op 2" });
  await drawer.getByLabel("Start time *").fill("10:00");
  await drawer.getByLabel("Reason *").fill("Exam became a crown prep");
  await drawer.getByRole("button", { name: "Replace appointment" }).click();
  await expect(drawer.getByRole("alert")).toContainText(/already|in use|booked/i);
  const original = await get(manager, ids.original);
  expect([original.status, original.flowState, original.replacedByAppointmentId ?? null]).toEqual(["Scheduled", "Confirmed", null]);
  await shot(manager, "01-replace-refused.png");
  evidence.refused = { originalUnchanged: true };
});

test("REPLACE: the Office Manager replaces the Confirmed exam with a 90-minute crown prep for Dr. Patel in the same slot and room; both show the link and the history", async () => {
  const drawer = manager.getByRole("dialog");
  await drawer.getByLabel("Operatory *").selectOption({ label: "Op 1" });
  await drawer.getByLabel("Start time *").fill("09:00");
  await expect(drawer.getByTestId("replace-summary")).toContainText("books Crown prep (90 min) on 01/14/2030 09:00 with Dr. Patel in Op 1");
  await shot(manager, "02-replace-step.png");
  await scanBothThemes(manager, "replace-step");
  await drawer.getByRole("button", { name: "Replace appointment" }).click();
  await expect(drawer.getByRole("status")).toContainText("Appointment replaced.");
  await expect(drawer.getByTestId("replaced-by")).toContainText("Crown prep on 01/14/2030 09:00 with Dr. Patel");
  await expect(drawer.getByRole("cell", { name: "Replaced by a new appointment" })).toBeVisible();
  await expect(drawer.getByText(/Reason: Exam became a crown prep/)).toBeVisible();
  await shot(manager, "03-original-replaced.png");

  const original = await get(manager, ids.original);
  expect([original.status, original.cancelCategory]).toEqual(["Cancelled", "replaced"]);
  ids.replacement = original.replacedByAppointmentId as string;
  const replacement = await get(manager, ids.replacement);
  expect([replacement.status, replacement.flowState, replacement.replacesAppointmentId, replacement.providerId, replacement.operatoryId, replacement.startLocal, replacement.durationMinutes])
    .toEqual(["Scheduled", "Scheduled", ids.original, ids.patel, ids.op1, `${DAY}T09:00`, 90]);

  await drawer.locator('[data-action="open-replacement"]').click();
  await expect(drawer.getByTestId("replaces")).toContainText("Exam on 01/14/2030 09:00");
  await expect(drawer.getByRole("cell", { name: "Replaces an earlier appointment" })).toBeVisible();
  await shot(manager, "04-replacement.png");
  await scanBothThemes(manager, "replacement-drawer");
  await expect(manager.locator(`[data-appointment="${ids.original}"]`)).toHaveAttribute("aria-label", /Replaced/);
  evidence.replaced = { original: ids.original, replacement: ids.replacement };
});

test("REPORT: the cancellations report counts no cancellation and shows the replaced line", async () => {
  const api = await call(manager, "get", `/api/reports/cancellations?from=${DAY}&to=${DAY}`);
  expect(api.status).toBe(200);
  const data = (api.body.data ?? {}) as { totals: { booked: number; cancelled: number }; replaced: number };
  expect([data.totals.booked, data.totals.cancelled, data.replaced]).toEqual([2, 0, 1]);
  await manager.goto(`/reports/cancellations?from=${DAY}&to=${DAY}`);
  await expect(manager.getByTestId("replaced-line")).toHaveText("Replaced (not counted as cancellations): 1");
  await shot(manager, "05-cancellations-report.png");
  evidence.report = data;
});
