import { test, expect } from "./harness";   // G9 R01: every step runs under the 14.e / 14.f checks
import type { Page } from "@playwright/test";
import { ADMIN, ADMIN_PASSWORD, call, signIn } from "./stage3-support";
import { R05_PASSWORD } from "./r05Accounts";
import { searchPatients } from "./patientSearch";

// ALV-N028 G9: stage 6 - tooth chart, periodontal charting and diagnoses (R05 5.01-5.08, raw-log rows 410-472, 537; F-103 for diagnoses; manifest S06.0010 to S06.0090).
// Runs after stage 5: Alice Anderson carries finalized encounters E1, E3 and E4 from stage 5. Tooth keys are FDI (14 = upper right first premolar). dentist1 records;
// hygienist1 is checked against the matrix in 5.08.

test.describe.configure({ mode: "serial" });

type Finding = { id: string; toothKey: string; surface: string | null; condition: string; state: string; status: string; rowVersion: string };
type Session = { id: string; status: string; rowVersion: string; examId: string | null };
type Figures = { sites: number; bleedingPercent: number };
type Comparison = { previous: Figures; current: Figures; matchedSites: number; improved: number; worsened: number; unchanged: number };
type Diagnosis = { id: string; encounterId: string; label: string; toothKey: string | null; status: string; rowVersion: string; links?: { linkType: string; targetId: string }[] };
type EncounterSummary = { id: string; status: string };

let dentist: Page;
let hygienist: Page;
const ids: Record<string, string> = {};

const get = async <T>(page: Page, url: string) => (await (await page.request.get(url)).json()) as T;
const findings = async () => (await get<{ findings: Finding[] }>(dentist, `/api/patients/${ids.alice}/odontogram`)).findings;
const record = (toothKey: string, condition: string, state: string, surface: string | null = null) =>
  call(dentist, "post", `/api/patients/${ids.alice}/odontogram/findings`, { toothKey, surface, condition, state });
const toothHistory = async (tooth: string) => (await get<{ events: { findingId: string; changeType: string; state: string }[] }>(dentist, `/api/patients/${ids.alice}/odontogram/teeth/${tooth}/history`)).events;
const diagnoses = async () => (await get<{ diagnoses: Diagnosis[] }>(dentist, `/api/patients/${ids.alice}/diagnoses`)).diagnoses;
const SITES = ["DB", "B", "MB", "DL", "L", "ML"];
const readings = (tooth: string, depths: number[], bleeding: boolean[]) => SITES.map((site, i) => ({ toothKey: tooth, site, probingDepthMm: depths[i], recessionMm: 0, bleeding: bleeding[i] }));

async function chartSession(depths: number[], bleeding: boolean[]): Promise<string> {
  const started = await call(dentist, "post", `/api/patients/${ids.alice}/periodontal/sessions`, {});
  expect(started.status, JSON.stringify(started.body)).toBe(200);
  const session = started.body as Session;
  const saved = await call(dentist, "post", `/api/periodontal/sessions/${session.id}/entries`, { rowVersion: session.rowVersion, readings: [...readings("16", depths, bleeding), ...readings("26", depths, bleeding)] });
  expect(saved.status, JSON.stringify(saved.body)).toBe(200);
  const fin = await call(dentist, "post", `/api/periodontal/sessions/${session.id}/finalize`, { rowVersion: (saved.body as Session).rowVersion });
  expect(fin.status, JSON.stringify(fin.body)).toBe(200);
  const closed = await get<Session>(dentist, `/api/periodontal/sessions/${session.id}`);
  expect([closed.status, closed.examId !== null]).toEqual(["Finalized", true]);
  return closed.examId!;
}

test.beforeAll(async ({ browser }) => {
  dentist = await (await browser.newContext()).newPage();
  await signIn(dentist, "dentist1", R05_PASSWORD);
  hygienist = await (await browser.newContext()).newPage();
  await signIn(hygienist, "hygienist1", R05_PASSWORD);
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, ADMIN, ADMIN_PASSWORD);
  type P = { id: string; firstName: string; lastName: string };
  const found = await searchPatients<P>(admin, "Alice");
  const hit = found.find((p) => p.firstName === "Alice" && p.lastName === "Anderson");
  expect(hit, "Alice Anderson is registered").toBeTruthy();
  ids.alice = hit!.id;
  await admin.context().close();
});

test("[S06.0010] 5.01 a caries finding on tooth 14 appears on the chart with a history entry", async () => {
  const r = await record("14", "Caries", "Diagnosed", "O");
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const caries = (await findings()).find((f) => f.toothKey === "14" && f.condition === "Caries")!;
  expect([caries.surface, caries.state, caries.status]).toEqual(["O", "Diagnosed", "Active"]);
  ids.caries = caries.id;
  expect((await toothHistory("14")).map((e) => [e.findingId, e.changeType, e.state])).toEqual([[caries.id, "Recorded", "Diagnosed"]]);
  expect((await record("14", "Caries", "Diagnosed", "O")).status, "a retried record adds nothing").toBe(200);
  expect((await findings()).filter((f) => f.toothKey === "14").length).toBe(1);
  await dentist.goto(`/patients/${ids.alice}/odontogram`);
  await expect(dentist.locator('button[data-tooth="14"]')).toHaveAttribute("aria-label", /: 1 finding, Diagnosed$/);
});

