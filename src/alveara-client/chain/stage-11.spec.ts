import { test, expect } from "./harness";   // G9 R01: every step runs under the 14.e / 14.f checks
import type { Page } from "@playwright/test";
import { ADMIN, ADMIN_PASSWORD, call, clockNow, signIn } from "./stage3-support";
import { R05_PASSWORD } from "./r05Accounts";
import { searchPatients } from "./patientSearch";

// ALV-N028 G9: stage 11 - recall, follow-ups, work queue, outside parties, referrals and lab cases, notifications and messages (R05 9.01-9.07, 10.01-10.04, step 114; manifest S11.0010 to
// S11.0120). Runs after stage 10 with the injected clock at 22:40 practice time on 2026-01-15, so due times are set relative to the chain clock, never the machine clock. dentist1 plans the work and
// manages the cases (the linked document is a clinical one, which manager1 may not read under PD-24); manager1 keeps the outside parties as in R05; hygienist1 owns the follow-ups.
// Counts are compared with what was there before (earlier stages leave follow-ups and notifications of their own).

test.describe.configure({ mode: "serial" });

type Task = { id: string; title: string; dueAtUtc: string; status: string; overdue: boolean; assigneeUserId: string | null; assigneeName: string | null; rowVersion: string; kind: string };
type Event = { kind: string; actorName: string | null; occurredAtUtc: string; detail: string | null };
type Case = { kind: string; id: string; status: string; nextStatuses: string[]; rowVersion: string; partyName: string; summary: string };
type Party = { id: string; kind: string; name: string; isActive: boolean };
type Note = { id: string; kind: string; readAtUtc: string | null; messageId: string | null };

const pages: Record<string, Page> = {};
const ids: Record<string, string> = {};

const get = async <T>(page: Page, url: string) => (await (await page.request.get(url)).json()) as T;
const itemsOf = <T>(body: unknown, key = "items") => (Array.isArray(body) ? body : (body as Record<string, T[]>)[key] ?? []) as T[];
const now = async () => Date.parse((await clockNow(pages.admin)).utcNow);
const iso = (ms: number) => new Date(ms).toISOString();
const task = async (id: string) => get<{ task: Task; events: Event[] }>(pages.dentist1, `/api/follow-ups/${id}`);
const summary = async (page: Page) => get<{ unread: number }>(page, "/api/notifications/summary");
const caseOf = async (route: string, id: string) => get<Case>(pages.dentist1, `/api/${route}/${id}`);
const historyOf = async (route: string, id: string) => itemsOf<{ kind: string; fromStatus: string | null; toStatus: string | null; documentId: string | null }>(await get<unknown>(pages.dentist1, `/api/${route}/${id}/history`), "events");

async function createTask(key: string, title: string, dueMs: number, assignee: string) {
  const r = await call(pages.dentist1, "post", `/api/patients/${ids.alice}/follow-ups`, { title, note: null, dueAtUtc: iso(dueMs), assigneeUserId: assignee, recallIntervalDays: null },
    { "Idempotency-Key": `chain-s11-${key}` });
  expect([200, 201], JSON.stringify(r.body)).toContain(r.status);
  return (r.body as { task: Task }).task;
}

test.beforeAll(async ({ browser }) => {
  for (const login of ["dentist1", "hygienist1", "manager1", "frontdesk1"]) {
    pages[login] = await (await browser.newContext()).newPage();
    await signIn(pages[login], login, R05_PASSWORD);
  }
  pages.admin = await (await browser.newContext()).newPage();
  await signIn(pages.admin, ADMIN, ADMIN_PASSWORD);
  type P = { id: string; firstName: string; lastName: string };
  const found = await searchPatients<P>(pages.admin, "Alice");
  ids.alice = found.find((p) => p.firstName === "Alice" && p.lastName === "Anderson")!.id;
  const users = itemsOf<{ id: string; username: string }>(await get<unknown>(pages.admin, "/api/auth/users"), "users");
  for (const u of ["dentist1", "hygienist1", "frontdesk1", "manager1"]) {
    ids[u] = users.find((x) => x.username === u)?.id ?? "";
    expect(ids[u], `${u} is a user`).toMatch(/^[0-9a-f-]{36}$/i);
  }
  ids.referralLetter = (await get<{ entries: { id: string; title: string }[] }>(pages.dentist1, `/api/patients/${ids.alice}/documents`)).entries.find((e) => e.title === "referral-letter.pdf")!.id;
});

