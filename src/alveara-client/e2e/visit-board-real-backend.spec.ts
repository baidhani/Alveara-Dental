import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { sqlServer } from "./support/sqlServer";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createAccount, staffMemberNames } from "./support/testAccounts";
import { openShellMenuIfFolded } from "./support/shellMenu";

// ALV-011-C01 demo, un-mocked: a real Chromium against the real Vite proxy -> real Alveara.Api -> real SQL Server.
// Excluded from the default mocked run (playwright.config.ts) and run with playwright.board.config.ts through the walkthrough runner (see docs/testing/REAL_BACKEND_E2E.md).
// It walks the acceptance items as the front office and the chairside team would: a visit travels the whole production path across four roles; a room never holds two patients;
// cancelled/no-show stay distinct from completed; two users cannot silently overwrite each other; the board updates to persisted truth by itself; and the check-in cue reports the
// REAL state of the required forms.
//
// ALV-N021 A2: the board now draws only the server's per-user actions. The path has no shortcuts (confirm, check in, mark ready, seat, start and end treatment, complete); start and
// end treatment are the BOOKED provider's (the dentist account is linked to Dr. Rivera); completion waits for the checkout panel; changing the provider moves the BOOKING (reason
// required, both providers notified) and needs ReassignAppointmentProvider (office manager); a chairside person can change only the room. Check-in is allowed only on the appointment's
// own practice day, so this walkthrough runs on the chain host's injected clock ("now" = 2030-01-14 07:30 Chicago):
//   .\scripts\Invoke-RealBackendWalkthrough.ps1 -Config playwright.board.config.ts -OutputVariable BOARD_E2E_OUT -InjectedClockUtc 2030-01-14T13:30:00Z
//
// One arrangement uses the database directly: the API refuses to book a start in the past, so the "visit left open from an earlier day" is made by moving one seated appointment's
// times back with a single SQL UPDATE, exactly as a visit left open overnight would look.

test.describe.configure({ mode: "serial" });

const OUT = process.env.BOARD_E2E_OUT ?? path.join(process.cwd(), "board-e2e-out");
mkdirSync(OUT, { recursive: true });
const evidence: Record<string, unknown> = { axe: {} };
const shot = (page: Page, name: string) => page.screenshot({ path: path.join(OUT, name), fullPage: true });

const PASSWORD = "board-pass-1!";
const DAY = "2030-01-14"; // the injected "today" (a Monday)
const NAMES = { ann: "Ann Arrival", bo: "Bo Bridge", cy: "Cy Crown", di: "Di Denture", ed: "Ed Enamel" };
let stamp = 0;
const ids: Record<string, string> = {};
const users: Record<string, string> = {};
const contexts: Record<string, BrowserContext> = {};
const pages: Record<string, Page> = {};

const csrf = async (page: Page) => (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;

async function call(page: Page, method: "post" | "put" | "get", url: string, data?: unknown, headers: Record<string, string> = {}) {
  const h = method === "get" ? headers : { "X-CSRF-Token": await csrf(page), ...headers };
  const response = await page.request[method](url, method === "get" ? { headers: h } : { headers: h, data });
  return { status: response.status(), body: (await response.json().catch(() => ({}))) as Record<string, unknown> };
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
    (evidence.axe as Record<string, unknown>)[`${label}-${theme}`] = { blocking: blocking.length, violations: results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })), passes: results.passes.length };
    expect(blocking.map((v) => `${v.id}:${v.nodes.map((n) => `${n.target.join(" ")} ${(n.any[0]?.message ?? n.failureSummary ?? "").slice(0, 160)}`).join(" | ")}`), `${label} (${theme}): critical/serious axe violations`).toEqual([]);
  }
  await setTheme(page, "light");
}

async function userPage(browser: Browser, key: string, role: string) {
  const admin = pages.admin;
  const token = await csrf(admin);
  const username = `${key}-${stamp}`;
  const reg = await createAccount(admin.request, { username, password: PASSWORD, role: "Unassigned" });
  expect(reg.ok(), `register ${role}`).toBeTruthy();
  const { id } = await reg.json();
  expect((await admin.request.put(`/api/auth/${id}/role`, { headers: { "X-CSRF-Token": token }, data: { role } })).ok()).toBeTruthy();
  expect((await admin.request.put(`/api/auth/${id}/enabled`, { headers: { "X-CSRF-Token": token }, data: { enabled: true } })).ok()).toBeTruthy();
  users[key] = id as string;
  contexts[key] = await browser.newContext();
  pages[key] = await contexts[key].newPage();
  await signIn(pages[key], username, PASSWORD);
}

type Appt = { id: string; rowVersion: string; flowState: string; status: string; providerName: string; operatoryName: string; visitProviderName: string; visitOperatoryName: string; patientName: string };
type Event = { eventType: string; actorUserId: string | null; occurredAtUtc: string; detail: string | null; reason?: string | null };

async function book(patientKey: string, startLocal: string, key: string, provider = ids.rivera, operatory = ids.op1) {
  const r = await call(pages.desk, "post", "/api/appointments", { patientId: ids[patientKey], providerId: provider, operatoryId: operatory, appointmentTypeId: ids.exam, startLocal }, { "Idempotency-Key": key });
  expect(r.status, `book ${startLocal}: ${JSON.stringify(r.body)}`).toBe(201);
  return r.body as unknown as Appt;
}

const load = async (page: Page, id: string) => (await (await page.request.get(`/api/appointments/${id}`)).json()) as Appt;
const historyOf = async (page: Page, id: string) => (await (await page.request.get(`/api/appointments/${id}/history`)).json()) as Event[];
const move = (page: Page, id: string, target: string, rowVersion: string | null) => call(page, "post", `/api/visits/${id}/state`, { target, rowVersion });
/**
 * The visit's path rebuilt from its moves' "from -> to" details, not from the history's order: on the injected clock "now" never moves (PD-32), so every event has the same time and the
 * history lists equal times by event type. Following the details from Scheduled proves one unbroken path; any move left over (or missing) breaks the chain.
 */
function pathOf(events: Event[]) {
  const moves = events.filter((e) => /^\w+ -> \w+/.test(e.detail ?? ""));
  const edge = (e: Event) => (e.detail ?? "").match(/^(\w+) -> (\w+)/)!;
  const states = ["Scheduled"];
  const left = [...moves];
  for (let next = left.findIndex((e) => edge(e)[1] === "Scheduled"); next >= 0; next = left.findIndex((e) => edge(e)[1] === states.at(-1))) {
    states.push(edge(left[next])[2]);
    left.splice(next, 1);
  }
  expect(left.map((e) => e.detail), "every move continues the path").toEqual([]);
  return { states, moves };
}

/** Moves through each state in order with the given person's session (the server decides each move). */
async function walk(page: Page, id: string, states: string[]) {
  for (const s of states) {
    const r = await move(page, id, s, (await load(page, id)).rowVersion);
    expect(r.status, `${s}: ${JSON.stringify(r.body)}`).toBe(200);
  }
}

