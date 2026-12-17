import { mkdirSync } from "node:fs";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { createAccount, createStaffProfile, fillStaffNames } from "./support/testAccounts";

// ALV-N035 W2 (brief section 10): staff profiles in a real browser against the real application (ChainHost under Test, started by
// scripts/Invoke-RealBackendWalkthrough.ps1 -Config playwright.staff-profile.config.ts -OutputVariable STAFF_PROFILE_E2E_OUT on an AlveraWalk_* database).
// Covers: add with every field; edit (private values kept); legacy completion keeps the display name; a ManagePracticeConfiguration-only user
// (OfficeManager's default set, no ManageUsers) never sees private fields and saves ordinary details; photo upload, replace, refused replacement
// (current photo kept) and remove; two staff with the same name told apart and the provider linked to the chosen id; "My profile"; a front-desk refusal.
// No temporary password is ever captured in a screenshot (the password panel is dismissed before any shot).

test.describe.configure({ mode: "serial" });

const PASSWORD = "Walkthrough-Pass-1!";
const stamp = Date.now();
const suffix = String(stamp).slice(-6);
const LAST = `Profile${suffix}`;                                                     // one word, so the form helper splits "Pat <LAST>" as first/last
const PERSON = { displayName: `Pat ${LAST}`, username: `pat-${stamp}` };
const DERIVED = `Pat Q. ${LAST}`;                                                    // with the middle initial "q" typed in SP-1
const TWIN_USERNAME = `pat-twin-${stamp}`;                                           // SP-6: another person with exactly the same names
const PRIVATE = { phone: "555-010-1234", email: `pat-${stamp}@example.test`, dateOfBirth: "1985-04-12", ecName: "Sam Profile", ecRelationship: "Partner", ecPhone: "555-010-9876" };

let adminContext: BrowserContext;
let admin: Page;
let personId = "";

type StaffRow = { id: string; displayName: string; userAccountId: string | null; rowVersion: string; hasPhoto?: boolean; photoSha256?: string | null; private?: Record<string, string | null> };

function shot(page: Page, name: string) {
  const dir = process.env.STAFF_PROFILE_E2E_OUT ?? test.info().outputDir;
  mkdirSync(dir, { recursive: true });
  return page.screenshot({ path: path.join(dir, name), fullPage: true });
}

const csrf = async (page: Page) => (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;
async function api(page: Page, method: "get" | "post" | "put", url: string, data?: unknown, headers: Record<string, string> = {}) {
  const h = method === "get" ? headers : { "X-CSRF-Token": await csrf(page), ...headers };
  const response = await page.request[method](url, method === "get" ? { headers: h } : { headers: h, data });
  return { status: response.status(), body: (await response.json().catch(() => ({}))) as any };
}
const staffRow = async (page: Page, id: string) => (await api(page, "get", `/api/config/staff/${id}`)).body as StaffRow;

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

async function openStaff(page: Page) {
  await page.goto("/admin/configuration?tab=staff");
  await expect(page.getByRole("button", { name: "Add staff member" })).toBeVisible();
}
const editButton = (page: Page, username: string) => page.getByRole("button", { name: new RegExp(`^Edit .* ${username}$`) });
const staffForm = (page: Page) => page.getByRole("form", { name: /staff member/ });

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
  const username = `sp-admin-${stamp}`;
  expect((await createAccount(admin.request, { username, password: PASSWORD, role: "Admin" })).ok()).toBeTruthy();
  await signIn(admin, username, PASSWORD);
});

test.afterAll(async () => {
  await adminContext.close();
});

test("SP-1 add a staff member with every field; the display name is derived and the private values are stored", async () => {
  await openStaff(admin);
  await admin.getByRole("button", { name: "Add staff member" }).click();
  const form = staffForm(admin);
  await fillStaffNames(form, PERSON.displayName, PRIVATE.phone);
  await form.getByLabel(/^Middle initial/).fill("q");
  await form.getByLabel(/^Job title/).fill("Hygienist");
  await form.getByLabel(/^Email/).fill(PRIVATE.email);
  await form.getByLabel(/^Date of birth/).fill(PRIVATE.dateOfBirth);
  await form.getByLabel(/^Emergency contact name/).fill(PRIVATE.ecName);
  await form.getByLabel(/^Emergency contact relationship/).fill(PRIVATE.ecRelationship);
  await form.getByLabel(/^Emergency contact phone/).fill(PRIVATE.ecPhone);
  await form.getByLabel("Username").fill(PERSON.username);
  await form.getByLabel("Role").selectOption("Hygienist");
  await shot(admin, "SP-1-add-form.png");
  await form.getByRole("button", { name: "Add staff member" }).click();
  await expect(admin.getByTestId("temporary-password")).toBeVisible();
  await admin.getByRole("button", { name: "Done, hide the password" }).click();   // dismissed before any screenshot

  const list = (await api(admin, "get", "/api/config/staff?includeInactive=true")).body as StaffRow[];
  const created = list.find((s) => s.displayName === DERIVED)!;
  expect(created, "the derived display name 'First M. Last'").toBeTruthy();
  personId = created.id;
  const full = await staffRow(admin, personId);
  expect(full.private).toMatchObject({ phone: PRIVATE.phone, email: PRIVATE.email, dateOfBirth: PRIVATE.dateOfBirth, emergencyContactName: PRIVATE.ecName });
  await shot(admin, "SP-1-staff-list.png");
});

