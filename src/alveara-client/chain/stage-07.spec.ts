import { execFileSync } from "node:child_process";
import { test, expect } from "./harness";   // G9 R01: every step runs under the 14.e / 14.f checks
import type { Page } from "@playwright/test";
import { sqlServer } from "../e2e/support/sqlServer";
import { ADMIN, ADMIN_PASSWORD, call, clockNow, signIn } from "./stage3-support";
import { R05_PASSWORD } from "./r05Accounts";
import { searchPatients } from "./patientSearch";

// ALV-N028 G9: stage 7 - treatment plans, completion, adoption, amendment, target dates and booking (R05 6.01-6.06, steps 121-131, 136-138, 155-160, raw-log L1175;
// manifest S07.0010 to S07.0180). Runs after stage 6 on Alice Anderson: E5 is her open encounter (stage 6) and E1/E3/E4 are finalized (stage 5). dentist1 plans and completes;
// frontdesk1 books; admin revises the catalog fee. Plans: P1 "Restorative plan" (L3000 tooth 14 O, L4000 tooth 15), P2 "Second filling plan" (L3000 tooth 24 O after the fee change),
// P3 "Earlier care" (L2000, completed the old way and adopted), P4 "Exam plan" (L1000 for F-185, L5000 tooth 38, L2000). Accepting P4 first lets the unscheduled-treatment
// pass (every 300 s, the default) open its follow-ups while the other steps run.

test.describe.configure({ mode: "serial" });

type Item = { id: string; procedureCode: string; toothKey: string | null; fee: number; isWithdrawn: boolean; acceptance: string; scheduling: string; completion: string;
  plannedDate: string | null; targetOverdue: boolean; decidedByName: string | null; decisionReason: string | null; appointment: { appointmentId: string; live: boolean } | null };
type Plan = { id: string; title: string; status: string; estimateTotal: number; items: Item[]; rowVersion: string; currentRevision: number; hasAdoptable: boolean; planState: string; referenceCode: string | null };
type Completed = { id: string; procedureCode: string; encounterId: string | null; providerProfileId: string | null; amendments?: unknown[] };
type FollowUp = { id: string; kind: string; status: string; sourcePlanItemId: string | null };

let dentist: Page;
let desk: Page;
let admin: Page;
const ids: Record<string, string> = {};
const DATE_FUTURE = "2026-02-02";
const BOOK_DAY = "2026-01-20";                                                                              // a Tuesday: dentist1 works 08:00-16:00 (S01.016060)

const get = async <T>(page: Page, url: string) => (await (await page.request.get(url)).json()) as T;
const plans = async () => (await get<{ plans: Plan[] }>(dentist, `/api/patients/${ids.alice}/treatment-plans`)).plans;
const planNamed = async (title: string) => (await plans()).find((p) => p.title === title)!;
const plan = async (id: string) => get<Plan>(dentist, `/api/treatment-plans/${id}`);
const itemOf = async (planId: string, code: string) => (await plan(planId)).items.find((i) => i.procedureCode === code)!;
const completed = async () => (await get<{ procedures: Completed[] }>(dentist, `/api/patients/${ids.alice}/completed-procedures`)).procedures;
const ledger = async () => (await get<{ entries: { amount: number }[] }>(admin, `/api/patients/${ids.alice}/billing`)).entries;
const encounterCopy = async (id: string) => JSON.stringify(await get<unknown>(dentist, `/api/encounters/${id}`));
const followUps = async () => {
  const r = await get<FollowUp[] | { items: FollowUp[] }>(desk, `/api/patients/${ids.alice}/follow-ups`);
  return (Array.isArray(r) ? r : r.items).filter((f) => f.kind === "UnscheduledTreatment");
};
const now = async () => (await clockNow(dentist)).utcNow as string;
const card = (page: Page, title: string) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title }) }).first();
const openPlans = async (page: Page, patient = ids.alice) => {
  await page.goto(`/patients/${patient}/treatment-plan`);
  await expect(page.getByRole("heading", { name: "Plans on record" })).toBeVisible();
};

