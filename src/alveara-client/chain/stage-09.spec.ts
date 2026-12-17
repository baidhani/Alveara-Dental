import { test, expect } from "./harness";   // G9 R01: every step runs under the 14.e / 14.f checks
import type { Page } from "@playwright/test";
import { ADMIN, ADMIN_PASSWORD, advanceClock, call, clockNow, signIn } from "./stage3-support";
import { R05_PASSWORD } from "./r05Accounts";
import { searchPatients } from "./patientSearch";
import { chainControl, practiceRecords, runOwned, writeEvidence } from "./checkpointSupport";

// ALV-N028 G9: stage 9 - billing (R05 7.01-7.11, steps 120, 132-146, raw-log L141, L500-L753; manifest S09.0010 to S09.0170). Runs after stage 8. Alice Anderson's account already holds the
// stage 7 charges (L3000 tooth 14 at 180.00 and whatever the adoption billed); the steps compare against the ledger as it stands, never a hard-coded balance. billing1 records payments,
// adjustments, documents and responsibility; admin keeps the catalog; manager1 reads. Daniel Diaz (Carla's ward, S02.0110) gets his first encounter and an L1000 charge here (7.09).
// F-118: S09.0160 advances the chain clock to 22:40 practice time on 2026-01-15 (already the 16th in UTC) and completes a procedure then; the procedure must not be dated before its plan.
// Later stages run with the clock at that late evening.

test.describe.configure({ mode: "serial" });

type Entry = { entryNumber: number; kind: string; amount: number; balanceAfter: number; procedureCode: string | null; paymentMethod: string | null; reason: string | null;
  reversesEntryNumber: number | null; paidByName: string | null; planItemId: string | null };
type Account = { patientId: string; balanceOwed: number; rowVersion: string; entries: Entry[]; unappliedTotal: number; openChargeTotal: number };
type Doc = { id: string; documentType: string; documentNumber: number; paymentEntryNumber: number | null; replacesNumber: number | null; replacementReason: string | null; supersededByNumber: number | null };
type Preview = { documentType: string; previewToken: string; statement: { balance: string | number; practice: { name: string } | null; patient: { name: string }; lines: unknown[] } | null;
  receipt: unknown; replacesNumber: number | null };
type Payers = { patientId: string; defaultPayerId: string; payers: { patientId: string; name: string; relationship: string }[] };
type Responsibility = { responsiblePatientId: string; responsibleName: string; source: string; rowVersion: string | null; history: { responsiblePatientId: string; reason: string | null }[] };
type Plan = { id: string; rowVersion: string; items: { id: string; procedureCode: string }[] };

const pages: Record<string, Page> = {};
const ids: Record<string, string> = {};
const nums: Record<string, number> = {};
const B = "/api/patients";

const get = async <T>(page: Page, url: string) => (await (await page.request.get(url)).json()) as T;
const listOf = <T>(body: unknown, key: string) => (Array.isArray(body) ? body : (body as Record<string, T[]>)[key]) as T[];
const account = async (who = ids.alice, page = pages.billing1) => get<Account>(page, `${B}/${who}/billing`);
const docs = async (who = ids.alice) => listOf<Doc>(await get<unknown>(pages.billing1, `${B}/${who}/billing/documents`), "documents");
const money = (v: string | number) => Number(v);
const newest = (a: Account, kind: string) => a.entries.filter((e) => e.kind === kind).at(-1)!;
/** The ledger's own arithmetic: every entry's running balance, and the account's balance equal to the last one. */
const consistent = (a: Account) => {
  expect(a.balanceOwed, "the balance owed is the last running balance").toBe(a.entries.at(-1)?.balanceAfter ?? 0);
  expect(a.entries.map((e) => e.entryNumber), "entries are numbered in order without gaps").toEqual(a.entries.map((_, i) => i + 1));
};

async function pay(amount: number, key: string, extra: Record<string, unknown> = {}, who = ids.alice) {
  const r = await call(pages.billing1, "post", `${B}/${who}/billing/payments`, { amount, method: "Cash", note: `chain stage 9 ${key}`, rowVersion: (await account(who)).rowVersion,
    idempotencyKey: `chain-s9-${key}`, ...extra });
  return r;
}
const preview = (query: string, who = ids.alice) => call(pages.billing1, "get", `${B}/${who}/billing/documents/preview?${query}`);
const issue = (p: Preview, key: string, replacementReason?: string, who = ids.alice) =>
  call(pages.billing1, "post", `${B}/${who}/billing/documents`, { previewToken: p.previewToken, idempotencyKey: `chain-s9-${key}`, replacementReason });