test("SP-2 an ordinary edit keeps every private value", async () => {
  const before = await staffRow(admin, personId);
  await openStaff(admin);
  await editButton(admin, PERSON.username).click();
  await staffForm(admin).getByLabel(/^Job title/).fill("Lead hygienist");
  await staffForm(admin).getByRole("button", { name: "Save changes" }).click();
  await expect(admin.getByText("Saved changes to the staff member.")).toBeVisible();
  const after = await staffRow(admin, personId);
  expect((after as any).jobTitle).toBe("Lead hygienist");
  expect(after.private).toEqual(before.private);
});

test("SP-3 completing a legacy profile keeps its display name", async () => {
  const legacyName = `Legacy Lou ${suffix}`;
  const fixture = await createStaffProfile(admin.request, { displayName: legacyName, jobTitle: "Assistant", legacyUnlinked: true });
  expect(fixture.ok()).toBeTruthy();
  const legacyId = (await fixture.json()).id as string;
  await openStaff(admin);
  await admin.getByRole("button", { name: new RegExp(`^Edit ${legacyName}`) }).click();
  const form = staffForm(admin);
  await expect(form.getByText("Kept from before profiles had separate names.")).toBeVisible();
  await fillStaffNames(form, "Louis Legacy", "555-010-4321");
  await shot(admin, "SP-3-legacy-completion.png");
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(admin.getByText("Saved changes to the staff member.")).toBeVisible();
  const done = await staffRow(admin, legacyId);
  expect(done.displayName).toBe(legacyName);
  expect((done as any).firstName).toBe("Louis");
  expect((done as any).profileComplete).toBe(true);
});

test("SP-4 a ManagePracticeConfiguration-only user sees no private fields, saves ordinary details, and the private values stay", async ({ browser }: { browser: Browser }) => {
  const om = `sp-om-${stamp}`;
  expect((await createAccount(admin.request, { username: om, password: PASSWORD, role: "OfficeManager", withStaffProfile: true })).ok()).toBeTruthy();
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, om, PASSWORD);
  const seen = await staffRow(page, personId);
  expect(seen).not.toHaveProperty("private");                                    // absent, not null
  const refused = await api(page, "put", `/api/config/staff/${personId}`, { firstName: "Pat", middleInitial: "Q", lastName: LAST, jobTitle: "x", private: { phone: "555-000-0000" }, rowVersion: seen.rowVersion });
  expect(refused.status).toBe(403);
  expect(refused.body.error).toBe("private_fields_not_permitted");

  await openStaff(page);
  // without Manage users no usernames are loaded, so the row's Edit button carries the display name alone (unique at this point of the run)
  await page.getByRole("button", { name: `Edit ${DERIVED}`, exact: true }).click();
  const form = staffForm(page);
  await expect(form.getByLabel(/^Phone/)).toHaveCount(0);
  await expect(form.getByLabel(/^Email/)).toHaveCount(0);
  await form.getByLabel(/^Job title/).fill("Senior hygienist");
  await shot(page, "SP-4-office-manager-edit.png");
  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved changes to the staff member.")).toBeVisible();

  const owner = await staffRow(admin, personId);
  expect((owner as any).jobTitle).toBe("Senior hygienist");
  expect(owner.private).toMatchObject({ phone: PRIVATE.phone, email: PRIVATE.email, dateOfBirth: PRIVATE.dateOfBirth, emergencyContactPhone: PRIVATE.ecPhone });

  // "My profile": the office manager's own linked profile, read-only
  await page.goto("/my-profile");
  await expect(page.getByRole("heading", { name: "My profile" })).toBeVisible();
  await expect(page.getByText(/read-only here/)).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await shot(page, "SP-4-my-profile.png");
  await context.close();
});

