import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { sqlServer } from "./support/sqlServer";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createAccount, staffMemberNames } from "./support/testAccounts";

// ALV-N032 S4, un-mocked: real Chromium -> real Vite proxy -> chain host (the unchanged API with the injected clock) -> real SQL Server.
// The late and no-show job runs every 3 s for this run only (-LateNoShowPollSeconds 3); the injected clock is moved FORWARD through the runner's opt-in clock control
// (-ClockControl: a fresh token per run, given only to the host and this spec; never logged or saved here).
//
// Timeline (America/Chicago, Mon 2030-01-14; late after 10 min, no-show after 30 min - the defaults):
//   07:30  start. Ann booked 08:00, Bo booked 09:00 (Dr. Rivera). Automatic no-show and the fee are OFF (the default).
//   08:15  CHECK 1 (opt-in safeguard): Ann is late (+15) and the desk has an Open late notice (notices go out between +10 and +30).
//   08:35  Ann +35: nothing marks her a no-show and no fee is posted. The admin turns
//          automatic no-show and a $25.00 fee ON in the settings panel; Ann's appointment started before that, so it stays with staff (still Scheduled, still no fee).
//   09:10  CHECK 2 (late arrival): Bo shows the Late badge on the calendar and the visit board; the desk's bell counts Bo's notice as Important and Open; R02: it reads "An appointment at 09:00 is running late" and opens the board on 2030-01-14.
//   09:31  CHECK 3 (automatic no-show and fee): Bo is a no-show; the history says "No-show (automatic)" by System; Bo's notice is Resolved; Bo's account has the fee
//          "No-show fee - appointment 01/14/2030 9:00 AM", $25.00, recorded by "System (automatic no-show)".
//   CHECK 4 (reversal and a consistent ledger): the admin reverses the fee with a reason; balance $0.00; ledger verification consistent; the report lines show the fee and its
//          reversal and drill to the two entries.

test.describe.configure({ mode: "serial" });

const OUT = process.env.LATE_E2E_OUT ?? path.join(process.cwd(), "late-e2e-out");
mkdirSync(OUT, { recursive: true });
const HOST = "http://127.0.0.1:5072";
const TOKEN = process.env.E2E_CHAIN_CONTROL_TOKEN ?? "";
const PASSWORD = "late-pass-1!";
const DAY = "2030-01-14";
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
  return { status: r.status(), body: (await r.json().catch(() => ({}))) as Record<string, any> };   // eslint-disable-line @typescript-eslint/no-explicit-any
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
/**
 * Arrangement (disclosed in S4_RESULTS): a sign-in stamps its session with the REAL clock (2026), while the job asks "signed in on the practice's today" on the INJECTED clock
 * (2030-01-14). In production both are the real clock. A session's identity never changes (guard 51301, respected), so one more session row is ADDED for the desk on the
 * injected day - the record a 07:30 sign-in would make there. Nothing existing is changed.
 */
function sql(statement: string) {
  const db = process.env.E2E_DB_NAME;
  if (!db) throw new Error("E2E_DB_NAME must name the database the API is using");
  try { execFileSync("sqlcmd", ["-S", sqlServer, "-d", db, "-I", "-b", "-Q", statement], { stdio: "pipe" }); }
  catch (e) { throw new Error(`sqlcmd failed: ${String((e as { stdout?: Buffer }).stdout ?? "")} ${String((e as { stderr?: Buffer }).stderr ?? "")}`); }
}
/** Lets the job's 3-second poll run at least twice at the current "now". */
const letJobRun = (page: Page) => page.waitForTimeout(8_000);

type Note = { id: string; kind: string; priority: string; displayPriority?: string; reminderState?: string | null };
const lateNotes = async (page: Page) => {
  const out: Note[] = [];
  for (const status of ["unread", "history"]) out.push(...((await (await page.request.get(`/api/notifications?status=${status}`)).json()) as { items: Note[] }).items);
  return out.filter((n) => n.kind === "appointment.late");
};
const summaryOf = async (page: Page) => (await (await page.request.get("/api/notifications/summary")).json()) as { unread: number; unreadImportant: number };
const appointment = async (page: Page, id: string) => (await call(page, "get", `/api/appointments/${id}`)).body;
const billingOf = async (page: Page, patient: string) => (await call(page, "get", `/api/patients/${patient}/billing`)).body;

