import { test, expect } from "./harness";   // G9 R01: every step runs under the 14.e / 14.f checks
import type { Page } from "@playwright/test";
import { ADMIN, ADMIN_PASSWORD, call, clockNow, signIn } from "./stage3-support";
import { R05_PASSWORD } from "./r05Accounts";

// ALV-N028 G9: stage 12 - reports and measurement (R05 12.01-12.03, steps 152-154; manifest S12.0010 to S12.0040). Runs after stage 11 with the injected clock at 22:40 practice time on
// 2026-01-15, so "today" for the server is 2026-01-15 and every ledger entry the chain made was recorded that day. The report totals are compared with sums taken from the accounts themselves
// (every patient's ledger), never with hard-coded amounts, so a change in an earlier stage cannot make this stage pass or fail by accident.
// Who sees what follows the permission matrix: frontdesk1 Operational, billing1 Financial, dentist1 Clinical, manager1 and the admin all four groups, hygienist1 and assistant1 none.

test.describe.configure({ mode: "serial" });

type Entry = { entryNumber: number; kind: string; amount: number; recordedAtUtc: string; reversesEntryNumber: number | null };
type Report<T> = { reportId: string; filter: { from: string; to: string }; recordCount: number; noData: boolean; data: T };
type Counts = { appointments: number; scheduled: number; cancelled: number; noShow: number };
type Comparison = { key: string; status: string; message: string; absoluteChange: number | null; movement: string | null };

const DAY = "2026-01-15";
const EMPTY = ["2031-05-01", "2031-05-03"] as const;
const GROUPS: Record<string, string[]> = {
  frontdesk1: ["Operational"], billing1: ["Financial"], dentist1: ["Clinical"], hygienist1: [], assistant1: [],
  manager1: ["Operational", "Financial", "Clinical", "Measurement"], admin: ["Operational", "Financial", "Clinical", "Measurement"],
};
const REPORTS: Record<string, string[]> = {
  Operational: ["schedule", "patient-flow", "follow-ups", "cancellations"], Financial: ["production", "collections", "balances"],
  Clinical: ["treatment-plans", "completed-procedures", "provider-activity"], Measurement: ["measurement"],
};
const apiOf = (id: string) => (id === "measurement" ? "/api/reports/measurement/metrics" : `/api/reports/${id}`);
const pages: Record<string, Page> = {};
const ids: Record<string, string> = {};

const get = async <T>(page: Page, url: string) => (await (await page.request.get(url)).json()) as T;
const run = async <T>(page: Page, id: string, from: string, to: string) => {
  const r = await page.request.get(`${apiOf(id)}?from=${from}&to=${to}`);
  return { status: r.status(), body: (await r.json()) as Report<T> & { error?: string } };
};
const groupsOf = async (page: Page) => page.getByRole("navigation", { name: "Reports" }).getByRole("heading", { level: 2 }).allTextContents();
const money = (n: number) => Math.round(n * 100) / 100;

test.beforeAll(async ({ browser }) => {
  for (const login of ["frontdesk1", "billing1", "dentist1", "hygienist1", "assistant1", "manager1"]) {
    pages[login] = await (await browser.newContext()).newPage();
    await signIn(pages[login], login, R05_PASSWORD);
  }
  pages.admin = await (await browser.newContext()).newPage();
  await signIn(pages.admin, ADMIN, ADMIN_PASSWORD);
  expect((await clockNow(pages.admin)).utcNow.startsWith("2026-01-16T04:"), "the chain clock is still 22:40 practice time on 2026-01-15").toBe(true);
});

