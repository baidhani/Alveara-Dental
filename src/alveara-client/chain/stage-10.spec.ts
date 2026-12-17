import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { test, expect } from "./harness";   // G9 R01: every step runs under the 14.e / 14.f checks
import type { Page } from "@playwright/test";
import { sqlServer } from "../e2e/support/sqlServer";
import { ADMIN, ADMIN_PASSWORD, call, clockNow, csrf, signIn } from "./stage3-support";
import { R05_PASSWORD } from "./r05Accounts";
import { searchPatients } from "./patientSearch";

// ALV-N028 G9: stage 10 - documents and storage (R05 8.01-8.12, steps 118-119, Q-5cl; manifest S10.0010 to S10.0140). Runs after stage 9, with the injected clock at 22:40 practice time on
// 2026-01-15. The R05 sample files are not in the repository, so equivalent synthetic files are made here (a real 1x1 PNG, a minimal PDF, a JPEG header, a 5 MB binary and the refused kinds), as the
// documents walkthroughs do. PD-24: clinical documents (Radiograph, Photo, Referral letter, Lab report, Other...) are imported and read by dentist1; manager1 (Office Manager) reads only non-clinical
// ones, so R05's manager1 edit/inactivate (8.06, 8.07) is done on a non-clinical document (an insurance card). The admin keeps settings and storage.
// 8.11 (owner order 2026-12-12): the API is stopped and restarted through the chain runner's control channel; the injected clock read before the stop is passed back through CHAIN_CLOCK_UTC, so the
// chain clock never moves backwards, and the restarted host's time is checked before anything else happens. The stored file is renamed while the API is stopped and restored at the end.

test.describe.configure({ mode: "serial" });

type FileSpec = { name: string; mimeType: string; buffer: Buffer };
type DocView = { id: string; categoryId: string; categoryName: string; documentDate: string; description: string | null; duplicateOfDocumentId: string | null; originalFileName: string;
  detectedType: string; typeVerified: boolean; sizeBytes: number; rowVersion: string; status: string; integrityStatus: string };
type Entry = { kind: string; id: string; title: string; categoryName: string; detectedType: string; sizeBytes: number | null; isInactive: boolean; document: DocView | null };
type Category = { id: string; code: string; name: string; classification: string };
type Report = { checked: number; ok: number; missing: number; corrupt: number; problems: { documentId: string; status: string }[] };

const pages: Record<string, Page> = {};
const ids: Record<string, string> = {};
const cats: Record<string, Category> = {};
const evidence: Record<string, unknown> = {};