test("[S11.0010] 9.01 a recall interval is saved and shown, for the practice and for Alice", async () => {
  const settings = await get<{ enabled: boolean; defaultIntervalDays: number; leadDays: number; maxVisitAgeMonths: number; dueSoonDays: number; rowVersion: string }>(pages.admin, "/api/recall/settings");
  const target = settings.defaultIntervalDays === 180 ? 183 : 180;
  const saved = await call(pages.admin, "put", "/api/recall/settings", { ...settings, defaultIntervalDays: target, rowVersion: settings.rowVersion });
  expect(saved.status, JSON.stringify(saved.body)).toBe(200);
  expect((await get<{ defaultIntervalDays: number }>(pages.admin, "/api/recall/settings")).defaultIntervalDays).toBe(target);
  const url = `/api/patients/${ids.alice}/recall`;
  const current = await get<{ rowVersion: string | null }>(pages.dentist1, url);
  const tooShort = await call(pages.dentist1, "put", url, { intervalDays: 0, optedOut: false, reason: null, rowVersion: current.rowVersion });
  expect(tooShort.status, "an interval outside the bounds is refused").toBe(400);
  const own = await call(pages.dentist1, "put", url, { intervalDays: 120, optedOut: false, reason: null, rowVersion: current.rowVersion });
  expect(own.status, JSON.stringify(own.body)).toBe(200);
  const plan = await get<{ hasPlan: boolean; ownIntervalDays: number; effectiveIntervalDays: number; optedOut: boolean }>(pages.dentist1, url);
  expect([plan.hasPlan, plan.ownIntervalDays, plan.effectiveIntervalDays, plan.optedOut]).toEqual([true, 120, 120, false]);
  await pages.dentist1.goto(`/patients/${ids.alice}/follow-ups`);
  await expect(pages.dentist1.getByText(/120 days/).first()).toBeVisible();
});

test("[S11.0020] 9.02 a follow-up with a due date and an owner appears in My follow-ups for that owner, and only for that owner", async () => {
  const due = (await now()) + 2 * 86_400_000;
  const t = await createTask("call-back", "Call Alice about the crown estimate", due, ids.hygienist1);
  ids.callBack = t.id;
  expect([t.assigneeUserId, Date.parse(t.dueAtUtc), t.status]).toEqual([ids.hygienist1, due, "Open"]);
  const mine = itemsOf<Task>(await get<unknown>(pages.hygienist1, "/api/follow-ups/mine"));
  expect(mine.map((x) => x.id)).toContain(ids.callBack);
  expect(itemsOf<Task>(await get<unknown>(pages.dentist1, "/api/follow-ups/mine")).map((x) => x.id), "not in someone else's list").not.toContain(ids.callBack);
  await pages.hygienist1.goto("/follow-ups");
  await expect(pages.hygienist1.getByText("Call Alice about the crown estimate").first()).toBeVisible();
});

test("[S11.0030] 9.03 completing a follow-up keeps its history across reload", async () => {
  const before = (await task(ids.callBack)).task;
  const done = await call(pages.hygienist1, "post", `/api/follow-ups/${ids.callBack}/complete`, { note: "Called; she will book next week", rowVersion: before.rowVersion });
  expect(done.status, JSON.stringify(done.body)).toBe(200);
  const after = await task(ids.callBack);
  expect(after.task.status).toBe("Completed");
  const kinds = after.events.map((e) => e.kind);
  expect(kinds.some((k) => /Created/.test(k)), "the creation is in the history (listed newest first)").toBe(true);
  expect(kinds.some((k) => /Completed/.test(k))).toBe(true);
  expect(after.events.every((e) => e.occurredAtUtc), "every entry has a time").toBe(true);
  const again = await call(pages.hygienist1, "post", `/api/follow-ups/${ids.callBack}/complete`, { note: "again", rowVersion: before.rowVersion });
  expect(again.status, "completing it again on the old version changes nothing").toBeGreaterThanOrEqual(400);
  expect((await task(ids.callBack)).events.length, "the history is unchanged").toBe(after.events.length);
  await pages.dentist1.goto(`/patients/${ids.alice}/follow-ups`);
  await pages.dentist1.reload();
  await expect(pages.dentist1.getByText("Call Alice about the crown estimate").first()).toBeVisible();
});