async function createPlan(key: string, title: string, items: [string, string | null, string | null][]) {
  const r = await call(dentist, "post", `/api/patients/${ids.alice}/treatment-plans`, { idempotencyKey: `chain-s7-${key}`, title,
    items: items.map(([code, toothKey, surface]) => ({ diagnosisId: ids.dx, procedureId: ids[code], toothKey, surface })) });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body as Plan;
}
const decide = async (planId: string, decision = "Accepted") => {
  const r = await call(dentist, "post", `/api/treatment-plans/${planId}/decision`, { decision, rowVersion: (await plan(planId)).rowVersion });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
};
const completeBody = async (key: string, planId: string, itemIds: string[], encounterId: string) =>
  ({ idempotencyKey: key, rowVersion: (await plan(planId)).rowVersion, encounterId, providerId: ids.provider, performedAtUtc: await now(), itemIds });

/** ALV-008-C02 test-only seed, as the adoption walkthrough does it: the old completion routes answer 410, so a procedure "completed the old way" can only be written into the chain database. */
function seedLegacyCompletion(planId: string, itemId: string) {
  const db = process.env.E2E_DB_NAME ?? "";
  expect(db, "E2E_DB_NAME must be the chain database").toMatch(/^AlveraChain_[0-9a-f]{32}$/);
  const guid = /^[0-9a-f-]{36}$/i;
  expect(guid.test(planId) && guid.test(itemId)).toBe(true);
  execFileSync("sqlcmd", ["-S", sqlServer, "-d", db, "-E", "-I", "-b", "-Q", `SET NOCOUNT ON;
DECLARE @s uniqueidentifier = NEWID();
IF NOT EXISTS (SELECT 1 FROM TreatmentPlanItemStates WHERE ItemId = '${itemId}' AND Completion = 'Completed')
BEGIN
  INSERT INTO TreatmentPlanItemStates (Id, PlanId, PatientId, ItemId, Sequence, Acceptance, Scheduling, Completion, PlannedDate, Reason, DecidedByName, RevisionNumber, RecordedByUserId, RecordedAtUtc)
  SELECT TOP 1 @s, PlanId, PatientId, ItemId, Sequence + 1, 'Accepted', Scheduling, 'Completed', PlannedDate, NULL, DecidedByName, RevisionNumber, RecordedByUserId, RecordedAtUtc
  FROM TreatmentPlanItemStates WHERE ItemId = '${itemId}' AND Acceptance = 'Accepted' ORDER BY Sequence DESC;
  IF @@ROWCOUNT <> 1 THROW 59050, 'The procedure must be accepted first.', 1;
  INSERT INTO TreatmentPlanEvents (Id, PlanId, PatientId, EventNumber, ChangeType, ItemId, Title, Reason, RevisionNumber, ActorUserId, OccurredAtUtc)
  SELECT NEWID(), s.PlanId, s.PatientId, (SELECT ISNULL(MAX(EventNumber), 0) + 1 FROM TreatmentPlanEvents WHERE PlanId = s.PlanId), 'ItemCompleted', s.ItemId, NULL, NULL, s.RevisionNumber, s.RecordedByUserId, s.RecordedAtUtc
  FROM TreatmentPlanItemStates s WHERE s.Id = @s;
END`], { stdio: "pipe" });
}

