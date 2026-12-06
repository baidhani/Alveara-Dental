# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: calendar-real-backend.spec.ts >> NO-SHOW: not before the start time; once the start has passed the appointment is marked no-show, shown distinctly, and stays on the record
- Location: e2e\calendar-real-backend.spec.ts:353:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: 'Calendar', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('heading', { name: 'Calendar', exact: true }) with timeout 5000ms
  - waiting for getByRole('heading', { name: 'Calendar', exact: true })

```

```yaml
- link "Skip to main content":
  - /url: "#alv-main-content"
- complementary:
  - text: AD DentalKeep Application
  - navigation "Primary navigation":
    - link "Dashboard":
      - /url: /
    - link "Patients":
      - /url: /patients
    - button "Patient records" [expanded]
    - link "Register patient":
      - /url: /patients/register
    - button "Schedule" [expanded]
    - link "Calendar":
      - /url: /calendar
    - link "Visit board":
      - /url: /flow
    - link "Schedule":
      - /url: /schedule
    - button "Daily work" [expanded]
    - link "Work queue":
      - /url: /work-queue
    - link "My follow-ups":
      - /url: /follow-ups
    - link "Referrals & labs":
      - /url: /external-cases
    - link "Messages":
      - /url: /messages
    - link "Reports":
      - /url: /reports
    - button "Practice setup" [expanded]
    - link "Procedures & fees":
      - /url: /procedures
    - button "Administration" [expanded]
    - link "Component Showcase":
      - /url: /showcase
    - button "My account" [expanded]
    - link "Multi-factor authentication":
      - /url: /settings/mfa
  - link "Notifications, 0 unread":
    - /url: /notifications
  - text: desk-1796517528712 FrontDesk
  - button "Sign out"
  - button "☀ Light"
- region "Patient context":
  - paragraph:
    - text: No patient selected.
    - link "Find a patient":
      - /url: /patients
- main:
  - alert:
    - paragraph: Could not load the calendar
    - paragraph: Check your connection and reload the page.