test("[S12.0010] 12.01 each report the role may see loads and shows a clear empty state", async () => {
  test.setTimeout(240_000);
  for (const [login, groups] of Object.entries(GROUPS)) {
    const page = pages[login];
    await page.goto("/reports");
    if (groups.length === 0) await expect(page.getByText("You don't have permission to view this"), `${login}: no report group, so the page is refused`).toBeVisible();
    else await expect(page.getByRole("navigation", { name: "Reports" }).getByRole("heading", { level: 2 }).first(), `${login}: the hub has drawn`).toBeVisible();
    expect(await groupsOf(page), `${login}: the report groups it holds`).toEqual(groups);
    for (const [group, reports] of Object.entries(REPORTS)) {
      for (const id of reports) {
        const r = await run<unknown>(page, id, DAY, DAY);
        expect(r.status, `${login} ${id}: ${JSON.stringify(r.body).slice(0, 200)}`).toBe(groups.includes(group) ? 200 : 403);
      }
    }
  }
  for (const [login, id] of [["frontdesk1", "schedule"], ["billing1", "production"], ["dentist1", "completed-procedures"], ["manager1", "measurement"]] as const) {
    const page = pages[login];
    await page.goto(`/reports/${id}?from=${DAY}&to=${DAY}`);
    await expect(page.getByRole("heading", { name: "Reports", level: 1 })).toBeVisible();
    await expect(page.getByRole("list", { name: "Summary" }).or(page.getByRole("table", { name: "Measured metrics for the period" })).first(), `${login} ${id} loads with data`).toBeVisible();
    await page.goto(`/reports/${id}?from=${EMPTY[0]}&to=${EMPTY[1]}`);
    await expect(page.getByText("Nothing to report").first(), `${login} ${id}: the empty state is said in words`).toBeVisible();
  }
  await pages.frontdesk1.goto(`/reports/production?from=${DAY}&to=${DAY}`);
  await expect(pages.frontdesk1.getByText("That report is not available to you")).toBeVisible();
});