async function gotoBoard(page: Page, day: string = DAY) {
  await page.goto("/flow");
  await expect(page.getByRole("heading", { name: "Visit board", exact: true })).toBeVisible();
  await page.getByLabel("Date", { exact: true }).fill(day);   // always explicit: the board's default date is the BROWSER's day, not the injected one (A3 scope)
  await expect(page.getByRole("region", { name: /^Scheduled \(/ })).toBeVisible();
  await expect(page.getByText(/^Updated /)).toBeVisible();
}

const cardOf = (page: Page, id: string) => page.locator(`[data-visit="${id}"]`);
const column = (page: Page, state: string) => page.getByRole("region", { name: new RegExp(`^${state} \\(`) });
const inColumn = (page: Page, state: string, patient: string) => column(page, state).getByRole("heading", { name: patient });
const press = (page: Page, id: string, button: string, patient: string) => cardOf(page, id).getByRole("button", { name: `${button} ${patient}` }).click();

function sql(statement: string) {
  const db = process.env.E2E_DB_NAME;
  if (!db) throw new Error("E2E_DB_NAME must name the database the API is using (the 'left open from an earlier day' arrangement needs it)");
  execFileSync("sqlcmd", ["-S", sqlServer, "-d", db, "-I", "-b", "-Q", statement], { stdio: "pipe" });
}

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  expect(process.env.E2E_CLOCK_MODE, "this walkthrough needs the injected clock (run it with -InjectedClockUtc 2030-01-14T13:30:00Z)").toBe("injected");
  stamp = Date.now();
  contexts.admin = await browser.newContext();
  pages.admin = await contexts.admin.newPage();
  expect((await createAccount(pages.admin.request, { username: `admin-${stamp}`, password: "admin-password-1!", role: "Admin" })).ok()).toBeTruthy();
  await signIn(pages.admin, `admin-${stamp}`, "admin-password-1!");
  for (const [key, role] of [["desk", "FrontDesk"], ["desk2", "FrontDesk"], ["assistant", "Assistant"], ["dentist", "Dentist"], ["manager", "OfficeManager"], ["billing", "Billing"]] as const)
    await userPage(browser, key, role);
  evidence.stamp = stamp;
});

test.afterAll(async () => {
  writeFileSync(path.join(OUT, "board-e2e.json"), JSON.stringify(evidence, null, 2));
  for (const c of Object.values(contexts)) await c.close();
});

test("SETUP: the practice, six staff (the dentist linked to Dr. Rivera), five patients, two required forms and their real signing state", async () => {
  const admin = pages.admin;
  const clock = (await (await admin.request.get("/api/chain/clock-mode")).json()) as { mode: string; utcNow: string };
  expect([clock.mode, clock.utcNow.slice(0, 16)]).toEqual(["injected", "2030-01-14T13:30"]);
  expect((await call(admin, "post", "/api/config/locations", { name: "Main Office" })).status).toBe(201);
  ids.op1 = (await call(admin, "post", "/api/config/operatories", { name: "Op 1" })).body.id as string;
  ids.op2 = (await call(admin, "post", "/api/config/operatories", { name: "Op 2" })).body.id as string;
  ids.exam = (await call(admin, "post", "/api/config/appointment-types", { name: "Exam", defaultDurationMinutes: 60 })).body.id as string;
  for (const [key, name, account] of [["rivera", "Dr. Rivera", users.dentist], ["patel", "Dr. Patel", null]] as const) {
    // ALV-N030: a profile linked to the spec's login is a fixture (test-support route); a provider with no login is added through the real "Add staff member"
    const staff = account
      ? await call(admin, "post", "/api/test-support/staff-profiles", { displayName: name, jobTitle: "Dentist", userAccountId: account })
      : await call(admin, "post", "/api/config/staff-members", { ...staffMemberNames(name), jobTitle: "Dentist", username: `staff-${crypto.randomUUID()}`, role: "Dentist" }, { "Idempotency-Key": crypto.randomUUID() });
    expect(staff.status, JSON.stringify(staff.body)).toBe(201);
    const staffId = (account ? staff.body.id : staff.body.staffProfileId) as string;
    ids[key] = (await call(admin, "post", "/api/config/providers", { staffProfileId: staffId, specialty: "General dentistry" })).body.id as string;
    const current = (await (await admin.request.get(`/api/config/providers/${ids[key]}/availability`)).json()) as { revision: number };
    const windows = [1, 2, 3, 4, 5].map((d) => ({ dayOfWeek: d, startLocal: "08:00", endLocal: "17:00" }));
    expect((await call(admin, "put", `/api/config/providers/${ids[key]}/availability`, { windows, revision: current.revision })).status).toBe(200);
  }
  const people: [string, string, string, string, string][] = [["ann", "Ann", "Arrival", "1985-03-09", "555-010-0100"], ["bo", "Bo", "Bridge", "1990-01-01", "555-020-0200"], ["cy", "Cy", "Crown", "1975-05-05", "555-030-0300"], ["di", "Di", "Denture", "1980-07-07", "555-040-0400"], ["ed", "Ed", "Enamel", "1970-02-02", "555-050-0500"]];
  for (const [key, first, last, dob, phone] of people) {
    const r = await call(pages.desk, "post", "/api/patients", { firstName: first, lastName: last, dateOfBirth: dob, sex: "Female", phone, addressLine1: "1 Main St", city: "Austin", state: "TX", postalCode: "78701" }, { "Idempotency-Key": `board-e2e-${key}-${stamp}` });
    expect(r.status).toBe(201);
    ids[key] = r.body.id as string;
  }

  // two form templates, both required at check-in through the real endpoint (audited, no new version)
  for (const [key, title] of [["privacy", "Privacy notice"], ["financial", "Financial policy"]] as const) {
    const created = await call(admin, "post", "/api/forms/templates", { key: `${key}-notice`, category: key === "privacy" ? "Privacy" : "Financial", title, body: `${title} wording.`, fields: [{ id: "ok", label: "I have read this", kind: "checkbox", required: true, options: null }], changeNote: null });
    expect(created.status).toBe(201);
    const t = (created.body as { template: { id: string; rowVersion: string } }).template;
    ids[`${key}Template`] = t.id;
    const required = await call(admin, "put", `/api/forms/templates/${t.id}/required-at-check-in`, { required: true, rowVersion: t.rowVersion });
    expect(required.status).toBe(200);
    expect((required.body as { template: { requiredAtCheckIn: boolean; versionCount: number } }).template).toMatchObject({ requiredAtCheckIn: true, versionCount: 1 });
  }
  async function startForm(patient: string, template: string) {
    const r = await call(pages.desk, "post", `/api/patients/${ids[patient]}/forms`, { templateId: ids[template] });
    expect([200, 201]).toContain(r.status);
    return r.body as unknown as { summary: { id: string }; rowVersion: string; version: { id: string } };
  }
  async function signForm(patient: string, template: string) {
    const draft = await startForm(patient, template);
    const saved = await call(pages.desk, "put", `/api/forms/${draft.summary.id}/responses`, { responses: { ok: "true" }, rowVersion: draft.rowVersion });
    expect(saved.status).toBe(200);
    const detail = saved.body as unknown as { rowVersion: string; version: { id: string } };
    const signed = await call(pages.desk, "post", `/api/forms/${draft.summary.id}/sign`, { signerName: NAMES[patient as keyof typeof NAMES], relationship: "Self", relationshipNote: null, signatureText: NAMES[patient as keyof typeof NAMES], attested: true, templateVersionId: detail.version.id, rowVersion: detail.rowVersion }, { "Idempotency-Key": `board-sign-${patient}-${template}-${stamp}` });
    expect(signed.status, JSON.stringify(signed.body)).toBe(201);
  }
  await signForm("ann", "privacyTemplate");
  await signForm("ann", "financialTemplate"); // Ann: everything signed
  await signForm("bo", "privacyTemplate");
  await startForm("bo", "financialTemplate");  // Bo: one signed, one only started
  // Cy: nothing

  ids.a1 = (await book("ann", `${DAY}T09:00`, `board-a1-${stamp}`)).id;
  ids.a2 = (await book("bo", `${DAY}T11:00`, `board-a2-${stamp}`)).id;
  ids.a3 = (await book("cy", `${DAY}T09:00`, `board-a3-${stamp}`, ids.patel, ids.op2)).id;
  ids.a4 = (await book("di", `${DAY}T13:00`, `board-a4-${stamp}`, ids.patel, ids.op2)).id;
  ids.a5 = (await book("ed", `${DAY}T15:00`, `board-a5-${stamp}`)).id;
});

