import { test, expect } from "./harness";   // G9 R01: every step runs under the 14.e / 14.f checks
import type { Browser, Page } from "@playwright/test";
import { ACCOUNTS, ADMIN, ADMIN_PASSWORD, DAY, book, call, cardOf, findAt, gotoBoard, historyOf, load, lookUpPractice, move, session, signIn, walk } from "./stage3-support";
import type { AccountKey, Practice } from "./stage3-support";

// ALV-N021 A2: stage 4 (visit flow) of the accumulated chain, R05 cases 3.11 and 3.12 (PKG-05), under the A2 rules: one path, the booked provider treats, completion waits for the checkout, a
// provider change moves the booking, blocked time flags what it covers. Runs after stage 3 (whose bookings it finds through the API); "now" is the injected Thursday 09:45 left by 3.09.
// Nothing here relies on the history's ORDER: on the injected clock events share one time and the history lists equal times by type.

test.describe.configure({ mode: "serial" });

let admin: Page;
let p: Practice;
const pages: Partial<Record<AccountKey, Page>> = {};
let alice = "";
let cara = "";

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  const context = await browser.newContext();
  admin = await context.newPage();
  await signIn(admin, ADMIN, ADMIN_PASSWORD);
  p = await lookUpPractice(admin);
  for (const key of Object.keys(ACCOUNTS) as AccountKey[]) pages[key] = (await session(browser, ACCOUNTS[key][0])).page;
  alice = (await findAt(admin, "Alice Anderson", "13:30")).id;
  cara = (await findAt(admin, "Cara Carter", "11:00")).id;
});

test("[S04.0010] 3.11 the desk confirms and checks Alice in from the Visit board (no check-in before confirmation); the history names who did it (F-071)", async () => {
  const desk = pages.desk!;
  await gotoBoard(desk);
  await expect(cardOf(desk, alice).getByRole("button", { name: "Check in Alice Anderson" })).toHaveCount(0);
  await cardOf(desk, alice).getByRole("button", { name: "Confirm Alice Anderson" }).click();
  await cardOf(desk, alice).getByRole("button", { name: "Check in Alice Anderson" }).click();
  await expect(desk.getByText("Alice Anderson is now checked in. Waiting for chairside staff to mark the patient ready.")).toBeVisible();
  const events = await historyOf(desk, alice);
  expect(events.find((e) => e.eventType === "CheckedIn")?.actorUserId).toBe(p.users.desk);
  expect(events.find((e) => e.eventType === "CheckedIn")?.detail).toMatch(/^Confirmed -> CheckedIn/);

  // ALV-N028 G9 (manifest S04.0010, F-071 ADD; ALV-N021 OD-12): check-in only on the appointment's practice day, and no completion before it.
  // Dev is booked for tomorrow and confirmed; checking in and completing today are refused and change nothing.
  const tomorrow = await book(desk, p, "dev", "10:00", p.dana, p.op1, "s4-f071-dev-tomorrow", "2026-01-16");
  expect(tomorrow.status, JSON.stringify(tomorrow.body)).toBe(201);
  const early = tomorrow.body.id as string;
  expect((await move(desk, early, "Confirmed", (await load(desk, early)).rowVersion)).status).toBe(200);
  const confirmed = await load(desk, early);
  const checkIn = await move(desk, early, "CheckedIn", confirmed.rowVersion);
  expect([checkIn.status, checkIn.body.error]).toEqual([409, "check_in_wrong_day"]);
  for (const target of ["Completed", "CheckedOut"]) expect((await move(pages.manager!, early, target, confirmed.rowVersion)).status, target).toBeGreaterThanOrEqual(400);
  const still = await load(desk, early);
  expect([still.status, still.flowState, still.rowVersion]).toEqual([confirmed.status, confirmed.flowState, confirmed.rowVersion]);
});

