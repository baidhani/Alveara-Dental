import { test, expect } from "./harness";   // G9 R01: every step runs under the 14.e / 14.f checks
import type { Page } from "@playwright/test";
import { ADMIN, ADMIN_PASSWORD, call, signIn } from "./stage3-support";
import { R05_PASSWORD } from "./r05Accounts";
import { searchPatients } from "./patientSearch";

// ALV-N028 G9: stage 5 - clinical record, notes, templates, safety alerts and clearances (R05 4.01-4.08, steps 113-115 and 136-138, raw-log rows 334, 343, 612;
// manifest S05.0010 to S05.0140). Runs after stages 0-4. The clinicians are the R05 logins dentist1 and hygienist1 (enabled with roles in S01.0150, providers in
// S01.016030). The patient is Alice Anderson; Daniel Diaz (registered in stage 2, never seen clinically) is the patient with no diagnosis and no encounter.
// Encounters: E1 (4.01-4.04, finalized), E2 (4.05 template, signed), H1 (hygienist note), E3 (L334 duplicate allergy, finalized), E4 (L343 medication, finalized).

test.describe.configure({ mode: "serial" });

type Section = { kind: string; status: string; recordedHere?: { itemId: string; versionNumber: number; changeType: string; name: string; occurredAtUtc: string }[] };
type Encounter = { id: string; status: string; rowVersion: string; isSigned: boolean; sections: Section[]; notes?: { section: string; body: string; required: boolean }[];
  missingNotes?: string[]; addenda: { text: string }[] };
type Item = { id: string; name: string; status: string; rowVersion: string };
type SafetyEntry = { origin: string; id: string; title: string; status: string; rowVersion: string | null; revision: number | null; resolvedByName: string | null; resolutionReason: string | null };
type Clearance = { id: string; status: string; rowVersion: string };
type Safety = { summary: { activeAlertCount: number; activeAllergyCount: number; currentMedicationCount: number; gaps: { section: string }[] }; entries: SafetyEntry[];
  resolved: SafetyEntry[]; clearances: Clearance[]; gaps: { section: string }[] };

let dentist: Page;
let hygienist: Page;
let admin: Page;
const ids: Record<string, string> = {};

const get = async <T>(page: Page, url: string) => (await (await page.request.get(url)).json()) as T;
const encounter = (page: Page, id: string) => get<Encounter>(page, `/api/encounters/${id}`);
const safety = (page: Page) => get<Safety>(page, `/api/patients/${ids.alice}/safety`);
const chart = async (kind: string) => ((await get<{ sections: { kind: string; items: Item[] }[] }>(dentist, `/api/patients/${ids.alice}/clinical-record`)).sections.find((s) => s.kind === kind)?.items ?? []);
const live = (items: Item[]) => items.filter((i) => i.status !== "EnteredInError");
const banner = (page: Page) => page.getByRole("region", { name: "Patient safety", exact: true });
const sectionOf = (page: Page, label: string) => page.getByRole("region", { name: label });
const panel = (page: Page) => page.getByRole("dialog");
const startEncounter = async (page: Page, key: string) => {
  const r = await call(page, "post", `/api/patients/${ids.alice}/encounters`, {}, { "Idempotency-Key": `chain-s5-${key}` });
  expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
  return r.body.id as string;
};
const confirmAll = async (page: Page, id: string) => {
  for (const kind of ["MedicalHistory", "DentalHistory", "Allergy", "Medication"]) {
    const enc = await encounter(page, id);
    const s = enc.sections.find((x) => x.kind === kind)!;
    const action = s.status === "Recorded" || (await chart(kind)).some((i) => i.status === "Active") ? "confirm-current" : "none-reported";
    const r = await call(page, "post", `/api/encounters/${id}/sections/${kind}/${action}`, { rowVersion: enc.rowVersion });
    expect(r.status, `${kind} ${action}: ${JSON.stringify(r.body)}`).toBe(200);
  }
};
async function addInEncounter(page: Page, sectionLabel: string, noun: string, fields: Record<string, string>) {
  await sectionOf(page, sectionLabel).getByRole("button", { name: `Add ${noun}: ${sectionLabel}` }).click();
  for (const [label, value] of Object.entries(fields)) await panel(page).getByLabel(label, { exact: true }).fill(value);
  await panel(page).getByRole("button", { name: `Add ${noun}`, exact: true }).click();
  await expect(page.getByText(`${sectionLabel}: saved to the chart.`)).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
  dentist = await (await browser.newContext()).newPage();
  await signIn(dentist, "dentist1", R05_PASSWORD);
  hygienist = await (await browser.newContext()).newPage();
  await signIn(hygienist, "hygienist1", R05_PASSWORD);
  admin = await (await browser.newContext()).newPage();
  await signIn(admin, ADMIN, ADMIN_PASSWORD);
  type P = { id: string; firstName: string; lastName: string };
  const find = async (first: string, last: string) => {
    const found = await searchPatients<P>(admin, first);
    const hit = found.find((p) => p.firstName === first && p.lastName === last);
    expect(hit, `${first} ${last} is registered`).toBeTruthy();
    return hit!.id;
  };
  ids.alice = await find("Alice", "Anderson");
  ids.daniel = await find("Daniel", "Diaz");
  const users = await get<{ id: string; username: string }[] | { items: { id: string; username: string }[] }>(admin, "/api/auth/users");
  const list = Array.isArray(users) ? users : users.items;
  ids.hygienistUser = list.find((u) => u.username === "hygienist1")!.id;
});