test("BOARD: a column per state with each appointment where the server put it, the real form readiness at check-in, who each visit waits for, and no axe violations", async () => {
  const desk = pages.desk;
  await gotoBoard(desk);

  await expect(desk.getByRole("region", { name: "Scheduled (5)" })).toBeVisible();
  for (const state of ["Confirmed", "Checked in", "Ready", "Seated", "In treatment", "Ready for checkout", "Completed"]) await expect(desk.getByRole("region", { name: `${state} (0)` })).toBeVisible();
  await expect(desk.getByRole("region", { name: "Cancelled and no-show (0)" })).toBeVisible();
  await expect(cardOf(desk, ids.a1)).toContainText("Dr. Rivera · Op 1");
  await expect(cardOf(desk, ids.a3)).toContainText("Dr. Patel · Op 2");
  await expect(cardOf(desk, ids.a1)).toContainText("Waiting for the front desk to confirm.");
  await expect(cardOf(desk, ids.a1).getByRole("button", { name: `Check in ${NAMES.ann}` })).toHaveCount(0); // no shortcut past confirmation

  // the form cue is the REAL state of the forms: Ann signed both, Bo signed one and started the other, Cy did nothing
  await expect(cardOf(desk, ids.a1)).toContainText("Required forms complete (2 of 2).");
  await expect(cardOf(desk, ids.a2)).toContainText("Forms: 1 of 2 complete.");
  await expect(cardOf(desk, ids.a2)).toContainText("Financial policy — Started, not signed");
  await expect(cardOf(desk, ids.a2)).not.toContainText("Privacy notice —"); // only what is outstanding is listed
  await expect(cardOf(desk, ids.a3)).toContainText("Forms: 0 of 2 complete.");
  await expect(cardOf(desk, ids.a3)).toContainText("Privacy notice — Not done");
  await shot(desk, "01-board-scheduled.png");
  await scanBothThemes(desk, "board-scheduled");

  // viewing a form never completes it: Bo's started form is still only started after looking at it and at the board
  await desk.goto(`/patients/${ids.bo}/forms`);
  await desk.waitForTimeout(300);
  const readiness = (await (await desk.request.get(`/api/patients/${ids.bo}/forms/check-in-readiness`)).json()) as { ready: boolean; items: { status: string }[] };
  expect(readiness.ready).toBe(false);
  expect(readiness.items.map((i) => i.status).sort()).toEqual(["Complete", "InProgress"]);
  evidence.board = { columns: 9, readiness: { ann: "2 of 2", bo: "1 of 2 (one started)", cy: "0 of 2" }, noCheckInBeforeConfirm: true };
});

test("FRONT OFFICE: the front desk confirms and then checks in from the board; chairside buttons are not offered to them", async () => {
  const desk = pages.desk;
  await gotoBoard(desk);

  await press(desk, ids.a1, "Confirm", NAMES.ann);
  await expect(inColumn(desk, "Confirmed", NAMES.ann)).toBeVisible();
  expect((await load(desk, ids.a1)).flowState).toBe("Confirmed");
  await press(desk, ids.a1, "Check in", NAMES.ann);
  await expect(inColumn(desk, "Checked in", NAMES.ann)).toBeVisible();
  await expect(desk.getByText(`${NAMES.ann} is now checked in. Waiting for chairside staff to mark the patient ready.`)).toBeVisible();
  expect((await load(desk, ids.a1)).flowState).toBe("CheckedIn");
  await expect(cardOf(desk, ids.a1).getByRole("button", { name: `Mark ready ${NAMES.ann}` })).toHaveCount(0); // chairside work is not the front desk's
  await expect(cardOf(desk, ids.a1).getByRole("button", { name: `Undo check-in ${NAMES.ann}` })).toBeVisible();
  await expect(cardOf(desk, ids.a1)).toContainText("Required forms complete (2 of 2).");

  await press(desk, ids.a2, "Confirm", NAMES.bo);
  await expect(inColumn(desk, "Confirmed", NAMES.bo)).toBeVisible();
  await press(desk, ids.a2, "Check in", NAMES.bo); // Bo arrives with a form still open: check-in is never blocked by it
  await expect(inColumn(desk, "Checked in", NAMES.bo)).toBeVisible();
  await expect(cardOf(desk, ids.a2)).toContainText("Forms: 1 of 2 complete.");
  await shot(desk, "02-checked-in.png");
  evidence.frontOffice = { confirmedFirst: true, checkedIn: true, checkInNotBlockedByOpenForm: true, chairsideButtonsHidden: true, undoOffered: true };
});

test("CHAIRSIDE: the assistant marks patients ready and seats one; they cannot do the front desk's moves", async () => {
  const assistant = pages.assistant;
  await gotoBoard(assistant);
  await expect(cardOf(assistant, ids.a1).getByRole("button", { name: `Undo check-in ${NAMES.ann}` })).toHaveCount(0);
  await expect(cardOf(assistant, ids.a1).getByRole("button", { name: `Confirm ${NAMES.ann}` })).toHaveCount(0);

  await press(assistant, ids.a1, "Mark ready", NAMES.ann);
  await expect(inColumn(assistant, "Ready", NAMES.ann)).toBeVisible();
  await press(assistant, ids.a1, "Seat patient", NAMES.ann);
  await expect(inColumn(assistant, "Seated", NAMES.ann)).toBeVisible();
  await expect(cardOf(assistant, ids.a1)).toContainText("Dr. Rivera · Op 1");
  await expect(cardOf(assistant, ids.a1)).toContainText(/Just moved to this step|In this step/); // the elapsed cue, from the server's clock
  await expect(cardOf(assistant, ids.a1)).not.toContainText("forms"); // the form cue is only for patients not yet seen
  await expect(cardOf(assistant, ids.a1)).toContainText("Waiting for the booked provider to start treatment.");
  await expect(cardOf(assistant, ids.a1).getByRole("button", { name: `Start treatment ${NAMES.ann}` })).toHaveCount(0); // treatment is the booked provider's
  expect((await load(assistant, ids.a1)).flowState).toBe("Seated");

  await press(assistant, ids.a2, "Mark ready", NAMES.bo);
  await expect(inColumn(assistant, "Ready", NAMES.bo)).toBeVisible();
  evidence.chairside = { ready: true, seated: true, frontOfficeButtonsHidden: true, treatmentNotOffered: true };
});