test.beforeAll(async ({ browser }) => {
  dentist = await (await browser.newContext()).newPage();
  await signIn(dentist, "dentist1", R05_PASSWORD);
  desk = await (await browser.newContext()).newPage();
  await signIn(desk, "frontdesk1", R05_PASSWORD);
  admin = await (await browser.newContext()).newPage();
  await signIn(admin, ADMIN, ADMIN_PASSWORD);
  type P = { id: string; firstName: string; lastName: string };
  for (const [key, first, last] of [["alice", "Alice", "Anderson"], ["brian", "Brian", "Baker"], ["daniel", "Daniel", "Diaz"]]) {
    const found = await searchPatients<P>(admin, first);
    const hit = found.find((p) => p.firstName === first && p.lastName === last);
    expect(hit, `${first} ${last} is registered`).toBeTruthy();
    ids[key] = hit!.id;
  }
  for (const p of await get<{ id: string; code: string }[]>(admin, "/api/procedures")) ids[p.code] = p.id;
  const providers = await get<{ id: string; displayName: string }[]>(admin, "/api/config/providers");
  ids.provider = providers.find((p) => p.displayName === "R05 dentist1")!.id;
  ids.hygienistProvider = providers.find((p) => p.displayName === "R05 hygienist1")!.id;
  ids.annex = (await get<{ id: string; name: string }[]>(admin, "/api/config/operatories")).find((o) => o.name === "Annex")!.id;
  ids.cleaning = (await get<{ id: string; name: string }[]>(admin, "/api/config/appointment-types")).find((t) => t.name === "Cleaning")!.id;
  const encounters = await get<{ id: string; status: string }[]>(dentist, `/api/patients/${ids.alice}/encounters`);
  ids.finalized = encounters.find((e) => e.status === "Finalized")!.id;
  ids.open = encounters.find((e) => e.status !== "Finalized" && e.status !== "Signed")!.id;
  const dx = await call(dentist, "post", `/api/patients/${ids.alice}/diagnoses`, { idempotencyKey: "chain-s7-dx", encounterId: ids.open, label: "Caries and worn restorations", toothKey: null });
  expect(dx.status, JSON.stringify(dx.body)).toBe(200);
  ids.dx = dx.body.id as string;
});

test("[S07.0010] 6.01 a plan item L3000 on tooth 14 takes the catalog fee 180.00", async () => {
  const p4 = await createPlan("p4", "Exam plan", [["L1000", null, null], ["L5000", "38", null], ["L2000", null, null]]);     // accepted now so its follow-ups open in time (S07.0160, S07.0180)
  ids.p4 = p4.id;
  for (const code of ["L1000", "L5000"]) {
    const item = p4.items.find((i) => i.procedureCode === code)!;
    const r = await call(dentist, "post", `/api/treatment-plans/${p4.id}/items/${item.id}/decision`, { decision: "Accepted", decidedByName: "", rowVersion: (await plan(p4.id)).rowVersion });
    expect(r.status, `${code}: ${JSON.stringify(r.body)}`).toBe(200);
  }
  const p1 = await createPlan("p1", "Restorative plan", [["L3000", "14", "O"]]);
  ids.p1 = p1.id;
  expect(p1.items.map((i) => [i.procedureCode, i.toothKey, i.fee])).toEqual([["L3000", "14", 180]]);
  expect(p1.estimateTotal).toBe(180);
});

test("[S07.0020] 6.02 adding L4000 and presenting the plan gives the correct total", async () => {
  const r = await call(dentist, "post", `/api/treatment-plans/${ids.p1}/items`, { idempotencyKey: "chain-s7-p1-l4000", diagnosisId: ids.dx, procedureId: ids.L4000, toothKey: "15", rowVersion: (await plan(ids.p1)).rowVersion });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const p1 = await plan(ids.p1);
  expect(p1.items.map((i) => [i.procedureCode, i.fee])).toEqual([["L3000", 180], ["L4000", 950]]);
  expect(p1.estimateTotal).toBe(1130);
  await openPlans(dentist);
  await expect(card(dentist, "Restorative plan")).toContainText("$1,130.00");
});

test("[S07.0030] 6.03 a catalog fee change does not alter an existing plan's fee but applies to a new plan", async () => {
  const detail = await get<{ summary: { rowVersion: string; codeSystem: string; code: string; version: Record<string, unknown> } }>(admin, `/api/procedures/${ids.L3000}`);
  const v = detail.summary.version;
  const revised = await call(admin, "post", `/api/procedures/${ids.L3000}/revise`, { codeSystem: detail.summary.codeSystem, code: detail.summary.code, description: v.description, category: v.category,
    scope: v.scope, dentition: v.dentition, fee: 195, effectiveFrom: "2026-01-15", reason: "R05 6.03 fee change", rowVersion: detail.summary.rowVersion });
  expect(revised.status, JSON.stringify(revised.body)).toBe(200);
  expect((await itemOf(ids.p1, "L3000")).fee, "the existing plan keeps its fee").toBe(180);
  const p2 = await createPlan("p2", "Second filling plan", [["L3000", "24", "O"]]);
  ids.p2 = p2.id;
  expect(p2.items[0].fee, "a new plan takes the new fee").toBe(195);
});