test("SP-5 photo: upload, replace, a refused replacement keeps the current photo, remove", async () => {
  await openStaff(admin);
  const open = async () => {
    await admin.getByRole("button", { name: `Change photo of ${DERIVED}` }).click();
    return admin.getByRole("group", { name: /^Photo of / });
  };
  let dialog = await open();
  await dialog.getByLabel(/New photo/).setInputFiles({ name: "blue.png", mimeType: "image/png", buffer: png(200, 200, [30, 60, 200]) });
  await dialog.getByRole("button", { name: "Upload photo" }).click();
  await expect(admin.getByText(/Saved the photo of/)).toBeVisible();
  const first = await staffRow(admin, personId);
  expect(first.hasPhoto).toBe(true);

  dialog = await open();
  await dialog.getByLabel(/New photo/).setInputFiles({ name: "green.png", mimeType: "image/png", buffer: png(300, 240, [20, 180, 60]) });
  await dialog.getByRole("button", { name: "Upload photo" }).click();
  await expect(admin.getByText(/Saved the photo of/).last()).toBeVisible();
  await expect.poll(async () => (await staffRow(admin, personId)).photoSha256).not.toBe(first.photoSha256);
  const replaced = await staffRow(admin, personId);

  dialog = await open();
  await expect(dialog.getByRole("img")).toBeVisible();
  await dialog.getByLabel(/New photo/).setInputFiles({ name: "tiny.png", mimeType: "image/png", buffer: png(32, 32, [200, 0, 0]) });
  await dialog.getByRole("button", { name: "Upload photo" }).click();
  await expect(dialog.getByRole("alert")).toContainText("The current photo was kept.");
  await expect(dialog.getByRole("img")).toBeVisible();
  await shot(admin, "SP-5-refused-replacement.png");
  const kept = await staffRow(admin, personId);
  expect(kept.photoSha256).toBe(replaced.photoSha256);
  const served = await admin.request.get(`/api/config/staff/${personId}/photo`);
  expect(served.status()).toBe(200);
  expect(served.headers()["cache-control"]).toContain("no-store");
  await dialog.getByRole("button", { name: "Close" }).click();

  dialog = await open();
  await dialog.getByRole("button", { name: "Remove photo" }).click();
  await expect(admin.getByText(/Removed the photo of/)).toBeVisible();
  expect((await staffRow(admin, personId)).hasPhoto).toBe(false);
});

test("SP-6 a second person with the same name is created; lists tell them apart; the provider is linked to the chosen id", async () => {
  const created = await api(admin, "post", "/api/config/staff-members",
    { firstName: "Pat", middleInitial: "Q", lastName: LAST, jobTitle: "Dentist", username: TWIN_USERNAME, role: "Dentist", phone: "555-010-5555" },
    { "Idempotency-Key": `sp-twin-${stamp}` });
  expect(created.status, JSON.stringify(created.body)).toBe(201);              // same name, another username: created, not a conflict
  const twinId = created.body.staffProfileId as string;
  expect(twinId).not.toBe(personId);
  expect((await staffRow(admin, twinId)).displayName).toBe(DERIVED);
  const all = (await api(admin, "get", "/api/config/staff?includeInactive=true")).body as StaffRow[];
  expect(all.filter((x) => x.displayName === DERIVED)).toHaveLength(2);

  await admin.goto("/admin/configuration?tab=providers");
  await admin.getByRole("button", { name: "Add provider" }).click();
  const form = admin.getByRole("form", { name: /provider/ });
  await expect(form.getByLabel("Specialty", { exact: true })).toBeEnabled();
  const picker = form.getByLabel("Staff member");
  const same = (await picker.locator("option").allTextContents()).filter((l) => l.startsWith(DERIVED));
  expect(same).toHaveLength(2);
  expect(new Set(same).size).toBe(2);                                             // told apart by job title and username
  await shot(admin, "SP-6-picker-duplicates.png");
  await picker.selectOption(twinId);                                              // selection is by id
  await form.getByLabel("Specialty", { exact: true }).selectOption("GEN");
  await form.getByRole("button", { name: "Add provider" }).click();
  await expect(admin.getByText("Added the provider.")).toBeVisible();
  const providers = (await api(admin, "get", "/api/config/providers?includeInactive=true")).body as { staffProfileId: string }[];
  expect(providers.filter((p) => p.staffProfileId === twinId)).toHaveLength(1);
  expect(providers.filter((p) => p.staffProfileId === personId)).toHaveLength(0);
});

test("SP-7 a front-desk user is refused the staff list; a sign-in without a profile is told so on My profile", async ({ browser }: { browser: Browser }) => {
  const desk = `sp-desk-${stamp}`;
  expect((await createAccount(admin.request, { username: desk, password: PASSWORD, role: "FrontDesk" })).ok()).toBeTruthy();
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, desk, PASSWORD);
  expect((await api(page, "get", "/api/config/staff?includeInactive=true")).status).toBe(403);
  expect((await api(page, "get", `/api/config/staff/${personId}`)).status).toBe(403);
  expect((await page.request.get(`/api/config/staff/${personId}/photo`)).status()).toBe(403);
  await page.goto("/my-profile");
  await expect(page.getByText("This sign-in has no staff profile.")).toBeVisible();
  await context.close();
});