async function gotoCalendar(page: Page) {
  await page.goto("/calendar");
  await expect(page.getByRole("heading", { name: "Calendar", exact: true })).toBeVisible();
  await page.getByLabel("Date", { exact: true }).fill(DAY);
  await expect(page.locator(".cal")).toBeVisible();
}
async function gotoBoard(page: Page) {
  await page.goto("/flow");
  await expect(page.getByRole("heading", { name: "Visit board", exact: true })).toBeVisible();
  await page.getByLabel("Date", { exact: true }).fill(DAY);   // the board's default date is the BROWSER's day, not the injected one
  await expect(page.getByRole("region", { name: /^Scheduled \(/ })).toBeVisible();
}
const blockOf = (page: Page, id: string) => page.locator(`[data-appointment="${id}"]`);
const cardOf = (page: Page, id: string) => page.locator(`[data-visit="${id}"]`);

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

test("SETUP: practice, provider with weekday hours, two patients booked at 08:00 and 09:00 today", async () => {
  const admin = pages.admin;
  const clock = (await (await admin.request.get("/api/chain/clock-mode")).json()) as { mode: string; utcNow: string };
  expect([clock.mode, clock.utcNow.slice(0, 16)]).toEqual(["injected", "2030-01-14T13:30"]);
  const practice = await call(admin, "put", "/api/config/practice", { name: "Late Walk Practice", phone: "555-010-9100", addressLine: "1 Main St, Austin TX", rowVersion: null });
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
  for (const [key, first, last, dob, phone] of [["ann", "Ann", "Arrival", "1985-03-09", "555-010-0101"], ["bo", "Bo", "Bridge", "1990-01-01", "555-020-0202"]]) {
    const r = await call(pages.desk, "post", "/api/patients", { firstName: first, lastName: last, dateOfBirth: dob, sex: "Female", phone, addressLine1: "1 Main St", city: "Austin", state: "TX", postalCode: "78701" }, { "Idempotency-Key": `late-e2e-${key}-${stamp}` });
    expect(r.status, `patient ${key}: ${JSON.stringify(r.body)}`).toBe(201);
    ids[key] = r.body.id as string;
  }
  for (const [key, patient, start] of [["annAppt", "ann", `${DAY}T08:00`], ["boAppt", "bo", `${DAY}T09:00`]]) {
    const r = await call(pages.desk, "post", "/api/appointments", { patientId: ids[patient], providerId: ids.rivera, operatoryId: ids.op, appointmentTypeId: ids.exam, startLocal: start }, { "Idempotency-Key": `late-e2e-${key}-${stamp}` });
    expect(r.status, `book ${start}: ${JSON.stringify(r.body)}`).toBe(201);
    ids[key] = r.body.id as string;
  }
  sql(`INSERT INTO AuditSessions (SessionId, UserId, IssuedAtUtc, ExpiresAtUtc, EndAuditWritten) SELECT NEWID(), u.Id, '2030-01-14T13:30:00+00:00', '2030-01-15T01:30:00+00:00', 0 FROM UserAccounts u WHERE u.Username = N'desk-${stamp}'`);
  evidence.arrangement = "one session row added for the desk on the injected day (sign-in stamps the real clock); nothing existing changed";
});

test("CHECK 1: automatic no-show and the fee are opt-in, and turning them on never reaches back to an appointment that had already started", async () => {
  const admin = pages.admin;
  await admin.goto("/admin/configuration?tab=calendar-reminders");
  const panel = admin.getByRole("form", { name: "Late arrivals and no-shows" });
  await expect(panel.getByText("Automatic no-show and the no-show fee stay off until you turn them on.")).toBeVisible();
  await expect(panel.getByRole("checkbox", { name: "Mark no-shows automatically" })).not.toBeChecked();
  await expect(panel.getByText("Automatic no-show is off: staff mark no-shows themselves, and no fee is charged.")).toBeVisible();

  evidence.at0815 = await advance(45);                                                          // 08:15: Ann +15 - late notices go out between +10 and +30
  await letJobRun(admin);
  const annNotes = await lateNotes(pages.desk);
  expect(annNotes.map((n) => [n.reminderState, n.displayPriority ?? n.priority]), "Ann is late: the desk is told").toEqual([["Open", "Important"]]);
  evidence.at0835 = await advance(20);                                                          // 08:35: Ann +35, past the no-show threshold
  await letJobRun(admin);
  expect((await appointment(admin, ids.annAppt)).status, "nothing is marked while it is off").toBe("Scheduled");
  expect((await billingOf(admin, ids.ann)).entries ?? [], "no fee while it is off").toEqual([]);

  await admin.reload();
  await panel.getByRole("checkbox", { name: "Mark no-shows automatically" }).check();
  await panel.getByRole("checkbox", { name: "Charge a no-show fee with each automatic no-show" }).check();
  await panel.getByRole("textbox", { name: /Fee amount/ }).fill("25.00");
  await expect(panel.getByText(/A no-show fee of \$25\.00 is added/)).toBeVisible();
  await panel.getByRole("button", { name: "Save late and no-show settings" }).click();
  await expect(panel.getByText(/^On since .*Appointments that started before then are left to staff\.$/)).toBeVisible();
  await shot(admin, "check1-settings-turned-on.png");
  const saved = (await call(admin, "get", "/api/config/practice/late-and-no-show")).body;
  expect([saved.autoNoShowEnabled, saved.feeEnabled, saved.feeAmount, String(saved.autoNoShowEnabledAtUtc).slice(0, 16)]).toEqual([true, true, 25, "2030-01-14T14:35"]);

  evidence.at0840 = await advance(5);
  await letJobRun(admin);
  expect((await appointment(admin, ids.annAppt)).status, "Ann started before it was turned on: left to staff").toBe("Scheduled");
  expect((await billingOf(admin, ids.ann)).entries ?? [], "and no fee for her").toEqual([]);
  evidence.check1 = { offLeavesAnnScheduled: true, noticeOpen: true, cutoff: saved.autoNoShowEnabledAtUtc, annStillScheduledAfterTurnOn: true };
});

test("CHECK 2: a late arrival shows the Late badge on the calendar and the visit board, and the desk's notice is Open and Important", async () => {
  const desk = pages.desk;
  evidence.at0910 = await advance(30);                                                          // 09:10: Bo +10
  await letJobRun(desk);
  await gotoCalendar(desk);
  await expect(blockOf(desk, ids.boAppt).getByText("Late")).toBeVisible();
  await expect(blockOf(desk, ids.boAppt)).toHaveAttribute("aria-label", /, late/);
  await shot(desk, "check2-a-calendar-late.png");
  await gotoBoard(desk);
  await expect(cardOf(desk, ids.boAppt).getByText("Late", { exact: true })).toBeVisible();
  await expect(cardOf(desk, ids.boAppt).getByText(/The patient has not arrived\./)).toBeVisible();
  await shot(desk, "check2-b-board-late.png");

  const notes = await lateNotes(desk);
  expect(notes.map((n) => n.reminderState).sort()).toEqual(["Open", "Open"]);                    // Ann (still waiting) and Bo
  expect((await summaryOf(desk)).unreadImportant).toBe(2);
  await desk.goto("/notifications");
  await expect(desk.getByText("Not arrived yet").first()).toBeVisible();
  await shot(desk, "check2-c-notices-open.png");
  // R02 (review R01, AC-4, brief 5.1): Bo's notice names its 09:00 start (stored on the notice, practice time) and opens that day's visit board; no patient name
  const boNote = desk.getByRole("listitem").filter({ hasText: "An appointment at 09:00 is running late" });
  await expect(boNote).toHaveCount(1);
  await expect(desk.getByRole("listitem").filter({ hasText: "An appointment at 08:00 is running late" })).toHaveCount(1);   // Ann
  for (const name of ["Bridge", "Arrival"]) await expect(desk.getByRole("main")).not.toContainText(name);
  await boNote.getByRole("button", { name: "Open visit board" }).click();
  await expect(desk).toHaveURL(/\/flow\?date=2030-01-14$/);
  await expect(cardOf(desk, ids.boAppt).getByText("Late", { exact: true })).toBeVisible();
  await shot(desk, "check2-d-notice-opens-board.png");
  evidence.check2 = { calendarBadge: true, boardBadge: true, openNotices: notes.length, noticeTime: "09:00", boardLink: desk.url().replace(/^.*(\/flow)/, "$1") };
});

test("CHECK 3: the automatic no-show is recorded by System, the notice resolves, and the fee is posted to the patient's account", async () => {
  const desk = pages.desk;
  evidence.at0931 = await advance(21);                                                          // 09:31: Bo +31
  await letJobRun(desk);
  expect((await appointment(desk, ids.boAppt)).status).toBe("NoShow");

  await gotoCalendar(desk);
  await blockOf(desk, ids.boAppt).click();
  const history = desk.getByRole("dialog").getByRole("table", { name: /What happened to this appointment/ });
  const row = history.getByRole("row", { name: /No-show \(automatic\)/ });
  await expect(row).toBeVisible();
  await expect(row.getByText("System", { exact: true })).toBeVisible();
  await shot(desk, "check3-a-history-automatic.png");

  const notes = await lateNotes(desk);
  expect(notes.map((n) => n.reminderState).sort(), "Bo's notice resolved; Ann's stays open").toEqual(["Open", "Resolved"]);
  expect((await summaryOf(desk)).unreadImportant).toBe(1);

  const admin = pages.admin;
  await admin.goto(`/patients/${ids.bo}/billing`);
  const ledger = admin.getByRole("table", { name: "Account history" });
  const feeRow = ledger.getByRole("row", { name: /No-show fee - appointment 01\/14\/2030 9:00 AM/ });
  await expect(feeRow).toBeVisible();
  await expect(feeRow).toContainText("$25.00");
  await expect(feeRow).toContainText("System (automatic no-show)");
  await shot(admin, "check3-b-fee-on-ledger.png");
  const bill = await billingOf(admin, ids.bo);
  expect([bill.balanceOwed, bill.entries.length, bill.entries[0].kind]).toEqual([25, 1, "NoShowFee"]);
  expect((await appointment(admin, ids.annAppt)).status, "Ann is still left to staff").toBe("Scheduled");
  evidence.check3 = { status: "NoShow", historyLabel: "No-show (automatic)", actor: "System", fee: 25 };
});

test("CHECK 4: the fee is reversed with a reason and the ledger stays consistent", async () => {
  const admin = pages.admin;
  await admin.goto(`/patients/${ids.bo}/billing`);
  await admin.getByRole("button", { name: "Reverse entry 1", exact: true }).click();
  const dialog = admin.getByRole("dialog", { name: /^Reverse no-show fee 1 / });
  const form = dialog.getByRole("form", { name: "Reverse entry 1" });
  await form.getByRole("button", { name: "Reverse entry", exact: true }).click();
  await expect(dialog.getByText(/reason/i).first()).toBeVisible();                              // a reason is required
  await form.getByLabel("Why is it being reversed?").fill("Waived: patient called about an emergency");
  await form.getByRole("button", { name: "Reverse entry", exact: true }).click();
  await expect(admin.getByText(/No-show fee 1 reversed\. Balance owed is now \$0\.00\./)).toBeVisible();
  await expect(admin.getByRole("button", { name: "Reverse entry 1", exact: true })).toHaveCount(0);
  const agingTable = admin.getByRole("table", { name: "Open charges by age" });
  const agingShownAtShotA = await agingTable.count();                                            // U-114: the aging panel keeps its old values while its reload is pending
  await shot(admin, "check4-a-fee-reversed.png");
  const aging = (await call(admin, "get", `/api/patients/${ids.bo}/billing/aging`)).body;
  expect([aging.openCharges.length, aging.buckets.current]).toEqual([0, "0.00"]);                     // the server has nothing open
  await expect(agingTable).toHaveCount(0);                                                       // settled: with nothing open the panel is not shown
  await shot(admin, "check4-b-aging-settled.png");
  evidence.u114 = { agingTableShownAtShotA: agingShownAtShotA, settledAgingTableShown: 0, serverOpenCharges: 0 };

  const bill = await billingOf(admin, ids.bo);
  expect([bill.balanceOwed, bill.entries.map((e: { kind: string }) => e.kind)]).toEqual([0, ["NoShowFee", "Reversal"]]);
  const verification = (await call(admin, "get", `/api/patients/${ids.bo}/billing/verification`)).body;
  expect(verification.consistent, JSON.stringify(verification)).toBe(true);

  const q = `from=${DAY}&to=${DAY}`;
  const production = (await call(admin, "get", `/api/reports/production?${q}`)).body;
  const line = (name: string) => production.data.ledger.lines.find((l: { line: string }) => l.line === name);
  expect([line("NoShowFees").amount, line("NoShowFeeReversals").amount, production.data.ledger.reconciled]).toEqual([25, -25, true]);
  expect(production.data.netProduction, "a fee is never production").toBe(0);
  const drill = (await call(admin, "get", `/api/reports/production/entries?${q}&line=NoShowFees`)).body;
  expect([drill.total, drill.totalAmount]).toEqual([1, 25]);
  evidence.check4 = { balance: 0, consistent: true, noShowFees: 25, noShowFeeReversals: -25, drillTotal: drill.total };
});
