import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { test, expect } from "./harness";   // G9 R01: every step runs under the 14.e / 14.f checks
import type { Page } from "@playwright/test";
import { ADMIN, ADMIN_PASSWORD, call, signIn } from "./stage3-support";
import { R05_PASSWORD } from "./r05Accounts";
import { searchPatients } from "./patientSearch";

// ALV-N028 G9: stage 8 - prescriptions (R05 6.07-6.09, steps 148-150, raw-log L581; manifest S08.0010 to S08.0050). Runs after stage 7 on Alice Anderson (born 1985-03-14,
// penicillin allergy from stage 5). dentist1 prescribes; frontdesk1 and hygienist1 are refused; the six R05 logins are compared with the permission matrix. The printed PDF's text is
// read with PdfPig (the library the API tests use, from the local NuGet cache) through `dotnet fsi`; nothing is installed.

test.describe.configure({ mode: "serial" });

type Draft = { id: string; rowVersion: string; supersedesPrescriptionId: string | null };
type Rx = { id: string; medication: string; doseValue: number; status: string; allergyOutcome: string; reviewNote: string | null; prescribedByName: string | null;
  supersededByPrescriptionId: string | null; events: { eventType: string; reason: string | null; actorName: string | null; occurredAtUtc: string }[] };
type Check = { safety: { assessment: { outcome: string; message: string }; reviewRequired: boolean }; canFinalize: boolean };

const pages: Record<string, Page> = {};
const ids: Record<string, string> = {};
const R05 = ["frontdesk1", "dentist1", "hygienist1", "assistant1", "billing1", "manager1"] as const;
const BORN = "14 Mar 1985";

const get = async <T>(page: Page, url: string) => (await (await page.request.get(url)).json()) as T;
const records = async () => (await get<{ prescriptions: Rx[] }>(pages.dentist1, `/api/patients/${ids.alice}/prescription-records`)).prescriptions;
const rx = async (id: string) => (await records()).find((r) => r.id === id)!;
const entry = (medication: string, dose: number, extra: Record<string, unknown> = {}) => ({ medication, doseValue: dose, doseUnit: "mg", frequency: "Three times daily",
  instructions: "Take one with food until finished.", quantityValue: 21, quantityUnit: "capsule", refills: 0, ...extra });

async function draft(key: string, medication: string, dose: number): Promise<Draft> {
  const r = await call(pages.dentist1, "post", `/api/patients/${ids.alice}/prescription-drafts`, { idempotencyKey: `chain-s8-${key}`, ...entry(medication, dose) });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return (r.body as { draft: Draft }).draft;
}
const finalize = async (d: Draft) => call(pages.dentist1, "post", `/api/prescription-drafts/${d.id}/finalize`, { rowVersion: (await get<{ draft: Draft }>(pages.dentist1, `/api/prescription-drafts/${d.id}`)).draft.rowVersion });
const issue = (id: string, kind: string, key: string) => call(pages.dentist1, "post", `/api/prescriptions/${id}/issues`, { kind, idempotencyKey: `chain-s8-${key}` });

/** The PDF's text through PdfPig (ContentOrderTextExtractor, as the API tests read it) and its page count. */
function pdfText(pdf: Buffer, name: string): { pages: number; text: string } {
  const root = process.env.NUGET_PACKAGES ?? path.join(homedir(), ".nuget", "packages");
  const versions = existsSync(path.join(root, "pdfpig")) ? readdirSync(path.join(root, "pdfpig")).sort() : [];
  expect(versions.length, "PdfPig is in the local NuGet cache (restored by the API test project)").toBeGreaterThan(0);
  const lib = path.join(root, "pdfpig", versions.at(-1)!, "lib", "net8.0").replaceAll("\\", "/");
  const file = test.info().outputPath(`${name}.pdf`);
  const script = test.info().outputPath("pdftext.fsx");
  writeFileSync(file, pdf);
  writeFileSync(script, [...["Core", "Tokens", "Tokenization", "Fonts", "", "DocumentLayoutAnalysis"].map((n) => `#r @"${lib}/UglyToad.PdfPig${n ? `.${n}` : ""}.dll"`),
    "let doc = UglyToad.PdfPig.PdfDocument.Open(System.IO.File.ReadAllBytes fsi.CommandLineArgs.[1])",
    "printfn \"PAGES %d\" doc.NumberOfPages",
    "for p in doc.GetPages() do printfn \"%s\" (UglyToad.PdfPig.DocumentLayoutAnalysis.TextExtractor.ContentOrderTextExtractor.GetText p)", ""].join("\n"));
  const out = execFileSync("dotnet", ["fsi", script, file], { encoding: "utf8", timeout: 120_000 });
  const pagesLine = /PAGES (\d+)/.exec(out);
  expect(pagesLine, out).toBeTruthy();
  return { pages: Number(pagesLine![1]), text: out.slice(pagesLine!.index + pagesLine![0].length) };
}