test("[S05.0010] 4.01 medical history, a penicillin allergy and a medication are saved in an encounter; the one safety banner shows them without a reload and the Safety tab and chart agree (F-078)", async () => {
  await dentist.goto(`/patients/${ids.alice}/clinical`);
  await dentist.getByRole("button", { name: "Start an encounter" }).click();
  await expect(dentist.getByRole("heading", { name: /^Encounter on/ })).toBeVisible();
  ids.e1 = dentist.url().split("/").pop()!;
  await expect(dentist.getByRole("region", { name: "Patient safety for this encounter" })).toHaveCount(0);   // one banner (ALV-N022 OD-05)
  await addInEncounter(dentist, "Medical history", "medical history item", { Name: "Hypertension" });
  await addInEncounter(dentist, "Allergies", "allergy", { Name: "Penicillin", Reaction: "Hives" });
  await expect(banner(dentist)).toContainText("1 active allergy");
  await addInEncounter(dentist, "Medications", "medication", { Name: "Lisinopril", Dose: "10 mg", Frequency: "Once daily" });
  await expect(banner(dentist)).toContainText("1 current medication");
  const loads: string[] = [];
  dentist.on("load", () => loads.push(dentist.url()));
  await banner(dentist).getByRole("link", { name: "Open safety details" }).click();
  await expect(dentist).toHaveURL(new RegExp(`/patients/${ids.alice}/safety`));
  for (const name of ["Penicillin", "Lisinopril"]) await expect(dentist.getByRole("main").getByText(name).first()).toBeVisible();
  expect(loads, "reached in-app, without a page load").toEqual([]);
  expect(live(await chart("Allergy")).map((i) => [i.name, i.status])).toEqual([["Penicillin", "Active"]]);
  expect(live(await chart("Medication")).map((i) => i.name)).toEqual(["Lisinopril"]);
  expect(live(await chart("MedicalHistory")).map((i) => i.name)).toEqual(["Hypertension"]);
  const s = (await safety(dentist)).summary;
  expect([s.activeAllergyCount, s.currentMedicationCount]).toEqual([1, 1]);
});

test("[S05.0020] 4.02 a draft note autosaves when typing pauses and reloads with the typed text", async () => {
  await dentist.goto(`/patients/${ids.alice}/clinical/${ids.e1}`);
  await dentist.getByLabel("Add a note section").selectOption("Subjective");
  await dentist.getByRole("button", { name: "Add section" }).click();
  await dentist.getByLabel("Subjective", { exact: true }).fill("Patient reports sensitivity on the upper left.");
  await expect(dentist.getByText(/^Saved\. Last saved by/)).toBeVisible({ timeout: 15_000 });
  await dentist.reload();
  await expect(dentist.getByLabel("Subjective", { exact: true })).toHaveValue("Patient reports sensitivity on the upper left.");
  expect((await encounter(dentist, ids.e1)).notes?.find((n) => n.section === "Subjective")?.body).toBe("Patient reports sensitivity on the upper left.");
});