test("ROOM: a second patient cannot be seated in an occupied room; the refusal says so in words and nothing changes", async () => {
  const assistant = pages.assistant;
  await press(assistant, ids.a2, "Seat patient", NAMES.bo); // Bo is booked in Op 1, where Ann is seated

  await expect(cardOf(assistant, ids.a2).getByRole("alert")).toContainText("Op 1 already has a patient who is seated or in treatment. Nothing was changed.");
  await expect(inColumn(assistant, "Ready", NAMES.bo)).toBeVisible();
  expect((await load(assistant, ids.a2)).flowState).toBe("Ready");
  await shot(assistant, "03-room-occupied.png");
  await scanBothThemes(assistant, "room-occupied");

  const api = await move(assistant, ids.a2, "Seated", (await load(assistant, ids.a2)).rowVersion);
  expect([api.status, api.body.error, api.body.conflictingAppointmentId]).toEqual([409, "operatory_occupied", ids.a1]);
  evidence.room = { refused: true, namesOccupier: true };
});

test("WHOLE PATH: the booked dentist treats, the checkout is resolved, the manager completes; the room frees and the record is complete and attributed", async () => {
  const dentist = pages.dentist, desk = pages.desk, manager = pages.manager, assistant = pages.assistant;
  await gotoBoard(dentist);
  await press(dentist, ids.a1, "Start treatment", NAMES.ann);
  await expect(inColumn(dentist, "In treatment", NAMES.ann)).toBeVisible();
  await press(dentist, ids.a1, "End treatment / ready for checkout", NAMES.ann);
  await expect(inColumn(dentist, "Ready for checkout", NAMES.ann)).toBeVisible();
  await shot(dentist, "04-ready-for-checkout.png");

  // Ann has left the chair, so the room is free and Bo can now be seated
  await gotoBoard(assistant);
  await press(assistant, ids.a2, "Seat patient", NAMES.bo);
  await expect(inColumn(assistant, "Seated", NAMES.bo)).toBeVisible();

  // completion waits for the checkout: Complete is offered but disabled, with the server's reason
  await gotoBoard(manager);
  const complete = cardOf(manager, ids.a1).getByRole("button", { name: `Complete visit ${NAMES.ann}` });
  await expect(complete).toBeDisabled();
  await expect(cardOf(manager, ids.a1)).toContainText("Ready for checkout —");

  // the front desk records the checkout on the board's checkout panel
  await gotoBoard(desk);
  await cardOf(desk, ids.a1).getByRole("button", { name: `Checkout for ${NAMES.ann}` }).click();
  // ALV-N027 F3b (row 30): the checkout opens in a side panel
  const panel = desk.getByRole("dialog", { name: `Checkout for ${NAMES.ann}` }).getByRole("region", { name: `Checkout for ${NAMES.ann}` });
  await panel.getByRole("form", { name: /patient has left/i }).getByRole("combobox").selectOption({ label: "Patient has left" });
  await panel.getByRole("form", { name: /patient has left/i }).getByRole("button", { name: "Record" }).click();
  await expect(panel).toContainText("Patient has left recorded.");
  await panel.getByRole("form", { name: /follow-up/i }).getByRole("combobox").selectOption({ label: "Patient declined" });
  await panel.getByRole("form", { name: /follow-up/i }).getByRole("button", { name: "Record" }).click();
  await expect(panel).toContainText("every item is resolved");
  await shot(desk, "05-checkout-resolved.png");
  await scanBothThemes(desk, "checkout-panel");

  // completing is final, so the manager is asked first
  await gotoBoard(manager);
  await expect(complete).toBeEnabled();
  await complete.click();
  // F5 part 16 (row 28b): the question is the board's dialog
  let completeDialog = manager.getByRole("alertdialog", { name: /^Complete the visit for Ann Arrival, / });
  await expect(completeDialog).toContainText("This cannot be undone.");
  await completeDialog.getByRole("button", { name: "Keep it open" }).click();
  expect((await load(manager, ids.a1)).flowState).toBe("CheckedOut"); // declining changed nothing
  await complete.click();
  completeDialog = manager.getByRole("alertdialog", { name: /^Complete the visit for Ann Arrival, / });
  await completeDialog.getByRole("button", { name: "Yes, complete the visit" }).click();
  await expect(inColumn(manager, "Completed", NAMES.ann)).toBeVisible();
  await shot(manager, "06-completed.png");

  const events = await historyOf(manager, ids.a1);
  const path = pathOf(events);
  expect(path.states).toEqual(["Scheduled", "Confirmed", "CheckedIn", "Ready", "Seated", "InTreatment", "CheckedOut", "Completed"]);
  expect(events.filter((e) => e.eventType === "CheckoutRecorded")).toHaveLength(2);   // the two checkout decisions are in the history too
  const actors = new Set(path.moves.map((e) => e.actorUserId));
  expect(actors).toEqual(new Set([users.desk, users.assistant, users.dentist, users.manager]));
  evidence.chain = { states: path.states, distinctPeople: actors.size, completeWaitedForCheckout: true, completionAskedFirst: true, roomFreedForNextPatient: true };
});