test("[S07.0040] 6.04 completing the filling against a finalized encounter makes one 180.00 charge; adoption and an amendment may name that encounter; the encounter never changes; another patient's encounter is refused (F-103)", async () => {
  await decide(ids.p1);
  const before = await encounterCopy(ids.finalized);
  const charges = (await ledger()).length;
  const l3000 = await itemOf(ids.p1, "L3000");
  ids.completeKey = "chain-s7-complete-l3000";
  const done = await call(dentist, "post", `/api/treatment-plans/${ids.p1}/complete-procedures`, await completeBody(ids.completeKey, ids.p1, [l3000.id], ids.finalized));
  expect(done.status, JSON.stringify(done.body)).toBe(200);
  const procedures = done.body.procedures as { id: string; charge: unknown }[];
  expect(procedures[0].charge).toMatchObject({ outcome: "created", amount: 180 });
  ids.completeBody = JSON.stringify(procedures.map((p) => p.id));
  expect((await itemOf(ids.p1, "L3000")).completion).toBe("Completed");
  expect((await ledger()).length).toBe(charges + 1);
  const filling = (await completed()).find((c) => c.procedureCode === "L3000")!;
  ids.filling = filling.id;
  expect(filling.encounterId, "(a) the completion records the finalized encounter").toBe(ids.finalized);

  // another patient's encounter is refused and completes nothing
  const other = await call(dentist, "post", `/api/patients/${ids.brian}/encounters`, {}, { "Idempotency-Key": "chain-s7-brian-encounter" });
  expect(other.status).toBeLessThan(300);
  const l4000 = await itemOf(ids.p1, "L4000");
  const wrong = await call(dentist, "post", `/api/treatment-plans/${ids.p1}/complete-procedures`, await completeBody("chain-s7-wrong-patient", ids.p1, [l4000.id], other.body.id as string));
  expect(wrong.status, JSON.stringify(wrong.body)).toBeGreaterThanOrEqual(400);
  expect((await itemOf(ids.p1, "L4000")).completion).toBe("NotStarted");

  // (b) adoption of a procedure completed the old way
  const p3 = await createPlan("p3", "Earlier care", [["L2000", null, null]]);
  ids.p3 = p3.id;
  await decide(p3.id);
  seedLegacyCompletion(p3.id, p3.items[0].id);
  const adopted = await call(dentist, "post", `/api/treatment-plans/${p3.id}/items/${p3.items[0].id}/adopt-completion`, { idempotencyKey: "chain-s7-adopt", rowVersion: (await plan(p3.id)).rowVersion,
    encounterId: ids.finalized, providerId: ids.provider, performedAtUtc: await now(), reason: "Cleaning done before the completion records existed" });
  expect(adopted.status, JSON.stringify(adopted.body)).toBe(200);
  expect((await completed()).find((c) => c.procedureCode === "L2000")?.encounterId, "(b) the adoption records the finalized encounter").toBe(ids.finalized);

  // (c) an append-only amendment naming the finalized encounter
  const amended = await call(dentist, "post", `/api/completed-procedures/${ids.filling}/amend`, { idempotencyKey: "chain-s7-amend", expectedAmendmentNumber: 0, providerId: ids.hygienistProvider,
    encounterId: ids.finalized, reason: "Recorded under the wrong provider" });
  expect([amended.status, amended.body.amendmentNumber], JSON.stringify(amended.body)).toEqual([200, 1]);
  const after = await get<Completed & { originalProviderProfileId: string }>(dentist, `/api/completed-procedures/${ids.filling}`);
  expect([after.encounterId, after.providerProfileId, after.originalProviderProfileId]).toEqual([ids.finalized, ids.hygienistProvider, ids.provider]);

  expect(await encounterCopy(ids.finalized), "the finalized encounter reads back unchanged").toBe(before);
});