test("[S05.0030] 4.03 once the history sections are addressed the encounter is finalized; it is read-only and is extended only by an addendum", async () => {
  await confirmAll(dentist, ids.e1);
  const fin = await call(dentist, "post", `/api/encounters/${ids.e1}/finalize`, { rowVersion: (await encounter(dentist, ids.e1)).rowVersion });
  expect(fin.status, JSON.stringify(fin.body)).toBe(200);
  expect((await encounter(dentist, ids.e1)).status).toBe("Finalized");
  await dentist.goto(`/patients/${ids.alice}/clinical/${ids.e1}`);
  await expect(dentist.getByLabel("Subjective", { exact: true })).toHaveCount(0);                     // the note is shown as text, no box
  await expect(dentist.getByText("Patient reports sensitivity on the upper left.")).toBeVisible();
  const add = await call(dentist, "post", `/api/encounters/${ids.e1}/addenda`, { text: "Sensitivity confirmed on cold test.", section: "Subjective" }, { "Idempotency-Key": "chain-s5-e1-addendum" });
  expect(add.status, JSON.stringify(add.body)).toBeLessThan(300);
  const after = await encounter(dentist, ids.e1);
  expect(after.addenda.map((a) => a.text)).toEqual(["Sensitivity confirmed on cold test."]);
  expect(after.notes?.find((n) => n.section === "Subjective")?.body).toBe("Patient reports sensitivity on the upper left.");   // the original is untouched
});

test("[S05.0040] 4.04 editing the finalized note, adding an entry and clearing a section review are each refused", async () => {
  const rv = (await encounter(dentist, ids.e1)).rowVersion;
  const note = await call(dentist, "put", `/api/encounters/${ids.e1}/notes/Subjective`, { body: "Changed after finalizing", rowVersion: rv });
  const entry = await call(dentist, "post", `/api/encounters/${ids.e1}/entries`, { kind: "Allergy", name: "Added later", rowVersion: rv });
  const review = await call(dentist, "post", `/api/encounters/${ids.e1}/sections/Allergy/clear-review`, { rowVersion: rv });
  expect([note, entry, review].map((r) => [r.status, r.body.error])).toEqual([[409, "encounter_finalized"], [409, "encounter_finalized"], [409, "encounter_finalized"]]);
  expect((await encounter(dentist, ids.e1)).notes?.find((n) => n.section === "Subjective")?.body).toBe("Patient reports sensitivity on the upper left.");
});

test("[S05.0050] 4.05 a template fills its sections and stays editable; a required section blocks signing until it is written; a signed note is locked", async () => {
  const tpl = await call(dentist, "post", "/api/clinical/templates", { name: "R05 recall exam", description: "Chain template",
    sections: [{ section: "Assessment", required: true, starterText: "" }, { section: "Plan", required: false, starterText: "Recall in six months." }] });
  expect(tpl.status, JSON.stringify(tpl.body)).toBeLessThan(300);
  ids.e2 = await startEncounter(dentist, "e2");
  const applied = await call(dentist, "post", `/api/encounters/${ids.e2}/template`, { templateId: tpl.body.id, rowVersion: (await encounter(dentist, ids.e2)).rowVersion });
  expect(applied.status, JSON.stringify(applied.body)).toBe(200);
  const filled = await encounter(dentist, ids.e2);
  expect(filled.notes?.find((n) => n.section === "Plan")?.body).toBe("Recall in six months.");
  expect(filled.notes?.find((n) => n.section === "Assessment")?.required).toBe(true);
  const edited = await call(dentist, "put", `/api/encounters/${ids.e2}/notes/Plan`, { body: "Recall in six months; fluoride varnish.", rowVersion: filled.rowVersion });
  expect(edited.status, "still editable before signing").toBe(200);
  await confirmAll(dentist, ids.e2);
  const early = await call(dentist, "post", `/api/encounters/${ids.e2}/sign`, { rowVersion: (await encounter(dentist, ids.e2)).rowVersion });
  expect([early.status, early.body.error]).toEqual([409, "documentation_incomplete"]);
  expect(String(early.body.message)).toContain("Assessment");
  expect((await call(dentist, "put", `/api/encounters/${ids.e2}/notes/Assessment`, { body: "Early caries on 14.", rowVersion: (await encounter(dentist, ids.e2)).rowVersion })).status).toBe(200);
  const signed = await call(dentist, "post", `/api/encounters/${ids.e2}/sign`, { rowVersion: (await encounter(dentist, ids.e2)).rowVersion });
  expect(signed.status, JSON.stringify(signed.body)).toBe(200);
  expect((await encounter(dentist, ids.e2)).isSigned).toBe(true);
  const locked = await call(dentist, "put", `/api/encounters/${ids.e2}/notes/Plan`, { body: "After signing", rowVersion: (await encounter(dentist, ids.e2)).rowVersion });
  expect([locked.status, locked.body.error]).toEqual([409, "encounter_signed"]);
});