test("[S11.0040] 9.04 work-queue filters by owner, status and due date match the tasks", async () => {
  const t0 = await now();
  const soon = await createTask("soon", "Confirm the lab shade", t0 + 86_400_000, ids.hygienist1);
  const late = await createTask("late", "Chase the insurance form", t0 + 30 * 86_400_000, ids.frontdesk1);
  ids.soon = soon.id;
  type Page = { items: { task: Task }[]; total: number };
  const q = async (query: string) => (await get<Page>(pages.manager1, `/api/work-queue?pageSize=200&${query}`)).items.map((i) => i.task);
  const byHyg = await q(`owner=${ids.hygienist1}`);
  expect(byHyg.every((t) => t.assigneeUserId === ids.hygienist1 && t.status === "Open"), "owner filter: only hygienist1's open tasks").toBe(true);
  expect(byHyg.map((t) => t.id)).toContain(soon.id);
  expect(byHyg.map((t) => t.id)).not.toContain(late.id);
  const closed = await q(`status=closed&owner=${ids.hygienist1}`);
  expect(closed.map((t) => t.id), "the completed call-back is closed work").toContain(ids.callBack);
  expect(closed.every((t) => t.status !== "Open")).toBe(true);
  const dueSoon = await q("filter=duesoon");
  expect(dueSoon.map((t) => t.id)).toContain(soon.id);
  expect(dueSoon.map((t) => t.id), "30 days out is not due soon").not.toContain(late.id);
  expect(dueSoon.every((t) => Date.parse(t.dueAtUtc) >= t0 && t.status === "Open")).toBe(true);
  const both = await q(`filter=duesoon&owner=${ids.frontdesk1}`);
  expect(both.map((t) => t.id), "filters combine").not.toContain(soon.id);
  const bad = await pages.manager1.request.get("/api/work-queue?status=later");
  expect(bad.status()).toBe(400);
});

test("[S11.0050] 9.05 a lab and a specialist are added and listed; a duplicate name is refused", async () => {
  const add = (key: string, kind: string, name: string, contactDetails: string) =>
    call(pages.manager1, "post", "/api/external-parties", { kind, name, contactDetails }, { "Idempotency-Key": `chain-s11-${key}` });
  const lab = await add("lab", "LabVendor", "Chain Dental Lab", "lab@example.test");
  const spec = await add("specialist", "ReferralProvider", "Dr Chain Periodontist", "perio@example.test");
  for (const r of [lab, spec]) expect([200, 201], JSON.stringify(r.body)).toContain(r.status);
  ids.lab = (lab.body as unknown as Party).id;
  ids.specialist = (spec.body as unknown as Party).id;
  const list = itemsOf<Party>(await get<unknown>(pages.manager1, "/api/external-parties"), "parties");
  expect(list.filter((p) => [ids.lab, ids.specialist].includes(p.id)).map((p) => [p.kind, p.name, p.isActive]).sort())
    .toEqual([["LabVendor", "Chain Dental Lab", true], ["ReferralProvider", "Dr Chain Periodontist", true]].sort());
  const dup = await add("lab-dup", "LabVendor", "Chain Dental Lab", "other@example.test");
  expect([dup.status, dup.body.error]).toEqual([409, "party_exists"]);
  expect(itemsOf<Party>(await get<unknown>(pages.manager1, "/api/external-parties"), "parties").filter((p) => p.name === "Chain Dental Lab")).toHaveLength(1);
});