test("[S06.0020] 5.02 changing tooth 14 later keeps the old state in its history", async () => {
  const caries = (await findings()).find((f) => f.id === ids.caries)!;
  const moved = await call(dentist, "post", `/api/odontogram/findings/${caries.id}/state`, { state: "Planned", rowVersion: caries.rowVersion });
  expect(moved.status, JSON.stringify(moved.body)).toBe(200);
  const stale = await call(dentist, "post", `/api/odontogram/findings/${caries.id}/state`, { state: "Completed", rowVersion: caries.rowVersion });
  expect(stale.status, "the stale version is refused").toBe(409);
  expect((await toothHistory("14")).map((e) => e.state)).toEqual(["Diagnosed", "Planned"]);
  const history = await get<{ versions: { versionNumber: number; state: string }[] }>(dentist, `/api/odontogram/findings/${caries.id}/history`);
  expect(history.versions.map((v) => [v.versionNumber, v.state])).toEqual([[1, "Diagnosed"], [2, "Planned"]]);
});

test("[S06.0030] 5.03 a missing tooth (Existing) refuses another finding; a Diagnosed or Planned missing tooth may coexist with other findings (PD-09); the stored tooth is never altered", async () => {
  expect((await record("18", "Missing", "Existing")).status).toBe(200);
  const refused = await record("18", "Caries", "Diagnosed", "O");
  expect([refused.status, refused.body.error]).toEqual([409, "tooth_absent"]);
  expect((await record("17", "Restoration", "Existing", "O")).status).toBe(200);
  const blocked = await record("17", "Missing", "Existing");
  expect([blocked.status, blocked.body.error], "an Existing missing tooth cannot sit with other active findings").toEqual([409, "tooth_has_findings"]);
  const planned = await record("17", "Missing", "Planned");                                                  // an extraction planned: the tooth is still there
  expect(planned.status, JSON.stringify(planned.body)).toBe(200);
  const chart = await findings();
  expect(chart.filter((f) => f.toothKey === "17").map((f) => [f.condition, f.state]).sort()).toEqual([["Missing", "Planned"], ["Restoration", "Existing"]]);
  expect(chart.filter((f) => f.toothKey === "18").map((f) => [f.condition, f.state])).toEqual([["Missing", "Existing"]]);
  for (const f of chart) {
    const versions = (await get<{ versions: { toothKey: string }[] }>(dentist, `/api/odontogram/findings/${f.id}/history`)).versions;
    expect(new Set(versions.map((v) => v.toothKey)), `finding ${f.id} keeps its tooth`).toEqual(new Set([f.toothKey]));
  }
});

test("[S06.0040] 5.04 a periodontal session with probing depths saves; the bleeding percentage is computed", async () => {
  ids.exam1 = await chartSession([3, 4, 5, 3, 2, 6], [true, false, true, false, false, true]);
  const exam = await get<{ readingCount: number }>(dentist, `/api/periodontal/charts/${ids.exam1}`);
  expect(exam.readingCount).toBe(12);
  await dentist.goto(`/patients/${ids.alice}/periodontal`);
  await expect(dentist.getByText(/50% bleeding/).first()).toBeVisible();                                     // 6 of 12 sites bled
});

test("[S06.0050] 5.05 a probing depth of 25 mm is refused and the draft is left as it was", async () => {
  const started = await call(dentist, "post", `/api/patients/${ids.alice}/periodontal/sessions`, {});
  const session = started.body as Session;
  const bad = await call(dentist, "post", `/api/periodontal/sessions/${session.id}/entries`, { rowVersion: session.rowVersion, readings: [{ toothKey: "16", site: "B", probingDepthMm: 25, recessionMm: 0, bleeding: false }] });
  expect([bad.status, bad.body.error]).toEqual([400, "validation_failed"]);
  expect((bad.body.problems as { code: string; field: string }[]).map((p) => p.code)).toContain("out_of_range");
  const after = await get<Session & { readings: unknown[] }>(dentist, `/api/periodontal/sessions/${session.id}`);
  expect([after.rowVersion, after.readings.length]).toEqual([session.rowVersion, 0]);
  expect((await call(dentist, "post", `/api/periodontal/sessions/${session.id}/abandon`, { rowVersion: session.rowVersion })).status).toBe(200);
});

test("[S06.0060] 5.06 a second session compares with the first and shows the differences", async () => {
  ids.exam2 = await chartSession([3, 3, 4, 3, 2, 4], [false, false, true, false, false, false]);
  const cmp = await get<Comparison>(dentist, `/api/patients/${ids.alice}/periodontal/comparison?currentExamId=${ids.exam2}&previousExamId=${ids.exam1}`);
  expect([cmp.previous.bleedingPercent, cmp.current.bleedingPercent]).toEqual([50, 17]);
  expect(cmp.matchedSites).toBe(12);
  expect(cmp.improved + cmp.unchanged + cmp.worsened).toBe(12);
  expect(cmp.worsened).toBe(0);
  await dentist.goto(`/patients/${ids.alice}/periodontal`);
  await dentist.getByRole("button", { name: "Compare with the previous chart" }).first().click();
  await expect(dentist.getByText("Sites that bled on probing (%)")).toBeVisible();
});