test("[S05.0060] 4.06 an alert and a clearance are saved and shown on the patient; the alert needs its source, resolving needs a reason, a clearance resolves only once received and with a reason", async () => {
  const noSource = await call(dentist, "post", `/api/patients/${ids.alice}/safety/alerts`, { category: "Anticoagulant", title: "Anticoagulant therapy", severity: "High" });
  expect([noSource.status, noSource.body.error]).toEqual([400, "source_required"]);
  const alert = await call(dentist, "post", `/api/patients/${ids.alice}/safety/alerts`, { category: "Anticoagulant", title: "Anticoagulant therapy", severity: "High", detail: "Warfarin", sourceNote: "Cardiology letter" });
  expect(alert.status, JSON.stringify(alert.body)).toBeLessThan(300);
  const active = (await safety(dentist)).entries.find((e) => e.origin === "Alert" && e.title === "Anticoagulant therapy")!;
  ids.alert = active.id;
  await dentist.goto(`/patients/${ids.alice}/safety`);
  await expect(dentist.getByText("Anticoagulant therapy").first()).toBeVisible();
  await expect(banner(dentist)).toContainText("1 active alert (highest: High)");
  const ack = await call(hygienist, "post", `/api/safety/alerts/${ids.alert}/acknowledge`, { revision: active.revision });
  expect(ack.status, JSON.stringify(ack.body)).toBe(200);
  const noReason = await call(dentist, "post", `/api/safety/alerts/${ids.alert}/resolve`, { rowVersion: active.rowVersion });
  expect([noReason.status, noReason.body.error]).toEqual([400, "reason_required"]);
  const resolved = await call(dentist, "post", `/api/safety/alerts/${ids.alert}/resolve`, { reason: "Warfarin stopped by cardiology", rowVersion: active.rowVersion });
  expect(resolved.status, JSON.stringify(resolved.body)).toBe(200);

  const clr = await call(dentist, "post", `/api/patients/${ids.alice}/safety/clearances`, { kind: "Medical", reason: "Cardiac clearance before extraction", requestedFrom: "Dr. Patel" });
  expect(clr.status, JSON.stringify(clr.body)).toBeLessThan(300);
  const requested = (await safety(dentist)).clearances.find((c) => c.status === "Requested")!;
  ids.clearance = requested.id;
  const early = await call(dentist, "post", `/api/safety/clearances/${ids.clearance}/resolve`, { reason: "Assumed", rowVersion: requested.rowVersion });
  expect([early.status, early.body.error]).toEqual([409, "clearance_not_received"]);
  expect((await call(dentist, "post", `/api/safety/clearances/${ids.clearance}/receive`, { note: "Letter received by fax", rowVersion: requested.rowVersion })).status).toBe(200);
  const received = (await safety(dentist)).clearances.find((c) => c.id === ids.clearance)!;
  const noClrReason = await call(dentist, "post", `/api/safety/clearances/${ids.clearance}/resolve`, { rowVersion: received.rowVersion });
  expect(noClrReason.status).toBe(400);
  expect((await call(dentist, "post", `/api/safety/clearances/${ids.clearance}/resolve`, { reason: "Cleared for treatment", rowVersion: received.rowVersion })).status).toBe(200);
  expect((await safety(dentist)).clearances.find((c) => c.id === ids.clearance)?.status).toBe("Resolved");
});