test("[S07.0050] 6.05 completing the same item twice with the same key creates one charge", async () => {
  const charges = (await ledger()).length;
  const replay = await call(dentist, "post", `/api/treatment-plans/${ids.p1}/complete-procedures`, { ...(await completeBody(ids.completeKey, ids.p1, [(await itemOf(ids.p1, "L3000")).id], ids.finalized)) });
  expect(replay.status, JSON.stringify(replay.body)).toBe(200);
  expect(JSON.stringify((replay.body.procedures as { id: string }[]).map((p) => p.id)), "the same completion is replayed").toBe(ids.completeBody);
  const fresh = await call(dentist, "post", `/api/treatment-plans/${ids.p1}/complete-procedures`, await completeBody("chain-s7-complete-again", ids.p1, [(await itemOf(ids.p1, "L3000")).id], ids.finalized));
  expect([fresh.status, fresh.body.error]).toEqual([409, "items_not_completable"]);
  expect((await ledger()).length).toBe(charges);
  expect((await completed()).filter((c) => c.procedureCode === "L3000")).toHaveLength(1);
});

test("[S07.0060] 6.06 withdrawing an item marks it withdrawn and keeps it", async () => {
  const l4000 = await itemOf(ids.p1, "L4000");
  const noReason = await call(dentist, "post", `/api/treatment-plans/${ids.p1}/items/${l4000.id}/withdraw`, { rowVersion: (await plan(ids.p1)).rowVersion });
  expect(noReason.status).toBe(400);
  const r = await call(dentist, "post", `/api/treatment-plans/${ids.p1}/items/${l4000.id}/withdraw`, { reason: "Crown not needed after review", rowVersion: (await plan(ids.p1)).rowVersion });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const p1 = await plan(ids.p1);
  expect(p1.items.map((i) => [i.procedureCode, i.isWithdrawn])).toEqual([["L3000", false], ["L4000", true]]);
  expect(p1.estimateTotal).toBe(180);
});

test("[S07.0070] Step 121 four plans and their actions render; there is no old reference to tie", async () => {
  await openPlans(dentist);
  for (const title of ["Exam plan", "Restorative plan", "Second filling plan", "Earlier care"]) await expect(dentist.getByRole("heading", { name: title }).first(), title).toBeVisible();
  await expect(card(dentist, "Second filling plan").getByRole("button").first()).toBeVisible();
  await dentist.getByRole("button", { name: "Review old diagnosis references" }).click();
  await expect(dentist.getByText("No diagnosis of this patient has an old treatment-plan reference.")).toBeVisible();
});

test("[S07.0080] Step 122 a plan with nothing completed the old way offers no adoption", async () => {
  for (const id of [ids.p2, ids.p3]) expect((await plan(id)).hasAdoptable, id).toBe(false);
  await openPlans(dentist);
  await expect(card(dentist, "Second filling plan").getByRole("button", { name: "Adopt earlier completions…" })).toHaveCount(0);
  await expect(card(dentist, "Earlier care").getByRole("button", { name: "Adopt earlier completions…" })).toHaveCount(0);
});

test("[S07.0090] Step 123-124 a rename needs a reason and creates a named revision; comparing shows Before and After", async () => {
  const noReason = await call(dentist, "post", `/api/treatment-plans/${ids.p2}/rename`, { title: "Upper left filling", rowVersion: (await plan(ids.p2)).rowVersion });
  expect(noReason.status).toBe(400);
  const r = await call(dentist, "post", `/api/treatment-plans/${ids.p2}/rename`, { title: "Upper left filling", rowVersion: (await plan(ids.p2)).rowVersion, reason: "Clearer name for the patient" });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const revisions = await get<{ revisionNumber: number; changeType: string; reason: string | null }[]>(dentist, `/api/treatment-plans/${ids.p2}/revisions`);
  expect(revisions.map((x) => [x.revisionNumber, x.changeType])).toEqual([[1, "Created"], [2, "Renamed"]]);
  const cmp = await get<{ title: { from: string; to: string } | null }>(dentist, `/api/treatment-plans/${ids.p2}/revisions/compare?from=1&to=2`);
  expect(cmp.title).toEqual({ from: "Second filling plan", to: "Upper left filling" });
});