test("PROVIDER AND ROOM: the manager moves the booking to another provider with a reason (both notified); a chairside person can change only the room; occupied rooms are refused", async () => {
  const assistant = pages.assistant, desk = pages.desk, manager = pages.manager, dentist = pages.dentist;
  await gotoBoard(desk);
  await press(desk, ids.a4, "Confirm", NAMES.di);
  await press(desk, ids.a4, "Check in", NAMES.di);
  await expect(inColumn(desk, "Checked in", NAMES.di)).toBeVisible();

  // the assistant may change only the room
  await gotoBoard(assistant);
  await expect(cardOf(assistant, ids.a4).getByRole("button", { name: `Change room for ${NAMES.di}` })).toBeVisible();
  await expect(cardOf(assistant, ids.a4).getByRole("button", { name: `Change provider or room for ${NAMES.di}` })).toHaveCount(0);

  // the office manager moves Di's booking from Dr. Patel to Dr. Rivera in Op 1, with a reason
  await gotoBoard(manager);
  await cardOf(manager, ids.a4).getByRole("button", { name: `Change provider or room for ${NAMES.di}` }).click();
  const form = manager.getByRole("form", { name: `Change provider or room for ${NAMES.di}` });                    // ALV-N027 F3b (row 29): a side panel
  await expect(form.getByRole("button", { name: "Save" })).toBeDisabled();
  await form.getByLabel("Provider").selectOption({ label: "Dr. Rivera" });
  await form.getByLabel("Operatory").selectOption({ label: "Op 1" });
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByRole("alert")).toContainText("Give a reason.");
  await form.getByLabel("Reason for changing the provider (required)").fill("Dr. Patel is called away");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(cardOf(manager, ids.a4)).toContainText("Dr. Rivera · Op 1");
  await expect(cardOf(manager, ids.a4)).not.toContainText("Booked:");
  const stored = await load(manager, ids.a4);
  expect([stored.providerName, stored.operatoryName]).toEqual(["Dr. Rivera", "Op 1"]); // the BOOKING moved
  const change = (await historyOf(manager, ids.a4)).find((e) => e.eventType === "ProviderReassigned");
  expect([change?.actorUserId, change?.reason]).toEqual([users.manager, "Dr. Patel is called away"]);
  const unread = await dentist.request.get("/api/notifications?status=unread");   // the list needs a status: unread or history
  expect(unread.status()).toBe(200);
  const notices = await unread.text();
  expect(notices).toMatch(/"kind":"appointment\.provider_reassigned"[^}]*"priority":"Urgent"/); // Dr. Rivera's linked account is told, urgently
  expect(notices).not.toMatch(/Di |Denture/);                                                     // and the notice names no patient
  await shot(manager, "07-provider-changed.png");

  // Di is ready and tries to be seated in her new room: Bo is seated there
  await gotoBoard(assistant);
  await press(assistant, ids.a4, "Mark ready", NAMES.di);
  await expect(inColumn(assistant, "Ready", NAMES.di)).toBeVisible();
  await press(assistant, ids.a4, "Seat patient", NAMES.di);
  await expect(cardOf(assistant, ids.a4).getByRole("alert")).toContainText("Op 1 already has a patient who is seated or in treatment. Nothing was changed.");

  // a room change moves the BOOKING, so the booking rules apply: Cy (seated in Op 2 at 09:00) cannot move to Op 1, which Ann's completed 09:00 visit still holds
  await walk(pages.admin, ids.a3, ["Confirmed", "CheckedIn", "Ready", "Seated"]);
  await gotoBoard(assistant);
  await cardOf(assistant, ids.a3).getByRole("button", { name: `Change room for ${NAMES.cy}` }).click();
  const cyForm = assistant.getByRole("form", { name: `Change room for ${NAMES.cy}` });                              // ALV-N027 F3b (row 29): a side panel
  await cyForm.getByLabel("Operatory").selectOption({ label: "Op 1" });
  await cyForm.getByRole("button", { name: "Save" }).click();
  await expect(cardOf(assistant, ids.a3).getByRole("alert")).toContainText("The operatory is already in use during that time. Nothing was changed.");
  expect((await load(assistant, ids.a3)).operatoryName).toBe("Op 2");
  evidence.assignment = { bookingMoved: true, reasonRequired: true, reasonRecorded: true, bookedProviderNotified: true, chairsideRoomOnly: true, occupiedRoomRefusedAtSeating: true, roomChangeObeysBookingRules: true };
});

test("CONFLICT: when someone else changed the visit first, the stale press is reported and not applied, and Reload shows the real state", async () => {
  const desk = pages.desk, desk2 = pages.desk2;
  await gotoBoard(desk);
  const reread = desk.waitForResponse((r) => r.url().includes("/api/visits/board"));   // after a move the board re-reads itself: let that finish before the other desk acts
  await press(desk, ids.a5, "Confirm", NAMES.ed);
  await reread;
  await expect(inColumn(desk, "Confirmed", NAMES.ed)).toBeVisible();
  // the second desk checks Ed in and undoes it again: Ed is Confirmed, but the first desk's card holds the older version
  await walk(desk2, ids.a5, ["CheckedIn"]);
  expect((await call(desk2, "post", `/api/visits/${ids.a5}/undo-check-in`, { reason: "Checked in too early", rowVersion: (await load(desk2, ids.a5)).rowVersion })).status).toBe(200);

  await press(desk, ids.a5, "Check in", NAMES.ed);
  await expect(desk.getByText("Someone else changed this while you were editing")).toBeVisible();
  expect((await load(desk, ids.a5)).flowState).toBe("Confirmed"); // not checked in on top of the other desk's change
  await shot(desk, "08-conflict.png");
  await scanBothThemes(desk, "conflict");
  await desk.getByRole("button", { name: /Reload/ }).click();
  await expect(inColumn(desk, "Confirmed", NAMES.ed)).toBeVisible();
  await expect(desk.getByText("Someone else changed this while you were editing")).toHaveCount(0);
  const undo = (await historyOf(desk, ids.a5)).find((e) => e.eventType === "CheckInUndone");
  expect([undo?.actorUserId, undo?.reason]).toEqual([users.desk2, "Checked in too early"]);
  evidence.conflict = { reported: true, otherUsersChangeStood: true, undoRecordedWithReason: true };
});

test("LIVE: what another workstation does shows up on an open board by itself, without a reload or a click", async () => {
  const desk = pages.desk, desk2 = pages.desk2;
  await gotoBoard(desk);
  await expect(inColumn(desk, "Confirmed", NAMES.ed)).toBeVisible();
  const before = await desk.getByText(/^Updated /).textContent();

  await walk(desk2, ids.a5, ["CheckedIn"]); // another workstation checks Ed in

  await expect(inColumn(desk, "Checked in", NAMES.ed)).toBeVisible({ timeout: 25_000 }); // the board re-reads every 15 seconds
  await expect(inColumn(desk, "Confirmed", NAMES.ed)).toHaveCount(0);
  expect(await desk.getByText(/^Updated /).textContent()).not.toBe(before);
  evidence.live = { updatedWithoutReload: true, refreshSeconds: 15 };
});

test("CANCELLED AND NO-SHOW: they stay on the board, apart from the path and distinct from completed", async () => {
  const desk = pages.desk;
  const extra = await book("ann", `${DAY}T16:00`, `board-a6-${stamp}`, ids.patel, ids.op2);
  const cancelled = await call(desk, "post", `/api/appointments/${extra.id}/cancel`, { category: "patient", note: "Illness", rowVersion: extra.rowVersion });
  expect(cancelled.status, JSON.stringify(cancelled.body)).toBe(200);
  await gotoBoard(desk);
  const closed = desk.getByRole("region", { name: "Cancelled and no-show (1)" });
  await expect(closed.getByRole("heading", { name: NAMES.ann })).toBeVisible();
  await expect(closed).toContainText("· Cancelled");
  await expect(closed.getByRole("button")).toHaveCount(0);
  await expect(desk.getByRole("region", { name: "Completed (1)" }).getByRole("heading", { name: NAMES.ann })).toBeVisible(); // the completed visit is somewhere else
  await shot(desk, "09-cancelled-apart.png");
  evidence.closedApart = { cancelledDistinctFromCompleted: true };
});