const PNG_1X1 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const png = (salt = "") => Buffer.concat([PNG_1X1, Buffer.from(salt)]);
const pdf = (salt = "") => Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n${salt}`);
const jpeg = (salt = "") => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]), Buffer.from(salt), Buffer.from([0xff, 0xd9])]);
const program = () => { const b = Buffer.alloc(0x100); b.write("MZ"); b.writeUInt32LE(0x80, 0x3c); b.write("PE\0\0", 0x80, "binary"); return b; };
const XRAY = png("chain stage 10 xray");

const get = async <T>(page: Page, url: string) => (await (await page.request.get(url)).json()) as T;
const entries = async (page = pages.dentist1, query = "") => (await get<{ entries: Entry[] }>(page, `/api/patients/${ids.alice}/documents${query}`)).entries;
const titles = async (page = pages.dentist1, query = "") => (await entries(page, query)).filter((e) => e.kind === "Document").map((e) => e.title).sort();
const doc = async (id: string, page = pages.admin) => (await get<{ document: DocView; history: { kind: string }[]; statusChanges: { toStatus: string; reason: string | null }[] | null }>(page, `/api/documents/${id}`));
const audit = async (type: string) => (await get<{ eventType: string }[]>(pages.admin, "/api/auth/audit-log?take=1000")).filter((e) => e.eventType === type).length;

async function upload(page: Page, key: string, file: FileSpec, category: string, date = "2026-01-10", description = "", extra: Record<string, string> = {}) {
  const r = await page.request.post(`/api/patients/${ids.alice}/documents`, { headers: { "X-CSRF-Token": await csrf(page), "Idempotency-Key": `chain-s10-${key}` },
    multipart: { file, categoryId: cats[category].id, documentDate: date, description, ...extra } });
  return { status: r.status(), body: (await r.json().catch(() => ({}))) as { document?: DocView; error?: string; detail?: { documentId: string } } };
}
async function gotoDocuments(page: Page) {
  await page.goto(`/patients/${ids.alice}/documents`);
  await expect(page.getByRole("heading", { name: "Documents", exact: true })).toBeVisible();
  await expect(page.getByText("Loading documents…")).toHaveCount(0);
}
const rowOf = (page: Page, name: string) => page.getByRole("table", { name: "Documents" }).getByRole("row").filter({ hasText: name });

/** The chain runner's control channel (scripts/Invoke-AccumulatedChain.ps1): stops or starts ITS OWN API and answers with an acknowledgement. */
async function apiControl(action: "stop" | "start", body?: Record<string, string>): Promise<{ ok: boolean; detail: string; clockUtc?: string | null }> {
  const dir = process.env.CHAIN_API_CONTROL;
  expect(dir, "CHAIN_API_CONTROL is set by the chain runner").toBeTruthy();
  const ack = path.join(dir!, action === "stop" ? "stopped.ack" : "started.ack");
  if (fs.existsSync(ack)) fs.rmSync(ack);
  const request = path.join(dir!, `${action}.request`);                                                     // written whole, then renamed: the runner never reads a partial request
  fs.writeFileSync(`${request}.tmp`, body ? JSON.stringify(body) : new Date().toISOString());
  fs.renameSync(`${request}.tmp`, request);
  await expect.poll(() => fs.existsSync(ack), { timeout: 150_000, intervals: [250] }).toBe(true);
  const answer = JSON.parse(fs.readFileSync(ack, "utf8").replace(/^\uFEFF/, "")) as { ok: boolean; detail: string; clockUtc?: string | null };
  expect(answer.ok, answer.detail).toBe(true);
  return answer;
}

/** The stored file of a document: this run's storage folder (<data root>\Test-Data\Chain\<run id>), found by the document's blob id. */
function storedFile(documentId: string): string {
  const db = process.env.E2E_DB_NAME ?? "";
  expect(db, "E2E_DB_NAME must be the chain database").toMatch(/^AlveraChain_[0-9a-f]{32}$/);
  expect(documentId).toMatch(/^[0-9a-f-]{36}$/i);
  const blob = execFileSync("sqlcmd", ["-S", sqlServer, "-d", db, "-E", "-h", "-1", "-W", "-Q",
    `SET NOCOUNT ON; SELECT LOWER(REPLACE(CONVERT(varchar(36), BlobId), '-', '')) FROM Documents WHERE Id = '${documentId}'`], { encoding: "utf8" }).trim();
  expect(blob).toMatch(/^[0-9a-f]{32}$/);
  const runId = path.basename(process.env.CHAIN_OUT ?? "");
  const root = path.join(process.env.ALVERA_DATA_ROOT ?? "C:\\.alvera-data", "Test-Data", "Chain", runId);
  const found: string[] = [];
  const walk = (dir: string) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (e.name === blob) found.push(p); } };
  walk(root);
  expect(found, `the stored file of ${documentId} is in this run's folder`).toHaveLength(1);
  return found[0];
}

test.beforeAll(async ({ browser }) => {
  for (const login of ["dentist1", "manager1", "frontdesk1"]) {
    pages[login] = await (await browser.newContext()).newPage();
    await signIn(pages[login], login, R05_PASSWORD);
  }
  pages.admin = await (await browser.newContext()).newPage();
  await signIn(pages.admin, ADMIN, ADMIN_PASSWORD);
  type P = { id: string; firstName: string; lastName: string };
  const found = await searchPatients<P>(pages.admin, "Alice");
  ids.alice = found.find((p) => p.firstName === "Alice" && p.lastName === "Anderson")!.id;
  for (const c of (await get<{ categories: Category[] }>(pages.admin, "/api/document-categories")).categories) cats[c.name] = c;
  expect(await titles(pages.admin), "Alice has no imported document before stage 10").toEqual([]);
});