test("[S07.0100] Step 125-127 nothing is booked without an appointment; a blank target date is not a target date; unlinking needs a reason and is recorded; items and plans are withdrawn with reasons and listed (F-188)", async () => {
  const l5000 = await itemOf(ids.p4, "L5000");
  expect(l5000.appointment).toBeNull();
  const blank = await call(dentist, "post", `/api/treatment-plans/${ids.p4}/items/${l5000.id}/schedule`, { scheduled: true, plannedDate: null });
  const afterBlank = await itemOf(ids.p4, "L5000");
  expect([afterBlank.plannedDate, afterBlank.scheduling], `blank target date answered ${blank.status}`).toEqual([null, "Unscheduled"]);

  const booked = await call(desk, "post", "/api/appointments", { patientId: ids.alice, providerId: ids.provider, operatoryId: ids.annex, appointmentTypeId: ids.cleaning,
    startLocal: `${BOOK_DAY}T10:00`, planItemIds: [l5000.id] }, { "Idempotency-Key": "chain-stage7-book-l5000" });
  expect(booked.status, JSON.stringify(booked.body)).toBeLessThan(300);
  expect((await itemOf(ids.p4, "L5000")).appointment?.live).toBe(true);
  const unlinkNoReason = await call(dentist, "post", `/api/treatment-plans/${ids.p4}/items/${l5000.id}/appointment-unlink`, {});
  expect(unlinkNoReason.status).toBe(400);
  expect((await call(dentist, "post", `/api/treatment-plans/${ids.p4}/items/${l5000.id}/appointment-unlink`, { reason: "Extraction moved to another visit" })).status).toBe(200);
  expect((await itemOf(ids.p4, "L5000")).appointment?.live ?? false).toBe(false);
  const history = JSON.stringify(await get<unknown>(dentist, `/api/treatment-plans/${ids.p4}/history`));
  expect(history).toContain("Extraction moved to another visit");

  const noReason = await call(dentist, "post", `/api/treatment-plans/${ids.p2}/withdraw`, { rowVersion: (await plan(ids.p2)).rowVersion });
  expect(noReason.status).toBe(400);
  expect((await call(dentist, "post", `/api/treatment-plans/${ids.p2}/withdraw`, { reason: "Patient chose another practice for this", rowVersion: (await plan(ids.p2)).rowVersion })).status).toBe(200);
  await openPlans(dentist);
  await expect(dentist.getByRole("heading", { name: "Upper left filling" })).toHaveCount(0);
  await dentist.getByRole("checkbox", { name: "Show withdrawn plans" }).check();
  await expect(dentist.getByRole("heading", { name: "Upper left filling" }).first()).toBeVisible();
});

test("[S07.0110] Step 128-131 answers, revisions and the plan's history agree", async () => {
  const l2000 = await itemOf(ids.p4, "L2000");
  const noReason = await call(dentist, "post", `/api/treatment-plans/${ids.p4}/items/${l2000.id}/decision`, { decision: "Declined", decidedByName: "Alice Anderson (patient)", rowVersion: (await plan(ids.p4)).rowVersion });
  expect(noReason.status, "a decline needs a reason").toBe(400);
  const r = await call(dentist, "post", `/api/treatment-plans/${ids.p4}/items/${l2000.id}/decision`, { decision: "Declined", reason: "Cleaning booked elsewhere", decidedByName: "Alice Anderson (patient)", rowVersion: (await plan(ids.p4)).rowVersion });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const item = await itemOf(ids.p4, "L2000");
  expect([item.acceptance, item.decisionReason, item.decidedByName]).toEqual(["Declined", "Cleaning booked elsewhere", "Alice Anderson (patient)"]);
  const p4 = await plan(ids.p4);
  const revisions = await get<{ revisionNumber: number }[]>(dentist, `/api/treatment-plans/${ids.p4}/revisions`);
  expect(Math.max(...revisions.map((x) => x.revisionNumber))).toBe(p4.currentRevision);
  const history = await get<{ changeType: string; itemId: string | null; reason: string | null }[]>(dentist, `/api/treatment-plans/${ids.p4}/history`);
  expect(history.filter((e) => e.itemId === l2000.id && /Declin/.test(e.changeType)).map((e) => e.reason)).toEqual(["Cleaning booked elsewhere"]);
});

