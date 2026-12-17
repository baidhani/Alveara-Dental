import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createAccount, staffMemberNames } from "./support/testAccounts";

// ALV-N031 S4, un-mocked: real Chromium -> real Vite proxy -> chain host (the unchanged API with the injected clock) -> real SQL Server.
// The reminder job sends nothing on the day the calendar is confirmed; it first sends at the opening time of a later business day. So this walkthrough moves the host's
// injected clock FORWARD through the runner's opt-in clock control (-ClockControl: a fresh token per run, given only to the host and this spec; never logged or saved here).
// The job's poll interval is 3 s for this run only (-ConfirmationReminderPollSeconds 3).
//
// Timeline (America/Chicago, default calendar Mon-Fri opening 08:00; settings default: on, reminder N=1, summary M=1):
//   Mon 2030-01-14 07:30  start. Admin's screen shows "paused"; someone else changes the calendar (version 1 -> 2), so the admin's confirm of version 1 is refused.
//   Tue 2030-01-15 08:05  a business day's opening passes with the calendar unconfirmed: nothing is sent (CHECK 1). The admin reloads and confirms version 2.
//   Thu 2030-01-17 08:05  the pass runs: reminder for Fri 2030-01-18 (Ann, Important), summary for Sat 19 .. Mon 21 (Bo on Mon, Normal) (CHECK 2).
//   Confirming Ann's appointment drops the Important count by one (CHECK 3). Closing Mon 21 does not shrink the summary's saved range (CHECK 4).

test.describe.configure({ mode: "serial" });

const OUT = process.env.CONFIRM_E2E_OUT ?? path.join(process.cwd(), "confirm-e2e-out");
mkdirSync(OUT, { recursive: true });
const HOST = "http://127.0.0.1:5072";
const TOKEN = process.env.E2E_CHAIN_CONTROL_TOKEN ?? "";
const PASSWORD = "confirm-pass-1!";
const evidence: Record<string, unknown> = { clock: [] as unknown[] };
const shot = (page: Page, name: string) => page.screenshot({ path: path.join(OUT, name), fullPage: true });
const ids: Record<string, string> = {};
const pages: Record<string, Page> = {};
const contexts: BrowserContext[] = [];
let stamp = 0;