test("[S04.0020] 3.12 per role the moves are allowed or refused as the transition table says; moving to the chair never changes the booking (F-059)", async () => {
  const { desk, assistant, hygienist, dentist, manager } = pages as Record<AccountKey, Page>;
  // ALV-N028 G9 (manifest S04.0020, F-063; ALV-N021 OD-02/09/22): from Checked in, no role can complete the visit - nothing moves.
  const checkedIn = await load(desk, alice);
  expect(checkedIn.flowState).toBe("CheckedIn");
  const shortcut = async (who: Page) => { const r = await move(who, alice, "Completed", checkedIn.rowVersion); return [r.status, r.body.error, r.body.reason]; };
  expect(await shortcut(desk)).toEqual([409, "illegal_transition", null]);                 // front office may complete, but not from Checked in
  expect(await shortcut(manager)).toEqual([409, "illegal_transition", null]);
  expect(await shortcut(dentist)).toEqual([403, "visit_move_forbidden", "not_the_one_who_started_treatment"]);
  expect(await shortcut(hygienist)).toEqual([403, "visit_move_forbidden", "complete_not_permitted"]);   // not granted by default (OD-09)
  expect(await shortcut(assistant)).toEqual([403, "visit_move_forbidden", "complete_not_permitted"]);
  expect((await load(desk, alice)).rowVersion).toBe(checkedIn.rowVersion);

  const ready = await move(desk, alice, "Ready", (await load(desk, alice)).rowVersion);
  expect([ready.status, ready.body.reason]).toEqual([403, "chairside_only"]);
  await gotoBoard(assistant);
  await cardOf(assistant, alice).getByRole("button", { name: "Mark ready Alice Anderson" }).click();
  await cardOf(assistant, alice).getByRole("button", { name: "Seat patient Alice Anderson" }).click();
  await expect(cardOf(assistant, alice)).toContainText("Waiting for the booked provider to start treatment.");
  const seated = await load(assistant, alice);
  expect([seated.flowState, seated.providerName, seated.operatoryName, seated.startLocal]).toEqual(["Seated", "Dr. Dana", "Operatory 1", `${DAY}T13:30`]);
  const notHers = await move(hygienist, alice, "InTreatment", seated.rowVersion);   // Harper is a provider, but not Alice's booked one
  expect([notHers.status, notHers.body.reason]).toEqual([403, "booked_provider_only"]);
  const byAssistant = await move(assistant, alice, "InTreatment", seated.rowVersion);
  expect(byAssistant.status).toBe(403);
  // ALV-N028 G9 (manifest S04.0020, F-059; ALV-N021 OD-06/08): the front desk cannot start or end treatment - no control on its card, and the API refuses.
  const deskStart = await move(desk, alice, "InTreatment", seated.rowVersion);
  expect([deskStart.status, deskStart.body.reason]).toEqual([403, "booked_provider_only"]);
  await gotoBoard(desk);
  await expect(cardOf(desk, alice)).toContainText("Waiting for the booked provider to start treatment.");
  await expect(cardOf(desk, alice).getByRole("button", { name: "Start treatment Alice Anderson" })).toHaveCount(0);
  await gotoBoard(dentist);
  await cardOf(dentist, alice).getByRole("button", { name: "Start treatment Alice Anderson" }).click();
  await expect(cardOf(dentist, alice)).toHaveAttribute("data-flow", "InTreatment");
  const deskEnd = await move(desk, alice, "CheckedOut", (await load(desk, alice)).rowVersion);
  expect([deskEnd.status, deskEnd.body.reason]).toEqual([403, "booked_provider_only"]);
  await gotoBoard(desk);
  await expect(cardOf(desk, alice)).toHaveAttribute("data-flow", "InTreatment");
  await expect(cardOf(desk, alice).getByRole("button", { name: "End treatment / ready for checkout Alice Anderson" })).toHaveCount(0);
  await cardOf(dentist, alice).getByRole("button", { name: "End treatment / ready for checkout Alice Anderson" }).click();
  await expect(cardOf(dentist, alice)).toHaveAttribute("data-flow", "CheckedOut");
});

test("[S04.0030] 3.12 a blocked time over a visit under way is refused with the visit listed, even when confirmed; nothing is saved (R03 b3) (F-053)", async () => {
  const url = `/api/config/providers/${p.dana}/blocked-time`;
  const before = ((await (await admin.request.get(url)).json()) as unknown[]).length;
  for (const confirmOverlaps of [false, true]) {
    const r = await call(admin, "post", url, { startLocal: `${DAY}T13:00`, endLocal: `${DAY}T14:30`, reason: "Meeting", calendarLabel: "meeting", confirmOverlaps });
    expect([r.status, r.body.error], `confirm=${confirmOverlaps}`).toEqual([409, "block_overlaps_active_visit"]);
    expect((r.body.overlaps as { appointmentId: string }[]).map((o) => o.appointmentId)).toEqual([alice]);
  }
  expect(((await (await admin.request.get(url)).json()) as unknown[]).length).toBe(before);
});