test("[S05.0070] 4.08 hygienist1 starts an encounter and saves a progress note, as the matrix allows", async () => {
  ids.h1 = await startEncounter(hygienist, "h1");
  const r = await call(hygienist, "put", `/api/encounters/${ids.h1}/notes/Progress`, { body: "Scaling done; good home care.", rowVersion: (await encounter(hygienist, ids.h1)).rowVersion });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  expect((await encounter(dentist, ids.h1)).notes?.find((n) => n.section === "Progress")?.body).toBe("Scaling done; good home care.");
});

test("[S05.0080] Step 113 hygienist1 resolves an alert; it leaves Active and the banner no longer counts it", async () => {
  const add = await call(dentist, "post", `/api/patients/${ids.alice}/safety/alerts`, { category: "Custom", title: "Hygiene test alert", severity: "Low", sourceNote: "Chair-side observation" });
  expect(add.status, JSON.stringify(add.body)).toBeLessThan(300);
  const entry = (await safety(hygienist)).entries.find((e) => e.title === "Hygiene test alert")!;
  ids.hygieneAlert = entry.id;
  const r = await call(hygienist, "post", `/api/safety/alerts/${entry.id}/resolve`, { reason: "Checked at the hygiene visit", rowVersion: entry.rowVersion });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const seen = await safety(dentist);
  expect(seen.entries.some((e) => e.id === entry.id)).toBe(false);
  expect(seen.summary.activeAlertCount).toBe(0);
  await dentist.goto(`/patients/${ids.alice}/safety`);
  await expect(banner(dentist)).not.toContainText("active alert");
});

test("[S05.0090] Step 114 a resolved alert shows who resolved it and why; an urgent message's unread notice clears once the message is opened", async () => {
  const resolved = (await safety(dentist)).resolved.find((e) => e.id === ids.hygieneAlert)!;
  expect([resolved.resolvedByName, resolved.resolutionReason]).toEqual(["R05 hygienist1", "Checked at the hygiene visit"]);
  const history = await (await get<{ versions: unknown[] }>(dentist, `/api/safety/alerts/${ids.hygieneAlert}/history`)).versions;
  expect(history.length).toBeGreaterThanOrEqual(2);
  await hygienist.request.post("/api/notifications/read-all", { headers: { "X-CSRF-Token": (await (await hygienist.request.get("/api/auth/csrf-token")).json()).token } });
  const sent = await call(dentist, "post", "/api/messages", { recipientUserIds: [ids.hygienistUser], subject: "Alice: anticoagulant stopped", body: "Please review before the next visit.", priority: "Urgent" },
    { "Idempotency-Key": "chain-s5-urgent-message" });
  expect(sent.status, JSON.stringify(sent.body)).toBe(201);
  const messageId = (sent.body.message as { id: string }).id;
  expect((await get<{ unread: number; unreadUrgent: number }>(hygienist, "/api/notifications/summary")).unreadUrgent).toBe(1);
  await hygienist.goto(`/messages/${messageId}`);
  await expect(hygienist.getByText("Please review before the next visit.")).toBeVisible();
  await expect.poll(async () => (await get<{ unread: number }>(hygienist, "/api/notifications/summary")).unread).toBe(0);
});

test("[S05.0100] Step 115 hygienist1 reopens and resolves the dentist's alert as the matrix allows; both lines are in its history with who and why", async () => {
  const before = (await (await get<{ versions: unknown[] }>(dentist, `/api/safety/alerts/${ids.alert}/history`)).versions).length;
  const resolved = (await safety(hygienist)).resolved.find((e) => e.id === ids.alert)!;
  const reopened = await call(hygienist, "post", `/api/safety/alerts/${ids.alert}/reopen`, { reason: "Patient restarted warfarin", rowVersion: resolved.rowVersion });
  expect(reopened.status, JSON.stringify(reopened.body)).toBe(200);
  const active = (await safety(hygienist)).entries.find((e) => e.id === ids.alert)!;
  expect(active.status).toBe("Active");
  const again = await call(hygienist, "post", `/api/safety/alerts/${ids.alert}/resolve`, { reason: "Stopped again, confirmed by phone", rowVersion: active.rowVersion });
  expect(again.status, JSON.stringify(again.body)).toBe(200);
  const history = JSON.stringify(await (await get<{ versions: unknown[] }>(dentist, `/api/safety/alerts/${ids.alert}/history`)).versions);
  expect(JSON.parse(history).length).toBe(before + 2);
  for (const text of ["Patient restarted warfarin", "Stopped again, confirmed by phone", "Warfarin stopped by cardiology"]) expect(history).toContain(text);
});