async function gotoBilling(page: Page, who: string) {
  await page.goto(`/patients/${who}/billing`);
  await expect(page.getByRole("heading", { name: "Billing", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Account history" })).toBeVisible();
}
const balanceText = (page: Page) => page.getByText(/^Balance owed: \$/).first();
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

test.beforeAll(async ({ browser }) => {
  for (const login of ["billing1", "dentist1", "frontdesk1", "manager1"]) {
    pages[login] = await (await browser.newContext()).newPage();
    await signIn(pages[login], login, R05_PASSWORD);
  }
  pages.admin = await (await browser.newContext()).newPage();
  await signIn(pages.admin, ADMIN, ADMIN_PASSWORD);
  type P = { id: string; firstName: string; lastName: string };
  for (const [key, first, last] of [["alice", "Alice", "Anderson"], ["brian", "Brian", "Baker"], ["carla", "Carla", "Diaz"], ["daniel", "Daniel", "Diaz"]]) {
    const hit = (await searchPatients<P>(pages.admin, first)).find((p) => p.firstName === first && p.lastName === last);
    expect(hit, `${first} ${last} is registered`).toBeTruthy();
    ids[key] = hit!.id;
  }
  for (const p of await get<{ id: string; code: string }[]>(pages.admin, "/api/procedures")) ids[p.code] = p.id;
  const providers = await get<{ id: string; displayName: string }[]>(pages.admin, "/api/config/providers");
  ids.provider = providers.find((p) => p.displayName === "R05 dentist1")!.id;
});

test("[S09.0010] 7.01 after completion the account shows the 180.00 charge and a balance owed that equals the ledger", async () => {
  const a = await account();
  const fillings = a.entries.filter((e) => e.kind === "Charge" && e.procedureCode === "L3000");
  expect(fillings.map((e) => e.amount), "one L3000 charge, at the plan's fee").toEqual([180]);
  consistent(a);
  expect((await get<{ consistent: boolean }>(pages.billing1, `${B}/${ids.alice}/billing/verification`)).consistent, "the account verifies against its entries").toBe(true);
  nums.start = a.balanceOwed;
  expect(nums.start, "the stage 7 charges are owed").toBeGreaterThanOrEqual(180);
});

test("[S09.0020] 7.02 a 50.00 cash payment lowers the balance by 50.00", async () => {
  const r = await pay(50, "cash-50");
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const a = await account();
  const p = newest(a, "Payment");
  expect([p.amount, p.paymentMethod], "a payment is recorded as a negative ledger amount").toEqual([-50, "Cash"]);
  expect(a.balanceOwed).toBe(nums.start - 50);
  nums.payment50 = p.entryNumber;
  consistent(a);
  const replay = await call(pages.billing1, "post", `${B}/${ids.alice}/billing/payments`, { amount: 50, method: "Cash", note: "chain stage 9 cash-50", rowVersion: a.rowVersion, idempotencyKey: "chain-s9-cash-50" });
  expect(replay.status, "the same key records nothing new").toBe(200);
  expect((await account()).entries.length).toBe(a.entries.length);
});

test("[S09.0030] 7.03 a payment larger than the balance is refused beside the amount (the documented rule) and nothing is recorded", async () => {
  const before = await account();
  const r = await pay(before.balanceOwed + 25, "overpay");
  expect([r.status, r.body.error]).toEqual([400, "validation_failed"]);
  expect(String((r.body as { fieldErrors: Record<string, string> }).fieldErrors.amount)).toContain(`A payment cannot be more than the balance owed (${before.balanceOwed.toFixed(2)} USD)`);
  expect(JSON.stringify(await account()), "nothing was recorded").toBe(JSON.stringify(before));
});

test("[S09.0040] 7.04 reversing a payment adds a reversing entry; the original stays; the balance returns to what it was before that payment", async () => {
  const paid = await pay(30, "cash-30-to-reverse");
  expect(paid.status, JSON.stringify(paid.body)).toBe(200);
  nums.overpay = newest(await account(), "Payment").entryNumber;
  expect((await account()).balanceOwed).toBe(nums.start - 80);
  const before = await account();
  const noReason = await call(pages.billing1, "post", `${B}/${ids.alice}/billing/reversals`, { entryNumber: nums.overpay, reason: "", rowVersion: before.rowVersion, idempotencyKey: "chain-s9-rev-noreason" });
  expect(noReason.status).toBe(400);
  const r = await call(pages.billing1, "post", `${B}/${ids.alice}/billing/reversals`, { entryNumber: nums.overpay, reason: "Card payment entered as cash by mistake", rowVersion: before.rowVersion,
    idempotencyKey: "chain-s9-rev-overpay" });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const a = await account();
  expect(a.entries.find((e) => e.entryNumber === nums.overpay)?.kind, "the reversed payment is still on the ledger").toBe("Payment");
  const reversal = a.entries.at(-1)!;
  expect([reversal.reversesEntryNumber, reversal.reason]).toEqual([nums.overpay, "Card payment entered as cash by mistake"]);
  expect(a.balanceOwed).toBe(nums.start - 50);
  const again = await call(pages.billing1, "post", `${B}/${ids.alice}/billing/reversals`, { entryNumber: nums.overpay, reason: "again", rowVersion: a.rowVersion, idempotencyKey: "chain-s9-rev-again" });
  expect([again.status, again.body.error]).toEqual([409, "already_reversed"]);
  consistent(a);
});

test("[S09.0050] 7.05 an adjustment requires a reason and appears in the ledger", async () => {
  const before = await account();
  const refused = await call(pages.billing1, "post", `${B}/${ids.alice}/billing/adjustments`, { amount: -10, reason: "", rowVersion: before.rowVersion, idempotencyKey: "chain-s9-adj-noreason" });
  expect(refused.status).toBe(400);
  expect(JSON.stringify(refused.body)).toContain("An adjustment needs a reason, so the history explains it.");
  expect((await account()).entries.length, "nothing recorded").toBe(before.entries.length);
  const r = await call(pages.billing1, "post", `${B}/${ids.alice}/billing/adjustments`, { amount: -10, reason: "Courtesy discount agreed by the manager", rowVersion: before.rowVersion, idempotencyKey: "chain-s9-adj" });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const a = await account();
  expect([newest(a, "Adjustment").amount, newest(a, "Adjustment").reason]).toEqual([-10, "Courtesy discount agreed by the manager"]);
  expect(a.balanceOwed).toBe(nums.start - 60);
  consistent(a);
});

test("[S09.0060] 7.06 no API or UI route edits or deletes a ledger entry", async () => {
  const before = JSON.stringify((await account()).entries);
  for (const method of ["put", "delete"] as const) {
    for (const url of [`${B}/${ids.alice}/billing/entries/1`, `${B}/${ids.alice}/billing/entries/${nums.payment50}`]) {
      const r = await call(pages.billing1, method, url, { amount: 1 });
      expect([404, 405], `${method} ${url}`).toContain(r.status);
    }
  }
  expect(JSON.stringify((await account()).entries), "the ledger is unchanged").toBe(before);
  await gotoBilling(pages.billing1, ids.alice);
  const history = pages.billing1.getByRole("table", { name: "Account history" });
  await expect(history.getByRole("button", { name: /^(Edit|Delete)\b/ })).toHaveCount(0);
});

test("[S09.0070] 7.07 two concurrent payment calls on one account: the second is told the account changed and nothing more is recorded", async () => {
  const a = await account();
  const body = (key: string) => ({ amount: 5, method: "Cash", note: "chain stage 9 concurrent", rowVersion: a.rowVersion, idempotencyKey: `chain-s9-${key}` });
  const [one, two] = await Promise.all([call(pages.billing1, "post", `${B}/${ids.alice}/billing/payments`, body("race-1")),
    call(pages.billing1, "post", `${B}/${ids.alice}/billing/payments`, body("race-2"))]);
  expect([one.status, two.status].sort(), JSON.stringify([one.body, two.body])).toEqual([200, 409]);
  const after = await account();
  expect(after.entries.length, "exactly one payment was recorded").toBe(a.entries.length + 1);
  nums.racePayment = newest(after, "Payment").entryNumber;
  expect(after.balanceOwed).toBe(nums.start - 65);
  consistent(after);
});

test("[S09.0080] 7.08 a statement equals the ledger; a receipt issues once per payment; a replacement names the latest receipt, needs a reason, supersedes it and cannot itself be bypassed; statements are never replacements (F-114)", async () => {
  const a = await account();
  const sp = await preview("type=Statement");
  expect(sp.status, JSON.stringify(sp.body)).toBe(200);
  const statement = sp.body as Preview;
  expect(money(statement.statement!.balance)).toBe(a.balanceOwed);
  expect(statement.statement!.lines.length, "one statement line per ledger entry").toBe(a.entries.length);
  const st = await issue(statement, "statement-1");
  expect([200, 201]).toContain(st.status);
  ids.statement = (st.body as { id: string }).id;

  const rp = await preview(`type=Receipt&paymentEntryNumber=${nums.payment50}`);
  expect(rp.status, JSON.stringify(rp.body)).toBe(200);
  const first = await issue(rp.body as Preview, "receipt-50");
  expect([200, 201], JSON.stringify(first.body)).toContain(first.status);
  const receipt = (await docs()).find((d) => d.documentType === "Receipt" && d.paymentEntryNumber === nums.payment50)!;
  const count = (await docs()).length;
  const second = await preview(`type=Receipt&paymentEntryNumber=${nums.payment50}`);
  expect([second.status, second.body.error]).toEqual([409, "receipt_exists"]);
  expect(String(second.body.message), "the refusal names the receipt").toContain(`receipt ${receipt.documentNumber}`);
  expect(await call(pages.billing1, "post", `${B}/${ids.alice}/billing/documents`, { previewToken: (rp.body as Preview).previewToken, idempotencyKey: "chain-s9-receipt-50-again" }).then((r) => r.status)).not.toBe(200);
  expect((await docs()).length, "nothing was created").toBe(count);

  const rep = await preview(`type=Receipt&paymentEntryNumber=${nums.payment50}&replacesDocumentId=${receipt.id}`);
  expect(rep.status, JSON.stringify(rep.body)).toBe(200);
  expect((rep.body as Preview).replacesNumber).toBe(receipt.documentNumber);
  const noReason = await issue(rep.body as Preview, "receipt-50-replace-noreason");
  expect(noReason.status, "a replacement needs a reason").toBe(400);
  const replaced = await issue(rep.body as Preview, "receipt-50-replace", "The patient's name was misspelled on the first copy");
  expect([200, 201], JSON.stringify(replaced.body)).toContain(replaced.status);
  const list = await docs();
  const fresh = list.find((d) => d.replacesNumber === receipt.documentNumber)!;
  expect(fresh.documentNumber, "the replacement gets the next receipt number").toBe(Math.max(...list.filter((d) => d.documentType === "Receipt" && d.id !== fresh.id).map((d) => d.documentNumber)) + 1);
  expect(fresh.replacementReason).toBe("The patient's name was misspelled on the first copy");
  expect(list.find((d) => d.id === receipt.id)?.supersededByNumber).toBe(fresh.documentNumber);
  const twice = await preview(`type=Receipt&paymentEntryNumber=${nums.payment50}&replacesDocumentId=${receipt.id}`);
  expect([twice.status, twice.body.error], "a replaced receipt cannot be replaced again").toEqual([409, "receipt_replaced"]);
  const stmtReplace = await preview(`type=Statement&replacesDocumentId=${ids.statement}`);
  expect(stmtReplace.status, "a statement is never a replacement").toBeGreaterThanOrEqual(400);
  expect((await docs()).length).toBe(count + 1);

  const csv = await pages.billing1.request.get(`${B}/${ids.alice}/billing/documents/${ids.statement}/csv`);
  expect(csv.status()).toBe(200);
  const text = await csv.text();
  const head = text.split("\r\n").slice(0, 4);
  expect(head[0]).toMatch(/^Practice,.+/);
  expect(head[1]).toBe("Patient,Alice Anderson");
  expect(head[3]).toMatch(/^As of,2026-01-15 \d\d:\d\d \(America\/Chicago\)$/);
  const pdf = await pages.billing1.request.get(`${B}/${ids.alice}/billing/documents/${ids.statement}/pdf`);
  expect([pdf.status(), pdf.headers()["content-type"]]).toEqual([200, "application/pdf"]);
});

test("[S09.0090] 7.09 Daniel's charge viewed from Carla's account names Carla as responsible; payer choices follow PD-18", async () => {
  const dentist = pages.dentist1;
  const enc = await call(dentist, "post", `${B}/${ids.daniel}/encounters`, {}, { "Idempotency-Key": "chain-s9-daniel-encounter" });
  expect([200, 201], JSON.stringify(enc.body)).toContain(enc.status);
  ids.danielEncounter = enc.body.id as string;
  const dx = await call(dentist, "post", `${B}/${ids.daniel}/diagnoses`, { idempotencyKey: "chain-s9-daniel-dx", encounterId: ids.danielEncounter, label: "Routine examination", toothKey: null });
  expect(dx.status, JSON.stringify(dx.body)).toBe(200);
  ids.danielDx = dx.body.id as string;
  const created = await call(dentist, "post", `${B}/${ids.daniel}/treatment-plans`, { idempotencyKey: "chain-s9-daniel-plan", title: "Daniel exam",
    items: [{ diagnosisId: ids.danielDx, procedureId: ids.L1000, toothKey: null, surface: null }] });
  expect(created.status, JSON.stringify(created.body)).toBe(200);
  const plan = created.body as Plan;
  ids.danielPlan = plan.id;
  const decided = await call(dentist, "post", `/api/treatment-plans/${plan.id}/decision`, { decision: "Accepted", rowVersion: plan.rowVersion });
  expect(decided.status, JSON.stringify(decided.body)).toBe(200);
  const now = (await get<{ utcNow: string }>(dentist, "/api/chain/clock-mode")).utcNow;
  const done = await call(dentist, "post", `/api/treatment-plans/${plan.id}/complete-procedures`, { idempotencyKey: "chain-s9-daniel-complete",
    rowVersion: (await get<Plan>(dentist, `/api/treatment-plans/${plan.id}`)).rowVersion, encounterId: ids.danielEncounter, providerId: ids.provider, performedAtUtc: now, itemIds: [plan.items[0].id] });
  expect(done.status, JSON.stringify(done.body)).toBe(200);

  const daniel = await account(ids.daniel);
  expect(daniel.entries.filter((e) => e.kind === "Charge").map((e) => [e.procedureCode, e.amount])).toEqual([["L1000", 75]]);
  const resp = await get<Responsibility>(pages.billing1, `${B}/${ids.daniel}/billing/responsibility`);
  expect([resp.responsiblePatientId, resp.responsibleName, resp.source]).toEqual([ids.carla, "Carla Diaz", "RegisteredGuarantor"]);
  const summary = await get<{ guarantorPatientId: string; totalOwed: number; accounts: { patientId: string; patientName: string; balanceOwed: number }[] }>(pages.billing1, `${B}/${ids.carla}/billing/guarantor-summary`);
  expect(summary.accounts.find((x) => x.patientId === ids.daniel)).toMatchObject({ patientName: "Daniel Diaz", balanceOwed: 75 });
  expect(summary.totalOwed).toBe(summary.accounts.reduce((s, x) => s + x.balanceOwed, 0));

  const payers = await get<Payers>(pages.billing1, `${B}/${ids.daniel}/billing/payers`);
  expect(payers.payers.map((p) => [p.name, p.relationship])).toEqual([["Daniel Diaz", "the patient"], ["Carla Diaz", "registered guarantor"]]);
  expect(payers.defaultPayerId, "the default payer is the responsible party").toBe(ids.carla);
  const stranger = await pay(10, "daniel-paid-by-brian", { paidByPatientId: ids.brian }, ids.daniel);
  expect([stranger.status, stranger.body.error], "a payer outside the relationship is refused").toEqual([400, "payer_not_eligible"]);
  const byCarla = await pay(75, "daniel-paid-by-carla", { paidByPatientId: ids.carla }, ids.daniel);
  expect(byCarla.status, JSON.stringify(byCarla.body)).toBe(200);
  const after = await account(ids.daniel);
  expect([newest(after, "Payment").paidByName, after.balanceOwed]).toEqual(["Carla Diaz", 0]);
});

test("[S09.0100] 7.10 a procedure can be added, revised with a reason and inactivated; history is kept", async () => {
  const admin = pages.admin;
  const created = await call(admin, "post", "/api/procedures", { codeSystem: "Local", code: "L6000", description: "Fluoride varnish", category: "Preventive", scope: "WholeMouth", fee: 40 });
  expect([200, 201], JSON.stringify(created.body)).toContain(created.status);
  ids.L6000 = ((created.body as { id?: string; summary?: { id: string } }).id ?? (created.body as { summary?: { id: string } }).summary?.id) as string;
  type Detail = { summary: { rowVersion: string; codeSystem: string; code: string; isActive: boolean; version: Record<string, unknown> }; versions: { fee: number; reason: string | null }[] };
  const detail = await get<Detail>(admin, `/api/procedures/${ids.L6000}`);
  const v = detail.summary.version;
  const base = { codeSystem: "Local", code: "L6000", description: v.description, category: v.category, scope: v.scope, dentition: v.dentition, fee: 45, effectiveFrom: "2026-01-15" };
  const noReason = await call(admin, "post", `/api/procedures/${ids.L6000}/revise`, { ...base, reason: "", rowVersion: detail.summary.rowVersion });
  expect(noReason.status).toBe(400);
  const revised = await call(admin, "post", `/api/procedures/${ids.L6000}/revise`, { ...base, reason: "Supplier price rise", rowVersion: detail.summary.rowVersion });
  expect(revised.status, JSON.stringify(revised.body)).toBe(200);
  const off = await call(admin, "post", `/api/procedures/${ids.L6000}/inactivate`, { reason: "Replaced by the practice's own varnish code", rowVersion: (await get<Detail>(admin, `/api/procedures/${ids.L6000}`)).summary.rowVersion });
  expect(off.status, JSON.stringify(off.body)).toBe(200);
  const after = await get<Detail>(admin, `/api/procedures/${ids.L6000}`);
  expect(after.summary.isActive).toBe(false);
  expect(after.versions.map((x) => [x.fee, x.reason])).toEqual([[40, null], [45, "Supplier price rise"]]);
  const history = listOf<{ changeType: string; reason: string | null }>(await get<unknown>(admin, `/api/procedures/${ids.L6000}/history`), "events");
  expect(history.map((e) => e.reason)).toEqual(expect.arrayContaining(["Supplier price rise", "Replaced by the practice's own varnish code"]));
  expect((await get<{ code: string }[]>(admin, "/api/procedures")).some((p) => p.code === "L6000"), "an inactive procedure stays in the list").toBe(true);
});

test("[S09.0110] 7.11 a duplicate procedure code is refused and nothing is saved", async () => {
  const before = (await get<unknown[]>(pages.admin, "/api/procedures")).length;
  const dup = await call(pages.admin, "post", "/api/procedures", { codeSystem: "Local", code: "L6000", description: "Varnish again", category: "Preventive", scope: "WholeMouth", fee: 41 });
  expect([dup.status, dup.body.error]).toEqual([409, "procedure_exists"]);
  expect((await get<unknown[]>(pages.admin, "/api/procedures")).length).toBe(before);
});

test("[S09.0120] Step 120 manager1's read-only billing view matches the ledger and the account verifies", async () => {
  const a = await account(ids.alice, pages.manager1);
  await gotoBilling(pages.manager1, ids.alice);
  await expect(balanceText(pages.manager1)).toContainText(usd(a.balanceOwed));
  await expect(pages.manager1.getByRole("table", { name: "Account history" }).getByRole("row")).toHaveCount(a.entries.length + 1);
  expect((await get<{ consistent: boolean }>(pages.manager1, `${B}/${ids.alice}/billing/verification`)).consistent).toBe(true);
});

test("[S09.0130] Step 132 billing1 sees the Billing sections and cannot change household or guarantor details", async () => {
  await gotoBilling(pages.billing1, ids.daniel);
  await expect(balanceText(pages.billing1)).toContainText("$0.00");
  const detail = await get<{ rowVersion: string }>(pages.admin, `${B}/${ids.daniel}`);
  const r = await call(pages.billing1, "put", `${B}/${ids.daniel}/guarantor`, { guarantorPatientId: null, rowVersion: detail.rowVersion });
  expect(r.status, "billing1 cannot change the guarantor").toBe(403);
  expect((await get<{ guarantor: { id: string } | null }>(pages.admin, `${B}/${ids.daniel}`)).guarantor?.id).toBe(ids.carla);
});

test("[S09.0140] Step 133-135 responsibility options and displays follow PD-18: Alice is responsible for herself; Daniel's tab names Carla", async () => {
  const resp = await get<Responsibility>(pages.billing1, `${B}/${ids.alice}/billing/responsibility`);
  expect([resp.responsiblePatientId, resp.source]).toEqual([ids.alice, "Self"]);
  const payers = await get<Payers>(pages.billing1, `${B}/${ids.alice}/billing/payers`);
  expect(payers.payers[0]).toMatchObject({ patientId: ids.alice, relationship: "the patient" });
  for (const p of payers.payers.slice(1)) expect(p.relationship, p.name).toMatch(/registered guarantor|household member|recorded as responsible/);
  expect(payers.defaultPayerId).toBe(ids.alice);
  await gotoBilling(pages.billing1, ids.daniel);
  await expect(pages.billing1.getByText("Carla Diaz").first()).toBeVisible();
});

test("[S09.0150] Step 139-146 recording Carla as responsible for Alice makes her an eligible and default payer; the receipt gets the next number (PD-17); Alice is restored", async () => {
  const resp = await get<Responsibility>(pages.billing1, `${B}/${ids.alice}/billing/responsibility`);
  const noReason = await call(pages.billing1, "post", `${B}/${ids.alice}/billing/responsibility`, { responsiblePatientId: null, effectiveFrom: "2026-01-15", reason: "", rowVersion: resp.rowVersion });
  expect(noReason.status).toBe(400);
  const toCarla = await call(pages.billing1, "post", `${B}/${ids.alice}/billing/responsibility`, { responsiblePatientId: ids.carla, effectiveFrom: "2026-01-15", reason: "Carla agreed to pay for Alice's care",
    rowVersion: resp.rowVersion });
  expect(toCarla.status, JSON.stringify(toCarla.body)).toBe(200);
  const payers = await get<Payers>(pages.billing1, `${B}/${ids.alice}/billing/payers`);
  expect(payers.payers.find((p) => p.patientId === ids.carla)?.relationship).toContain("recorded as responsible");
  expect(payers.defaultPayerId).toBe(ids.carla);
  const before = await docs();
  const paid = await pay(20, "alice-paid-by-carla", { paidByPatientId: ids.carla });
  expect(paid.status, JSON.stringify(paid.body)).toBe(200);
  const payment = newest(await account(), "Payment");
  expect(payment.paidByName).toBe("Carla Diaz");
  const rp = await preview(`type=Receipt&paymentEntryNumber=${payment.entryNumber}`);
  expect(rp.status, JSON.stringify(rp.body)).toBe(200);
  expect([200, 201]).toContain((await issue(rp.body as Preview, "receipt-carla")).status);
  const receipts = (await docs()).filter((d) => d.documentType === "Receipt");
  expect(receipts.find((d) => d.paymentEntryNumber === payment.entryNumber)?.documentNumber, "receipts are numbered in sequence")
    .toBe(Math.max(...before.filter((d) => d.documentType === "Receipt").map((d) => d.documentNumber)) + 1);
  const back = await call(pages.billing1, "post", `${B}/${ids.alice}/billing/responsibility`, { responsiblePatientId: ids.alice, effectiveFrom: "2026-01-15", reason: "Patient will pay herself",
    rowVersion: (await get<Responsibility>(pages.billing1, `${B}/${ids.alice}/billing/responsibility`)).rowVersion });
  expect(back.status, JSON.stringify(back.body)).toBe(200);
  const now = await get<Responsibility>(pages.billing1, `${B}/${ids.alice}/billing/responsibility`);
  expect([now.responsiblePatientId, now.history.map((h) => h.reason)]).toEqual([ids.alice, ["Carla agreed to pay for Alice's care", "Patient will pay herself"]]);
  expect((await get<Payers>(pages.billing1, `${B}/${ids.alice}/billing/payers`)).payers.some((p) => p.patientId === ids.carla), "an earlier responsible party stays eligible").toBe(true);
});

test("[S09.0160] L726 a charge performed at 22:40 practice time carries the practice day in the timeline; statement CSV and print; payment methods (F-118)", async () => {
  test.setTimeout(90_000);
  const dentist = pages.dentist1;
  const plans = (await get<{ plans: (Plan & { title: string })[] }>(dentist, `${B}/${ids.alice}/treatment-plans`)).plans;
  const examPlan = plans.find((p) => p.title === "Exam plan")!;
  const l5000 = examPlan.items.find((i) => i.procedureCode === "L5000")!;
  const encounters = await get<{ id: string; status: string }[]>(dentist, `${B}/${ids.alice}/encounters`);
  const target = Date.parse("2026-01-16T04:40:00Z");                                                  // 2026-01-15 22:40 in America/Chicago, already the 16th in UTC
  const minutes = Math.round((target - Date.parse((await clockNow(dentist)).utcNow)) / 60_000);
  expect(minutes, "the chain clock is still before 22:40 practice time").toBeGreaterThan(0);
  await advanceClock(dentist, minutes);
  const late = (await clockNow(dentist)).utcNow;
  expect(late.startsWith("2026-01-16T04:4"), late).toBe(true);
  const done = await call(dentist, "post", `/api/treatment-plans/${examPlan.id}/complete-procedures`, { idempotencyKey: "chain-s9-late-evening",
    rowVersion: (await get<Plan>(dentist, `/api/treatment-plans/${examPlan.id}`)).rowVersion, encounterId: encounters.find((e) => e.status === "Finalized")!.id, providerId: ids.provider,
    performedAtUtc: late, itemIds: [l5000.id] });
  expect(done.status, JSON.stringify(done.body)).toBe(200);
  const timeline = listOf<{ type: string; planItemId: string | null; source: string | null; sourcePerformedOn: string | null }>(await get<unknown>(pages.billing1, `${B}/${ids.alice}/billing/timeline`), "events");
  const charge = timeline.find((e) => e.planItemId === l5000.id)!;
  expect([charge.sourcePerformedOn, charge.source], "the practice day, not the UTC day").toEqual(["2026-01-15", "Completed procedure performed 2026-01-15"]);
  await pages.billing1.goto(`/patients/${ids.alice}/billing/timeline`);
  await pages.billing1.getByRole("button", { name: "Show the timeline" }).click();
  const list = pages.billing1.getByRole("list", { name: "Account timeline" });
  const lines = list.getByRole("listitem").filter({ hasText: "L5000" });
  await expect(lines.first(), "the screen shows the practice day in the practice date format").toContainText(/Completed procedure performed (01\/15\/2026|15 Jan 2026|Jan 15, 2026)/);
  await expect(list).not.toContainText(/performed (01\/16\/2026|16 Jan 2026|Jan 16, 2026)/);

  const sp = await preview("type=Statement");
  expect(sp.status).toBe(200);
  const st = await issue(sp.body as Preview, "statement-2");
  expect([200, 201]).toContain(st.status);
  const csv = await (await pages.billing1.request.get(`${B}/${ids.alice}/billing/documents/${(st.body as { id: string }).id}/csv`)).text();
  expect(csv).toContain(",L5000,");
  expect(csv.split("\r\n").filter((l) => l.startsWith(",Balance owed,") || l.startsWith("Balance owed,")).length, "the balance at the head and the foot").toBe(2);
  const methods = listOf<{ name: string }>(await get<unknown>(pages.billing1, "/api/billing/payment-methods"), "methods");
  expect(methods.map((m) => m.name)).toContain("Cash");
});

test("[S09.0170] L141 a used procedure is inactivated only with a reason and a usage confirmation, and stays in the list and history", async () => {
  const admin = pages.admin;
  const created = await call(admin, "post", "/api/procedures", { codeSystem: "Local", code: "T9999", description: "Time test", category: "Other", scope: "WholeMouth", fee: 55 });
  expect([200, 201], JSON.stringify(created.body)).toContain(created.status);
  ids.T9999 = ((created.body as { id?: string; summary?: { id: string } }).id ?? (created.body as { summary?: { id: string } }).summary?.id) as string;
  const used = await call(pages.dentist1, "post", `${B}/${ids.daniel}/treatment-plans`, { idempotencyKey: "chain-s9-t9999-plan", title: "Time test plan",
    items: [{ diagnosisId: ids.danielDx, procedureId: ids.T9999, toothKey: null, surface: null }] });
  expect(used.status, JSON.stringify(used.body)).toBe(200);
  ids.timePlan = (used.body as Plan).id;
  const version = async () => (await get<{ summary: { rowVersion: string } }>(admin, `/api/procedures/${ids.T9999}`)).summary.rowVersion;
  const noReason = await call(admin, "post", `/api/procedures/${ids.T9999}/inactivate`, { reason: "", acknowledgeUsage: true, rowVersion: await version() });
  expect(noReason.status).toBe(400);
  const unconfirmed = await call(admin, "post", `/api/procedures/${ids.T9999}/inactivate`, { reason: "Test code no longer needed", rowVersion: await version() });
  expect([unconfirmed.status, unconfirmed.body.error]).toEqual([409, "usage_confirmation_required"]);
  const off = await call(admin, "post", `/api/procedures/${ids.T9999}/inactivate`, { reason: "Test code no longer needed", acknowledgeUsage: true, rowVersion: await version() });
  expect(off.status, JSON.stringify(off.body)).toBe(200);
  const row = (await get<{ code: string; isActive: boolean }[]>(admin, "/api/procedures")).find((p) => p.code === "T9999");
  expect(row?.isActive).toBe(false);
  const history = listOf<{ reason: string | null }>(await get<unknown>(admin, `/api/procedures/${ids.T9999}/history`), "events");
  expect(history.map((e) => e.reason)).toContain("Test code no longer needed");
  expect((await get<Plan>(pages.dentist1, `/api/treatment-plans/${ids.timePlan}`)).items.map((i) => i.procedureCode), "the plan keeps the item").toContain("T9999");
});

// ALV-N028 G9 stage 14 (owner decision 2026-12-13, Option A): the harness checkpoint that S14.0030 restores. Taken here, after billing and before stage 10 imports any document,
// so the restore later returns the database to this point while the stored files of stages 10 and 11 stay on disk for the orphan-file report (Step 161, Q-5cw, Q-5cx).
// A HARNESS operation on this run's own database (scripts/chain/ChainCheckpoint.ps1), not the product's backup; the product's backups are stage 14's business (13.03, 13.04).
test("[S09.0180] CP-14 the runner takes the stage 14 harness checkpoint: a verified COPY_ONLY backup of this run's database, before any document is imported", async () => {
  test.setTimeout(300_000);
  const { db } = runOwned();
  const patients = { alice: ids.alice, daniel: ids.daniel };
  const before = await practiceRecords(pages.admin, pages.billing1, patients);
  expect(before.documents.alice, "no document is imported before stage 10").toEqual([]);
  expect(before.ledgers.alice.length, "Alice's ledger holds the stage 7-9 entries").toBeGreaterThan(0);
  const ack = await chainControl("checkpoint", { name: "stage9" });
  expect(ack.ok, ack.detail).toBe(true);
  expect(ack.database, "the checkpoint is of this run's database").toBe(db);
  expect(String(ack.backupSetGuid)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  expect(String(ack.sha256)).toMatch(/^[0-9a-f]{64}$/);
  expect(ack.options, "the snapshot options are on at the checkpoint").toEqual({ readCommittedSnapshot: true, snapshotIsolation: true });
  // R05 E10 online proof (owner condition 2026-12-13): taken while this run's API and client were serving, recorded as COPY_ONLY, the differential base unchanged.
  const online = ack.online as Record<string, unknown>;
  expect(online, "the runner reports the online backup facts").toBeTruthy();
  expect([online.apiAndClientServingAtStart, online.apiAndClientServingAtEnd], "the API and the client were serving throughout the backup").toEqual([true, true]);
  expect(online.msdbCopyOnly, "SQL Server's backup history records the checkpoint as COPY_ONLY").toBe(true);
  expect(online.differentialBaseUnchanged, "the backup did not move the differential base").toBe(true);
  const after = await practiceRecords(pages.admin, pages.billing1, patients);
  expect(after, "taking the checkpoint changed nothing the product shows").toEqual(before);
  writeEvidence("checkpoint-stage9-records.json", { ...before, patientKeys: patients,
    checkpoint: { name: "stage9", database: db, backupSetGuid: ack.backupSetGuid, sha256: ack.sha256, bytes: ack.bytes, tables: ack.tables, online, clockUtc: (await clockNow(pages.admin)).utcNow } });
});