test("[S04.0040] 3.12 Complete waits for the checkout; the desk resolves it on the board and the manager completes Alice's visit (F-065)", async () => {
  const { desk, manager } = pages as Record<AccountKey, Page>;
  await gotoBoard(manager);
  await expect(cardOf(manager, alice).getByRole("button", { name: "Complete visit Alice Anderson" })).toBeDisabled();
  const refused = await move(manager, alice, "Completed", (await load(manager, alice)).rowVersion);
  expect([refused.status, refused.body.error]).toEqual([409, "checkout_incomplete"]);

  await gotoBoard(desk);
  await cardOf(desk, alice).getByRole("button", { name: "Checkout for Alice Anderson" }).click();   // U-089 test-only (2026-12-03): A4 F3b (5da9e9d) moved the checkout into a side panel
  const panel = desk.getByRole("dialog", { name: "Checkout for Alice Anderson" }).getByRole("region", { name: "Checkout for Alice Anderson" });
  for (const [form, outcome] of [[/patient has left/i, "Patient has left"], [/follow-up/i, "Patient declined"]] as const) {
    await panel.getByRole("form", { name: form }).getByRole("combobox").selectOption({ label: outcome });
    await panel.getByRole("form", { name: form }).getByRole("button", { name: "Record" }).click();
    await expect(panel).toContainText(`${outcome === "Patient has left" ? "Patient has left" : "Follow-up"} recorded.`);
  }
  // ALV-N028 G9 (manifest S04.0040, F-065; ALV-N021 OD-09/10): no dead end - once checkout is resolved the card names what comes next, and both the front desk
  // and the treating dentist are offered Complete (the board offers only moves the route allows); the manager then completes it.
  await gotoBoard(desk);
  await expect(cardOf(desk, alice)).toContainText("Ready for checkout — every item is resolved; the visit can be completed.");
  await expect(cardOf(desk, alice).getByRole("button", { name: "Complete visit Alice Anderson" })).toBeEnabled();
  await gotoBoard(pages.dentist!);
  await expect(cardOf(pages.dentist!, alice).getByRole("button", { name: "Complete visit Alice Anderson" })).toBeEnabled();
  await gotoBoard(manager);
  await cardOf(manager, alice).getByRole("button", { name: "Complete visit Alice Anderson" }).click();
  await manager.getByRole("alertdialog", { name: /^Complete the visit for Alice Anderson, / }).getByRole("button", { name: "Yes, complete the visit" }).click();   // U-089: A4 F5 (row 28b) board dialog
  await expect(cardOf(manager, alice)).toHaveAttribute("data-flow", "Completed");
  const types = (await historyOf(manager, alice)).map((e) => e.eventType);
  for (const t of ["Confirmed", "CheckedIn", "Ready", "Seated", "TreatmentStarted", "CheckedOut", "Completed"]) expect(types, t).toContain(t);
  expect(types.filter((t) => t === "CheckoutRecorded")).toHaveLength(2);
});

