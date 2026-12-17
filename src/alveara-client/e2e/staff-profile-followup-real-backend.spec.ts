import { mkdirSync } from "node:fs";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { createAccount, createStaffProfile } from "./support/testAccounts";

// ALV-N035 R02 (review R01 items 1 and 3): short real-backend follow-up, run with scripts/Invoke-RealBackendWalkthrough.ps1
// -Config playwright.staff-profile-followup.config.ts -OutputVariable STAFF_PROFILE_FU_E2E_OUT on a fresh AlveraWalk_* database.
// FU-1 (AC-3): an incomplete legacy profile (linked to a Dentist login) is offered in the provider picker, becomes a provider, an appointment is booked for it in the
//   Schedule page and loads again (list and calendar) while the profile is still incomplete.
// FU-2 (AC-5): a staff member whose photo the administrator uploaded signs in; My profile loads, the own-photo request returns 200 and the image renders.
// No password panel is opened: every account is a test-support fixture with a known password, so no screenshot can show a temporary password.

test.describe.configure({ mode: "serial" });

const PASSWORD = "Walkthrough-Pass-1!";
const stamp = Date.now();
const suffix = String(stamp).slice(-6);
const DAY = "2030-01-14";                                                          // a Monday far in the future (the page never books the past)
const LEGACY = `Legacy Lane ${suffix}`;

let adminContext: BrowserContext;
let admin: Page;

function shot(page: Page, name: string) {
  const dir = process.env.STAFF_PROFILE_FU_E2E_OUT ?? test.info().outputDir;
  mkdirSync(dir, { recursive: true });
  return page.screenshot({ path: path.join(dir, name), fullPage: true });
}
const csrf = async (page: Page) => (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;
async function api(page: Page, method: "get" | "post" | "put", url: string, data?: unknown, headers: Record<string, string> = {}) {
  const h = method === "get" ? headers : { "X-CSRF-Token": await csrf(page), ...headers };
  const response = await page.request[method](url, method === "get" ? { headers: h } : { headers: h, data });
  return { status: response.status(), body: (await response.json().catch(() => ({}))) as any };
}
async function signIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

/** A plain RGB PNG of the given size (CRC computed here, so no image file is committed). */
function png(width: number, height: number, rgb: [number, number, number]): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3).map((_, i) => rgb[i % 3])]);
  const pixels = deflateSync(Buffer.concat(Array.from({ length: height }, () => row)));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", pixels), chunk("IEND", Buffer.alloc(0))]);
}

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  adminContext = await browser.newContext();
  admin = await adminContext.newPage();
  const username = `fu-admin-${stamp}`;
  expect((await createAccount(admin.request, { username, password: PASSWORD, role: "Admin" })).ok()).toBeTruthy();
  await signIn(admin, username, PASSWORD);
});

test.afterAll(async () => {
  await adminContext.close();
});