test("[S12.0020] 12.02 report totals equal the sums of the transactions the earlier stages created", async () => {
  test.setTimeout(180_000);
  const billing = pages.billing1;
  // The practice day 2026-01-15 in America/Chicago is 06:00Z on the 15th to 06:00Z on the 16th.
  const start = Date.parse("2026-01-15T06:00:00Z"), end = Date.parse("2026-01-16T06:00:00Z");
  type P = { id: string };
  const found = await get<P[] | { items: P[] }>(pages.admin, "/api/patients?includeInactive=true&take=50");
  const patients = Array.isArray(found) ? found : found.items;
  expect(patients.length, "fewer than the search limit, so every patient is counted").toBeLessThan(50);
  const sums = { charges: 0, chargeCount: 0, chargesReversed: 0, payments: 0, paymentCount: 0, paymentsReversed: 0, accounts: 0 };
  for (const p of patients) {
    const r = await billing.request.get(`/api/patients/${p.id}/billing`);
    if (r.status() === 404) continue;                                                              // no account: nothing was ever charged or paid
    expect(r.status(), `account of ${p.id}`).toBe(200);
    const entries = ((await r.json()) as { entries: Entry[] }).entries;
    sums.accounts++;
    const byNumber = new Map(entries.map((e) => [e.entryNumber, e]));
    for (const e of entries) {
      const at = Date.parse(e.recordedAtUtc);
      if (at < start || at >= end) continue;
      if (e.kind === "Charge") { sums.charges += e.amount; sums.chargeCount++; }
      if (e.kind === "Payment") { sums.payments += -e.amount; sums.paymentCount++; }
      const undone = e.reversesEntryNumber ? byNumber.get(e.reversesEntryNumber) : undefined;
      if (undone?.kind === "Charge") sums.chargesReversed += Math.abs(e.amount);
      if (undone?.kind === "Payment") sums.paymentsReversed += Math.abs(e.amount);
    }
  }
  expect(sums.chargeCount, "the chain made charges").toBeGreaterThan(0);
  expect(sums.paymentCount, "the chain took payments").toBeGreaterThan(0);

  type Production = { chargeEntries: number; grossCharges: number; chargesReversed: number; netProduction: number; ledger: { reconciled: boolean } };
  const production = (await run<Production>(billing, "production", DAY, DAY)).body.data;
  expect([production.chargeEntries, production.grossCharges, production.chargesReversed], "production equals the charges on the accounts")
    .toEqual([sums.chargeCount, money(sums.charges), money(sums.chargesReversed)]);
  expect(production.netProduction).toBe(money(sums.charges - sums.chargesReversed));
  expect(production.ledger.reconciled, "production reconciles with the whole ledger").toBe(true);

  type Collections = { paymentEntries: number; paymentsReceived: number; paymentsReversed: number; refunded: number; netCollections: number; ledger: { reconciled: boolean } };
  const collections = (await run<Collections>(billing, "collections", DAY, DAY)).body.data;
  expect([collections.paymentEntries, collections.paymentsReceived, collections.paymentsReversed], "collections equal the payments on the accounts")
    .toEqual([sums.paymentCount, money(sums.payments), money(sums.paymentsReversed)]);
  expect(collections.netCollections).toBe(money(collections.paymentsReceived - collections.paymentsReversed - collections.refunded));
  expect(collections.ledger.reconciled, "collections reconcile with the whole ledger").toBe(true);

  // Appointments: the schedule report's day rows against the calendar (every status) for the month the chain booked into.
  const [from, to] = ["2026-01-01", "2026-01-31"];
  type Appt = { status: string; startLocal: string };
  const calendar = await get<Appt[]>(pages.frontdesk1, `/api/appointments?from=${from}&to=${to}&includeAll=true`);
  expect(calendar.length, "the chain booked appointments this month").toBeGreaterThan(0);
  const schedule = (await run<{ totals: Counts; days: { date: string; counts: Counts }[] }>(pages.frontdesk1, "schedule", from, to)).body.data;
  const count = (status?: string) => calendar.filter((a) => !status || a.status === status).length;
  expect([schedule.totals.appointments, schedule.totals.scheduled, schedule.totals.cancelled, schedule.totals.noShow], "schedule totals equal the calendar")
    .toEqual([count(), count("Scheduled"), count("Cancelled"), count("NoShow")]);
  for (const d of schedule.days) expect(d.counts.appointments, `appointments on ${d.date}`).toBe(calendar.filter((a) => a.startLocal.startsWith(d.date)).length);

  await billing.goto(`/reports/collections?from=${DAY}&to=${DAY}`);
  await expect(billing.getByRole("list", { name: "Summary" })).toContainText(collections.paymentsReceived.toFixed(2));
});

test("[S12.0030] 12.03 a range with no data shows zero, not an error; a reversed range is refused", async () => {
  for (const [login, id] of [["frontdesk1", "schedule"], ["billing1", "production"], ["billing1", "collections"], ["dentist1", "completed-procedures"]] as const) {
    const r = await run<Record<string, unknown>>(pages[login], id, EMPTY[0], EMPTY[1]);
    expect(r.status, `${id}: ${JSON.stringify(r.body).slice(0, 200)}`).toBe(200);
    expect([r.body.noData, r.body.recordCount], `${id} says plainly there is nothing`).toEqual([true, 0]);
  }
  expect((await run<{ totals: Counts }>(pages.frontdesk1, "schedule", EMPTY[0], EMPTY[1])).body.data.totals.appointments).toBe(0);
  expect((await run<{ grossCharges: number }>(pages.billing1, "production", EMPTY[0], EMPTY[1])).body.data.grossCharges).toBe(0);
  for (const [login, id] of [["frontdesk1", "schedule"], ["billing1", "production"], ["manager1", "measurement"]] as const) {
    const r = await run<unknown>(pages[login], id, "2026-01-20", "2026-01-10");
    expect([r.status, r.body.error], `${id}: a reversed range`).toEqual([400, "invalid_range"]);
  }
  await pages.frontdesk1.goto(`/reports/schedule?from=2026-01-20&to=2026-01-10`);
  await expect(pages.frontdesk1.getByText("The first date must not be after the last date.").first()).toBeVisible();
});