test("[S11.0060] 9.06 a referral and a lab case each link a document from 8.03 and their history shows each step", async () => {
  const referral = await call(pages.dentist1, "post", `/api/patients/${ids.alice}/referrals`, { partyId: ids.specialist, reason: "Periodontal assessment", dueOn: "2026-02-15", encounterId: null, notes: null },
    { "Idempotency-Key": "chain-s11-referral" });
  expect([200, 201], JSON.stringify(referral.body)).toContain(referral.status);
  ids.referral = (referral.body as { case: Case }).case.id;
  const labCase = await call(pages.dentist1, "post", `/api/patients/${ids.alice}/lab-cases`, { partyId: ids.lab, title: "Crown tooth 15", dueOn: "2026-02-10", toothKey: "15", treatmentPlanItemId: null,
    material: "Zirconia", shade: "A2", notes: null }, { "Idempotency-Key": "chain-s11-labcase" });
  expect([200, 201], JSON.stringify(labCase.body)).toContain(labCase.status);
  ids.labCase = (labCase.body as { case: Case }).case.id;
  for (const [route, id] of [["referrals", ids.referral], ["lab-cases", ids.labCase]]) {
    const link = await call(pages.dentist1, "put", `/api/${route}/${id}/documents/${ids.referralLetter}`, {});
    expect(link.status, `${route}: ${JSON.stringify(link.body)}`).toBe(200);
    const docs = itemsOf<{ documentId: string; broken: boolean }>(await get<unknown>(pages.dentist1, `/api/${route}/${id}/documents`), "documents");
    expect(docs.map((d) => [d.documentId, d.broken])).toEqual([[ids.referralLetter, false]]);
    const history = await historyOf(route, id);
    expect(history.some((h) => h.documentId === ids.referralLetter), `${route}: the link is in the history`).toBe(true);
  }
  const timeline = JSON.stringify(await get<unknown>(pages.dentist1, `/api/patients/${ids.alice}/external-cases/timeline`));
  for (const id of [ids.referral, ids.labCase]) expect(timeline, "the patient timeline shows both cases").toContain(id);
});

test("[S11.0070] 9.07 valid status moves are accepted, an invalid jump is refused and not offered, and the history names each move", async () => {
  const move = async (route: string, id: string, toStatus: string, note: string | null = null) =>
    call(pages.dentist1, "post", `/api/${route}/${id}/status`, { toStatus, note, date: null, rowVersion: (await caseOf(route, id)).rowVersion });
  const draft = await caseOf("referrals", ids.referral);
  expect([draft.status, draft.nextStatuses]).toEqual(["Draft", ["Sent", "Cancelled"]]);
  const jump = await move("referrals", ids.referral, "Completed");
  expect([jump.status, jump.body.error], "Draft to Completed is refused").toEqual([409, "status_invalid"]);
  expect((await caseOf("referrals", ids.referral)).status).toBe("Draft");
  for (const to of ["Sent", "Received", "Completed"]) expect((await move("referrals", ids.referral, to)).status, `referral -> ${to}`).toBe(200);
  const final = await move("referrals", ids.referral, "Sent");
  expect(final.status, "a completed case cannot be changed").toBe(409);
  for (const to of ["Sent", "InProgress", "Received"]) expect((await move("lab-cases", ids.labCase, to)).status, `lab -> ${to}`).toBe(200);
  const remakeNoNote = await move("lab-cases", ids.labCase, "Sent");
  expect(remakeNoNote.status, "sending work back needs a note").toBe(400);
  expect((await move("lab-cases", ids.labCase, "Sent", "Margin open on the distal")).status).toBe(200);
  // U-123 (fixed in the ALV-N028 preflight, owner approval 2026-12-13): the moves share injected instants; they read in the order they were recorded
  // (HistoryRecordSequence) - sending before completing - and none is marked as of unknown order.
  const pairs = async (route: string, id: string) => (await historyOf(route, id)).filter((h) => h.toStatus).map((h) => [h.fromStatus, h.toStatus]);
  const unknown = async (route: string, id: string) => (await historyOf(route, id)).filter((h) => (h as { sameInstantOrderUnknown?: boolean }).sameInstantOrderUnknown).length;
  expect(await pairs("referrals", ids.referral)).toEqual([[null, "Draft"], ["Draft", "Sent"], ["Sent", "Received"], ["Received", "Completed"]]);
  expect(await pairs("lab-cases", ids.labCase)).toEqual([[null, "Draft"], ["Draft", "Sent"], ["Sent", "InProgress"], ["InProgress", "Received"], ["Received", "Sent"]]);
  expect([await unknown("referrals", ids.referral), await unknown("lab-cases", ids.labCase)]).toEqual([0, 0]);
});

