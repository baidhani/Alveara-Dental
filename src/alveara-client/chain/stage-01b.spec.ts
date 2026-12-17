import { test, expect } from "./harness";   // G9 R01: every step runs under the 14.e / 14.f checks
import type { Page } from "@playwright/test";
import { ADMIN, ADMIN_PASSWORD, DAY, call, clockNow, signIn } from "./stage3-support";
import { R05_STAFF } from "./r05Accounts";
import type { R05User } from "./r05Accounts";
import { CATALOG } from "./r05Catalog";

// ALV-N028 G9: stage 1, second file - the practice configuration of R05 E1-E9 (manifest S01.016010 to S01.016090; raw log 123-141). Runs after stage-01.spec.ts
// (the six R05 logins exist) and before stage 2. Names differ from the ones stage 3 creates for itself (Operatory 1, Hygiene 1, New patient exam, Dr. Dana,
// Harper), so nothing here collides with it. The five catalog codes L1000-L5000 are the ones later stages plan, complete and bill (R05 rows 675-676, 818).
// Assumption (logged in the G9 evidence): R05 keeps only L1000 (Exam, 75.00, Diagnostic, whole mouth), L3000 (composite filling, 180.00, tooth surface) and
// L4000 (crown) in full; L2000 and L5000 and the crown's fee are chosen here.

test.describe.configure({ mode: "serial" });

let admin: Page;
const staff: Partial<Record<R05User, string>> = {};
const provider: { dentist?: string; hygienist?: string } = {};
const mdy = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;   // the practice date format (default MDY)
test.beforeAll(async ({ browser }) => {
  admin = await (await browser.newContext()).newPage();
  await signIn(admin, ADMIN, ADMIN_PASSWORD);
});

test("[S01.016010] E1 practice name, phone and address save and read back; time zone and currency are shown read-only (F-019)", async () => {
  await admin.goto("/admin/configuration");
  await admin.getByLabel("Practice name").fill("Chain Practice");
  await admin.getByLabel("Phone").fill("555-010-0100");
  await admin.getByLabel("Address").fill("1 Main St, Springfield, IL 62701");
  await admin.getByRole("button", { name: "Save practice information" }).click();
  await expect(admin.getByText("Practice information saved.")).toBeVisible();
  await admin.reload();
  await expect(admin.getByLabel("Practice name")).toHaveValue("Chain Practice");
  await expect(admin.getByLabel("Phone")).toHaveValue("555-010-0100");
  await expect(admin.getByLabel("Address")).toHaveValue("1 Main St, Springfield, IL 62701");
  for (const label of ["Time zone", "Currency"]) {
    const field = admin.getByLabel(label, { exact: true });
    expect(await field.evaluate((el) => (el as HTMLInputElement).readOnly || (el as HTMLInputElement).disabled), `${label} is read-only`).toBe(true);
  }
  const saved = (await (await admin.request.get("/api/config/practice")).json()) as { name: string; timeZoneId: string; currency: string };
  expect([saved.name, saved.timeZoneId, saved.currency]).toEqual(["Chain Practice", "America/Chicago", "USD"]);
});

test("[S01.016020] E2 the six staff profiles exist, each linked to its login (deactivating a profile disables its login: proven in S01.0100)", async () => {
  const users = (await (await admin.request.get("/api/auth/users")).json()) as { id: string; username: string }[];
  const titles: Record<R05User, string> = { frontdesk1: "Front desk", dentist1: "Dentist", hygienist1: "Hygienist", assistant1: "Dental assistant", billing1: "Billing", manager1: "Office manager" };
  for (const username of Object.keys(R05_STAFF) as R05User[]) {
    const account = users.find((u) => u.username === username)!.id;
    const r = await call(admin, "post", "/api/test-support/staff-profiles", { displayName: `R05 ${username}`, jobTitle: titles[username], userAccountId: account });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    staff[username] = r.body.id as string;
  }
  const list = (await (await admin.request.get("/api/config/staff")).json()) as { id: string; displayName: string; isActive?: boolean }[];
  for (const username of Object.keys(R05_STAFF) as R05User[]) expect(list.find((s) => s.id === staff[username])?.displayName).toBe(`R05 ${username}`);
});