test.beforeAll(async ({ browser }) => {
  for (const login of R05) {
    pages[login] = await (await browser.newContext()).newPage();
    await signIn(pages[login], login, R05_PASSWORD);
  }
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, ADMIN, ADMIN_PASSWORD);
  type P = { id: string; firstName: string; lastName: string; dateOfBirth: string };
  const found = await searchPatients<P>(admin, "Alice");
  const alice = found.find((p) => p.firstName === "Alice" && p.lastName === "Anderson");
  expect(alice?.dateOfBirth, "Alice is registered, born 1985-03-14").toMatch(/^1985-03-14/);
  ids.alice = alice!.id;
  await admin.context().close();
});

test("[S08.0010] 6.07 penicillin for a penicillin-allergic patient shows the recorded-name match and needs the prescriber's own reason; a no-match result is never presented as a verdict", async () => {
  const pen = await draft("penicillin", "Penicillin V Potassium", 500);
  ids.penDraft = pen.id;
  const check = (await call(pages.dentist1, "post", `/api/prescription-drafts/${pen.id}/check`, {})).body as Check;
  expect([check.safety.assessment.outcome, check.safety.reviewRequired, check.canFinalize]).toEqual(["RecordedAllergyMatch", true, false]);
  const before = (await records()).length;
  const refused = await finalize(pen);
  expect([refused.status, refused.body.error]).toEqual([409, "allergy_review_required"]);
  expect((await records()).length, "nothing was recorded").toBe(before);
  const current = (await get<{ draft: Draft }>(pages.dentist1, `/api/prescription-drafts/${pen.id}`)).draft;
  expect((await call(pages.dentist1, "put", `/api/prescription-drafts/${pen.id}`, { ...entry("Penicillin V Potassium", 500), reviewNote: "Childhood rash, tolerated since; discussed today.", rowVersion: current.rowVersion })).status).toBe(200);
  const done = await finalize(pen);
  expect(done.status, JSON.stringify(done.body)).toBe(200);
  const saved = (done.body as { record: Rx }).record;
  ids.penicillin = saved.id;
  expect([saved.allergyOutcome, saved.reviewNote]).toEqual(["RecordedAllergyMatch", "Childhood rash, tolerated since; discussed today."]);

  await pages.dentist1.goto(`/patients/${ids.alice}/prescriptions`);                                       // ALV-N042: the one Prescriptions page
  await expect(pages.dentist1.locator('li.alv-rx__item[data-status="Active"]').filter({ hasText: "Penicillin V Potassium" })).toContainText("matched a recorded allergy (Penicillin); the prescriber reviewed it");

  const ibu = await draft("ibuprofen-check", "Ibuprofen", 200);
  const noMatch = (await call(pages.dentist1, "post", `/api/prescription-drafts/${ibu.id}/check`, {})).body as Check;
  expect(noMatch.safety.assessment.outcome).not.toBe("RecordedAllergyMatch");
  expect(noMatch.safety.assessment.message).not.toMatch(/\b(is safe|safe to|compatible|approved|is cleared|cleared for)\b/i);
  const current2 = (await get<{ draft: Draft }>(pages.dentist1, `/api/prescription-drafts/${ibu.id}`)).draft;
  expect((await call(pages.dentist1, "post", `/api/prescription-drafts/${ibu.id}/discard`, { rowVersion: current2.rowVersion, reason: "Check only" })).status).toBe(200);
});