test("[S07.0120] Step 136-138 with no diagnosis or encounter the plan and diagnosis forms are unavailable with an explanation", async () => {
  await openPlans(dentist, ids.daniel);
  await dentist.getByRole("button", { name: "Create a treatment plan" }).click();
  await expect(dentist.getByText(/This patient has no current diagnosis\./)).toBeVisible();
  await dentist.goto(`/patients/${ids.daniel}/diagnoses`);
  await expect(dentist.getByText(/This patient has no encounter yet, and a diagnosis is recorded for an encounter\./)).toBeVisible();
  await expect(dentist.getByRole("button", { name: "Record a diagnosis" })).toHaveCount(0);
});

test("[S07.0130] Step 155a-155b taking a target date off restores the prior state with history; revising needs a reason", async () => {
  const l5000 = await itemOf(ids.p4, "L5000");
  expect((await call(dentist, "post", `/api/treatment-plans/${ids.p4}/items/${l5000.id}/schedule`, { scheduled: true, plannedDate: DATE_FUTURE })).status).toBe(200);
  expect([(await itemOf(ids.p4, "L5000")).plannedDate]).toEqual([DATE_FUTURE]);
  expect((await call(dentist, "post", `/api/treatment-plans/${ids.p4}/items/${l5000.id}/schedule`, { scheduled: false, plannedDate: null })).status).toBe(200);
  const off = await itemOf(ids.p4, "L5000");
  expect([off.plannedDate, off.scheduling, off.acceptance]).toEqual([null, "Unscheduled", "Accepted"]);
  const history = await get<{ itemId: string | null; changeType: string }[]>(dentist, `/api/treatment-plans/${ids.p4}/history`);
  expect(history.filter((e) => e.itemId === l5000.id).length).toBeGreaterThanOrEqual(3);
  const noReason = await call(dentist, "post", `/api/treatment-plans/${ids.p4}/revise`, { clinicalRationale: "Extraction first", rowVersion: (await plan(ids.p4)).rowVersion });
  expect(noReason.status).toBe(400);
});

test("[S07.0140] Step 156-157 the revision history lists each revision with its reason", async () => {
  const r = await call(dentist, "post", `/api/treatment-plans/${ids.p4}/revise`, { reason: "Extraction before the exam follow-up", clinicalRationale: "Extraction first", rowVersion: (await plan(ids.p4)).rowVersion });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const revisions = await get<{ revisionNumber: number; changeType: string; reason: string | null }[]>(dentist, `/api/treatment-plans/${ids.p4}/revisions`);
  expect(revisions.at(-1)?.reason).toBe("Extraction before the exam follow-up");
  const renamed = await get<{ changeType: string; reason: string | null }[]>(dentist, `/api/treatment-plans/${ids.p2}/revisions`);
  expect(renamed.find((x) => x.changeType === "Renamed")?.reason).toBe("Clearer name for the patient");
});

test("[S07.0150] Step 158 a comparison names the change; an answer with a blank 'who gave this answer' is accepted", async () => {
  const revisions = await get<{ revisionNumber: number }[]>(dentist, `/api/treatment-plans/${ids.p4}/revisions`);
  const last = revisions.at(-1)!.revisionNumber;
  const cmp = await get<{ clinicalRationale: { from: string | null; to: string | null } | null }>(dentist, `/api/treatment-plans/${ids.p4}/revisions/compare?from=${last - 1}&to=${last}`);
  expect(cmp.clinicalRationale).toEqual({ from: null, to: "Extraction first" });
  const l1000 = await itemOf(ids.p4, "L1000");
  expect([l1000.acceptance, l1000.decidedByName ?? null], "accepted in S07.0010 with a blank name").toEqual(["Accepted", null]);
});