test("[S11.0080] 10.01 a due follow-up creates exactly one notification for its owner", async () => {
  test.setTimeout(330_000);
  const before = (await summary(pages.hygienist1)).unread;
  const t = await createTask("due", "Check the post-op sensitivity", (await now()) - 2 * 60_000, ids.hygienist1);
  ids.due = t.id;
  const forTask = async () => itemsOf<{ sourceKey: string | null; recipientName: string; kind: string }>(await get<unknown>(pages.admin, "/api/admin/notifications/history?pageSize=500"))
    .filter((h) => h.kind === "followup.due" && (h.sourceKey ?? "").includes(ids.due.replace(/-/g, "")));               // source key holds the id without hyphens (FollowUpEntities.ReminderSourceKey)
  await expect.poll(async () => (await forTask()).length, { timeout: 200_000, intervals: [5_000] }).toBe(1);
  await new Promise((r) => setTimeout(r, 70_000));                                                  // one more reminder pass (60 s): still exactly one
  const delivered = await forTask();
  expect(delivered).toHaveLength(1);
  expect((await summary(pages.hygienist1)).unread).toBe(before + 1);
  const mine = itemsOf<Note>(await get<unknown>(pages.hygienist1, "/api/notifications?status=unread"));
  ids.note = mine.filter((n) => n.kind === "followup.due")[0]?.id ?? "";
  expect(ids.note).toMatch(/^[0-9a-f-]{36}$/i);
});

test("[S11.0090] 10.02 mark read persists across reload and the counts refresh at once", async () => {
  const before = (await summary(pages.hygienist1)).unread;
  const r = await call(pages.hygienist1, "post", `/api/notifications/${ids.note}/read`, {});
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  expect((await summary(pages.hygienist1)).unread, "the count drops on the very next request").toBe(before - 1);
  await pages.hygienist1.goto("/notifications");
  await pages.hygienist1.reload();
  expect((await summary(pages.hygienist1)).unread, "still read after a reload").toBe(before - 1);
  expect(itemsOf<Note>(await get<unknown>(pages.hygienist1, "/api/notifications?status=unread")).map((n) => n.id)).not.toContain(ids.note);
});

test("[S11.0100] 10.03 a message is readable and holds no more patient detail than the recipient's role may see", async () => {
  const sent = await call(pages.dentist1, "post", "/api/messages", { recipientUserIds: [ids.frontdesk1], subject: "About a patient", body: "Please call about the crown estimate.", priority: "Normal",
    relatedPatientId: ids.alice }, { "Idempotency-Key": "chain-s11-message" });
  expect(sent.status, JSON.stringify(sent.body)).toBe(201);
  const desk = pages.frontdesk1;
  const inbox = await get<unknown>(desk, "/api/messages?box=inbox");
  expect(JSON.stringify(inbox), "no list carries the patient id").not.toContain(ids.alice);
  const message = itemsOf<{ id: string; subject: string }>(inbox).find((m) => m.subject === "About a patient")!;
  const opened = await get<{ body?: string; subject?: string }>(desk, `/api/messages/${message.id}`);
  expect(JSON.stringify(opened)).toContain("Please call about the crown estimate.");
  expect(JSON.stringify(opened), "no clinical detail travels with the message").not.toMatch(/Warfarin|Anticoagulant|Penicillin|Caries/i);
  const notices = JSON.stringify(await get<unknown>(desk, "/api/notifications?status=unread")) + JSON.stringify(await get<unknown>(desk, "/api/notifications?status=history"));
  expect(notices, "no notification payload carries the subject").not.toMatch(/About a patient/);
  await desk.goto("/messages");
  await desk.getByRole("link", { name: "About a patient" }).click();
  await expect(desk.getByText("Please call about the crown estimate.")).toBeVisible();
});