test("[S01.016030] E3 providers are made only from eligible staff: dentist1 and hygienist1 become providers; frontdesk1 is refused with the reason (PD-31)", async () => {
  const make = (id: string, specialty: string) => call(admin, "post", "/api/config/providers", { staffProfileId: id, specialty });
  const refused = await make(staff.frontdesk1!, "Dentist");
  expect(refused.status).toBe(400);
  expect(JSON.stringify(refused.body)).toContain("Only a dentist or hygienist can be a provider.");
  const d = await make(staff.dentist1!, "Dentist");
  const h = await make(staff.hygienist1!, "Hygienist");
  expect([d.status, h.status]).toEqual([201, 201]);
  provider.dentist = d.body.id as string;
  provider.hygienist = h.body.id as string;
});

test("[S01.016040] E4 the location is created; operatories save and list alphabetically; a duplicate name is refused and nothing is added", async () => {
  // the practice's one active location (operatories need it); stage 3 finds it by name instead of creating it
  expect((await call(admin, "post", "/api/config/locations", { name: "Chain Dental" })).status).toBe(201);
  for (const name of ["Surgery 2", "Annex", "Consult"]) expect((await call(admin, "post", "/api/config/operatories", { name })).status, name).toBe(201);
  const dup = await call(admin, "post", "/api/config/operatories", { name: "Annex" });
  expect([dup.status, dup.body.error]).toEqual([409, "operatory_name_taken"]);
  const names = ((await (await admin.request.get("/api/config/operatories")).json()) as { name: string }[]).map((o) => o.name);
  expect(names.filter((n) => n === "Annex")).toHaveLength(1);
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
});

test("[S01.016050] E5 appointment types save with a duration in 5-minute steps; 47 minutes is refused", async () => {
  expect((await call(admin, "post", "/api/config/appointment-types", { name: "Cleaning", defaultDurationMinutes: 45 })).status).toBe(201);
  const odd = await call(admin, "post", "/api/config/appointment-types", { name: "Odd length", defaultDurationMinutes: 47 });
  expect([odd.status, odd.body.error]).toEqual([400, "invalid_duration"]);
  const names = ((await (await admin.request.get("/api/config/appointment-types")).json()) as { name: string }[]).map((t) => t.name);
  expect(names).toContain("Cleaning");
  expect(names).not.toContain("Odd length");
});

test("[S01.016060] E6 weekly hours and a blocked time save; the provider is not available outside them; end-before-start is refused; each provider shows its own hours (F-025)", async () => {
  const hours = async (id: string, windows: { dayOfWeek: number; startLocal: string; endLocal: string }[]) => {
    const current = (await (await admin.request.get(`/api/config/providers/${id}/availability`)).json()) as { revision: number };
    return call(admin, "put", `/api/config/providers/${id}/availability`, { windows, revision: current.revision });
  };
  expect((await hours(provider.dentist!, [1, 2, 3, 4, 5].map((d) => ({ dayOfWeek: d, startLocal: "08:00", endLocal: "16:00" })))).status).toBe(200);
  expect((await hours(provider.hygienist!, [2, 3, 4].map((d) => ({ dayOfWeek: d, startLocal: "09:00", endLocal: "13:00" })))).status).toBe(200);
  const before = (await (await admin.request.get(`/api/config/providers/${provider.dentist}/availability`)).json()) as { revision: number };
  const backwards = await hours(provider.dentist!, [{ dayOfWeek: 1, startLocal: "10:00", endLocal: "09:00" }]);
  expect([backwards.status, backwards.body.error]).toEqual([400, "invalid_range"]);
  expect(((await (await admin.request.get(`/api/config/providers/${provider.dentist}/availability`)).json()) as { revision: number }).revision).toBe(before.revision);
  expect((await call(admin, "post", `/api/config/providers/${provider.dentist}/blocked-time`, { startLocal: `${DAY}T14:00`, endLocal: `${DAY}T15:00`, reason: "Team meeting", calendarLabel: "meeting" })).status).toBe(201);

  const check = async (local: string) => (await (await admin.request.get(`/api/config/scheduling/availability-check?providerId=${provider.dentist}&startUtc=${encodeURIComponent(`${DAY}T${local}:00-06:00`)}&durationMinutes=30`)).json()) as { available: boolean; reason: string | null };
  expect(await check("07:00")).toEqual({ available: false, reason: "outside_working_hours" });
  expect(await check("14:15")).toEqual({ available: false, reason: "blocked_time" });
  expect((await check("10:00")).available).toBe(true);

  // F-025 in the browser: a row error shows while the row is wrong, Save waits, and the error clears once the rows are back to the saved hours.
  await admin.goto("/admin/configuration?tab=availability");
  await admin.getByLabel("Provider", { exact: true }).selectOption(provider.dentist!);
  await expect(admin.getByLabel("End time for window 1")).toHaveValue("16:00");
  await expect(admin.getByLabel("End time for window 5")).toHaveValue("16:00");                         // Monday to Friday: the new row below is window 6
  await admin.getByRole("button", { name: "Add window" }).click();
  await admin.getByLabel("End time for window 6").fill("07:00");
  await expect(admin.getByText("A window must end after it starts.")).toBeVisible();
  await expect(admin.getByRole("button", { name: "Save weekly hours" })).toBeDisabled();
  await admin.getByRole("button", { name: "Remove window 6" }).click();
  await expect(admin.getByText("A window must end after it starts.")).toHaveCount(0);
  await expect(admin.getByText("Unsaved changes")).toHaveCount(0);                                     // back to the saved hours: nothing to discard
  // switching provider shows that provider's own hours, with nothing left over
  await admin.getByLabel("Provider", { exact: true }).selectOption(provider.hygienist!);
  await expect(admin.getByLabel("End time for window 1")).toHaveValue("13:00");
  await expect(admin.getByLabel("End time for window 4")).toHaveCount(0);
});