test("[S12.0040] Step 152-154 measurement: refusals, save, honest comparison, duplicate baseline refused", async () => {
  test.setTimeout(120_000);
  const admin = pages.admin;
  type Baseline = { id: string; name: string; from: string; to: string };
  const list = async () => get<Baseline[]>(admin, "/api/reports/measurement/baselines?limit=200");
  const before = (await list()).length;

  // Step 152: before a baseline the comparison has nothing to compare with and shows no change.
  const noBaseline = await get<Report<{ baseline: unknown; comparisons: Comparison[] }>>(admin, `/api/reports/measurement/comparison?from=${DAY}&to=${DAY}`);
  if (before === 0) {
    expect(noBaseline.data.baseline).toBeNull();
    expect(noBaseline.data.comparisons.every((c) => c.status === "no_baseline" && c.movement === null && c.absoluteChange === null), "no change is shown without a baseline").toBe(true);
  }

  // Step 153: refusals change nothing; a finished period is saved once.
  const set = (body: object, key: string | null) => call(admin, "post", "/api/reports/measurement/baselines", body, key ? { "Idempotency-Key": key } : {});
  const refusals: [object, string | null, string][] = [
    [{ name: "First week", from: "2026-01-05", to: "2026-01-11" }, null, "idempotency_key_required"],
    [{ name: "", from: "2026-01-05", to: "2026-01-11" }, "chain-s12-noname", "name_required"],
    [{ name: "First week", from: "2026-01-11", to: "2026-01-05" }, "chain-s12-reversed", "invalid_range"],
    [{ name: "First week", from: "2026-01-09", to: DAY }, "chain-s12-today", "period_not_complete"],
  ];
  for (const [body, key, code] of refusals) {
    const r = await set(body, key);
    expect([r.status, r.body.error], code).toEqual([400, code]);
  }
  expect((await list()).length, "a refused baseline stores nothing").toBe(before);
  const saved = await set({ name: "First week", from: "2026-01-05", to: "2026-01-11" }, "chain-s12-first-week");
  expect(saved.status, JSON.stringify(saved.body)).toBe(201);
  ids.baseline = saved.body.id as string;
  const replay = await set({ name: "First week", from: "2026-01-05", to: "2026-01-11" }, "chain-s12-first-week");
  expect([replay.status, replay.body.id], "the same request again returns the same baseline").toEqual([200, ids.baseline]);
  const duplicate = await set({ name: "First week", from: "2026-01-05", to: "2026-01-11" }, "chain-s12-first-week-again");
  expect([duplicate.status, duplicate.body.error], "the same name and period again is refused").toEqual([409, "baseline_exists"]);
  expect((await list()).length, "exactly one baseline was stored").toBe(before + 1);

  // Step 154: the comparison shows a change only where it is honest; the screen agrees after reload.
  const compared = await get<Report<{ baseline: { id: string }; comparisons: Comparison[] }>>(admin, `/api/reports/measurement/comparison?from=${DAY}&to=${DAY}&baselineId=${ids.baseline}`);
  expect(compared.data.baseline.id).toBe(ids.baseline);
  for (const c of compared.data.comparisons) {
    if (c.status === "comparable") expect(c.movement, c.key).not.toBeNull();
    else expect([c.movement, c.absoluteChange], `${c.key}: ${c.status} shows no change`).toEqual([null, null]);
  }
  await admin.goto(`/reports/measurement?from=${DAY}&to=${DAY}`);
  await admin.reload();
  const table = admin.getByRole("table", { name: "Each metric in this period against the baseline" });
  await expect(table).toBeVisible();
  for (const c of compared.data.comparisons.filter((x) => x.status !== "comparable")) await expect(table, c.key).toContainText("No change shown");
  await expect(admin.getByText("A difference between two periods shows that the numbers differ. It does not show what caused the difference.")).toBeVisible();
  expect(await admin.locator(".alv-rep__main").innerText(), "nothing is called an improvement").not.toMatch(/improv|better|worse/i);
});