test("[S07.0160] Step 159 a past target date is saved only after confirming; it shows Overdue and not booked; the follow-up stays open; the patient copy keeps the plan reference (F-221)", async () => {
  test.setTimeout(7 * 60_000);                                                                            // the unscheduled-treatment pass runs every 300 s (default)
  const l5000 = await itemOf(ids.p4, "L5000");
  const past = await call(dentist, "post", `/api/treatment-plans/${ids.p4}/items/${l5000.id}/schedule`, { scheduled: true, plannedDate: "2026-01-10" });
  expect([past.status, past.body.error]).toEqual([400, "past_target_date"]);
  expect((await itemOf(ids.p4, "L5000")).plannedDate, "nothing saved without the confirmation").toBeNull();
  expect((await call(dentist, "post", `/api/treatment-plans/${ids.p4}/items/${l5000.id}/schedule`, { scheduled: true, plannedDate: "2026-01-10", confirmPast: true })).status).toBe(200);
  const overdue = await itemOf(ids.p4, "L5000");
  expect([overdue.plannedDate, overdue.targetOverdue, overdue.appointment?.live ?? false]).toEqual(["2026-01-10", true, false]);
  expect((await call(dentist, "post", `/api/treatment-plans/${ids.p4}/reference-code`, { code: "ALICE-EXAM-1", rowVersion: (await plan(ids.p4)).rowVersion })).status).toBe(200);

  await dentist.clock.setSystemTime(new Date(await now()));
  await openPlans(dentist);
  const exam = card(dentist, "Exam plan");
  const row = exam.locator("li.alv-tp__item", { has: dentist.getByText("L5000", { exact: true }) });
  await expect(row.getByText("Overdue")).toBeVisible();
  await expect(row.getByTestId("booking")).toHaveText(/Not booked\.|so it is not booked\./);
  await exam.getByRole("button", { name: "Patient copy", exact: true }).click();   // ALV-N038 (b18cf2d1): was "Show patient copy"
  await expect(dentist.getByRole("region", { name: /Patient copy/ })).toContainText("Plan reference: ALICE-EXAM-1");

  await expect.poll(async () => (await followUps()).filter((f) => f.sourcePlanItemId === l5000.id && f.status === "Open").length,
    { timeout: 330_000, intervals: [5_000], message: "the unscheduled-treatment follow-up for L5000 is open" }).toBe(1);
});

test("[S07.0170] Step 160 the adopt button stays hidden when there is nothing to adopt", async () => {
  expect((await plan(ids.p4)).hasAdoptable).toBe(false);
  await openPlans(dentist);
  await expect(card(dentist, "Exam plan").getByRole("button", { name: "Adopt earlier completions…" })).toHaveCount(0);
});

test("[S07.0180] L1175 a target date on L1000 books nothing and leaves the follow-up open; booking from the item links an appointment, which alone closes the follow-up (F-185)", async () => {
  test.setTimeout(13 * 60_000);                                                                           // two passes: the follow-up opens, then the booking closes it
  const l1000 = await itemOf(ids.p4, "L1000");
  const appointmentsBefore = (await get<unknown[]>(desk, `/api/appointments?from=2026-01-01&to=2026-03-31&includeAll=true`)).length;
  expect((await call(dentist, "post", `/api/treatment-plans/${ids.p4}/items/${l1000.id}/schedule`, { scheduled: true, plannedDate: DATE_FUTURE })).status).toBe(200);
  const targeted = await itemOf(ids.p4, "L1000");
  expect([targeted.plannedDate, targeted.appointment]).toEqual([DATE_FUTURE, null]);
  expect((await get<unknown[]>(desk, `/api/appointments?from=2026-01-01&to=2026-03-31&includeAll=true`)).length, "no appointment was created").toBe(appointmentsBefore);
  await expect.poll(async () => (await followUps()).filter((f) => f.sourcePlanItemId === l1000.id && f.status === "Open").length,
    { timeout: 330_000, intervals: [5_000], message: "the target date leaves the follow-up open" }).toBe(1);

  const booked = await call(desk, "post", "/api/appointments", { patientId: ids.alice, providerId: ids.provider, operatoryId: ids.annex, appointmentTypeId: ids.cleaning,
    startLocal: `${BOOK_DAY}T13:00`, planItemIds: [l1000.id] }, { "Idempotency-Key": "chain-stage7-book-l1000" });
  expect(booked.status, JSON.stringify(booked.body)).toBeLessThan(300);
  expect((await itemOf(ids.p4, "L1000")).appointment?.live).toBe(true);
  await expect.poll(async () => (await followUps()).filter((f) => f.sourcePlanItemId === l1000.id && f.status === "Open").length,
    { timeout: 330_000, intervals: [5_000], message: "the live linked appointment closes the follow-up" }).toBe(0);
});