- status
```

# Test source

```ts
  1   | import { test, expect } from "@playwright/test";
  2   | import type { Browser, BrowserContext, Page } from "@playwright/test";
  3   | import AxeBuilder from "@axe-core/playwright";
  4   | import { execFileSync } from "node:child_process";
  5   | import { sqlServer } from "./support/sqlServer";
  6   | import { mkdirSync, writeFileSync } from "node:fs";
  7   | import path from "node:path";
  8   | import { createAccount } from "./support/testAccounts";
  9   | 
  10  | // ALV-004-C01 demo, un-mocked: a real Chromium against the real Vite proxy -> real Alveara.Api -> real SQL Server.
  11  | // Excluded from the default mocked run (playwright.config.ts) and run with playwright.calendar.config.ts against an API the caller started
  12  | // (see docs/testing/REAL_BACKEND_E2E.md). It walks the story's acceptance items as the front desk would: the calendar shows the practice's real
  13  | // provider/operatory assignments; every conflict (provider, operatory, patient, availability, blocked time) is explained and nothing is booked;
  14  | // appointments are rescheduled, cancelled and marked no-show and stay visible and historical; a stale edit by a second user is reported rather than
  15  | // applied; and racing requests never double-book - then it scans the screens with axe in both themes.
  16  | //
  17  | // One arrangement uses the database directly: the API (correctly) refuses to book a start in the past, so the no-show demonstration moves one booked
  18  | // appointment ten years back with a single SQL UPDATE of its times, exactly as a long-past appointment would look.
  19  | 
  20  | test.describe.configure({ mode: "serial" });
  21  | 
  22  | const OUT = process.env.CALENDAR_E2E_OUT ?? path.join(process.cwd(), "calendar-e2e-out");
  23  | mkdirSync(OUT, { recursive: true });
  24  | const evidence: Record<string, unknown> = { axe: {} };
  25  | const shot = (page: Page, name: string) => page.screenshot({ path: path.join(OUT, name), fullPage: true });
  26  | 
  27  | const PASSWORD = "calendar-pass-1!";
  28  | const DAY = "2030-01-14"; // a Monday far in the future
  29  | const NEXT = "2030-01-15";
  30  | const PAST_DAY = "2020-01-14";
  31  | let adminContext: BrowserContext;
  32  | let admin: Page;
  33  | let deskContext: BrowserContext;
  34  | let desk: Page;
  35  | let stamp = 0;
  36  | const ids: Record<string, string> = {};
  37  | 
  38  | const csrf = async (page: Page) => (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;
  39  | 
  40  | async function call(page: Page, method: "post" | "put" | "get", url: string, data?: unknown, headers: Record<string, string> = {}) {
  41  |   const h = method === "get" ? headers : { "X-CSRF-Token": await csrf(page), ...headers };
  42  |   const response = await page.request[method](url, method === "get" ? { headers: h } : { headers: h, data });
  43  |   return { status: response.status(), body: (await response.json().catch(() => ({}))) as Record<string, unknown> };
  44  | }
  45  | 
  46  | async function createUser(role: string, username: string) {
  47  |   const token = await csrf(admin);
  48  |   const reg = await createAccount(admin.request, { username, password: PASSWORD, role: "Unassigned" });
  49  |   expect(reg.ok(), `register ${role}`).toBeTruthy();
  50  |   const { id } = await reg.json();
  51  |   expect((await admin.request.put(`/api/auth/${id}/role`, { headers: { "X-CSRF-Token": token }, data: { role } })).ok()).toBeTruthy();
  52  |   expect((await admin.request.put(`/api/auth/${id}/enabled`, { headers: { "X-CSRF-Token": token }, data: { enabled: true } })).ok()).toBeTruthy();
  53  | }
  54  | 
  55  | async function signIn(page: Page, username: string, password: string) {
  56  |   await page.goto("/login");
  57  |   await page.getByLabel("Username").fill(username);
  58  |   await page.getByLabel("Password").fill(password);
  59  |   await page.getByRole("button", { name: "Sign in" }).click();
  60  |   await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  61  | }
  62  | 
  63  | async function setTheme(page: Page, theme: "light" | "dark") {
  64  |   await page.getByRole("button", { name: /Light|Dark/ }).waitFor();
  65  |   if ((await page.locator("html").getAttribute("data-theme")) !== theme) await page.getByRole("button", { name: /Light|Dark/ }).click();
  66  |   await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  67  |   await page.waitForTimeout(300);
  68  | }
  69  | 
  70  | async function scanBothThemes(page: Page, label: string) {
  71  |   for (const theme of ["light", "dark"] as const) {
  72  |     await setTheme(page, theme);
  73  |     const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  74  |     const blocking = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  75  |     (evidence.axe as Record<string, unknown>)[`${label}-${theme}`] = { blocking: blocking.length, violations: results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })), passes: results.passes.length };
  76  |     expect(blocking.map((v) => `${v.id}:${v.nodes.map((n) => `${n.target.join(" ")} ${(n.any[0]?.message ?? n.failureSummary ?? "").slice(0, 160)}`).join(" | ")}`), `${label} (${theme}): critical/serious axe violations`).toEqual([]);
  77  |   }
  78  |   await setTheme(page, "light");
  79  | }
  80  | 
  81  | async function registerPatient(first: string, last: string, dob: string, phone: string, key: string) {
  82  |   const r = await call(desk, "post", "/api/patients", { firstName: first, lastName: last, dateOfBirth: dob, sex: "Female", phone, addressLine1: "1 Main St", city: "Austin", state: "TX", postalCode: "78701" }, { "Idempotency-Key": key });
  83  |   expect(r.status).toBe(201);
  84  |   return r.body.id as string;
  85  | }
  86  | 
  87  | type Appt = { id: string; rowVersion: string; startLocal: string; endLocal: string; providerName: string; operatoryName: string; status: string; patientName: string };
  88  | 
  89  | async function book(page: Page, patient: string, provider: string, operatory: string, startLocal: string, key: string, type = "exam", duration?: number) {
  90  |   const r = await call(page, "post", "/api/appointments", { patientId: patient, providerId: provider, operatoryId: operatory, appointmentTypeId: ids[type], startLocal, durationMinutes: duration }, { "Idempotency-Key": key });
  91  |   expect(r.status, `book ${startLocal}: ${JSON.stringify(r.body)}`).toBe(201);
  92  |   return r.body as unknown as Appt;
  93  | }
  94  | 
  95  | const calendarOn = async (page: Page, day = DAY) => (await (await page.request.get(`/api/appointments?from=${day}&to=${day}&includeAll=true`)).json()) as Appt[];
  96  | 
  97  | async function gotoCalendar(page: Page, day: string, view: "Day" | "Week" = "Day") {
  98  |   await page.goto("/calendar");
> 99  |   await expect(page.getByRole("heading", { name: "Calendar", exact: true })).toBeVisible();
      |                                                                              ^ Error: expect(locator).toBeVisible() failed
  100 |   await page.getByLabel("Date", { exact: true }).fill(day);
  101 |   if (view === "Week") await page.getByRole("button", { name: "Week" }).click();
  102 |   await expect(page.locator(".cal")).toBeVisible();
  103 | }
  104 | 
  105 | const blockOf = (page: Page, id: string) => page.locator(`[data-appointment="${id}"]`);
  106 | const drawerOf = (page: Page) => page.getByRole("dialog");
  107 | /** ALV-N027 F3a (A4 D-3): close the calendar panel; a booking that still holds typing asks first, and the walkthrough discards it. */
  108 | async function closeDrawer(page: Page) {
  109 |   await page.getByRole("dialog").getByRole("button", { name: "Close panel" }).click();
  110 |   const ask = page.getByRole("alertdialog", { name: "Discard unsaved changes?" });
  111 |   if (await ask.isVisible().catch(() => false)) await ask.getByRole("button", { name: "Discard changes" }).click();
  112 |   await expect(page.locator(".alv-surface")).toHaveCount(0);
  113 | }
  114 | 
  115 | function sql(statement: string) {
  116 |   const db = process.env.E2E_DB_NAME;
  117 |   if (!db) throw new Error("E2E_DB_NAME must name the database the API is using (the arrangement for the no-show demonstration needs it)");
  118 |   // -I turns quoted identifiers ON, which the filtered indexes on Appointments require for an UPDATE
  119 |   execFileSync("sqlcmd", ["-S", sqlServer, "-d", db, "-I", "-b", "-Q", statement], { stdio: "pipe" });
  120 | }
  121 | 
  122 | test.beforeAll(async ({ browser }: { browser: Browser }) => {
  123 |   stamp = Date.now();
  124 |   adminContext = await browser.newContext();
  125 |   admin = await adminContext.newPage();
  126 |   expect((await createAccount(admin.request, { username: `admin-${stamp}`, password: "admin-password-1!", role: "Admin" })).ok()).toBeTruthy();
  127 |   await signIn(admin, `admin-${stamp}`, "admin-password-1!");
  128 |   await createUser("FrontDesk", `desk-${stamp}`);
  129 |   await createUser("FrontDesk", `desk2-${stamp}`);
  130 |   await createUser("Dentist", `dentist-${stamp}`);
  131 |   await createUser("Billing", `billing-${stamp}`);
  132 |   evidence.stamp = stamp;
  133 |   deskContext = await browser.newContext();
  134 |   desk = await deskContext.newPage();
  135 |   await signIn(desk, `desk-${stamp}`, PASSWORD);
  136 | });
  137 | 
  138 | test.afterAll(async () => {
  139 |   writeFileSync(path.join(OUT, "calendar-e2e.json"), JSON.stringify(evidence, null, 2));
  140 |   await adminContext.close();
  141 |   await deskContext.close();
  142 | });
  143 | 
  144 | test("SETUP: the practice (two providers, two operatories, two types, a blocked lunch) and six patients", async () => {
  145 |   expect((await call(admin, "post", "/api/config/locations", { name: "Main Office" })).status).toBe(201);
  146 |   ids.op1 = (await call(admin, "post", "/api/config/operatories", { name: "Op 1" })).body.id as string;
  147 |   ids.op2 = (await call(admin, "post", "/api/config/operatories", { name: "Op 2" })).body.id as string;
  148 |   ids.exam = (await call(admin, "post", "/api/config/appointment-types", { name: "Exam", defaultDurationMinutes: 60 })).body.id as string;
  149 |   ids.quick = (await call(admin, "post", "/api/config/appointment-types", { name: "Quick check", defaultDurationMinutes: 30 })).body.id as string;
  150 |   for (const [key, name] of [["rivera", "Dr. Rivera"], ["patel", "Dr. Patel"]] as const) {
  151 |     const staff = await call(admin, "post", "/api/config/staff-members", { displayName: name, jobTitle: "Dentist", username: `staff-${crypto.randomUUID()}`, role: "Dentist" }, { "Idempotency-Key": crypto.randomUUID() });   // ALV-N030: profile and login together
  152 |     ids[key] = (await call(admin, "post", "/api/config/providers", { staffProfileId: staff.body.staffProfileId, specialty: "General dentistry" })).body.id as string;
  153 |     const current = (await (await admin.request.get(`/api/config/providers/${ids[key]}/availability`)).json()) as { revision: number };
  154 |     const windows = [1, 2, 3, 4, 5].map((d) => ({ dayOfWeek: d, startLocal: "08:00", endLocal: "17:00" }));
  155 |     expect((await call(admin, "put", `/api/config/providers/${ids[key]}/availability`, { windows, revision: current.revision })).status).toBe(200);
  156 |   }
  157 |   expect((await call(admin, "post", `/api/config/providers/${ids.patel}/blocked-time`, { startLocal: `${DAY}T12:00:00`, endLocal: `${DAY}T13:00:00`, reason: "Staff lunch", calendarLabel: "lunch" })).status).toBe(201);
  158 |   const people: [string, string, string, string][] = [["Ann", "Calendar", "1985-03-09", "555-010-0100"], ["Bo", "Booker", "1990-01-01", "555-020-0200"], ["Cy", "Clinic", "1975-05-05", "555-030-0300"], ["Di", "Dental", "1980-07-07", "555-040-0400"], ["Ed", "Early", "1970-02-02", "555-050-0500"], ["Flo", "Frame", "1965-08-08", "555-060-0600"]];
  159 |   for (const [first, last, dob, phone] of people) ids[first.toLowerCase()] = await registerPatient(first, last, dob, phone, `cal-e2e-${first}-${stamp}`);
  160 | });
  161 | 
  162 | test("CALENDAR: the day view shows the practice's real provider and operatory assignments at the right time and size, with working hours and filters", async () => {
  163 |   ids.a1 = (await book(desk, ids.ann, ids.rivera, ids.op1, `${DAY}T09:00`, `cal-a1-${stamp}`)).id;
  164 |   ids.a2 = (await book(desk, ids.bo, ids.patel, ids.op2, `${DAY}T10:30`, `cal-a2-${stamp}`, "quick")).id;
  165 |   await gotoCalendar(desk, DAY);
  166 | 
  167 |   await expect(desk.getByRole("heading", { name: "Monday 01/14/2030" })).toBeVisible();   // ALV-N027 slice 8 step 5: the practice date format (default MDY)
  168 |   const columns = desk.locator(".cal__column");
  169 |   await expect(columns).toHaveCount(2);
  170 |   const riveraBlock = desk.locator(".cal__column", { has: desk.locator(".cal__head", { hasText: "Dr. Rivera" }) }).locator(`[data-appointment="${ids.a1}"]`);
  171 |   const patelBlock = desk.locator(".cal__column", { has: desk.locator(".cal__head", { hasText: "Dr. Patel" }) }).locator(`[data-appointment="${ids.a2}"]`);
  172 |   await expect(riveraBlock).toBeVisible();
  173 |   await expect(patelBlock).toBeVisible();
  174 |   await expect(riveraBlock).toHaveAttribute("aria-label", /09:00 to 10:00, Ann Calendar, Exam, Dr\. Rivera, Op 1, Scheduled/);
  175 |   await expect(patelBlock).toHaveAttribute("aria-label", /10:30 to 11:00, Bo Booker, Quick check, Dr\. Patel, Op 2, Scheduled/);
  176 |   const style = async (loc: typeof riveraBlock) => ({ top: await loc.evaluate((e) => (e as HTMLElement).style.top), height: await loc.evaluate((e) => (e as HTMLElement).style.height) });
  177 |   expect(await style(riveraBlock)).toEqual({ top: "120px", height: "60px" });   // 09:00 is 120 minutes after the 07:00 axis start
  178 |   expect(await style(patelBlock)).toEqual({ top: "210px", height: "30px" });    // 10:30, 30 minutes
  179 |   await expect(desk.locator('[data-working="08:00-17:00"]')).toHaveCount(2);     // each provider's real weekly hours
  180 |   // ALV-N021 A2 (F-052): Dr. Patel's lunch is drawn in his column with its calendar label; the calendar read carries no reason
  181 |   await expect(desk.locator(".cal__column", { has: desk.locator(".cal__head", { hasText: "Dr. Patel" }) }).locator(".cal__blocked")).toHaveText("Lunch");
  182 |   const calendarBlocks = await (await desk.request.get(`/api/calendar/blocked-time?from=${DAY}`)).json() as Record<string, unknown>[];
  183 |   expect(calendarBlocks.map((b) => [b.displayLabel, "reason" in b])).toEqual([["Lunch", false]]);
  184 |   await shot(desk, "01-day-view.png");
  185 |   await scanBothThemes(desk, "day-view");
  186 | 
  187 |   await desk.getByLabel("Provider", { exact: true }).selectOption({ label: "Dr. Patel" });
  188 |   await expect(desk.locator(".cal__column")).toHaveCount(1);
  189 |   await expect(desk.locator(".cal__block")).toHaveCount(1);
  190 |   await desk.getByLabel("Provider", { exact: true }).selectOption({ label: "All providers" });
  191 |   await desk.getByLabel("Operatory", { exact: true }).selectOption({ label: "Op 1" });
  192 |   await expect(desk.locator(".cal__block")).toHaveCount(1);
  193 |   await expect(blockOf(desk, ids.a1)).toBeVisible();
  194 |   await desk.getByLabel("Operatory", { exact: true }).selectOption({ label: "All operatories" });
  195 |   evidence.calendar = { providerColumns: 2, a1: await style(riveraBlock), a2: await style(patelBlock), filtersWork: true };
  196 | });
  197 | 
  198 | test("BOOK + CONFLICTS: the drawer books an appointment; provider, operatory, patient, hours and blocked-time conflicts are each explained and nothing is booked", async () => {
  199 |   async function tryBooking(patient: string, search: string, provider: string, operatory: string, time: string, type = "Exam", date = DAY) {
```