test("[S11.0110] 10.04 notification history lists deliveries without patient content", async () => {
  const history = await get<unknown>(pages.admin, "/api/admin/notifications/history?pageSize=500");
  const items = itemsOf<{ kind: string; recipientName: string; status: string; createdAtUtc: string }>(history);
  expect(items.some((i) => i.kind === "followup.due"), "the reminder delivery is listed").toBe(true);
  expect(items.every((i) => i.recipientName && i.status && i.createdAtUtc)).toBe(true);
  const raw = JSON.stringify(history);
  for (const content of ["Alice", "Anderson", ids.alice, "About a patient", "crown estimate", "post-op sensitivity"]) expect(raw, `no patient content: ${content}`).not.toContain(content);
});

test("[S11.0120] Step 114 the resolved alert shows who resolved it and why; opening the message empties the unread list", async () => {
  test.setTimeout(120_000);
  type Safety = { resolved: { title: string; resolvedByName: string | null; resolutionReason: string | null }[] };
  const resolved = (await get<Safety>(pages.hygienist1, `/api/patients/${ids.alice}/safety`)).resolved;
  expect(resolved.find((r) => r.title === "Hygiene test alert")).toMatchObject({ resolvedByName: expect.stringMatching(/hygienist1/), resolutionReason: "Checked at the hygiene visit" });
  expect(resolved.find((r) => r.title === "Anticoagulant therapy")).toMatchObject({ resolvedByName: expect.stringMatching(/hygienist1/), resolutionReason: "Stopped again, confirmed by phone" });   // stage 5 (S05) reactivates and re-resolves it: the latest resolution is shown
  await pages.hygienist1.goto(`/patients/${ids.alice}/safety`);
  await pages.hygienist1.getByText(/^Resolved alerts \(\d+\)$/).click();                              // resolved alerts sit in a collapsed section (SafetyPanel)
  await expect(pages.hygienist1.getByText(/by R05 hygienist1: Checked at the hygiene visit/).first()).toBeVisible();

  const desk = pages.frontdesk1;
  const sent = await call(pages.dentist1, "post", "/api/messages", { recipientUserIds: [ids.frontdesk1], subject: "Urgent: room change", body: "Alice's appointment moves to the Annex.", priority: "Urgent",
    relatedPatientId: null }, { "Idempotency-Key": "chain-s11-urgent" });
  expect(sent.status, JSON.stringify(sent.body)).toBe(201);
  const withMessage = async () => itemsOf<Note>(await get<unknown>(desk, "/api/notifications?status=unread")).filter((n) => n.messageId);
  await expect.poll(async () => (await withMessage()).length, { timeout: 60_000, intervals: [1_000] }).toBeGreaterThanOrEqual(1);
  const pending = await withMessage();
  await desk.goto("/messages");
  for (const n of pending) {                                                                        // open every message that still has an unread notice, through its inbox link
    const link = desk.locator(`a[href="/messages/${n.messageId}"]`);
    await expect(link, `inbox link for unread notice ${n.id} (${n.kind})`).toHaveCount(1);
    const opened = desk.waitForResponse((r) => r.request().method() === "GET" && new URL(r.url()).pathname === `/api/messages/${n.messageId}`);
    await link.click();
    expect((await opened).status(), "the message opens (and is marked read)").toBe(200);
    await expect(desk).toHaveURL(new RegExp(`/messages/${n.messageId}$`));
    await desk.goto("/messages");
  }
  const left = await withMessage();
  expect(left.map((n) => `${n.kind} ${n.messageId}`), "opening the messages empties the unread list").toEqual([]);
});