test("FU-1 (AC-3) an incomplete legacy profile is a provider choice; an appointment is booked for it and loads again while it stays incomplete", async ({ browser }: { browser: Browser }) => {
  // a provider needs a Dentist or Hygienist login (existing rule), so the legacy case is an old-style profile (display name only, no separate
  // names) linked to a Dentist login: the test-support fixture writes exactly that, as the ALV-N035 migration left existing profiles
  const login = await createAccount(admin.request, { username: `fu-legacy-${stamp}`, password: PASSWORD, role: "Dentist" });
  expect(login.ok()).toBeTruthy();
  const fixture = await createStaffProfile(admin.request, { displayName: LEGACY, jobTitle: "Dentist", userAccountId: (await login.json()).id as string });
  expect(fixture.ok()).toBeTruthy();
  const legacyId = (await fixture.json()).id as string;
  const incomplete = async () => (await api(admin, "get", `/api/config/staff/${legacyId}`)).body.profileComplete as boolean;
  expect(await incomplete()).toBe(false);

  // the provider picker offers the incomplete profile, selected by id
  await admin.goto("/admin/configuration?tab=providers");
  await admin.getByRole("button", { name: "Add provider" }).click();
  const form = admin.getByRole("form", { name: /provider/ });
  const picker = form.getByLabel("Staff member");
  await expect(picker.locator(`option[value="${legacyId}"]`)).toHaveText(LEGACY);
  await picker.selectOption(legacyId);
  await form.getByLabel("Specialty", { exact: true }).selectOption("GEN");
  await shot(admin, "FU-1-provider-picker-legacy.png");
  await form.getByRole("button", { name: "Add provider" }).click();
  await expect(admin.getByText("Added the provider.")).toBeVisible();
  const providers = (await api(admin, "get", "/api/config/providers?includeInactive=true")).body as { id: string; staffProfileId: string }[];
  const providerId = providers.find((p) => p.staffProfileId === legacyId)!.id;
  expect(providerId).toBeTruthy();

  // practice set-up for one booking: location, operatory, appointment type, weekday hours, one patient
  expect((await api(admin, "post", "/api/config/locations", { name: "Main Office" })).status).toBe(201);
  expect((await api(admin, "post", "/api/config/operatories", { name: "Op 1" })).status).toBe(201);
  expect((await api(admin, "post", "/api/config/appointment-types", { name: "Exam", defaultDurationMinutes: 60 })).status).toBe(201);
  const current = (await api(admin, "get", `/api/config/providers/${providerId}/availability`)).body as { revision: number };
  const windows = [1, 2, 3, 4, 5].map((dayOfWeek) => ({ dayOfWeek, startLocal: "08:00", endLocal: "17:00" }));
  expect((await api(admin, "put", `/api/config/providers/${providerId}/availability`, { windows, revision: current.revision })).status).toBe(200);

  const deskName = `fu-desk-${stamp}`;
  expect((await createAccount(admin.request, { username: deskName, password: PASSWORD, role: "FrontDesk" })).ok()).toBeTruthy();
  const context = await browser.newContext();
  const desk = await context.newPage();
  await signIn(desk, deskName, PASSWORD);
  const patient = await api(desk, "post", "/api/patients", { firstName: "Lia", lastName: `Legacy${suffix}`, dateOfBirth: "1980-02-02", sex: "Female", phone: "555-010-3131", addressLine1: "1 Main St", city: "Austin", state: "TX", postalCode: "78701" }, { "Idempotency-Key": `fu-patient-${stamp}` });
  expect(patient.status).toBe(201);

  // book in the Schedule page with the legacy provider
  await desk.goto("/schedule");
  await desk.getByRole("button", { name: "Book an appointment" }).click();
  await expect(desk.getByRole("form", { name: "New appointment" })).toBeVisible();
  await desk.getByRole("searchbox", { name: "Patient" }).fill("Lia");
  await desk.getByRole("button", { name: new RegExp(`Lia Legacy${suffix}`) }).click();
  await expect(desk.getByLabel("Provider *").locator(`option[value="${providerId}"]`)).toHaveText(new RegExp(LEGACY));
  await desk.getByLabel("Provider *").selectOption(providerId);
  await desk.getByLabel("Operatory *").selectOption({ label: "Op 1" });
  await desk.getByLabel("Appointment type *").selectOption({ label: "Exam (60 min)" });
  await desk.getByLabel("Date *").fill(DAY);
  await desk.getByLabel("Start time *").fill("09:00");
  await desk.getByRole("button", { name: "Book appointment" }).click();
  await expect(desk.getByText("Appointment booked.")).toBeVisible();
  await expect(desk.getByText("Appointment booked.").locator("..")).toContainText(LEGACY);
  await shot(desk, "FU-1-booked.png");

  // load it again: a fresh page load of the list and of the calendar day, the profile still incomplete
  await desk.reload();
  const listed = (await api(desk, "get", `/api/appointments?from=${DAY}&to=${DAY}`)).body as { id: string; providerName: string; startLocal: string; patientName: string }[];
  expect(listed).toHaveLength(1);
  expect(listed[0]).toMatchObject({ providerName: LEGACY, startLocal: `${DAY}T09:00`, patientName: `Lia Legacy${suffix}` });
  await desk.goto(`/calendar?day=${DAY}&appointment=${listed[0].id}`);
  // the linked appointment opens in its details dialog, which names the legacy provider
  const details = desk.getByRole("dialog", { name: `Appointment: Lia Legacy${suffix}` });
  await expect(details).toBeVisible();
  await expect(details).toContainText(LEGACY);
  await expect(desk.getByRole("button", { name: new RegExp(`^09:00 to 10:00, Lia Legacy${suffix}, Exam, ${LEGACY}`) })).toBeVisible();
  await shot(desk, "FU-1-calendar-reloaded.png");
  expect(await incomplete()).toBe(false);
  await context.close();
});

test("FU-2 (AC-5) a staff member with an uploaded photo sees their own image on My profile", async ({ browser }: { browser: Browser }) => {
  const username = `fu-photo-${stamp}`;
  const made = await createAccount(admin.request, { username, password: PASSWORD, role: "Hygienist", withStaffProfile: true });
  expect(made.ok()).toBeTruthy();
  const staffId = (await made.json()).staffProfileId as string;
  expect(staffId).toBeTruthy();
  const row = (await api(admin, "get", `/api/config/staff/${staffId}`)).body as { rowVersion: string; displayName: string };

  const upload = await admin.request.put(`/api/config/staff/${staffId}/photo`, {
    headers: { "X-CSRF-Token": await csrf(admin) },
    multipart: { file: { name: "teal.png", mimeType: "image/png", buffer: png(240, 240, [20, 150, 150]) }, rowVersion: row.rowVersion },
  });
  expect(upload.status(), await upload.text()).toBe(200);
  const stored = (await api(admin, "get", `/api/config/staff/${staffId}`)).body as { hasPhoto: boolean; photoSha256: string };
  expect(stored.hasPhoto).toBe(true);

  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, username, PASSWORD);
  const ownPhoto = page.waitForResponse((r) => r.url().endsWith("/api/me/staff-profile/photo"));
  await page.goto("/my-profile");
  const response = await ownPhoto;
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(/^image\//);
  await expect(page.getByRole("heading", { name: "My profile" })).toBeVisible();
  const image = page.getByRole("img", { name: `Photo of ${row.displayName}` });
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await shot(page, "FU-2-my-profile-photo.png");
  // the own-photo route serves this person's photo only; the admin-side route is still refused to a Hygienist
  expect((await page.request.get(`/api/config/staff/${staffId}/photo`)).status()).toBe(403);
  await context.close();
});