test("[S08.0020] 6.08 draft, finalize, print, amend, cancel and discontinue each record who and when; a cancelled or discontinued prescription never prints as active", async () => {
  const amox = await draft("amoxicillin", "Amoxicillin", 500);
  const fin = await finalize(amox);
  expect(fin.status, JSON.stringify(fin.body)).toBe(200);
  ids.amoxicillin = (fin.body as { record: Rx }).record.id;
  const printed = await issue(ids.amoxicillin, "Print", "print-1");
  expect(printed.status, JSON.stringify(printed.body)).toBe(201);

  const amend = await call(pages.dentist1, "post", `/api/prescriptions/${ids.amoxicillin}/amend`, { idempotencyKey: "chain-s8-amend" });
  expect(amend.status, JSON.stringify(amend.body)).toBe(200);
  const amendDraft = (amend.body as { draft: Draft }).draft;
  expect(amendDraft.supersedesPrescriptionId).toBe(ids.amoxicillin);
  expect((await rx(ids.amoxicillin)).status, "the original stays active until the amendment is finalized").toBe("Active");
  expect((await call(pages.dentist1, "put", `/api/prescription-drafts/${amendDraft.id}`, { ...entry("Amoxicillin", 250), rowVersion: amendDraft.rowVersion })).status).toBe(200);
  const amended = await finalize(amendDraft);
  expect(amended.status, JSON.stringify(amended.body)).toBe(200);
  ids.amended = (amended.body as { record: Rx }).record.id;

  const cancelNoReason = await call(pages.dentist1, "post", `/api/prescriptions/${ids.penicillin}/cancel`, {});
  expect(cancelNoReason.status).toBe(400);
  expect((await call(pages.dentist1, "post", `/api/prescriptions/${ids.penicillin}/cancel`, { reason: "Entered for the wrong visit." })).status).toBe(200);
  const ibu = await draft("ibuprofen", "Ibuprofen", 200);
  const ibuDone = await finalize(ibu);
  expect(ibuDone.status, JSON.stringify(ibuDone.body)).toBe(200);
  ids.ibuprofen = (ibuDone.body as { record: Rx }).record.id;
  expect((await call(pages.dentist1, "post", `/api/prescriptions/${ids.ibuprofen}/discontinue`, { reason: "Stopped after stomach upset." })).status).toBe(200);

  const all = await records();
  const by = (id: string) => all.find((r) => r.id === id)!;
  expect([by(ids.amoxicillin).status, by(ids.amended).status, by(ids.penicillin).status, by(ids.ibuprofen).status]).toEqual(["Superseded", "Active", "Cancelled", "Discontinued"]);
  for (const r of [by(ids.amoxicillin), by(ids.penicillin), by(ids.ibuprofen)])
    for (const e of r.events) expect([e.eventType, e.actorName, Number.isNaN(Date.parse(e.occurredAtUtc))], `${r.medication} ${e.eventType}`).toEqual([e.eventType, "R05 dentist1", false]);
  expect(by(ids.penicillin).events.at(-1)).toMatchObject({ eventType: "Cancelled", reason: "Entered for the wrong visit." });
  expect(by(ids.ibuprofen).events.at(-1)).toMatchObject({ eventType: "Discontinued", reason: "Stopped after stomach upset." });

  for (const id of [ids.penicillin, ids.ibuprofen, ids.amoxicillin]) {
    const refused = await issue(id, "Print", `print-ended-${id.slice(0, 8)}`);
    expect([refused.status, refused.body.error], "an ended prescription never prints to dispense").toEqual([409, "prescription_not_active"]);
  }
  expect((await issue(ids.penicillin, "RecordCopy", "copy-penicillin")).status, "a record copy is allowed").toBe(201);
  await pages.dentist1.goto(`/patients/${ids.alice}/prescriptions`);                                       // ALV-N042: the one Prescriptions page
  const cancelled = pages.dentist1.locator('li.alv-rx__item[data-status="Cancelled"]').filter({ hasText: "Penicillin V Potassium" });
  await expect(cancelled).toContainText("Cancelled: it should not be taken or dispensed");
  await expect(cancelled.getByRole("button", { name: "Print Penicillin V Potassium (PDF)" })).toHaveCount(0);
});

test("[S08.0030] 6.09 frontdesk1 and hygienist1 are refused when they try to prescribe", async () => {
  for (const login of ["frontdesk1", "hygienist1"]) {
    const r = await call(pages[login], "post", `/api/patients/${ids.alice}/prescription-drafts`, { idempotencyKey: `chain-s8-refused-${login}`, ...entry("Amoxicillin", 500) });
    expect(r.status, login).toBe(403);
  }
});

test("[S08.0040] Step 148-150 each R05 login's prescription permissions equal what the server answers", async () => {
  const matrix: Record<string, unknown> = {};
  for (const login of R05) {
    const perms = (await get<{ permissions: string[] }>(pages[login], "/api/auth/permissions")).permissions;
    const view = (await pages[login].request.get(`/api/patients/${ids.alice}/prescription-records`)).status();
    const write = (await call(pages[login], "post", `/api/patients/${ids.alice}/prescription-drafts`, {})).status;                 // an empty body: 400 when allowed, 403 when not
    expect([view === 200, write !== 403], `${login}: view/manage`).toEqual([perms.includes("ViewPrescriptions"), perms.includes("ManagePrescriptions")]);
    matrix[login] = { view, write };
  }
  expect(matrix.dentist1).toEqual({ view: 200, write: 400 });
  test.info().annotations.push({ type: "matrix", description: JSON.stringify(matrix) });
});

test("[S08.0050] L581 the history records finalize and supersede; the printed copy has the correct date of birth on one sheet with no browser header or footer (F-107)", async () => {
  const original = await rx(ids.amoxicillin);
  expect(original.events.map((e) => e.eventType)).toEqual(["Finalized", "Superseded"]);
  expect(original.supersededByPrescriptionId).toBe(ids.amended);
  const issued = await issue(ids.amended, "Print", "print-amended");
  expect(issued.status, JSON.stringify(issued.body)).toBe(201);
  const pdf = await pages.dentist1.request.get(`/api/prescription-issues/${issued.body.id as string}/pdf`);
  expect([pdf.status(), pdf.headers()["content-type"]]).toEqual([200, "application/pdf"]);
  const body = await pdf.body();
  expect(body.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  const { pages: sheets, text } = pdfText(body, "amoxicillin-print");
  expect(sheets, "one sheet").toBe(1);
  expect(text).toContain(`Date of birth ${BORN}`);
  expect(text, "no day shift").not.toContain("13 Mar 1985");
  expect(text, "no browser header or footer").not.toMatch(/localhost|https?:\/\/|about:blank|\/patients\//i);
  expect(text).toContain("Amoxicillin");
});