test("[S10.0010] 8.01 importing xray-sample.png with a category and date lists it and opens inline", async () => {
  const page = pages.dentist1;
  await gotoDocuments(page);
  await page.getByRole("button", { name: "Import a document" }).click();
  const form = page.getByRole("form", { name: "Import a document" });
  await form.getByLabel("File").setInputFiles({ name: "xray-sample.png", mimeType: "image/png", buffer: XRAY });
  await form.getByLabel("Category").selectOption({ label: "Radiograph" });
  await form.getByLabel("Date of document").fill("2026-01-12");
  await form.getByLabel("Description (optional)").fill("Bitewing, upper left");
  await form.getByRole("button", { name: "Import document" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Imported xray-sample.png" })).toBeVisible();
  await expect(rowOf(page, "xray-sample.png")).toContainText("Radiograph");
  const xray = (await entries()).find((e) => e.title === "xray-sample.png")!;
  ids.xray = xray.id;
  expect([xray.document!.categoryName, xray.document!.documentDate, xray.document!.detectedType, xray.document!.sizeBytes]).toEqual(["Radiograph", "2026-01-12", "png", XRAY.length]);
  const content = await page.request.get(`/api/documents/${ids.xray}/content`);
  expect([content.status(), content.headers()["content-type"], content.headers()["content-security-policy"]]).toEqual([200, "image/png", "sandbox"]);
  expect(content.headers()["content-disposition"] ?? "", "a PNG is shown inline").not.toMatch(/attachment/);
  expect(Buffer.compare(await content.body(), XRAY)).toBe(0);
});

test("[S10.0020] 8.02 an identical-bytes file (photo-sample.png) is flagged as a duplicate and added only on confirmation", async () => {
  const before = (await titles()).length;
  const warned = await upload(pages.dentist1, "photo", { name: "photo-sample.png", mimeType: "image/png", buffer: XRAY }, "Photo", "2026-01-12");
  expect([warned.status, warned.body.error, warned.body.detail?.documentId]).toEqual([409, "duplicate_document", ids.xray]);
  expect((await titles()).length, "nothing imported without confirmation").toBe(before);
  const added = await upload(pages.dentist1, "photo-confirmed", { name: "photo-sample.png", mimeType: "image/png", buffer: XRAY }, "Photo", "2026-01-12", "", { confirmDuplicateOf: ids.xray });
  expect(added.status, JSON.stringify(added.body)).toBe(201);
  ids.photo = added.body.document!.id;
  expect(added.body.document!.duplicateOfDocumentId).toBe(ids.xray);
});

test("[S10.0030] 8.03 referral-letter.pdf, lab-report.pdf and intraoral-sample.jpg are listed with type and size", async () => {
  const files: [string, string, FileSpec][] = [
    ["referral", "Referral letter", { name: "referral-letter.pdf", mimeType: "application/pdf", buffer: pdf("referral") }],
    ["lab", "Lab report", { name: "lab-report.pdf", mimeType: "application/pdf", buffer: pdf("lab report") }],
    ["intraoral", "Photo", { name: "intraoral-sample.jpg", mimeType: "image/jpeg", buffer: jpeg("intraoral") }],
  ];
  for (const [key, category, file] of files) {
    const r = await upload(pages.dentist1, key, file, category, "2026-01-13");
    expect(r.status, `${file.name}: ${JSON.stringify(r.body)}`).toBe(201);
    ids[key] = r.body.document!.id;
  }
  const list = await entries();
  for (const [, , file] of files) {
    const e = list.find((x) => x.title === file.name)!;
    expect([e.detectedType, e.sizeBytes], file.name).toEqual([file.name.endsWith(".pdf") ? "pdf" : "jpeg", file.buffer.length]);
  }
  await gotoDocuments(pages.dentist1);
  for (const [, , file] of files) await expect(rowOf(pages.dentist1, file.name)).toBeVisible();
});

test("[S10.0040] 8.04 each REFUSE-* file is refused with a reason and nothing is stored", async () => {
  const before = (await titles(pages.admin)).length;
  const stored = (await get<{ documents: number }>(pages.admin, "/api/document-storage")).documents;
  const imported = await audit("DocumentImported");
  const cases: [string, FileSpec, string[]][] = [
    ["exe", { name: "REFUSE-setup.exe", mimeType: "application/octet-stream", buffer: png("exe") }, ["file_type_blocked"]],
    ["html", { name: "REFUSE-page.html", mimeType: "text/html", buffer: Buffer.from("<html><body>x</body></html>") }, ["file_type_blocked"]],
    ["mismatch", { name: "REFUSE-scan.pdf", mimeType: "application/pdf", buffer: png("mismatch") }, ["file_type_mismatch"]],
    ["empty", { name: "REFUSE-empty.png", mimeType: "image/png", buffer: Buffer.alloc(0) }, ["file_empty"]],
    ["program", { name: "REFUSE-program.png", mimeType: "image/png", buffer: program() }, ["executable_content", "file_type_mismatch"]],
  ];
  const seen: Record<string, string> = {};
  for (const [key, file, codes] of cases) {
    const r = await upload(pages.dentist1, `refuse-${key}`, file, "Other", "2026-01-13");
    expect(r.status, `${file.name}: ${JSON.stringify(r.body)}`).toBeGreaterThanOrEqual(400);
    expect(codes, `${file.name} refused for a stated reason`).toContain(r.body.error);
    seen[file.name] = r.body.error!;
  }
  expect((await titles(pages.admin)).length, "nothing listed").toBe(before);
  expect((await get<{ documents: number }>(pages.admin, "/api/document-storage")).documents, "nothing stored").toBe(stored);
  expect(await audit("DocumentImported"), "no refusal left an import entry").toBe(imported);
  evidence.refusals = seen;
});

test("[S10.0050] 8.05 large-5MB.bin is accepted below the limit", async () => {
  test.setTimeout(90_000);
  const limit = (await get<{ maxUploadBytes: number }>(pages.admin, "/api/document-settings")).maxUploadBytes;
  const big = Buffer.alloc(5 * 1024 * 1024, 0x5a);
  expect(big.length).toBeLessThan(limit);
  const r = await upload(pages.dentist1, "large", { name: "large-5MB.bin", mimeType: "application/octet-stream", buffer: big }, "Other", "2026-01-13");
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  ids.large = r.body.document!.id;
  expect([r.body.document!.sizeBytes, r.body.document!.typeVerified]).toEqual([big.length, false]);
});

test("[S10.0060] 8.06 manager1 edits a non-clinical document's category, date and description; the change is saved and in its history (PD-24)", async () => {
  const card = await upload(pages.admin, "insurance", { name: "insurance-card.jpg", mimeType: "image/jpeg", buffer: jpeg("insurance card") }, "Insurance card", "2026-01-11", "Front of the card");
  expect(card.status, JSON.stringify(card.body)).toBe(201);
  ids.card = card.body.document!.id;
  const current = (await doc(ids.card, pages.manager1)).document;
  const edited = await call(pages.manager1, "put", `/api/documents/${ids.card}`, { categoryId: cats.Identification.id, documentDate: "2026-01-14", description: "Front and back of the card",
    rowVersion: current.rowVersion });
  expect(edited.status, JSON.stringify(edited.body)).toBe(200);
  const after = await doc(ids.card, pages.manager1);
  expect([after.document.categoryName, after.document.documentDate, after.document.description]).toEqual(["Identification", "2026-01-14", "Front and back of the card"]);
  expect(after.history.map((h) => h.kind).join(","), "the edit is in the history").toMatch(/Categori|Edit/);
  const stale = await call(pages.manager1, "put", `/api/documents/${ids.card}`, { categoryId: cats["Insurance card"].id, documentDate: "2026-01-14", description: "x", rowVersion: current.rowVersion });
  expect(stale.status, "an edit on an old version is refused").toBe(409);
});

test("[S10.0070] 8.07 inactivate then reactivate records both; nothing is deleted", async () => {
  const v = async () => (await doc(ids.card, pages.manager1)).document.rowVersion;
  const noReason = await call(pages.manager1, "post", `/api/documents/${ids.card}/inactivate`, { rowVersion: await v(), reason: "" });
  expect(noReason.status).toBe(400);
  const off = await call(pages.manager1, "post", `/api/documents/${ids.card}/inactivate`, { rowVersion: await v(), reason: "Card replaced by a newer one" });
  expect(off.status, JSON.stringify(off.body)).toBe(200);
  expect((await titles(pages.manager1)), "hidden from the library").not.toContain("insurance-card.jpg");
  expect((await entries(pages.manager1, "?includeInactive=true")).find((e) => e.id === ids.card)?.isInactive).toBe(true);
  const on = await call(pages.manager1, "post", `/api/documents/${ids.card}/reactivate`, { rowVersion: await v() });
  expect(on.status, JSON.stringify(on.body)).toBe(200);
  const after = await doc(ids.card, pages.manager1);
  expect(after.document.status).toBe("Active");
  // U-123 (fixed in the ALV-N028 preflight, owner approval 2026-12-13): both changes carry the same injected instant; they read in the order they were recorded
  // (the database's HistoryRecordSequence), the inactivation before the reactivation that undoes it, and neither is marked as of unknown order.
  expect((after.statusChanges ?? []).map((s) => [s.toStatus, s.reason])).toEqual([["Inactive", "Card replaced by a newer one"], ["Active", null]]);
  expect((after.statusChanges ?? []).map((s) => (s as { sameInstantOrderUnknown?: boolean }).sameInstantOrderUnknown)).toEqual([false, false]);
  expect((await get<{ documents: number }>(pages.admin, "/api/document-storage")).documents, "nothing deleted").toBeGreaterThanOrEqual(7);
});

test("[S10.0080] 8.08 thumbnails and the category, date and text filters combine correctly", async () => {
  const page = pages.dentist1;
  expect((await page.request.get(`/api/documents/${ids.xray}/thumbnail`)).status(), "a picture has a thumbnail").toBe(200);
  expect((await page.request.get(`/api/documents/${ids.referral}/thumbnail`)).status(), "a PDF is named in words").toBe(415);
  expect(await titles(page, `?categoryId=${cats.Radiograph.id}`)).toEqual(["xray-sample.png"]);
  expect(await titles(page, `?categoryId=${cats.Photo.id}`)).toEqual(["intraoral-sample.jpg", "photo-sample.png"]);
  expect(await titles(page, "?from=2026-01-13&to=2026-01-13")).toEqual(["intraoral-sample.jpg", "lab-report.pdf", "large-5MB.bin", "referral-letter.pdf"]);
  expect(await titles(page, `?categoryId=${cats.Photo.id}&from=2026-01-13&to=2026-01-13`)).toEqual(["intraoral-sample.jpg"]);
  expect(await titles(page, "?text=upper%20left")).toEqual(["xray-sample.png"]);
  expect(await titles(page, `?categoryId=${cats.Photo.id}&text=upper%20left`)).toEqual([]);
  const bad = await page.request.get(`/api/patients/${ids.alice}/documents?from=not-a-date`);
  expect(bad.status()).toBe(400);
});

test("[S10.0090] 8.09 a blocked type refuses the import, removing it allows it; built-in blocked types cannot be removed", async () => {
  test.setTimeout(90_000);
  const admin = pages.admin;
  const added = await call(admin, "post", "/api/document-settings/blocked-extensions", { extension: "bin" });
  expect([200, 201], JSON.stringify(added.body)).toContain(added.status);
  const file = { name: "large-5MB-again.bin", mimeType: "application/octet-stream", buffer: Buffer.alloc(5 * 1024 * 1024, 0x5b) };
  const refused = await upload(pages.dentist1, "bin-blocked", file, "Other", "2026-01-13");
  expect([refused.status, refused.body.error]).toEqual([400, "file_type_blocked"]);
  const removed = await call(admin, "delete", "/api/document-settings/blocked-extensions/bin");
  expect([200, 204], JSON.stringify(removed.body)).toContain(removed.status);
  const allowed = await upload(pages.dentist1, "bin-allowed", file, "Other", "2026-01-13");
  expect(allowed.status, JSON.stringify(allowed.body)).toBe(201);
  const builtIn = await call(admin, "delete", "/api/document-settings/blocked-extensions/exe");
  expect(builtIn.status, "a built-in blocked type cannot be removed").toBeGreaterThanOrEqual(400);
  const list = await get<{ extension: string; isBuiltIn: boolean }[] | { blockedExtensions: { extension: string; isBuiltIn: boolean }[] }>(admin, "/api/document-settings/blocked-extensions");
  const exts = Array.isArray(list) ? list : list.blockedExtensions;
  expect(exts.find((e) => e.extension === "exe")?.isBuiltIn).toBe(true);
  expect(exts.some((e) => e.extension === "bin")).toBe(false);
});

test("[S10.0100] 8.10 the storage check reports all Ok", async () => {
  const r = await call(pages.admin, "post", "/api/document-storage/check", {});
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const report = r.body as unknown as Report;
  expect([report.missing, report.corrupt, report.ok]).toEqual([0, 0, report.checked]);
  expect(report.checked).toBeGreaterThanOrEqual(8);
});

test("[S10.0110] 8.11 a stored file renamed while the API is stopped: after the restart (injected clock preserved) the check reports Missing, open is never served, the screen explains it; the file is restored", async () => {
  test.setTimeout(300_000);
  const before = (await clockNow(pages.admin)).utcNow;
  const file = storedFile(ids.xray);
  const parked = `${file}.parked`;
  const stopped = await apiControl("stop");
  evidence.stop = stopped.detail;
  fs.renameSync(file, parked);
  try {
    const started = await apiControl("start", { clockUtc: before });
    evidence.start = started.detail;
    expect(Date.parse(started.clockUtc ?? ""), "the runner started the host at the preserved instant").toBe(Date.parse(before));
    const after = await clockNow(pages.admin);
    expect(after.mode).toBe("injected");
    expect(Date.parse(after.utcNow), "the restarted host reports the preserved time: the chain clock never moved backwards").toBe(Date.parse(before));
    evidence.clock = { before, after: after.utcNow };

    const page = pages.dentist1;
    await gotoDocuments(page);                                                                            // not yet checked: the row still offers Open
    const popup = page.waitForEvent("popup", { timeout: 5_000 }).catch(() => null);
    await rowOf(page, "xray-sample.png").getByLabel("More actions for xray-sample.png").click();             // a picture's "Open in a new tab" is in its More menu
    await rowOf(page, "xray-sample.png").getByRole("button", { name: "Open xray-sample.png" }).click();
    await expect(page.getByText("xray-sample.png cannot be opened: its file is missing from storage. The record is intact. Ask the practice administrator to check document storage.")).toBeVisible();
    const tab = await popup;
    if (tab) { await tab.waitForEvent("close", { timeout: 10_000 }).catch(() => undefined); expect(tab.isClosed(), "the blank tab is closed, never left showing JSON").toBe(true); }

    const r = await call(pages.admin, "post", "/api/document-storage/check", {});
    expect(r.status).toBe(200);
    const report = r.body as unknown as Report;
    expect([report.missing, report.problems.map((p) => [p.documentId, p.status])]).toEqual([1, [[ids.xray, "Missing"]]]);
    const opened = await page.request.get(`/api/documents/${ids.xray}/content`);
    expect(opened.status()).toBe(404);
    const body = await opened.text();
    expect(JSON.parse(body).error).toBe("file_missing");
    expect(body, "no storage path is revealed").not.toMatch(/Storage|alvera-data|Chain/i);
    await gotoDocuments(page);
    const row = rowOf(page, "xray-sample.png");
    await expect(row).toContainText("File missing");
    await expect(row.getByRole("button", { name: /^(Open|Download|Preview) xray-sample\.png/ }), "no Preview, Open or Download for a missing file (F-130)").toHaveCount(0);
  } finally {
    if (fs.existsSync(parked)) fs.renameSync(parked, file);
  }
  const again = await call(pages.admin, "post", `/api/document-storage/documents/${ids.xray}/check`, {});
  expect([again.status, (again.body as { status?: string }).status]).toEqual([200, "Ok"]);
  expect((await pages.dentist1.request.get(`/api/documents/${ids.xray}/content`)).status()).toBe(200);
});

test("[S10.0120] 8.12 a signed form is listed as Signed form; editing the template later does not change the signed copy", async () => {
  const admin = pages.admin;
  const tpl = await call(admin, "post", "/api/forms/templates", { key: "chain-privacy", category: "Privacy", title: "Privacy notice", body: "We protect your health information.",
    fields: [{ id: "received", label: "I have received the notice", kind: "checkbox", required: true }], changeNote: null });
  expect(tpl.status, JSON.stringify(tpl.body)).toBe(201);
  ids.template = (tpl.body as { template: { id: string } }).template.id;
  const started = await call(admin, "post", `/api/patients/${ids.alice}/forms`, { templateId: ids.template });
  expect(started.status, JSON.stringify(started.body)).toBeLessThan(300);
  const body = started.body as { detail?: { summary: { id: string } }; summary?: { id: string } };
  const formId = (body.detail ?? body).summary!.id;
  type Form = { rowVersion: string; version: { id: string }; snapshot: { snapshotHash: string; integrityVerified: boolean } | null };
  let detail = await get<Form>(admin, `/api/forms/${formId}`);
  expect((await call(admin, "put", `/api/forms/${formId}/responses`, { responses: { received: "true" }, rowVersion: detail.rowVersion })).status).toBe(200);
  detail = await get<Form>(admin, `/api/forms/${formId}`);
  const signed = await call(admin, "post", `/api/forms/${formId}/sign`, { signerName: "Alice Anderson", relationship: "Self", relationshipNote: null, signatureText: "Alice Anderson", attested: true,
    templateVersionId: detail.version.id, rowVersion: detail.rowVersion }, { "Idempotency-Key": "chain-s10-sign" });
  expect(signed.status, JSON.stringify(signed.body)).toBeLessThan(300);
  const hash = (await get<Form>(admin, `/api/forms/${formId}`)).snapshot!.snapshotHash;
  const listed = (await entries(admin)).find((e) => e.kind === "SignedForm" && e.title === "Privacy notice");
  expect(listed?.categoryName).toBe("Signed form");
  const current = await get<{ template: { rowVersion: string } }>(admin, `/api/forms/templates/${ids.template}`);
  const edit = await call(admin, "put", `/api/forms/templates/${ids.template}`, { key: "chain-privacy", category: "Privacy", title: "Privacy notice v2", body: "Completely different words.",
    fields: [{ id: "received", label: "Changed question", kind: "checkbox", required: true }], changeNote: "R05 8.12 template edit", rowVersion: current.template.rowVersion });
  expect(edit.status, JSON.stringify(edit.body)).toBeLessThan(300);
  const after = await get<Form>(admin, `/api/forms/${formId}`);
  expect([after.snapshot!.snapshotHash, after.snapshot!.integrityVerified]).toEqual([hash, true]);
  await gotoDocuments(pages.manager1);                                                                    // manager1 holds ViewSignedForms by default
  await expect(rowOf(pages.manager1, "Privacy notice")).toContainText("Signed form");
});

test("[S10.0130] Step 118-119 a delegated grant needs a reason and confirmation, changes only what the delegate holds, and is audited", async () => {
  const manager = pages.manager1;
  const perms = async (page: Page) => (await get<{ permissions: string[] }>(page, "/api/auth/permissions")).permissions;
  const version = async () => (await get<{ version: number }>(pages.admin, "/api/permissions/effective")).version;
  const mine = await perms(manager);
  expect(await perms(pages.dentist1)).toContain("ImportDocuments");
  const grant = (allowed: boolean, reason: string, confirmed: boolean, key: string) => async () =>
    call(manager, "post", "/api/permissions/delegated-grants", { targetRole: "Dentist", permission: "ImportDocuments", allowed, reason, expectedVersion: await version(), confirmed }, { "Idempotency-Key": `chain-s10-${key}` });
  expect((await (await grant(false, "", true, "deleg-noreason"))()).status, "a reason is required").toBe(400);
  expect((await (await grant(false, "Front office imports only", false, "deleg-unconfirmed"))()).status, "confirmation is required").toBe(400);
  const historyBefore = (await get<{ items: { viaDelegation: boolean }[] }>(pages.admin, "/api/permissions/history")).items.filter((h) => h.viaDelegation).length;
  const stop = await (await grant(false, "Front office imports only", true, "deleg-stop"))();
  expect(stop.status, JSON.stringify(stop.body)).toBe(200);
  expect(await perms(pages.dentist1), "the next request already lacks it").not.toContain("ImportDocuments");
  expect((await perms(manager)).sort(), "the office manager's own permissions are unchanged").toEqual([...mine].sort());
  const refused = await upload(pages.dentist1, "deleg-refused", { name: "while-stopped.png", mimeType: "image/png", buffer: png("stopped") }, "Radiograph");
  expect(refused.status).toBe(403);
  const allow = await (await grant(true, "Dentists scan their own radiographs", true, "deleg-allow"))();
  expect(allow.status, JSON.stringify(allow.body)).toBe(200);
  expect(await perms(pages.dentist1)).toContain("ImportDocuments");
  const history = (await get<{ items: { viaDelegation: boolean }[] }>(pages.admin, "/api/permissions/history")).items.filter((h) => h.viaDelegation).length;
  expect(history - historyBefore, "both delegated changes are in the audited history").toBe(2);
});

test("[S10.0140] Q-5cl (raw log line 1147) (A) manager1's matrix is read-only and only the delegation is allowed; (B) PD-24: manager1 reads non-clinical documents only, every read audited", async () => {
  const manager = pages.manager1;
  const v = (await get<{ version: number }>(pages.admin, "/api/permissions/effective")).version;
  const matrix = await call(manager, "put", "/api/permissions/overrides", { role: "Dentist", permission: "ViewBilling", effect: "Revoke", reason: "x", expectedVersion: v, confirmed: true }, { "Idempotency-Key": "chain-s10-matrix" });
  expect(matrix.status, "a matrix change outside the delegation").toBe(403);
  const outside = await call(manager, "post", "/api/permissions/delegated-grants", { targetRole: "Dentist", permission: "ViewBilling", allowed: false, reason: "x", expectedVersion: v, confirmed: true }, { "Idempotency-Key": "chain-s10-outside" });
  expect([outside.status, outside.body.error]).toEqual([403, "delegation_not_allowed"]);
  await manager.goto("/admin/permissions");
  await expect(manager.getByRole("heading", { name: "Who may import documents" })).toBeVisible();
  await expect(manager.getByRole("button", { name: /^Change / }), "no matrix editor").toHaveCount(0);

  const list = await entries(manager);
  const clinical = new Set(Object.values(cats).filter((c) => c.classification === "Clinical").map((c) => c.name));
  expect(list.filter((e) => e.kind === "Document").map((e) => e.title).sort(), "only non-clinical documents are listed").toEqual(["insurance-card.jpg"]);
  expect(list.filter((e) => e.kind === "Document").every((e) => !clinical.has(e.categoryName))).toBe(true);
  // ALV-N026 (approved design, DocumentAccess.cs): a document the caller may not read is treated as if it did not exist - 404 document_not_found, never 403, so its existence is not revealed.
  // R05/PD-24 text says "refused (403)"; the later approved decision supersedes it (documented in the stage 10 evidence).
  const hidden = async (url: string, method: "get" | "put" = "get", data?: unknown) => {
    const r = method === "get" ? await manager.request.get(url).then(async (x) => ({ status: x.status(), body: (await x.json().catch(() => ({}))) as { error?: string } }))
      : await call(manager, "put", url, data);
    return [r.status, (r.body as { error?: string }).error];
  };
  expect(await hidden(`/api/documents/${ids.xray}/content`), "a clinical document's content is refused as not found").toEqual([404, "document_not_found"]);
  expect(await hidden(`/api/documents/${ids.xray}`), "nor are its details shown").toEqual([404, "document_not_found"]);
  expect(await hidden(`/api/documents/${ids.large}/content`), "Other is clinical by default").toEqual([404, "document_not_found"]);
  expect(await hidden(`/api/documents/${ids.xray}`, "put", { categoryId: cats.Identification.id, documentDate: "2026-01-12", description: "x", rowVersion: (await doc(ids.xray)).document.rowVersion }),
    "ManageDocuments gives no way round it").toEqual([404, "document_not_found"]);
  expect((await doc(ids.xray)).document.categoryName, "and nothing changed").toBe("Radiograph");
  const opened = await audit("DocumentOpened");
  const card = await manager.request.get(`/api/documents/${ids.card}/content`);
  expect(card.status()).toBe(200);
  expect(await audit("DocumentOpened"), "the read is audited").toBe(opened + 1);
  fs.writeFileSync(test.info().outputPath("stage10-evidence.json"), JSON.stringify(evidence, null, 1));
});