test("LEFT OPEN: a visit still open from an earlier day appears on today's board marked as carried over, and the room it holds stays blocked", async () => {
  const desk = pages.desk;
  // Cy is seated in Op 2: make that appointment look like it was left open from days ago (the API refuses to book in the past)
  sql(`UPDATE Appointments SET StartUtc = DATEADD(hour, -72, SYSDATETIMEOFFSET()), EndUtc = DATEADD(hour, -71, SYSDATETIMEOFFSET()) WHERE Id = '${ids.a3}'`);
  const board = (await (await desk.request.get("/api/visits/board")).json()) as { date: string; visits: { carriedOver: boolean; appointment: { id: string } }[] };
  expect(board.date).toBe(DAY); // the server's "today" is the injected one
  expect(board.visits.filter((v) => v.carriedOver).map((v) => v.appointment.id)).toEqual([ids.a3]);

  await gotoBoard(desk); // today
  await expect(inColumn(desk, "Seated", NAMES.cy)).toBeVisible();
  await expect(cardOf(desk, ids.a3)).toContainText(/Carried over from \d{2}\/\d{2}\/\d{4} and still open\./);   // ALV-N027 slice 8 step 5: the practice date format (default MDY)
  await shot(desk, "10-carried-over.png");
  await scanBothThemes(desk, "carried-over");

  // and it is not decoration: the room it holds refuses another patient
  const target = await book("ed", `${DAY}T12:00`, `board-a7-${stamp}`, ids.patel, ids.op2); // booked in Op 2 at another time, so only the room rule can stop it
  await walk(pages.admin, target.id, ["Confirmed", "CheckedIn", "Ready"]);
  const blocked = await move(pages.admin, target.id, "Seated", (await load(pages.admin, target.id)).rowVersion);
  expect([blocked.status, blocked.body.error, blocked.body.conflictingAppointmentId]).toEqual([409, "operatory_occupied", ids.a3]);
  evidence.leftOpen = { carriedOver: true, roomStillBlocked: true };
});