test("[S04.0050] 3.12 the manager moves Cara's booking to Harper in Hygiene 1 with a reason (the booking moves; Harper is told); a chairside person may change only the room (F-061)", async () => {
  const { manager, assistant, hygienist } = pages as Record<AccountKey, Page>;
  await gotoBoard(assistant);
  await expect(cardOf(assistant, cara).getByRole("button", { name: "Change room for Cara Carter" })).toBeVisible();
  await expect(cardOf(assistant, cara).getByRole("button", { name: "Change provider or room for Cara Carter" })).toHaveCount(0);

  // ALV-N028 G9 (manifest S04.0050, F-061 ADD; ALV-N021 OD-14): a reassignment goes through the booking guards. With Dev booked to Harper in Hygiene 1 at
  // Cara's time, moving Cara onto that provider, or into that room, is refused with the reason and nothing moves; the blocker is then cancelled.
  const blocker = await book(pages.desk!, p, "dev", "11:00", p.harper, p.hyg1, "s4-f061-dev-1100");
  expect(blocker.status, JSON.stringify(blocker.body)).toBe(201);
  const before = await load(manager, cara);
  const ontoBusyProvider = await call(manager, "put", `/api/visits/${cara}/assignment`, { providerId: p.harper, operatoryId: p.op1, rowVersion: before.rowVersion, reason: "F-061 guard" });
  expect([ontoBusyProvider.status, ontoBusyProvider.body.error]).toEqual([409, "provider_double_booked"]);
  const intoBusyRoom = await call(manager, "put", `/api/visits/${cara}/assignment`, { providerId: p.dana, operatoryId: p.hyg1, rowVersion: before.rowVersion, reason: "F-061 guard" });
  expect([intoBusyRoom.status, intoBusyRoom.body.error]).toEqual([409, "operatory_conflict"]);
  const unchanged = await load(manager, cara);
  expect([unchanged.providerName, unchanged.operatoryName, unchanged.rowVersion]).toEqual([before.providerName, before.operatoryName, before.rowVersion]);
  expect((await historyOf(manager, cara)).filter((e) => e.eventType === "ProviderReassigned")).toHaveLength(0);
  const freed = await call(pages.desk!, "post", `/api/appointments/${blocker.body.id as string}/cancel`, { category: "office", note: "F-061 blocker", rowVersion: (await load(manager, blocker.body.id as string)).rowVersion });
  expect(freed.status, JSON.stringify(freed.body)).toBe(200);
  // ... and onto the provider's blocked time: refused with the reason, nothing moves; the block is then removed.
  const blockUrl = `/api/config/providers/${p.harper}/blocked-time`;
  const block = await call(admin, "post", blockUrl, { startLocal: `${DAY}T11:00`, endLocal: `${DAY}T12:00`, reason: "F-061 guard", calendarLabel: "meeting" });
  expect(block.status, JSON.stringify(block.body)).toBe(201);
  const ontoBlocked = await call(manager, "put", `/api/visits/${cara}/assignment`, { providerId: p.harper, operatoryId: p.hyg1, rowVersion: before.rowVersion, reason: "F-061 guard" });
  expect([ontoBlocked.status, ontoBlocked.body.error]).toEqual([409, "provider_unavailable"]);
  expect(JSON.stringify(ontoBlocked.body)).toContain("blocked_time");
  expect((await load(manager, cara)).rowVersion).toBe(before.rowVersion);
  expect((await call(admin, "delete", `${blockUrl}/${block.body.id as string}`)).status).toBeLessThan(300);

  const noReason = await call(manager, "put", `/api/visits/${cara}/assignment`, { providerId: p.harper, operatoryId: p.hyg1, rowVersion: (await load(manager, cara)).rowVersion });
  expect([noReason.status, noReason.body.error]).toEqual([400, "reason_required"]);
  const moved = await call(manager, "put", `/api/visits/${cara}/assignment`, { providerId: p.harper, operatoryId: p.hyg1, rowVersion: (await load(manager, cara)).rowVersion, reason: "Dr. Dana is in surgery" });
  expect(moved.status, JSON.stringify(moved.body)).toBe(200);
  const now = await load(manager, cara);
  expect([now.providerName, now.operatoryName]).toEqual(["Harper", "Hygiene 1"]);
  const change = (await historyOf(manager, cara)).find((e) => e.eventType === "ProviderReassigned");
  expect([change?.actorUserId, change?.reason]).toEqual([p.users.manager, "Dr. Dana is in surgery"]);
  expect([change?.newProviderName, change?.newOperatoryName]).toEqual(["Harper", "Hygiene 1"]);   // ALV-N021 A2 (F-062, M4): where it went, recorded with the change
  const notices = await (await hygienist.request.get("/api/notifications?status=unread")).text();
  expect(notices).toMatch(/"kind":"appointment\.provider_reassigned"[^}]*"priority":"Urgent"/);
  expect(notices).not.toContain("Cara");
});

test("[S04.0060] 3.12 the desk checks Cara in and undoes it with a reason; the check-in stays in the history and she can be checked in again", async () => {
  const desk = pages.desk!;
  await walk(desk, cara, ["Confirmed", "CheckedIn"]);
  const noReason = await call(desk, "post", `/api/visits/${cara}/undo-check-in`, { rowVersion: (await load(desk, cara)).rowVersion });
  expect(noReason.status).toBe(400);
  const undone = await call(desk, "post", `/api/visits/${cara}/undo-check-in`, { reason: "Wrong patient called", rowVersion: (await load(desk, cara)).rowVersion });
  expect([undone.status, (undone.body as { flowState: string }).flowState]).toEqual([200, "Confirmed"]);
  const events = await historyOf(desk, cara);
  expect(events.filter((e) => e.eventType === "CheckedIn")).toHaveLength(1);
  expect(events.find((e) => e.eventType === "CheckInUndone")?.reason).toBe("Wrong patient called");
  await walk(desk, cara, ["CheckedIn"]);
});