const csrf = async (page: Page) => (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;
async function call(page: Page, method: "post" | "put" | "get", url: string, data?: unknown, headers: Record<string, string> = {}) {
  const h = method === "get" ? headers : { "X-CSRF-Token": await csrf(page), ...headers };
  const r = await page.request[method](url, method === "get" ? { headers: h } : { headers: h, data });
  return { status: r.status(), body: (await r.json().catch(() => ({}))) as Record<string, unknown> };
}
async function signIn(page: Page, username: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}
async function account(browser: Browser, key: string, role: string) {
  const username = `${key}-${stamp}`;
  expect((await createAccount(pages.boot.request, { username, password: PASSWORD, role: role as "Admin" })).ok(), `create ${role}`).toBeTruthy();
  const ctx = await browser.newContext();
  contexts.push(ctx);
  pages[key] = await ctx.newPage();
  await signIn(pages[key], username);
}

/** Moves the host's injected clock forward (the token goes only in the header to the loopback host; the record returned has no token). */
async function advance(minutes: number) {
  const r = await fetch(`${HOST}/api/chain/clock/advance`, { method: "POST", headers: { "Content-Type": "application/json", "X-Chain-Control-Token": TOKEN }, body: JSON.stringify({ minutes }) });
  expect(r.status, "clock advance").toBe(200);
  const record = (await r.json()) as { previousUtc: string; advancedByMinutes: number; utcNow: string };
  (evidence.clock as unknown[]).push({ from: record.previousUtc, minutes: record.advancedByMinutes, to: record.utcNow });
  return record.utcNow;
}
type Note = { id: string; kind: string; priority: string; displayPriority?: string; reminderState?: string | null; readAtUtc: string | null };
/** Every visible notice of the caller: "unread" lists the unread ones and "history" only the read ones (S4 r3 finding), so both are read. */
const notes = async (page: Page) => {
  const out: Note[] = [];
  for (const status of ["unread", "history"]) out.push(...((await (await page.request.get(`/api/notifications?status=${status}`)).json()) as { items: Note[] }).items);
  return out;
};
const summaryOf = async (page: Page) => (await (await page.request.get("/api/notifications/summary")).json()) as { unread: number; unreadImportant: number };
const confirmNotes = async (page: Page) => (await notes(page)).filter((n) => n.kind.startsWith("appointment.confirm_"));
/** Lets the job's 3-second poll run at least twice at the current "now". */
const letJobRun = (page: Page) => page.waitForTimeout(8_000);
const openTab = async (page: Page) => {
  await page.goto("/admin/configuration?tab=calendar-reminders");
  await expect(page.getByRole("heading", { name: "Practice calendar" })).toBeVisible();
};

test.beforeAll(async ({ browser }) => {
  expect(TOKEN, "the runner's -ClockControl gives this spec its token").not.toBe("");
  stamp = Date.now();
  const ctx = await browser.newContext();
  contexts.push(ctx);
  pages.boot = await ctx.newPage();
  await account(browser, "admin", "Admin");
  await account(browser, "desk", "FrontDesk");
});
test.afterAll(async () => {
  writeFileSync(path.join(OUT, "evidence.json"), JSON.stringify(evidence, null, 2));
  for (const c of contexts) await c.close();
});

test("SETUP: practice, provider with weekday hours, two patients, Fri and Mon appointments", async () => {
  const admin = pages.admin;
  const clock = (await (await admin.request.get("/api/chain/clock-mode")).json()) as { mode: string; utcNow: string };
  expect([clock.mode, clock.utcNow.slice(0, 16)]).toEqual(["injected", "2030-01-14T13:30"]);
  const practice = await call(admin, "put", "/api/config/practice", { name: "Confirm Walk Practice", phone: "555-010-9000", addressLine: "1 Main St, Austin TX", rowVersion: null });
  expect(practice.status, JSON.stringify(practice.body)).toBe(200);
  expect((await call(admin, "post", "/api/config/locations", { name: "Main Office" })).status).toBe(201);
  ids.op = (await call(admin, "post", "/api/config/operatories", { name: "Op 1" })).body.id as string;
  ids.exam = (await call(admin, "post", "/api/config/appointment-types", { name: "Exam", defaultDurationMinutes: 60 })).body.id as string;
  const staff = await call(admin, "post", "/api/config/staff-members", { ...staffMemberNames("Dr. Rivera"), jobTitle: "Dentist", username: `staff-${crypto.randomUUID()}`, role: "Dentist" }, { "Idempotency-Key": crypto.randomUUID() });
  expect(staff.status, JSON.stringify(staff.body)).toBe(201);
  ids.rivera = (await call(admin, "post", "/api/config/providers", { staffProfileId: staff.body.staffProfileId, specialty: "General dentistry" })).body.id as string;
  const current = (await (await admin.request.get(`/api/config/providers/${ids.rivera}/availability`)).json()) as { revision: number };
  const windows = [1, 2, 3, 4, 5].map((d) => ({ dayOfWeek: d, startLocal: "08:00", endLocal: "17:00" }));
  expect((await call(admin, "put", `/api/config/providers/${ids.rivera}/availability`, { windows, revision: current.revision })).status).toBe(200);
  for (const [key, first, last, dob, phone] of [["ann", "Ann", "Arrival", "1985-03-09", "555-010-0100"], ["bo", "Bo", "Bridge", "1990-01-01", "555-020-0200"]]) {
    const r = await call(pages.desk, "post", "/api/patients", { firstName: first, lastName: last, dateOfBirth: dob, sex: "Female", phone, addressLine1: "1 Main St", city: "Austin", state: "TX", postalCode: "78701" }, { "Idempotency-Key": `confirm-e2e-${key}-${stamp}` });
    expect(r.status, `patient ${key}: ${JSON.stringify(r.body)}`).toBe(201);
    ids[key] = r.body.id as string;
  }
  for (const [key, patient, start] of [["annAppt", "ann", "2030-01-18T10:00"], ["boAppt", "bo", "2030-01-21T10:00"]]) {
    const r = await call(pages.desk, "post", "/api/appointments", { patientId: ids[patient], providerId: ids.rivera, operatoryId: ids.op, appointmentTypeId: ids.exam, startLocal: start }, { "Idempotency-Key": `confirm-e2e-${key}-${stamp}` });
    expect(r.status, `book ${start}: ${JSON.stringify(r.body)}`).toBe(201);
    ids[key] = r.body.id as string;
  }
});

test("CHECK 1: reminders stay paused until the reviewed calendar version is confirmed", async () => {
  const admin = pages.admin;
  await openTab(admin);
  await expect(admin.getByText("Reminders are paused until the practice calendar is confirmed.")).toBeVisible();
  await expect(admin.getByText(/Showing version 1\./)).toBeVisible();
  // someone else changes the calendar after the admin's screen loaded version 1
  const other = await call(admin, "post", "/api/config/practice/calendar/closures", { date: "2030-02-15", label: "Staff training", calendarVersion: 1 });
  expect(other.status, JSON.stringify(other.body)).toBe(200);
  await admin.getByRole("button", { name: "Confirm practice calendar" }).click();
  await expect(admin.getByText(/Someone else changed the practice calendar/)).toBeVisible();
  await shot(admin, "check1-a-stale-confirm-refused.png");
  const cal = (await (await admin.request.get("/api/config/practice/calendar")).json()) as { version: number; confirmed: boolean };
  expect([cal.version, cal.confirmed]).toEqual([2, false]);

  // a business day's opening passes while unconfirmed: nothing is sent
  evidence.afterUnconfirmedOpening = await advance(24 * 60 + 35);                  // Tue 08:05 Chicago
  await letJobRun(admin);
  expect(await confirmNotes(pages.desk), "no reminder while the calendar is unconfirmed").toEqual([]);

  // the admin reloads, reviews version 2 and confirms it
  await admin.getByRole("button", { name: "Reload calendar" }).click();
  await expect(admin.getByText(/Showing version 2\./)).toBeVisible();
  await expect(admin.getByText("2030-02-15 - Staff training")).toBeVisible();
  await admin.getByRole("button", { name: "Confirm practice calendar" }).click();
  await expect(admin.getByText(/Confirmed \(version 2\)/)).toBeVisible();
  await expect(admin.getByText("Reminders are paused until the practice calendar is confirmed.")).toHaveCount(0);
  await shot(admin, "check1-b-confirmed-version-2.png");
  await letJobRun(admin);
  expect(await confirmNotes(pages.desk), "nothing on the day the calendar is confirmed").toEqual([]);
});

test("CHECK 2: an unread Open reminder appears in the existing banner", async () => {
  const desk = pages.desk;
  evidence.passDay = await advance(2 * 24 * 60);                                  // Thu 08:05 Chicago
  await expect.poll(async () => (await confirmNotes(desk)).length, { timeout: 30_000 }).toBe(2);
  const sent = await confirmNotes(desk);
  const reminder = sent.find((n) => n.kind === "appointment.confirm_reminder")!;
  expect([reminder.reminderState, reminder.displayPriority, reminder.readAtUtc]).toEqual(["Open", "Important", null]);
  ids.reminder = reminder.id;
  ids.summary = sent.find((n) => n.kind === "appointment.confirm_summary")!.id;
  evidence.importantBefore = (await summaryOf(desk)).unreadImportant;
  expect(evidence.importantBefore).toBe(1);
  await desk.goto("/notifications");
  await expect(desk.getByText("You have an important notification.")).toBeVisible();
  const item = desk.getByRole("listitem").filter({ hasText: "An appointment needs confirming" });
  await expect(item).toContainText("Important:");
  await expect(item).toContainText("Not yet confirmed");
  await shot(desk, "check2-banner-and-open-reminder.png");
});

test("CHECK 3: confirming the appointment removes it from the Important count", async () => {
  const desk = pages.desk;
  const appt = (await (await desk.request.get(`/api/appointments/${ids.annAppt}`)).json()) as { rowVersion: string };
  const r = await call(desk, "post", `/api/visits/${ids.annAppt}/state`, { target: "Confirmed", rowVersion: appt.rowVersion });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  expect((await summaryOf(desk)).unreadImportant).toBe(0);
  await desk.goto("/notifications");
  const item = desk.getByRole("listitem").filter({ hasText: "An appointment needs confirming" });
  await expect(item).toContainText("Confirmed");
  await expect(item).not.toContainText("Important:");
  await expect(desk.getByText("You have an important notification.")).toHaveCount(0);
  await shot(desk, "check3-confirmed-not-important.png");
});

test("CHECK 4: a summary opened from the notification centre keeps its full saved range after a calendar edit", async () => {
  const admin = pages.admin;
  await openTab(admin);
  await admin.getByLabel("Closed on").fill("2030-01-21");
  await admin.getByLabel("Reason (optional)").fill("Snow day");
  await admin.getByRole("button", { name: "Add closure date" }).click();
  await expect(admin.getByText("2030-01-21 - Snow day")).toBeVisible();
  await shot(admin, "check4-a-calendar-edited.png");

  const desk = pages.desk;
  await desk.goto("/notifications");
  await desk.getByRole("listitem").filter({ hasText: "Appointments to confirm" }).getByRole("button", { name: "Open confirmations" }).click();
  await expect(desk).toHaveURL(/\/schedule\/confirmations\?from=2030-01-19&to=2030-01-21/);
  await expect(desk.getByText("Appointments on 2030-01-19 to 2030-01-21 (practice dates).")).toBeVisible();
  const row = desk.getByRole("row").filter({ hasText: "Bridge" });
  await expect(row).toContainText("Not yet confirmed");
  await shot(desk, "check4-b-summary-full-range.png");
});