test("PERMISSIONS: the dentist moves patients chairside only; billing has no board and no way in; STORY-011's own endpoints run the same policy", async () => {
  const dentist = pages.dentist, billing = pages.billing, desk = pages.desk;
  await gotoBoard(dentist);
  await expect(dentist.getByRole("button", { name: /^Confirm / })).toHaveCount(0);
  await expect(dentist.getByRole("button", { name: /^Check in / })).toHaveCount(0);
  await expect(cardOf(dentist, ids.a5).getByRole("button", { name: `Mark ready ${NAMES.ed}` })).toBeVisible();

  await expect(billing.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Visit board", includeHidden: true })).toHaveCount(0);
  await billing.goto("/flow");
  await expect(billing.getByText(/don't have permission/i)).toBeVisible();
  expect((await billing.request.get("/api/visits/board")).status()).toBe(403);
  expect((await move(billing, ids.a5, "Ready", "AAAA")).status).toBe(403);
  const forbidden = await move(desk, ids.a5, "Ready", (await load(desk, ids.a5)).rowVersion); // front desk cannot do chairside work either
  expect([forbidden.status, forbidden.body.error, forbidden.body.reason]).toEqual([403, "visit_move_forbidden", "chairside_only"]);

  // STORY-011's endpoints on api/appointments now run the same policy and the same path (ALV-N021 A2)
  const fresh = await book("bo", `${DAY}T08:00`, `board-a8-${stamp}`, ids.patel, ids.op2);
  const legacyDentist = await call(dentist, "post", `/api/appointments/${fresh.id}/check-in`, { rowVersion: fresh.rowVersion });
  expect([legacyDentist.status, legacyDentist.body.reason]).toEqual([403, "front_office_only"]);
  const unconfirmed = await call(desk, "post", `/api/appointments/${fresh.id}/check-in`, { rowVersion: fresh.rowVersion });
  expect([unconfirmed.status, unconfirmed.body.error]).toEqual([409, "illegal_transition"]); // confirmation comes first, on every route
  await walk(desk, fresh.id, ["Confirmed"]);
  const legacy = await call(desk, "post", `/api/appointments/${fresh.id}/check-in`, { rowVersion: (await load(desk, fresh.id)).rowVersion });
  expect([legacy.status, (legacy.body as { flowState: string }).flowState]).toEqual([200, "CheckedIn"]);
  ids.a8 = fresh.id;
  evidence.permissions = { dentistChairsideOnly: true, billingApiStatus: 403, frontDeskCannotDoChairside: 403, story011EndpointsSamePolicy: true };
});

test("KEYBOARD: a move can be made without a mouse and focus stays on the visit", async () => {
  const desk = pages.desk;
  const a = await book("di", `${DAY}T14:00`, `board-a9-${stamp}`, ids.patel, ids.op2);
  await gotoBoard(desk);
  await cardOf(desk, a.id).getByRole("button", { name: `Confirm ${NAMES.di}` }).focus();
  await desk.keyboard.press("Enter");
  await expect(inColumn(desk, "Confirmed", NAMES.di)).toBeVisible();
  await expect(cardOf(desk, a.id).getByRole("heading", { name: NAMES.di })).toBeFocused(); // the pressed button is gone, focus is not lost
  evidence.keyboard = { confirmedWithKeyboard: true, focusKept: true };
});

test("RESPONSIVE: at tablet and phone width the page does not scroll sideways, a phone stacks the columns, and a card's actions stay reachable", async () => {
  const desk = pages.desk;
  await gotoBoard(desk);
  const reachable = async (width: number) => {
    const button = cardOf(desk, ids.a8).getByRole("button", { name: `Undo check-in ${NAMES.bo}` });
    await button.scrollIntoViewIfNeeded();
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    expect(box, `${width}px: the button has a position`).toBeTruthy();
    expect(box!.x, `${width}px: the button starts on screen`).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width, `${width}px: the button ends on screen`).toBeLessThanOrEqual(width + 1);
  };
  for (const [width, height] of [[768, 1000], [390, 844]] as const) {
    await desk.setViewportSize({ width, height });
    await desk.waitForTimeout(250);
    const overflow = await desk.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${width}px: the page itself must not scroll sideways (only the board's own columns may)`).toBeLessThanOrEqual(1);
  }
  // on a phone the columns sit one above the other, each using the screen width, and the card's actions can be reached
  const first = await column(desk, "Confirmed").boundingBox();
  const second = await column(desk, "Checked in").boundingBox();
  expect(first && second).toBeTruthy();
  expect(Math.abs(first!.x - second!.x), "stacked columns share a left edge").toBeLessThanOrEqual(1);
  expect(second!.y, "the second column is below the first").toBeGreaterThan(first!.y);
  expect(first!.width, "a stacked column uses the screen width").toBeGreaterThan(300);
  await reachable(390);
  await shot(desk, "11-phone.png");
  await scanBothThemes(desk, "board-phone");
  await desk.setViewportSize({ width: 1280, height: 720 });
  evidence.responsive = { tabletNoSidewaysPageScroll: true, phoneStacked: true, phoneActionsReachable: true, phoneAxe: true };
});

// ---------- ALV-N021 A2, briefing section 8 row "Calendar/Board parity and next-actor text" ----------

/** A screen's visit actions as "label" or "label (blocked)", sorted - the reassignment button is left out (it opens a form, the same on both screens). */
const actionSet = (labels: { text: string; disabled: boolean }[]) =>
  labels.filter((l) => !/^(Change provider or room|Change room|Show checkout|Hide checkout|Checkout for)/.test(l.text)).map((l) => `${l.text}${l.disabled ? " (blocked)" : ""}`).sort();

async function boardView(page: Page, id: string, patient: string) {
  await gotoBoard(page);
  const card = cardOf(page, id);
  await expect(card.locator(".flow-card__next")).toBeVisible();
  const labels = await card.getByRole("button").evaluateAll((els) => els.map((e) => ({ text: (e.getAttribute("aria-label") ?? e.textContent ?? "").trim(), disabled: (e as HTMLButtonElement).disabled })));
  return { actions: actionSet(labels.map((l) => ({ ...l, text: l.text.endsWith(` ${patient}`) ? l.text.slice(0, -patient.length - 1) : l.text }))), next: (await card.locator(".flow-card__next").textContent())?.trim() };
}

async function calendarView(page: Page, id: string) {
  await page.goto(`/calendar?day=${DAY}&appointment=${id}`);   // the link the Schedule page uses opens the drawer of exactly this appointment
  const drawer = page.getByRole("dialog");
  await expect(drawer.locator(".cal-panel__next")).toBeVisible();
  const group = drawer.getByRole("group", { name: "Patient flow" });
  const labels = (await group.count()) === 0 ? [] : await group.getByRole("button").evaluateAll((els) => els.map((e) => ({ text: (e.textContent ?? "").trim(), disabled: (e as HTMLButtonElement).disabled })));
  return { actions: actionSet(labels), next: (await drawer.locator(".cal-panel__next").textContent())?.trim() };
}

test("PARITY: for each role and state the Calendar drawer and the Board card offer the same visit actions, blocked the same way, with the same next-actor text", async () => {
  const { desk, assistant } = pages;
  const op3 = (await call(pages.admin, "post", "/api/config/operatories", { name: "Op 3" })).body.id as string;   // Op 1 and Op 2 are held by visits earlier steps left seated
  const id = (await book("ed", `${DAY}T16:00`, `board-parity-${stamp}`, ids.rivera, op3)).id;
  const compared: Record<string, unknown> = {};
  const compare = async (state: string) => {
    for (const [role, page] of [["desk", desk], ["assistant", assistant]] as const) {
      const board = await boardView(page, id, NAMES.ed);
      const calendar = await calendarView(page, id);
      expect(calendar, `${role} in ${state}`).toEqual(board);
      compared[`${role}-${state}`] = board;
    }
  };

  await walk(desk, id, ["Confirmed"]);
  await compare("Confirmed");
  await walk(desk, id, ["CheckedIn"]);
  await compare("CheckedIn");
  expect(compared["desk-CheckedIn"]).not.toEqual(compared["assistant-CheckedIn"]);   // the comparison is not trivially equal: the two roles see different moves
  await calendarView(desk, id);
  await scanBothThemes(desk, "parity-calendar-drawer");
  await walk(assistant, id, ["Ready", "Seated"]);
  await compare("Seated");
  evidence.parity = compared;
});

test("ACCEPTANCE: every state and assignment change is in the audit log with user and time and no patient details or reasons", async () => {
  const entries = (await (await pages.admin.request.get("/api/auth/audit-log?take=500")).json()) as { eventType: string; performedByUserAccountId: string | null; timestampUtc: string; details: string }[];
  const by = (t: string) => entries.filter((e) => e.eventType === t);
  expect(by("PatientConfirmed").length).toBeGreaterThanOrEqual(6);
  expect(by("PatientCheckedIn").length).toBeGreaterThanOrEqual(6);
  expect(by("PatientCheckInUndone").length).toBe(1);
  expect(by("PatientReady").length).toBeGreaterThanOrEqual(4);
  expect(by("PatientSeated").length).toBeGreaterThanOrEqual(3);
  expect(by("PatientTreatmentStarted").length).toBe(1);
  expect(by("PatientCheckedOut").length).toBe(1);
  expect(by("PatientTreatmentCompleted").length).toBe(1);
  expect(by("AppointmentProviderReassigned").length).toBe(1);
  expect(by("FormTemplateRequirementChanged").length).toBe(2);
  const mine = entries.filter((e) => /^(Patient(Confirmed|CheckedIn|CheckInUndone|Ready|Seated|TreatmentStarted|CheckedOut|TreatmentCompleted)|AppointmentProviderReassigned|FormTemplateRequirementChanged)$/.test(e.eventType));
  for (const e of mine) {
    expect(e.performedByUserAccountId).toBeTruthy();
    expect(e.details).not.toMatch(/Ann|Bo |Cy |Di |Ed |Arrival|Bridge|Crown|Denture|Enamel|Rivera|Patel|555-|Illness|called away|too early/);
  }
  evidence.audit = Object.fromEntries(["PatientConfirmed", "PatientCheckedIn", "PatientCheckInUndone", "PatientReady", "PatientSeated", "PatientTreatmentStarted", "PatientCheckedOut", "PatientTreatmentCompleted", "AppointmentProviderReassigned", "FormTemplateRequirementChanged"].map((t) => [t, by(t).length]));
});

// ALV-N027 S3-11 (A4 F5 part 13, row 28; owner 2026-11-30): a card's reason flows as a modal dialog named with the patient and the time. The business checks (nothing
// undone on a conflict, the undo stored once, the card leaves Checked in) are hard; the A4 presentation expectations are soft, so the run on the unchanged product
// records which of them differ. Placed last so the audit counts above are unaffected.
test("REASON DIALOG: undo check-in on a card asks in a modal dialog named with the patient and time; a typed reason is kept; a conflict is said inside; success moves the card and focus follows", async () => {
  const outcome: Record<string, unknown> = {};
  const desk = pages.desk;
  const a = await book("cy", `${DAY}T11:00`, `board-r1-${stamp}`, ids.patel, ids.op2);
  await walk(pages.desk2, a.id, ["Confirmed", "CheckedIn"]);
  await gotoBoard(desk);
  const reason = desk.getByLabel("Reason (required)");
  const dialog = desk.getByRole("dialog", { name: /Undo check-in/ });
  const submit = () => desk.getByRole("button", { name: "Undo check-in", exact: true }).click();

  // 1. the dialog, a typed reason, Escape
  await press(desk, a.id, "Undo check-in", NAMES.cy);
  await expect(reason).toBeVisible();
  outcome.isModalDialog = (await dialog.count()) === 1 && (await dialog.getAttribute("aria-modal")) === "true";
  expect.soft(outcome.isModalDialog, "undo check-in opens a modal dialog").toBe(true);
  outcome.dialogNamedWithTime = (await desk.getByRole("dialog", { name: /Cy Crown.*11:00/ }).count()) === 1;
  expect.soft(outcome.dialogNamedWithTime, "the dialog is named with the patient and the time").toBe(true);
  await reason.fill("Checked in the wrong patient");
  await desk.keyboard.press("Escape");
  outcome.escapeAsks = (await desk.getByRole("button", { name: "Keep editing" }).count()) === 1;
  expect.soft(outcome.escapeAsks, "Escape with a typed reason asks first").toBe(true);
  if (outcome.escapeAsks) await desk.getByRole("button", { name: "Keep editing" }).click();
  await expect(reason).toHaveValue("Checked in the wrong patient");

  // 2. someone else saves a note meanwhile: the undo is a conflict; nothing is undone
  const now = await load(desk, a.id);
  expect((await call(pages.desk2, "put", `/api/appointments/${a.id}/notes`, { notes: "Bring the x-rays", rowVersion: now.rowVersion })).status).toBe(200);
  await submit();
  await expect(desk.getByText("Someone else changed this while you were editing")).toBeVisible();
  expect((await load(desk, a.id)).flowState).toBe("CheckedIn");
  expect((await historyOf(desk, a.id)).filter((x) => x.eventType === "CheckInUndone")).toHaveLength(0);
  outcome.conflictInsideDialog = (await dialog.getByText("Someone else changed this while you were editing").count()) === 1;
  expect.soft(outcome.conflictInsideDialog, "the conflict is said inside the dialog").toBe(true);
  const reloadInside = dialog.getByRole("button", { name: /Reload/ });
  if ((await reloadInside.count()) > 0) await reloadInside.first().click(); else await desk.getByRole("button", { name: /Reload/ }).first().click();
  await expect(desk.getByText("Someone else changed this while you were editing")).toHaveCount(0);
  outcome.reloadKeptDialog = (await dialog.count()) === 1 && (await reason.count()) === 1 && (await reason.inputValue()) === "Checked in the wrong patient";
  expect.soft(outcome.reloadKeptDialog, "Reload keeps the dialog and the reason while undo is still offered").toBe(true);
  if (!outcome.reloadKeptDialog) {
    await expect(inColumn(desk, "Checked in", NAMES.cy)).toBeVisible();
    await press(desk, a.id, "Undo check-in", NAMES.cy);
    await reason.fill("Checked in the wrong patient");
  }

  // 3. the undo, stored once; the card leaves Checked in and focus follows it
  await submit();
  await expect(inColumn(desk, "Checked in", NAMES.cy)).toHaveCount(0);
  await expect(cardOf(desk, a.id)).toBeVisible();
  const undone = (await historyOf(desk, a.id)).filter((x) => x.eventType === "CheckInUndone");
  expect(undone).toHaveLength(1);
  expect(undone[0].actorUserId).toBeTruthy();
  outcome.dialogClosed = (await dialog.count()) === 0;
  outcome.focusOnCard = await expect(cardOf(desk, a.id).getByRole("heading", { name: NAMES.cy })).toBeFocused({ timeout: 3000 }).then(() => true, () => false);
  expect.soft(outcome.focusOnCard, "after the undo focus is on the moved card's heading").toBe(true);
  evidence.reasonDialog = outcome;
});

// ALV-N027 S3-11 (A4 F5 part 16, U-071 d, new row 28b; owner 2026-11-30): a card's Complete visit asks in a modal confirmation the board owns. Hard (business):
// Complete stays unavailable and the server refuses it while checkout work is pending; "Keep it open" changes nothing; the completion is stored once. Soft (A4
// presentation, recorded on the unchanged product): a modal dialog named with the patient and the time, not drawn inside the card; after "Keep it open" focus is
// back on the card's Complete; after completing focus is on the card in the Completed column. Its own room, so other tests' seated patients cannot block it.
test("COMPLETE DIALOG: a card's Complete visit asks in a modal confirmation named with the patient and time; it waits for checkout; one completion; focus follows", async () => {
  const outcome: Record<string, unknown> = {};
  const manager = pages.manager, desk = pages.desk;
  const room = (await call(pages.admin, "post", "/api/config/operatories", { name: "Op 28b" })).body.id as string;
  const v = await book("bo", `${DAY}T10:00`, `board-c1-${stamp}`, ids.rivera, room);
  await walk(pages.admin, v.id, ["Confirmed", "CheckedIn", "Ready", "Seated"]);
  await walk(pages.dentist, v.id, ["InTreatment", "CheckedOut"]);
  const completed = async () => (await historyOf(manager, v.id)).filter((x) => x.eventType === "Completed").length;

  // 1. unavailable and refused while the checkout is open
  await gotoBoard(manager);
  const complete = cardOf(manager, v.id).getByRole("button", { name: `Complete visit ${NAMES.bo}` });
  await expect(complete).toBeDisabled();
  expect((await move(manager, v.id, "Completed", (await load(manager, v.id)).rowVersion)).status).not.toBe(200);
  expect((await load(manager, v.id)).flowState).toBe("CheckedOut");

  // the front desk resolves the checkout on the card's checkout panel
  await gotoBoard(desk);
  await cardOf(desk, v.id).getByRole("button", { name: `Checkout for ${NAMES.bo}` }).click();
  const panel = desk.getByRole("dialog", { name: `Checkout for ${NAMES.bo}` }).getByRole("region", { name: `Checkout for ${NAMES.bo}` });
  await panel.getByRole("form", { name: /patient has left/i }).getByRole("combobox").selectOption({ label: "Patient has left" });
  await panel.getByRole("form", { name: /patient has left/i }).getByRole("button", { name: "Record" }).click();
  await expect(panel).toContainText("Patient has left recorded.");
  await panel.getByRole("form", { name: /follow-up/i }).getByRole("combobox").selectOption({ label: "Patient declined" });
  await panel.getByRole("form", { name: /follow-up/i }).getByRole("button", { name: "Record" }).click();
  await expect(panel).toContainText("every item is resolved");

  // 2. the confirmation: a modal dialog named with the patient and the time; "Keep it open" changes nothing
  await gotoBoard(manager);
  await expect(complete).toBeEnabled();
  await complete.click();
  await expect(manager.getByRole("button", { name: "Yes, complete the visit" })).toBeVisible();
  const dialog = manager.getByRole("alertdialog", { name: /^Complete the visit for Bo Bridge, 10:00/ });
  outcome.modalNamedWithTime = (await dialog.count()) === 1 && (await dialog.getAttribute("aria-modal")) === "true";
  expect.soft(outcome.modalNamedWithTime, "a modal confirmation named with the patient and the time").toBe(true);
  outcome.notInsideCard = (await cardOf(manager, v.id).getByRole("button", { name: "Yes, complete the visit" }).count()) === 0;
  expect.soft(outcome.notInsideCard, "the confirmation is owned by the board, not drawn inside the card").toBe(true);
  await manager.getByRole("button", { name: "Keep it open" }).click();
  expect((await load(manager, v.id)).flowState).toBe("CheckedOut");                          // declining changed nothing
  expect(await completed()).toBe(0);
  outcome.cancelFocus = await expect(complete).toBeFocused({ timeout: 3000 }).then(() => true, () => false);
  expect.soft(outcome.cancelFocus, "after 'Keep it open' focus is back on the card's Complete").toBe(true);

  // 3. complete: stored once; the card moves and focus follows it
  await complete.click();
  await manager.getByRole("button", { name: "Yes, complete the visit" }).click();
  await expect(inColumn(manager, "Completed", NAMES.bo)).toBeVisible();
  expect(await completed()).toBe(1);
  outcome.focusOnMovedCard = await expect(cardOf(manager, v.id).getByRole("heading", { name: NAMES.bo })).toBeFocused({ timeout: 3000 }).then(() => true, () => false);
  expect.soft(outcome.focusOnMovedCard, "after completing focus is on the card in the Completed column").toBe(true);
  console.log(`COMPLETE DIALOG outcome ${JSON.stringify(outcome)}`);
  evidence.completeDialog = outcome;
});