test("[S04.0070] 3.12 blocked time over a booked appointment needs a confirmation and a reason, flags it, refuses its check-in until the desk keeps it (F-053)", async () => {
  const desk = pages.desk!;
  // Alice: not in 3.10's race (whose winner, Dev or Brian, varies) and no visit under way (her 13:30-14:30 visit is completed; 14:30 is back-to-back, allowed per 3.07)
  const dev = await book(desk, p, "alice", "14:30", p.harper, p.hyg1, "s4-alice-1430");
  expect(dev.status, JSON.stringify(dev.body)).toBe(201);
  const id = dev.body.id as string;
  await walk(desk, id, ["Confirmed"]);
  const url = `/api/config/providers/${p.harper}/blocked-time`;
  const unconfirmed = await call(admin, "post", url, { startLocal: `${DAY}T14:00`, endLocal: `${DAY}T15:30`, reason: "Course", calendarLabel: "training" });
  expect([unconfirmed.status, unconfirmed.body.error]).toEqual([409, "block_overlaps_appointments"]);
  expect((unconfirmed.body.overlaps as { appointmentId: string }[]).map((o) => o.appointmentId)).toEqual([id]);
  const noReason = await call(admin, "post", url, { startLocal: `${DAY}T14:00`, endLocal: `${DAY}T15:30`, calendarLabel: "training", confirmOverlaps: true });
  expect([noReason.status, noReason.body.error]).toEqual([400, "reason_required"]);
  expect((await call(admin, "post", url, { startLocal: `${DAY}T14:00`, endLocal: `${DAY}T15:30`, reason: "Course", calendarLabel: "training", confirmOverlaps: true })).status).toBe(201);

  await gotoBoard(desk);
  await expect(cardOf(desk, id)).toContainText("Blocked time");
  await expect(cardOf(desk, id).getByRole("button", { name: "Check in Alice Anderson" })).toBeDisabled();
  const refused = await move(desk, id, "CheckedIn", (await load(desk, id)).rowVersion);
  expect([refused.status, refused.body.error]).toEqual([409, "block_flag_unresolved"]);
  await cardOf(desk, id).getByRole("button", { name: "Keep despite blocked time Alice Anderson" }).click();
  await desk.getByRole("dialog").getByLabel("Reason (required)").fill("Harper sees Alice before the course");
  await desk.getByRole("dialog").getByRole("button", { name: "Keep appointment" }).click();   // U-089: A4 F5 part 13 (row 28) reason dialog
  await expect(cardOf(desk, id).getByRole("button", { name: "Check in Alice Anderson" })).toBeEnabled();
  await walk(desk, id, ["CheckedIn"]);
  expect((await historyOf(desk, id)).find((e) => e.eventType === "KeptDespiteBlock")?.reason).toBe("Harper sees Alice before the course");
});