test("[S05.0110] Step 136-138 for Daniel (no diagnosis, no encounter) the plan and diagnosis forms are unavailable with the reason; the Clinical tab shows its four cards", async () => {
  await dentist.goto(`/patients/${ids.daniel}/treatment-plan`);
  await dentist.getByRole("button", { name: "Create a treatment plan" }).click();
  await expect(panel(dentist).getByLabel("Procedure")).toHaveCount(0);                                 // no item fields without a diagnosis
  await expect(dentist.getByText(/This patient has no current diagnosis\./)).toBeVisible();
  await dentist.goto(`/patients/${ids.daniel}/diagnoses`);
  await expect(dentist.getByText(/This patient has no encounter yet, and a diagnosis is recorded for an encounter\./)).toBeVisible();
  await expect(dentist.getByRole("button", { name: "Record a diagnosis" })).toHaveCount(0);
  await dentist.goto(`/patients/${ids.daniel}/clinical`);
  for (const card of ["Medical history", "Dental history", "Allergies", "Medications"]) await expect(sectionOf(dentist, card).first(), card).toBeVisible();
});

test("[S05.0120] L334 an encounter is documented and finalized; an allergy matching a live one adds nothing and names the existing item with its status (F-084)", async () => {
  ids.e3 = await startEncounter(dentist, "e3");
  const add = async (name: string) => call(dentist, "post", `/api/encounters/${ids.e3}/entries`, { kind: "Allergy", name, rowVersion: (await encounter(dentist, ids.e3)).rowVersion });
  const before = live(await chart("Allergy")).length;
  const activeMatch = await add("  penicillin ");
  const penicillin = live(await chart("Allergy")).find((i) => i.name === "Penicillin")!;
  expect([activeMatch.status, activeMatch.body.error, activeMatch.body.existingItem]).toEqual([409, "duplicate_item", { id: penicillin.id, kind: "Allergy", status: "Active" }]);
  expect((await add("Latex")).status).toBe(200);
  const latex = live(await chart("Allergy")).find((i) => i.name === "Latex")!;
  expect((await call(dentist, "post", `/api/clinical-record/items/${latex.id}/status`, { status: "Resolved", rowVersion: latex.rowVersion, reason: "Tested negative", encounterId: ids.e3 })).status).toBe(200);
  const resolvedMatch = await add("LATEX");
  expect([resolvedMatch.status, resolvedMatch.body.error, (resolvedMatch.body.existingItem as { status: string }).status]).toEqual([409, "duplicate_item", "Resolved"]);
  expect(live(await chart("Allergy")).length, "only Latex was added").toBe(before + 1);
  await confirmAll(dentist, ids.e3);
  expect((await call(dentist, "post", `/api/encounters/${ids.e3}/finalize`, { rowVersion: (await encounter(dentist, ids.e3)).rowVersion })).status).toBe(200);
});

