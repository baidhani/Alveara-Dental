import { test, expect } from "./harness";   // G9 R01: every step runs under the 14.e / 14.f checks
import type { Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { ADMIN, ADMIN_PASSWORD, call, csrf, signIn } from "./stage3-support";
import { zipEntries } from "./zipEntries";
import { searchPatients } from "./patientSearch";

// ALV-N028 G9: stage 2, second file - bulk patient import (R05 11.01-11.07), the patient file and the data package (11.09-11.10), merge (11.11) and the
// Part G section 2 and 3 summaries (manifest S02.0120 to S02.0230). Runs after stage-02.spec.ts. Done as the administrator (import, export and merge are
// administrator work). Imported names (Hana Ito, Ivan Jones, Carly Diaz) are distinct from the ones stage 3 looks up.
// R05 wording differences, from later approved decisions (listed in the G9 evidence):
//  - 11.03: a duplicate-queue decision is RegisterAsNew or Skip with no typed reason (ALV-018-C02 design); the decision is recorded with who and when.
//  - 11.06: the same file is answered with the existing batch while that batch is still open; after a commit a new batch is made in which every row is skipped,
//    so nobody is registered twice (ALV-018-C02).
//  - 11.10: the data package cannot be imported at all (ALV-N025 F-147, owner: wording only); the round trip is the single patient file, which is refused as
//    already registered with nothing created.

test.describe.configure({ mode: "serial" });

type Batch = { id: string; status: string; rowCount: number; acceptedRows: number; rejectedRows: number; skippedRows: number; unresolvedRows: number; commitOutcome: string | null };
type Summary = { id: string; firstName: string; lastName: string };

let admin: Page;
const ids: Record<string, string> = {};
const HEADER = "First Name,Last Name,DOB,Phone,Email,Address,City,State,Zip";
const csv = (...rows: string[]) => `${HEADER}\r\n${rows.join("\r\n")}\r\n`;
const FILE = csv(
  "Hana,Ito,1966-06-06,555-030-0301,,30 Ash St,Springfield,IL,62704",           // valid
  "Ivan,Jones,1958-08-08,555-030-0302,,31 Ash St,Springfield,IL,62704",         // valid
  "Alice,Anderson,1985-03-14,555-010-0102,,1 Main St,Springfield,IL,62701",     // skipped: already registered
  "Hana,Ito,1966-06-06,555-030-0301,,30 Ash St,Springfield,IL,62704",           // skipped: repeated in the file
  "Kim,Lane,1990-01-01,5550,,32 Ash St,Springfield,IL,62704",                   // rejected: bad phone
  "Leo,Moss,1990-02-30,555-030-0306,,33 Ash St,Springfield,IL,62704",           // rejected: bad date
  "Mia,Nash,1991-03-03,555-030-0307,,,Springfield,IL,62704",                    // rejected: missing address
  "Carly,Diaz,1970-02-20,555-030-0308,,8 Pine St,Springfield,IL,62702",         // likely duplicate of Carla Diaz: waits for a person
);
const search = async (q: string) => searchPatients<Summary>(admin, q);
const named = async (first: string, last: string) => (await search(last)).filter((p) => p.firstName === first && p.lastName === last);
const batch = async (id: string) => (await (await admin.request.get(`/api/import-batches/${id}`)).json()) as Batch;
const upload = async (content: string, label: string) =>
  admin.request.post(`/api/import-batches?sourceKind=Patients&label=${encodeURIComponent(label)}`, { headers: { "Content-Type": "text/csv", "X-CSRF-Token": await csrf(admin) }, data: Buffer.from(content, "utf-8") });
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

test.beforeAll(async ({ browser }) => {
  admin = await (await browser.newContext({ acceptDownloads: true })).newPage();
  await signIn(admin, ADMIN, ADMIN_PASSWORD);
});

test("[S02.0120] 11.01 the patient file is sent as kind Patients from the Data import screen and its batch is listed", async () => {
  await admin.goto("/admin/data-import");
  await admin.getByRole("button", { name: "Import a file" }).click();
  await admin.getByRole("radio", { name: "Patients" }).check();
  await admin.getByLabel(/Where the file came from/).fill("R05 old system patients");
  await admin.getByLabel(/CSV file/).setInputFiles({ name: "patients.csv", mimeType: "text/csv", buffer: Buffer.from(FILE, "utf-8") });
  await admin.getByRole("button", { name: "Check and upload the file" }).click();
  await admin.waitForURL(/\/admin\/data-import\/[0-9a-f-]{36}$/);
  ids.batch = admin.url().split("/").pop()!;
  const listed = (await (await admin.request.get("/api/import-batches")).json()) as Batch[];
  expect(listed.map((b) => b.id)).toContain(ids.batch);
  expect((await batch(ids.batch)).rowCount).toBe(8);
});

test("[S02.0130] 11.02 the dry-run counts valid, skipped (already registered, repeated) and rejected (bad phone, bad date, missing address) rows and registers nobody", async () => {
  await expect(admin.getByRole("heading", { name: "Step 2: match the columns" })).toBeVisible();
  await admin.getByRole("button", { name: "Save the mapping" }).click();
  await expect(admin.getByText("Mapping saved.")).toBeVisible();
  await admin.getByRole("button", { name: /^Run the dry-run$/ }).click();
  await expect(admin.locator(".alv-import__summary").first()).toContainText("8 rows: 2 valid, 3 rejected, 2 skipped, 1 waiting for a decision.");
  for (const [first, last] of [["Hana", "Ito"], ["Ivan", "Jones"], ["Carly", "Diaz"]] as const) expect(await named(first, last), `${first} ${last}`).toHaveLength(0);
});

test("[S02.0140] 11.03 the likely duplicate (Carly, next to Carla Diaz) is decided by a person as a different person, and the decision is recorded", async () => {
  await expect(admin.getByRole("heading", { name: "Likely duplicates" })).toBeVisible();
  await admin.getByRole("button", { name: "This is a different person: register them" }).click();
  await expect(admin.getByText("No rows are waiting for a decision.")).toBeVisible();
  expect((await batch(ids.batch)).unresolvedRows).toBe(0);
  const audit = (await (await admin.request.get("/api/auth/audit-log?take=50")).json()) as { eventType: string; performedByUserAccountId: string }[];
  expect(audit.some((e) => /Import/.test(e.eventType) && /Decision|Decided/.test(e.eventType)), JSON.stringify(audit.map((e) => e.eventType))).toBe(true);
});

test("[S02.0150] 11.04 the commit of the valid rows finishes with the counts the dry-run showed", async () => {
  test.setTimeout(240_000);                                                                              // the durable queue runs the commit in rounds of about 10 s
  await expect(admin.getByText(/This will write/)).toContainText("This will write 3 rows to the patient records.");
  await admin.getByRole("checkbox", { name: /I have checked the results/ }).check();
  await admin.getByRole("button", { name: "Commit 3 rows" }).click();
  await expect(admin.getByRole("heading", { name: "What happened" })).toBeVisible({ timeout: 180_000 });
  await expect(admin.getByText("Reconciled", { exact: true })).toBeVisible({ timeout: 180_000 });
  const done = await batch(ids.batch);
  expect([done.status, done.acceptedRows, done.rejectedRows, done.skippedRows, done.unresolvedRows]).toEqual(["Committed", 3, 3, 2, 0]);
  for (const [first, last] of [["Hana", "Ito"], ["Ivan", "Jones"], ["Carly", "Diaz"]] as const) expect(await named(first, last), `${first} ${last}`).toHaveLength(1);
  expect(await named("Alice", "Anderson")).toHaveLength(1);
});

test("[S02.0160] 11.05 the reconciliation reports no problems; the error report lists the rejected rows and holds no value from the file", async () => {
  const rec = (await (await admin.request.get(`/api/import-batches/${ids.batch}/reconciliation`)).json()) as { reconciled: boolean; problems: unknown[] };
  expect([rec.reconciled, rec.problems]).toEqual([true, []]);
  const report = await admin.request.get(`/api/import-batches/${ids.batch}/error-report`);
  expect(report.status()).toBe(200);
  const text = (await report.body()).toString("utf-8");
  for (const row of ["5", "6", "7"]) expect(text, `row ${row} is listed`).toMatch(new RegExp(`(^|\\n)"?${row}"?,`));
  for (const value of ["Kim", "Lane", "5550", "Leo", "Moss", "1990-02-30", "Mia", "Nash", "Ash St"]) expect(text, `the report must not repeat ${value}`).not.toContain(value);
});

test("[S02.0170] 11.06 the same file again registers nobody: while a batch of it is open the upload returns that batch; after the commit a new batch skips every row", async () => {
  const again = await upload(FILE, "R05 old system patients again");
  expect(again.status(), "the first batch is committed, so a new batch is made").toBe(201);
  const second = ((await again.json()) as { batch: Batch }).batch;
  expect(second.id).not.toBe(ids.batch);
  const repeat = await upload(FILE, "R05 old system patients once more");
  expect(repeat.status(), "the second batch is still open: the same file returns it").toBe(200);
  expect(((await repeat.json()) as { batch: Batch; created: boolean })).toMatchObject({ created: false, batch: { id: second.id } });
  const suggestion = (await (await admin.request.get(`/api/import-batches/${second.id}/mapping-suggestion`)).json()) as { suggested: Record<string, string> };
  expect((await call(admin, "put", `/api/import-batches/${second.id}/mapping`, { mapping: suggestion.suggested })).status).toBe(200);
  expect((await call(admin, "post", `/api/import-batches/${second.id}/dry-run`)).status).toBe(200);
  const dry = await batch(second.id);
  expect([dry.rowCount - dry.rejectedRows - dry.skippedRows - dry.unresolvedRows, dry.rejectedRows, dry.unresolvedRows], "nothing valid, nothing waiting").toEqual([0, 3, 0]);
  for (const [first, last] of [["Hana", "Ito"], ["Ivan", "Jones"], ["Carly", "Diaz"]] as const) expect(await named(first, last), `${first} ${last}`).toHaveLength(1);
});

test("[S02.0180] 11.07 an empty file and a ragged file are each refused whole, naming the row and the column, and no batch is made", async () => {
  const before = ((await (await admin.request.get("/api/import-batches")).json()) as Batch[]).length;
  const empty = await upload("", "R05 empty");
  expect(empty.status()).toBe(400);
  expect(((await empty.json()) as { error: string }).error).toBe("import_file_rejected");
  const ragged = await upload(`${HEADER}\r\nNed,Ober,1980-01-01\r\n`, "R05 ragged");
  expect(ragged.status()).toBe(400);
  const body = (await ragged.json()) as { error: string; problems: { row: number; column: string | null; code: string; message: string }[] };
  expect(body.error).toBe("import_file_rejected");
  expect(body.problems[0].row).toBe(2);
  expect(JSON.stringify(body.problems[0])).toMatch(/column/i);
  expect(JSON.stringify(body)).not.toContain("Ober");                                                   // no value from the file
  expect(((await (await admin.request.get("/api/import-batches")).json()) as Batch[]).length).toBe(before);
});

test("[S02.0190] 11.09 Alice's data package downloads from Export patient data; its manifest names her, every file matches its hash and the data holds her record", async () => {
  const [alice] = await named("Alice", "Anderson");
  ids.alice = alice.id;
  await admin.goto("/admin/exports");
  await admin.getByLabel("Patient", { exact: true }).fill("Anderson");
  await admin.getByRole("button", { name: /Alice Anderson/ }).click();
  const [download] = await Promise.all([admin.waitForEvent("download"), admin.getByRole("button", { name: "Create package", exact: true }).click()]);
  expect(download.suggestedFilename()).toMatch(/^dentalkeep-patient-package-[0-9a-f]{32}\.zip$/);
  const entries = zipEntries(readFileSync(await download.path()));
  const manifest = JSON.parse(entries.get("manifest.json")!.toString("utf-8")) as {
    package: { name: string }; scope: { kind: string; patientCount: number; subjectRecordId: string }; result: string; files: { path: string; sha256: string }[] };
  expect([manifest.package.name, manifest.scope.patientCount, manifest.scope.subjectRecordId]).toEqual(["alveara.patient-data-package", 1, ids.alice]);
  for (const f of manifest.files) expect(sha(entries.get(f.path) ?? Buffer.alloc(0)), f.path).toBe(f.sha256);
  const data = [...entries].filter(([name]) => name.startsWith("data/")).map(([, b]) => b.toString("utf-8")).join("\n");
  for (const value of [ids.alice, "Anderson", "1985-03-14"]) expect(data, value).toContain(value);
  expect(data).not.toContain("Alicia");                                                                 // only her record
});

test("[S02.0200] 11.10 Alice's own patient file imported into the same system is refused as already registered and creates nothing; the screen says the data package cannot be imported (F-147)", async () => {
  await admin.goto(`/patients/${ids.alice}`);
  const [download] = await Promise.all([admin.waitForEvent("download"), admin.getByRole("button", { name: "Export patient file" }).click()]);
  const file = readFileSync(await download.path());
  await admin.goto("/admin/patient-import");
  await expect(admin.getByText(/It cannot be imported here or anywhere else in DentalKeep\./)).toBeVisible();
  await admin.getByLabel(/Patient file/).setInputFiles({ name: "alice.json", mimeType: "application/json", buffer: file });
  await admin.getByRole("button", { name: "Import patient" }).click();
  const alert = admin.getByRole("alert").filter({ hasText: "already registered" });
  await expect(alert).toContainText("Nothing was imported.");
  await expect(alert.getByRole("link", { name: "Open the existing patient" })).toHaveAttribute("href", `/patients/${ids.alice}`);
  expect(await named("Alice", "Anderson")).toHaveLength(1);
});

test("[S02.0210] 11.11 Alicia is merged into Alice after the preview and a confirmation, and the merge is undone; marking a pair as not a duplicate needs a reason (F-148)", async () => {
  const [alicia] = await named("Alicia", "Anderson");
  ids.alicia = alicia.id;
  const before = ((await (await admin.request.get("/api/patient-merges/dismissals")).json()) as unknown[]).length;
  const noReason = await call(admin, "post", "/api/patient-merges/dismissals", { firstPatientId: ids.alice, secondPatientId: ids.alicia, reason: "" });
  expect(noReason.status, JSON.stringify(noReason.body)).toBe(400);
  expect(((await (await admin.request.get("/api/patient-merges/dismissals")).json()) as unknown[]).length).toBe(before);

  const preview = (await (await admin.request.get(`/api/patient-merges/preview?sourceId=${ids.alicia}&survivorId=${ids.alice}`)).json()) as {
    sourceRowVersion: string; survivorRowVersion: string; conflicts: { field: string }[] };
  const body = { sourcePatientId: ids.alicia, survivorPatientId: ids.alice, reason: "Registered twice at the desk", sourceRowVersion: preview.sourceRowVersion, survivorRowVersion: preview.survivorRowVersion,
    fieldChoices: Object.fromEntries(preview.conflicts.map((c) => [c.field, "Survivor"])), confirmIdentityDifference: true };
  const unconfirmed = await call(admin, "post", "/api/patient-merges", body, { "Idempotency-Key": "chain-stage2-merge-unconfirmed" });
  expect(unconfirmed.status, "a merge needs the confirmation").toBe(400);
  const merged = await call(admin, "post", "/api/patient-merges", { ...body, confirmed: true }, { "Idempotency-Key": "chain-stage2-merge" });
  expect(merged.status, JSON.stringify(merged.body)).toBe(200);
  const mergeId = merged.body.mergeId as string;
  const retired = (await (await admin.request.get(`/api/patients/${ids.alicia}`)).json()) as { isActive: boolean; mergedAtUtc: string | null };
  expect([retired.isActive, retired.mergedAtUtc !== null]).toEqual([false, true]);
  await admin.goto(`/patients/${ids.alicia}`);
  await expect(admin.getByText("This record was merged into another and takes no new records.")).toBeVisible();

  const undoPreview = (await (await admin.request.get(`/api/patient-merges/${mergeId}/unmerge-preview`)).json()) as { canUndo: boolean; sourceRowVersion: string; survivorRowVersion: string };
  expect(undoPreview.canUndo).toBe(true);
  const undone = await call(admin, "post", `/api/patient-merges/${mergeId}/unmerge`,
    { reason: "Chain: the merge is undone", sourceRowVersion: undoPreview.sourceRowVersion, survivorRowVersion: undoPreview.survivorRowVersion, confirmed: true }, { "Idempotency-Key": "chain-stage2-unmerge" });
  expect(undone.status, JSON.stringify(undone.body)).toBe(200);
  expect(((await (await admin.request.get(`/api/patients/${ids.alicia}`)).json()) as { isActive: boolean }).isActive).toBe(true);
  expect(await named("Alice", "Anderson")).toHaveLength(1);
});

test("[S02.0220] Part G section 2 the stage-2 registrations stand as decided: each person once, the refused ones never (context clearing at sign-out is proven in S01.0080)", async () => {
  for (const [first, last] of [["Alice", "Anderson"], ["Alicia", "Anderson"], ["Brian", "Baker"], ["Zoë", "O'Neil"], ["Carla", "Diaz"], ["Daniel", "Diaz"], ["Erin", "Evans"], ["Gus", "Grant"],
    ["Hana", "Ito"], ["Ivan", "Jones"], ["Carly", "Diaz"]] as const) expect(await named(first, last), `${first} ${last}`).toHaveLength(1);
  for (const [first, last] of [["Fay", "Field"], ["Kim", "Lane"], ["Leo", "Moss"], ["Mia", "Nash"]] as const) expect(await named(first, last), `${first} ${last}`).toHaveLength(0);
});

test("[S02.0230] Part G section 3 the guarantor link shows on both records; the history of Brian's phone change carries who made it and the old and new values (F-041)", async () => {
  const [carla] = await named("Carla", "Diaz");
  const [daniel] = await named("Daniel", "Diaz");
  const [brian] = await named("Brian", "Baker");
  const get = async (id: string) => (await (await admin.request.get(`/api/patients/${id}`)).json()) as { guarantor: { id: string } | null; guaranteeFor: { id: string }[] };
  expect((await get(daniel.id)).guarantor?.id).toBe(carla.id);
  expect((await get(carla.id)).guaranteeFor.map((g) => g.id)).toContain(daniel.id);
  const users = (await (await admin.request.get("/api/auth/users")).json()) as { id: string; username: string }[] | { items: { id: string; username: string }[] };
  const frontdesk = (Array.isArray(users) ? users : users.items).find((u) => u.username === "frontdesk1")!.id;
  const history = (await (await admin.request.get(`/api/patients/${brian.id}/history`)).json()) as { changedByUserId: string; fieldName: string; oldValue: string | null; newValue: string | null }[];
  const phone = history.find((h) => h.fieldName.toLowerCase() === "phone");
  expect([phone?.changedByUserId, phone?.oldValue, phone?.newValue]).toEqual([frontdesk, "555-010-0102", "555-010-0199"]);
});