test("[S04.0080] F-063 a hygienist completes their own visit only when granted, and only after the checkout; the permission change is audited and restored", async () => {
  // ALV-N028 G9 (owner Go 2026-12-12; ALV-N021 OD-09/22): the existing permission-policy API (PUT /api/permissions/overrides), no product or default-role change.
  // The visit is Dev's, booked to Harper (the hygienist's own provider record) at 16:00, after Harper's 14:00-15:30 course; Harper starts and ends treatment herself.
  const { desk, assistant, hygienist } = pages as Record<AccountKey, Page>;
  const ROLE = "Hygienist", PERMISSION = "CompleteOwnStartedVisit";
  type Cell = { permission: string; effective: boolean; source: string };
  const cellNow = async () => {
    const policy = (await (await admin.request.get("/api/permissions/effective")).json()) as { version: number; roles: { role: string; permissions: Cell[] }[] };
    return { version: policy.version, cell: policy.roles.find((r) => r.role === ROLE)!.permissions.find((c) => c.permission === PERMISSION)! };
  };
  const setCell = async (effect: "Grant" | "Revert", reason: string, key: string) =>
    call(admin, "put", "/api/permissions/overrides", { role: ROLE, permission: PERMISSION, effect, reason, expectedVersion: (await cellNow()).version, confirmed: true }, { "Idempotency-Key": key });

  const original = await cellNow();
  expect(original.cell.effective, "the default: a hygienist does not hold it").toBe(false);
  const historyBefore = ((await (await admin.request.get("/api/permissions/history?pageSize=200")).json()) as { total: number }).total;

  const booked = await book(desk, p, "dev", "16:00", p.harper, p.hyg1, "s4-f063-dev-1600");
  expect(booked.status, JSON.stringify(booked.body)).toBe(201);
  const id = booked.body.id as string;
  await walk(desk, id, ["Confirmed", "CheckedIn"]);
  await walk(assistant, id, ["Ready", "Seated"]);
  await walk(hygienist, id, ["InTreatment", "CheckedOut"]);
  const checkout = async (item: string, outcome: string) => {
    const r = await call(desk, "post", `/api/appointments/${id}/checkout/${item}`, { outcome }, { "Idempotency-Key": `chain-s4-f063-${item}` });
    expect(r.status, `${item}: ${JSON.stringify(r.body)}`).toBe(200);
  };
  // Dev's follow-up is already booked (the 2026-01-16 visit of S04.0010), so the server resolves that item itself; the departure stays open until recorded below.
  const readiness = (await (await desk.request.get(`/api/appointments/${id}/checkout`)).json()) as { openItemCodes: string[]; items: { code: string; resolved: boolean }[] };
  expect(readiness.openItemCodes).toEqual(["departure"]);
  expect(readiness.items.find((i) => i.code === "follow_up")?.resolved).toBe(true);

  // 1. Not granted: refused although she started this visit; nothing moves.
  const before = await load(hygienist, id);
  const ungranted = await move(hygienist, id, "Completed", before.rowVersion);
  expect([ungranted.status, ungranted.body.reason]).toEqual([403, "complete_not_permitted"]);
  expect((await load(hygienist, id)).flowState).toBe("CheckedOut");

  let granted = false;
  try {
    // 2. Granted through the policy API (audited) ...
    const grant = await setCell("Grant", "ALV-N028 G9 chain: F-063 proof (restored in this step)", "chain-s4-f063-grant");
    expect(grant.status, JSON.stringify(grant.body)).toBe(200);
    granted = true;
    expect((await cellNow()).cell.effective).toBe(true);
    // ... still no bypass: the open departure item keeps the visit from completing, nothing moves
    const early = await move(hygienist, id, "Completed", (await load(hygienist, id)).rowVersion);
    expect([early.status, early.body.error]).toEqual([409, "checkout_incomplete"]);
    expect((await load(hygienist, id)).flowState).toBe("CheckedOut");
    await checkout("departure", "patient_left");
    // ... and once the checkout is resolved she completes her own visit
    const done = await move(hygienist, id, "Completed", (await load(hygienist, id)).rowVersion);
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    const completed = (await historyOf(hygienist, id)).find((e) => e.eventType === "Completed");
    expect(completed?.actorUserId).toBe(p.users.hygienist);
  } finally {
    // 3. Restored to the default (Revert removes the override), whatever happened above.
    if (granted) {
      const revert = await setCell("Revert", "ALV-N028 G9 chain: F-063 proof finished; back to the default", "chain-s4-f063-revert");
      expect(revert.status, JSON.stringify(revert.body)).toBe(200);
    }
  }
  const restored = await cellNow();
  expect([restored.cell.effective, restored.cell.source]).toEqual([original.cell.effective, original.cell.source]);

  // 4. Both changes are in the immutable policy history, by the administrator, with their reasons; kept with the run's evidence.
  const history = (await (await admin.request.get("/api/permissions/history?pageSize=200")).json()) as {
    total: number; items: { role: string; permission: string; oldEffective: boolean; newEffective: boolean; reason: string; changedByUserId: string; changedAtUtc: string; policyVersion: number; kind: string }[] };
  expect(history.total).toBe(historyBefore + 2);
  const changes = history.items.filter((i) => i.role === ROLE && i.permission === PERMISSION).sort((a, b) => a.policyVersion - b.policyVersion);
  expect(changes.map((c) => [c.oldEffective, c.newEffective, c.reason])).toEqual([
    [false, true, "ALV-N028 G9 chain: F-063 proof (restored in this step)"],
    [true, false, "ALV-N028 G9 chain: F-063 proof finished; back to the default"],
  ]);
  expect(new Set(changes.map((c) => c.changedByUserId)).size).toBe(1);
  await test.info().attach("F-063 permission history", { body: JSON.stringify({ original: original.cell, restored: restored.cell, changes }, null, 2), contentType: "application/json" });
});