test("[S05.0130] L343 a medication added in an encounter is on the chart, the Safety tab and the banner without a reload; reviewed sections leave 'Not established'; a finalized note is refused and the addendum works (F-085, F-086)", async () => {
  await dentist.goto(`/patients/${ids.alice}/clinical`);
  await dentist.getByRole("button", { name: "Start an encounter" }).click();
  await expect(dentist.getByRole("heading", { name: /^Encounter on/ })).toBeVisible();
  ids.e4 = dentist.url().split("/").pop()!;
  await addInEncounter(dentist, "Medications", "medication", { Name: "Metformin", Dose: "500 mg", Frequency: "Twice daily" });
  await expect(banner(dentist)).toContainText("2 current medications");
  const loads: string[] = [];
  dentist.on("load", () => loads.push(dentist.url()));
  await banner(dentist).getByRole("link", { name: "Open safety details" }).click();
  await expect(dentist.getByRole("main").getByText("Metformin").first()).toBeVisible();
  expect(loads).toEqual([]);
  expect(live(await chart("Medication")).map((i) => i.name).sort()).toEqual(["Lisinopril", "Metformin"]);

  const none = await call(dentist, "post", `/api/encounters/${ids.e4}/sections/Allergy/none-reported`, { rowVersion: (await encounter(dentist, ids.e4)).rowVersion });
  expect([none.status, none.body.error]).toEqual([409, "section_has_active_items"]);           // 'None reported' is not offered while an allergy is active
  await confirmAll(dentist, ids.e4);
  const gaps = (await safety(dentist)).gaps.map((g) => g.section);
  for (const kind of ["MedicalHistory", "DentalHistory", "Allergy", "Medication"]) expect(gaps, kind).not.toContain(kind);
  await dentist.goto(`/patients/${ids.alice}/safety`);
  await expect(dentist.getByRole("heading", { name: "Not established" })).toHaveCount(0);

  expect((await call(dentist, "post", `/api/encounters/${ids.e4}/finalize`, { rowVersion: (await encounter(dentist, ids.e4)).rowVersion })).status).toBe(200);
  const refused = await call(dentist, "put", `/api/encounters/${ids.e4}/notes/Plan`, { body: "After finalizing", rowVersion: (await encounter(dentist, ids.e4)).rowVersion });
  expect([refused.status, refused.body.error]).toEqual([409, "encounter_finalized"]);
  const addendum = await call(dentist, "post", `/api/encounters/${ids.e4}/addenda`, { text: "Metformin started by the GP." }, { "Idempotency-Key": "chain-s5-e4-addendum" });
  expect(addendum.status, JSON.stringify(addendum.body)).toBeLessThan(300);
});

test("[S05.0140] L612 hygienist1's Safety tab offers alerts and clearances and no billing; the encounter's medication change stays recorded in that encounter after a later change (F-111)", async () => {
  await hygienist.goto(`/patients/${ids.alice}/safety`);
  // ALV-N037: Safety has the sub-tabs Alerts (the default) and Clearances; ALV-N039: the workspace's top row is a tablist of tabs
  await expect(hygienist.getByRole("tab", { name: /^Alerts \(\d+ active\)$/ })).toHaveAttribute("aria-selected", "true");
  await expect(hygienist.getByRole("button", { name: "Add an alert" })).toBeVisible();
  await hygienist.getByRole("tab", { name: /^Clearances \(\d+ open\)$/ }).click();
  await expect(hygienist.getByRole("button", { name: "Request a clearance" })).toBeVisible();
  await expect(hygienist.getByRole("tablist", { name: "Patient workspace sections" }).getByRole("tab", { name: "Billing", exact: true })).toHaveCount(0);

  const recorded = (await encounter(dentist, ids.e4)).sections.find((s) => s.kind === "Medication")!.recordedHere ?? [];
  const metformin = live(await chart("Medication")).find((i) => i.name === "Metformin")!;
  expect(recorded.map((r) => [r.itemId, r.changeType, r.name])).toEqual([[metformin.id, "Added", "Metformin"]]);
  const changed = await call(dentist, "put", `/api/clinical-record/items/${metformin.id}`, { name: "Metformin", dose: "1000 mg", frequency: "Twice daily", rowVersion: metformin.rowVersion, reason: "GP increased the dose" });
  expect(changed.status, JSON.stringify(changed.body)).toBe(200);
  const after = (await encounter(dentist, ids.e4)).sections.find((s) => s.kind === "Medication")!.recordedHere ?? [];
  expect(after, "the finalized encounter's provenance never changes").toEqual(recorded);
  const history = JSON.stringify(await get<unknown>(dentist, `/api/clinical-record/items/${metformin.id}/history`));
  expect(history).toContain(ids.e4);                                                                    // the version made in E4 carries that encounter's id
});