test("[S01.016070] E7 the scheduling preview shows the provider's hours and the blocked time with its label and local times (F-026)", async () => {
  // The preview shows blocked time for 14 days from the browser's own practice-local today (F-026, N27-7). The runner injects the server's clock; the
  // browser is given the same time here (time keeps running), as a real browser and server agree - otherwise the preview would start on the machine's date.
  await admin.clock.setSystemTime(new Date((await clockNow(admin)).utcNow));
  await admin.goto("/admin/configuration?tab=availability");
  await admin.getByRole("tab", { name: "Scheduling preview" }).click();
  await expect(admin.getByText(/R05 dentist1/).first()).toBeVisible();
  await expect(admin.getByText(`${mdy(DAY)} 14:00-15:00 Meeting`)).toBeVisible();
  await expect(admin.getByText("Team meeting")).toHaveCount(0);                                          // the private reason is never shown
});

test("[S01.016080] E8 the empty catalog shows its empty state and the Add form; L1000-L5000 save with their fees; a duplicate code and a bad fee are refused with nothing saved (F-020, F-027, F-028)", async () => {
  await admin.goto("/procedures");
  await expect(admin.getByText("No procedures found")).toBeVisible();
  await admin.getByRole("button", { name: "Add a procedure" }).click();
  await expect(admin.getByRole("form", { name: "Add a procedure" })).toBeVisible();
  await admin.keyboard.press("Escape");
  for (const p of CATALOG) {
    const r = await call(admin, "post", "/api/procedures", { codeSystem: "Local", ...p });
    expect(r.status, `${p.code}: ${JSON.stringify(r.body)}`).toBe(200);
  }
  const dup = await call(admin, "post", "/api/procedures", { codeSystem: "Local", code: "L1000", description: "Exam again", category: "Diagnostic", scope: "WholeMouth", fee: 80 });
  expect(dup.status, "duplicate code").toBeGreaterThanOrEqual(400);
  const badFee = await call(admin, "post", "/api/procedures", { codeSystem: "Local", code: "L9999", description: "Bad fee", category: "Other", scope: "WholeMouth", fee: -5 });
  expect(badFee.status, "negative fee").toBe(400);
  const list = (await (await admin.request.get("/api/procedures")).json()) as { code: string; codeSystem: string; version: { fee: number } }[];   // the fee is per version
  expect(list.map((x) => x.code).sort()).toEqual(CATALOG.map((c) => c.code));
  for (const p of CATALOG) expect(list.find((x) => x.code === p.code)?.version.fee, p.code).toBe(p.fee);
  expect(new Set(list.map((x) => x.codeSystem))).toEqual(new Set(["Local"]));                           // one code-system name everywhere (F-028)
  await admin.reload();
  const rows = admin.getByRole("list", { name: "Procedures" }).getByRole("listitem");                     // the catalog is a list, one row per procedure
  await expect(rows).toHaveCount(CATALOG.length);
  for (const p of CATALOG) await expect(admin.getByLabel(`Fee and change history of ${p.code}`, { exact: true })).toBeVisible();
});

test("[S01.016090] E9 the registration requirements page shows the fields that are always required", async () => {
  await admin.goto("/admin/patient-registration");
  await expect(admin.getByRole("heading", { name: "Patient registration requirements" })).toBeVisible();
  await expect(admin.getByText("Name, date of birth, phone and address are always required.")).toBeVisible();
  await expect(admin.getByRole("form", { name: "Patient registration requirements" })).toBeVisible();
});