test("[S06.0070] 5.07 a diagnosis linked to tooth 14 and an open encounter is listed and resolved with a reason", async () => {
  const started = await call(dentist, "post", `/api/patients/${ids.alice}/encounters`, {}, { "Idempotency-Key": "chain-s6-e5" });
  expect(started.status, JSON.stringify(started.body)).toBeLessThan(300);
  ids.e5 = started.body.id as string;
  const r = await call(dentist, "post", `/api/patients/${ids.alice}/diagnoses`, { idempotencyKey: "chain-s6-dx-14", encounterId: ids.e5, label: "Occlusal caries", toothKey: "14" });
  expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
  const again = await call(dentist, "post", `/api/patients/${ids.alice}/diagnoses`, { idempotencyKey: "chain-s6-dx-14", encounterId: ids.e5, label: "Occlusal caries", toothKey: "14" });
  expect(again.status, "a replay with the same key").toBeLessThan(300);
  const listed = (await diagnoses()).filter((d) => d.label === "Occlusal caries");
  expect(listed.map((d) => [d.toothKey, d.encounterId, d.status])).toEqual([["14", ids.e5, "Active"]]);
  ids.dx = listed[0].id;
  expect((await call(dentist, "post", `/api/diagnoses/${ids.dx}/links`, { linkType: "Finding", targetId: ids.caries })).status).toBe(200);
  const dx = await get<Diagnosis>(dentist, `/api/diagnoses/${ids.dx}`);
  expect(dx.links?.map((l) => [l.linkType, l.targetId])).toEqual([["Finding", ids.caries]]);
  const noReason = await call(dentist, "post", `/api/diagnoses/${ids.dx}/resolve`, { rowVersion: dx.rowVersion });
  expect([noReason.status, noReason.body.error]).toEqual([400, "reason_required"]);
  expect((await call(dentist, "post", `/api/diagnoses/${ids.dx}/resolve`, { rowVersion: dx.rowVersion, reason: "Restored" })).status).toBe(200);
  expect((await get<Diagnosis>(dentist, `/api/diagnoses/${ids.dx}`)).status).toBe("Resolved");
});

test("[S06.0080] 5.08 hygienist1 can add a diagnosis, as the matrix allows (ManageClinicalNotes)", async () => {
  await hygienist.goto(`/patients/${ids.alice}/diagnoses`);
  await expect(hygienist.getByRole("button", { name: "Record a diagnosis" })).toBeVisible();
  const r = await call(hygienist, "post", `/api/patients/${ids.alice}/diagnoses`, { idempotencyKey: "chain-s6-dx-hyg", encounterId: ids.e5, label: "Localized gingivitis" });
  expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
  expect((await diagnoses()).some((d) => d.label === "Localized gingivitis")).toBe(true);
});

test("[S06.0090] F-103-dx a diagnosis on a finalized encounter is refused and writes nothing; the picker offers only open encounters; the finalized encounter reads back unchanged", async () => {
  const encounters = await get<EncounterSummary[]>(dentist, `/api/patients/${ids.alice}/encounters`);
  const finalized = encounters.filter((e) => e.status === "Finalized");
  expect(finalized.length, "stage 5 finalized E1, E3 and E4").toBeGreaterThanOrEqual(3);
  const target = finalized[0].id;
  const before = JSON.stringify(await get<unknown>(dentist, `/api/encounters/${target}`));
  const count = (await diagnoses()).length;
  const refused = await call(dentist, "post", `/api/patients/${ids.alice}/diagnoses`, { idempotencyKey: "chain-s6-dx-finalized", encounterId: target, label: "Late diagnosis" });
  expect([refused.status, refused.body.error]).toEqual([409, "encounter_finalized"]);
  expect((await diagnoses()).length, "nothing was written").toBe(count);
  const dx = await get<Diagnosis>(dentist, `/api/diagnoses/${ids.dx}`);                                          // a correction cannot move a diagnosis onto another encounter
  await call(dentist, "post", `/api/diagnoses/${ids.dx}/correct`, { rowVersion: dx.rowVersion, label: dx.label, toothKey: dx.toothKey, encounterId: target, reason: "Try to relink" });
  expect((await get<Diagnosis>(dentist, `/api/diagnoses/${ids.dx}`)).encounterId).toBe(ids.e5);
  await dentist.goto(`/patients/${ids.alice}/diagnoses`);
  await dentist.getByRole("button", { name: "Record a diagnosis" }).click();
  const offered = await dentist.getByRole("dialog").getByLabel("Encounter").locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
  expect(offered.length).toBeGreaterThan(0);
  for (const e of finalized) expect(offered, `finalized ${e.id} is not offered`).not.toContain(e.id);
  expect(offered).toContain(ids.e5);
  expect(JSON.stringify(await get<unknown>(dentist, `/api/encounters/${target}`)), "content and provenance unchanged").toBe(before);
});
