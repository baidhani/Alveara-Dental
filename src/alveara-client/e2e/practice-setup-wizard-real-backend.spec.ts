import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { test, expect } from "./support/realBackendTest";
import type { BrowserContext, Page, Request } from "@playwright/test";
import { completeRequiredEnrolment } from "./support/mfaEnrolment";
import { fillStaffNames } from "./support/testAccounts";

// ALV-N034 (brief rev4 section 3; Part A R02): the guided Practice Setup in a real browser against the real application (ChainHost under Test on a fresh
// AlveraWalk_* database, -DatabaseState Fresh). First-run setup -> the Deployment Administrator adds the Practice Owner -> the owner's first sign-in and
// password change opens the wizard -> every step, with lost answers (route.fetch() then route.abort(): the server does the work, the browser never hears),
// same-name conflicts and stale saves -> Finish. Counts and values are checked through the API. All names are disposable test data.

test.describe.configure({ mode: "serial" });

const stamp = Date.now();
const DEPLOY = { username: "deploy-admin", password: "Deployment-Admin-Pass-1" };
const OWNER = { displayName: `Dr Owner ${stamp}`, username: `owner-${stamp}`, password: "Owner-Chosen-Pass-1" };

let ownerContext: BrowserContext;
let owner: Page;
let ownerTemporary = "";

function issueSetupToken(): string {
  const database = process.env.E2E_DB_NAME ?? "";
  expect(database, "E2E_DB_NAME must be set by the runner").toMatch(/^AlveraWalk_[A-Za-z0-9_]+$/);
  const server = process.env.ALVERA_SQL_SERVER ?? ".\\SQLEXPRESS";
  const dll = path.resolve(process.cwd(), "..", "Alveara.Api", "bin", "Debug", "net10.0", "Alveara.Api.dll");
  const output = execFileSync("dotnet", [dll, "setup", "issue-token"], {
    encoding: "utf8", timeout: 60_000,
    env: { ...process.env, ConnectionStrings__Alveara: `Server=${server};Database=${database};Trusted_Connection=True;TrustServerCertificate=True`, ASPNETCORE_ENVIRONMENT: "Production" },
  });
  const token = output.split(/\r?\n/).map((l) => l.trim()).find((l) => /^[0-9a-f]{64}$/.test(l));
  expect(token, "the setup command printed a token").toBeTruthy();
  return token!;
}

function shot(page: Page, name: string) {
  const dir = process.env.PRACTICE_SETUP_E2E_OUT ?? test.info().outputDir;
  mkdirSync(dir, { recursive: true });
  return page.screenshot({ path: path.join(dir, name), fullPage: true });
}

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** The next matching request reaches the server (route.fetch) and its answer is then dropped (route.abort): the write happened, the browser never heard. */
async function loseNextAnswer(page: Page, url: RegExp, method: string) {
  let used = false;
  await page.route(url, async (route) => {
    if (!used && route.request().method() === method) {
      used = true;
      await route.fetch();
      await route.abort("failed");
    } else await route.fallback();
  });
}

/** The next matching request never reaches the server. */
async function dropNextRequest(page: Page, url: RegExp, method: string) {
  let used = false;
  await page.route(url, async (route) => {
    if (!used && route.request().method() === method) { used = true; await route.abort("failed"); } else await route.fallback();
  });
}

/** Records every write to a URL, with its headers. */
function recordWrites(page: Page, url: RegExp) {
  const seen: Request[] = [];
  const on = (r: Request) => { if (r.method() !== "GET" && url.test(r.url())) seen.push(r); };
  page.on("request", on);
  return { seen, stop: () => page.off("request", on) };
}

/** Another administrator's change, made directly through the API with the owner's session (CSRF included). */
async function apiWrite(page: Page, method: "POST" | "PUT", url: string, data: unknown) {
  const { token } = await (await page.request.get("/api/auth/csrf-token")).json();
  const res = await page.request.fetch(url, { method, data, headers: { "X-CSRF-Token": token } });
  expect(res.ok(), `${method} ${url} -> ${res.status()} ${await res.text()}`).toBeTruthy();
  return res.json();
}

const getJson = async (page: Page, url: string) => (await page.request.get(url)).json();
const step = (page: Page, n: number) => page.getByRole("region", { name: new RegExp(`^Step ${n}:`) });

async function goToStep(page: Page, n: number) {
  await page.getByRole("button", { name: new RegExp(`^${n}\\. `) }).click();
  await expect(step(page, n)).toBeVisible();
}

async function openAdd(page: Page, noun: string) {
  await page.getByRole("button", { name: `Add ${noun}` }).first().click();
  return page.getByRole("form", { name: `Add ${noun}` });
}

/** Cancel on a form that still holds unsaved input: the product's own guard asks first; discard, and wait until the question has closed. */
async function cancelDiscarding(page: Page) {
  await page.getByRole("button", { name: "Cancel" }).click();
  const question = page.getByRole("alertdialog", { name: "Discard unsaved changes?" });
  await expect(question).toBeVisible();
  await question.getByRole("button", { name: "Discard changes" }).click();
  await expect(question).toHaveCount(0);
}

test.afterAll(async () => { await ownerContext?.close(); });

test("W0 fresh practice: setup, the Deployment Administrator adds the Practice Owner, whose first sign-in opens the wizard", async ({ browser }) => {
  test.setTimeout(180_000);
  const deployContext = await browser.newContext();
  const deploy = await deployContext.newPage();
  const token = issueSetupToken();
  await deploy.goto("/setup");
  await deploy.getByLabel("Setup token").fill(token);
  await deploy.getByLabel("Username").fill(DEPLOY.username);
  await deploy.getByLabel(/^Password/).fill(DEPLOY.password);
  await deploy.getByLabel("Confirm the password").fill(DEPLOY.password);
  await deploy.getByRole("button", { name: "Create the Deployment Administrator" }).click();
  await expect(deploy).toHaveURL(/\/login\?setup=complete$/, { timeout: 90_000 });
  await signIn(deploy, DEPLOY.username, DEPLOY.password);
  await completeRequiredEnrolment(deploy);
  await expect(deploy.getByText(/The Practice Owner is guided through practice setup after signing in for the first time and changing their temporary password\./)).toBeVisible();
  await shot(deploy, "W0-01-deployment-notice.png");
  // the Deployment Administrator is never offered the wizard; a direct call is refused
  expect((await deploy.request.get("/api/setup-wizard")).status()).toBe(403);

  await deploy.goto("/admin/configuration?tab=staff");
  await deploy.getByRole("button", { name: "Add staff member" }).click();
  await fillStaffNames(deploy, OWNER.displayName);   // ALV-N035: separate names and phone
  await deploy.getByLabel("Username").fill(OWNER.username);
  await deploy.getByLabel("Make this person the Practice Owner").check();
  await deploy.getByRole("button", { name: "Add staff member" }).last().click();
  ownerTemporary = (await deploy.getByTestId("temporary-password").textContent())!.trim();
  await deployContext.close();

  ownerContext = await browser.newContext();
  owner = await ownerContext.newPage();
  await signIn(owner, OWNER.username, ownerTemporary);
  await expect(owner).toHaveURL(/\/change-password$/);
  await owner.getByLabel("Temporary password").fill(ownerTemporary);
  await owner.getByLabel(/^New password/).fill(OWNER.password);
  await owner.getByLabel("Confirm the new password").fill(OWNER.password);
  await owner.getByRole("button", { name: "Save my new password" }).click();
  if (await owner.getByText(/authenticator/i).first().isVisible().catch(() => false)) await completeRequiredEnrolment(owner);
  await expect(owner).toHaveURL(/\/setup-wizard$/);
  await expect(step(owner, 1)).toBeVisible();
  expect((await getJson(owner, "/api/setup-wizard")).state).toBe("InProgress");
  await shot(owner, "W0-02-wizard-opened.png");
});

test("W1 step 1: practice information and the location survive lost answers (confirmed saves, one record)", async () => {
  await owner.getByLabel("Practice name").fill(`Walk Practice ${stamp}`);
  await owner.getByLabel("Phone").fill("555-0100");
  await loseNextAnswer(owner, /\/api\/config\/practice$/, "PUT");
  await owner.getByRole("button", { name: "Save practice information" }).click();
  await expect(owner.getByText("Practice information saved.")).toBeVisible();
  await owner.unrouteAll({ behavior: "wait" });
  expect((await getJson(owner, "/api/config/practice")).name).toBe(`Walk Practice ${stamp}`);

  const writes = recordWrites(owner, /\/api\/config\/locations$/);
  await loseNextAnswer(owner, /\/api\/config\/locations$/, "POST");
  const form = await openAdd(owner, "location");
  await form.getByLabel(/Location name/).fill("Main Clinic");
  await form.getByRole("button", { name: "Add location" }).click();
  await expect(owner.getByText("Added the location.")).toBeVisible();
  await owner.unrouteAll({ behavior: "wait" });
  writes.stop();
  expect(writes.seen).toHaveLength(1);
  expect((await getJson(owner, "/api/config/locations?includeInactive=true")).filter((l: { name: string }) => l.name === "Main Clinic")).toHaveLength(1);
  await shot(owner, "W1-step1-confirmed.png");
});

test("W2 step 1 stale saves: a lost visit-workflow answer is a confirmed save; a change made elsewhere is a conflict and nothing is overwritten", async () => {
  await owner.reload();
  await expect(step(owner, 1)).toBeVisible();
  const before = await getJson(owner, "/api/config/practice");
  const box = owner.getByLabel(/Confirm before check-in/);
  await box.setChecked(!before.confirmationRequired);
  const vwWrites = recordWrites(owner, /\/api\/config\/visit-workflow$/);
  const reloads: string[] = [];
  const onReq = (r: Request) => { if (r.method() === "GET" && /\/api\/config\/practice$/.test(r.url())) reloads.push(r.url()); };
  await loseNextAnswer(owner, /\/api\/config\/visit-workflow$/, "PUT");
  owner.on("request", onReq);
  await owner.getByRole("button", { name: "Save visit workflow" }).click();
  await expect(owner.getByText("Visit workflow saved. It applies from the next move.")).toBeVisible();
  owner.off("request", onReq);
  await owner.unrouteAll({ behavior: "wait" });
  vwWrites.stop();
  expect(vwWrites.seen).toHaveLength(1);              // no second PUT...
  expect(reloads.length).toBeGreaterThan(0);          // ...the wizard reloaded instead
  const after = await getJson(owner, "/api/config/practice");
  expect(after.confirmationRequired).toBe(!before.confirmationRequired);
  // probe: re-sending the already-applied values with the old row version writes nothing on this route (200, same row version), so it cannot overwrite
  const { token } = await (await owner.request.get("/api/auth/csrf-token")).json();
  const staleRetry = await owner.request.put("/api/config/visit-workflow", { headers: { "X-CSRF-Token": token },
    data: { confirmationRequired: after.confirmationRequired, markReadyRequired: after.markReadyRequired, rowVersion: before.rowVersion } });
  expect(staleRetry.status()).toBe(200);
  expect((await staleRetry.json()).rowVersion).toBe(after.rowVersion);

  // (b) another administrator renames the practice between read and save
  await owner.reload();
  await expect(step(owner, 1)).toBeVisible();
  const read = await getJson(owner, "/api/config/practice");
  await apiWrite(owner, "PUT", "/api/config/practice", { name: `Renamed Elsewhere ${stamp}`, phone: read.phone ?? "", addressLine: read.addressLine ?? "", rowVersion: read.rowVersion });
  await owner.getByLabel("Phone").fill("555-0199");
  await owner.getByRole("button", { name: "Save practice information" }).click();
  await expect(owner.getByText(/This practice information was changed elsewhere\. Nothing was overwritten\./)).toBeVisible();
  await expect(owner.getByText("Practice information saved.")).toHaveCount(0);
  await shot(owner, "W2-practice-conflict.png");
  await owner.getByRole("button", { name: "Save practice information" }).click();          // saving the stale form again still overwrites nothing
  await expect(owner.getByText(/changed elsewhere/)).toBeVisible();
  let current = await getJson(owner, "/api/config/practice");
  expect(current.name).toBe(`Renamed Elsewhere ${stamp}`);
  expect(current.phone).toBe(read.phone);
  // the owner reloads, inspects the current record, and edits it: a normal save on the reloaded row version
  await owner.reload();
  await expect(owner.getByLabel("Practice name")).toHaveValue(`Renamed Elsewhere ${stamp}`);
  await owner.getByLabel("Phone").fill("555-0199");
  await owner.getByRole("button", { name: "Save practice information" }).click();
  await expect(owner.getByText("Practice information saved.")).toBeVisible();
  current = await getJson(owner, "/api/config/practice");
  expect([current.name, current.phone]).toEqual([`Renamed Elsewhere ${stamp}`, "555-0199"]);
});

test("W3 step 1 location edit: lost answer is a confirmed save; a rename elsewhere is a conflict, then reload-inspect-edit works", async () => {
  const [loc] = (await getJson(owner, "/api/config/locations?includeInactive=true")) as { id: string; name: string; rowVersion: string }[];
  await owner.getByRole("button", { name: `Edit ${loc.name}` }).click();
  let form = owner.getByRole("form", { name: "Edit location" });
  await form.getByLabel(/Location name/).fill("Main Clinic North");
  await loseNextAnswer(owner, new RegExp(`/api/config/locations/${loc.id}$`), "PUT");
  await form.getByRole("button", { name: /^Save/ }).click();
  await expect(owner.getByText("Saved changes to the location.")).toBeVisible();
  await owner.unrouteAll({ behavior: "wait" });

  await owner.reload();
  await expect(step(owner, 1)).toBeVisible();
  const fresh = (await getJson(owner, "/api/config/locations?includeInactive=true"))[0];
  await owner.getByRole("button", { name: `Edit ${fresh.name}` }).click();
  form = owner.getByRole("form", { name: "Edit location" });
  await apiWrite(owner, "PUT", `/api/config/locations/${fresh.id}`, { name: "Renamed Elsewhere Clinic", rowVersion: fresh.rowVersion });
  await form.getByLabel(/Location name/).fill("Owner Clinic");
  await form.getByRole("button", { name: /^Save/ }).click();
  await expect(owner.getByText(/This location was changed elsewhere\. Nothing was overwritten\./)).toBeVisible();
  expect((await getJson(owner, "/api/config/locations?includeInactive=true"))[0].name).toBe("Renamed Elsewhere Clinic");
  await owner.reload();
  await owner.getByRole("button", { name: "Edit Renamed Elsewhere Clinic" }).click();
  form = owner.getByRole("form", { name: "Edit location" });
  await form.getByLabel(/Location name/).fill("Owner Clinic");
  await form.getByRole("button", { name: /^Save/ }).click();
  await expect(owner.getByText("Saved changes to the location.")).toBeVisible();
  expect((await getJson(owner, "/api/config/locations?includeInactive=true"))[0].name).toBe("Owner Clinic");
});

const DENTIST = { displayName: `Dr Lost Answer ${stamp}`, username: `lost-${stamp}` };
const HYGIENIST = { displayName: `Hy Dropped Request ${stamp}`, username: `dropped-${stamp}` };
// ALV-N035 (acceptance 8, D-N35-2): a second person with the SAME display name and another username is a new staff member, not a conflict
const SAME_NAME = { displayName: HYGIENIST.displayName, username: `samename-${stamp}` };

type StaffRow = { id: string; displayName: string; userAccountId: string | null };
/** ALV-N035: staff are found by the username created (its login id), never by display name, which may be shared. */
async function staffByUsername(page: Page, username: string): Promise<StaffRow> {
  const users = (await getJson(page, "/api/auth/users")) as { id: string; username: string }[];
  const account = users.find((u) => u.username === username)!;
  const staff = (await getJson(page, "/api/config/staff?includeInactive=true")) as StaffRow[];
  return staff.find((s) => s.userAccountId === account.id)!;
}

async function fillStaff(page: Page, who: { displayName: string; username: string }, role: string) {
  const form = await openAdd(page, "staff member");
  await fillStaffNames(form, who.displayName);   // ALV-N035: separate names and phone
  await form.getByLabel("Username").fill(who.username);
  await form.getByLabel("Role").selectOption(role);
  return form;
}

test("W4 step 2 staff: a lost answer is confirmed by the reload with NO second POST, and the owner can reissue the password", async () => {
  await goToStep(owner, 2);
  const writes = recordWrites(owner, /\/api\/config\/staff-members$/);
  await loseNextAnswer(owner, /\/api\/config\/staff-members$/, "POST");
  const form = await fillStaff(owner, DENTIST, "Dentist");
  await form.getByRole("button", { name: "Add staff member" }).click();
  await expect(owner.getByText(/This staff member was already added\. If the temporary password was lost, reissue it in Security Administration\./)).toBeVisible();
  await owner.unrouteAll({ behavior: "wait" });
  writes.stop();
  expect(writes.seen).toHaveLength(1);
  const users = (await getJson(owner, "/api/auth/users")) as { id: string; username: string }[];
  expect(users.filter((u) => u.username === DENTIST.username)).toHaveLength(1);
  const added = [await staffByUsername(owner, DENTIST.username)];
  expect(added[0].displayName).toBe(DENTIST.displayName);   // derived from the separate names
  await shot(owner, "W4-staff-confirmed.png");

  await owner.goto(`/admin/users/${added[0].userAccountId}`);
  await owner.getByRole("button", { name: "Reissue temporary password" }).click();
  await owner.getByRole("button", { name: "Reissue", exact: true }).click();
  await expect(owner.getByRole("dialog", { name: "Temporary password reissued" })).toBeVisible();
  await expect(owner.getByTestId("temporary-password")).toHaveText(/\S{8,}/);
  await shot(owner, "W4b-password-reissued.png");
  await owner.getByRole("button", { name: /Done/ }).click();
  await owner.goto("/setup-wizard");
  await expect(step(owner, 2)).toBeVisible();                       // resumes at the last visited step
});

test("W5 step 2 staff: a request that never arrived is not saved; the retry carries the SAME Idempotency-Key; the same owner re-using the username with other details is a conflict", async () => {
  const writes = recordWrites(owner, /\/api\/config\/staff-members$/);
  await dropNextRequest(owner, /\/api\/config\/staff-members$/, "POST");
  const form = await fillStaff(owner, HYGIENIST, "Hygienist");
  await form.getByRole("button", { name: "Add staff member" }).click();
  await expect(owner.getByText("The staff member was not saved. You can save it again.")).toBeVisible();
  await owner.unrouteAll({ behavior: "wait" });
  await form.getByRole("button", { name: "Add staff member" }).click();
  await expect(owner.getByTestId("temporary-password")).toBeVisible();
  writes.stop();
  expect(writes.seen).toHaveLength(2);
  const keys = await Promise.all(writes.seen.map((r) => r.headerValue("idempotency-key")));
  expect(keys[0]).toMatch(/^staff-member:[0-9a-f-]{36}$/);   // the wizard's per-submission key
  expect(keys[1]).toBe(keys[0]);
  await owner.getByRole("button", { name: "Done, hide the password" }).click();

  // exactly one profile and one login for the retried submission
  const users = (await getJson(owner, "/api/auth/users")) as { username: string }[];
  expect(users.filter((u) => u.username === HYGIENIST.username)).toHaveLength(1);
  expect(((await getJson(owner, "/api/config/staff?includeInactive=true")) as StaffRow[]).filter((x) => x.displayName === HYGIENIST.displayName)).toHaveLength(1);

  // the SAME Practice Owner submits again: same username, different details -> a new key, the server's username check, a conflict
  const fresh = recordWrites(owner, /\/api\/config\/staff-members$/);
  const conflictForm = await fillStaff(owner, { displayName: `Someone Else ${stamp}`, username: HYGIENIST.username }, "Assistant");
  await conflictForm.getByRole("button", { name: "Add staff member" }).click();
  await expect(owner.getByText(new RegExp(`A staff member named ${HYGIENIST.username} already exists with different details\\. Nothing was saved\\.`))).toBeVisible();
  fresh.stop();
  expect(fresh.seen).toHaveLength(1);
  expect(await fresh.seen[0].headerValue("idempotency-key")).not.toBe(keys[0]);
  const staff = (await getJson(owner, "/api/config/staff?includeInactive=true")) as StaffRow[];
  expect(staff.filter((x) => x.displayName === `Someone Else ${stamp}`)).toHaveLength(0);
  await cancelDiscarding(owner);

  // ALV-N035 (acceptance 8): the same display name with another username is created - two profiles share the name, each with its own login
  const sameName = await fillStaff(owner, SAME_NAME, "Assistant");
  await sameName.getByRole("button", { name: "Add staff member" }).click();
  await expect(owner.getByTestId("temporary-password")).toBeVisible();
  await owner.getByRole("button", { name: "Done, hide the password" }).click();
  const shared = ((await getJson(owner, "/api/config/staff?includeInactive=true")) as StaffRow[]).filter((x) => x.displayName === HYGIENIST.displayName);
  expect(shared).toHaveLength(2);
  const [first, second] = [await staffByUsername(owner, HYGIENIST.username), await staffByUsername(owner, SAME_NAME.username)];
  expect(first.id).not.toBe(second.id);
  await shot(owner, "W5-same-name-second-person.png");
});

test("W6 step 3 providers: lost answer is a confirmed save; provider_exists with another specialty is a conflict", async () => {
  await goToStep(owner, 3);
  const dentist = await staffByUsername(owner, DENTIST.username);       // ALV-N035: by username, never by a possibly shared display name
  const hygienist = await staffByUsername(owner, HYGIENIST.username);
  await loseNextAnswer(owner, /\/api\/config\/providers$/, "POST");
  let form = await openAdd(owner, "provider");
  await form.getByLabel("Staff member").selectOption(dentist.id);
  await form.getByLabel("Specialty").selectOption("GEN");
  await form.getByRole("button", { name: "Add provider" }).click();
  await expect(owner.getByText("Added the provider.")).toBeVisible();
  await owner.unrouteAll({ behavior: "wait" });
  let providers = (await getJson(owner, "/api/config/providers?includeInactive=true")) as { staffProfileId: string; specialtyCode: string }[];
  expect(providers.filter((p) => p.staffProfileId === dentist.id)).toHaveLength(1);

  form = await openAdd(owner, "provider");
  await form.getByLabel("Staff member").selectOption(hygienist.id);
  await form.getByLabel("Specialty").selectOption("GEN");
  await apiWrite(owner, "POST", "/api/config/providers", { staffProfileId: hygienist.id, specialtyCode: "HYG", specialtyCustomText: null });
  await form.getByRole("button", { name: "Add provider" }).click();
  await expect(owner.getByText(/A provider named .* already exists with different details\. Nothing was saved\./)).toBeVisible();
  providers = await getJson(owner, "/api/config/providers?includeInactive=true");
  expect(providers.filter((p) => p.staffProfileId === hygienist.id).map((p) => p.specialtyCode)).toEqual(["HYG"]);
  await shot(owner, "W6-provider-conflict.png");
  await cancelDiscarding(owner);
});

test("W7 steps 4 and 5: operatory and appointment type lost answers are confirmed saves; same names with other details are conflicts", async () => {
  await goToStep(owner, 4);
  await loseNextAnswer(owner, /\/api\/config\/operatories$/, "POST");
  let form = await openAdd(owner, "operatory");
  await form.getByLabel(/Operatory name/).fill("Room 1");
  await form.getByRole("button", { name: "Add operatory" }).click();
  await expect(owner.getByText("Added the operatory.")).toBeVisible();
  await owner.unrouteAll({ behavior: "wait" });
  expect(((await getJson(owner, "/api/config/operatories?includeInactive=true")) as { name: string }[]).filter((o) => o.name === "Room 1")).toHaveLength(1);
  form = await openAdd(owner, "operatory");
  await form.getByLabel(/Operatory name/).fill("ROOM 1");                     // same key for the server, different details
  await form.getByRole("button", { name: "Add operatory" }).click();
  await expect(owner.getByText(/An operatory named ROOM 1 already exists with different details/)).toBeVisible();
  expect(await getJson(owner, "/api/config/operatories?includeInactive=true")).toHaveLength(1);
  await cancelDiscarding(owner);

  await goToStep(owner, 5);
  await loseNextAnswer(owner, /\/api\/config\/appointment-types$/, "POST");
  form = await openAdd(owner, "appointment type");
  await form.getByLabel(/Appointment type name/).fill("Exam");
  await form.getByLabel(/Default duration/).fill("30");
  await form.getByRole("button", { name: "Add appointment type" }).click();
  await expect(owner.getByText("Added the appointment type.")).toBeVisible();
  await owner.unrouteAll({ behavior: "wait" });
  form = await openAdd(owner, "appointment type");
  await form.getByLabel(/Appointment type name/).fill("Exam");
  await form.getByLabel(/Default duration/).fill("45");
  await form.getByRole("button", { name: "Add appointment type" }).click();
  await expect(owner.getByText(/An appointment type named Exam already exists with different details\. Nothing was saved\./)).toBeVisible();
  const types = (await getJson(owner, "/api/config/appointment-types?includeInactive=true")) as { name: string; defaultDurationMinutes: number }[];
  expect(types.map((t) => [t.name, t.defaultDurationMinutes])).toEqual([["Exam", 30]]);
  await cancelDiscarding(owner);
});

test("W8 step 6 availability: lost answer is a confirmed save; a schedule replaced elsewhere is a conflict and is kept", async () => {
  await goToStep(owner, 6);
  const dentistStaff = await staffByUsername(owner, DENTIST.username);   // ALV-N035: by username, then the provider of that staff id
  const providers = (await getJson(owner, "/api/config/providers?includeInactive=true")) as { id: string; staffProfileId: string }[];
  const dentist = providers.find((p) => p.staffProfileId === dentistStaff.id)!;
  await owner.getByLabel("Provider").selectOption(dentist.id);
  await owner.getByRole("button", { name: "Add window" }).click();
  await owner.getByLabel("Day for window 1").selectOption("1");
  await owner.getByLabel("Start time for window 1").fill("08:00");
  await owner.getByLabel("End time for window 1").fill("12:00");
  await loseNextAnswer(owner, new RegExp(`/api/config/providers/${dentist.id}/availability$`), "PUT");
  await owner.getByRole("button", { name: "Save weekly hours" }).click();
  await expect(owner.getByText("Weekly availability saved.")).toBeVisible();
  await owner.unrouteAll({ behavior: "wait" });
  let schedule = await getJson(owner, `/api/config/providers/${dentist.id}/availability`);
  expect(schedule.windows).toHaveLength(1);

  await owner.getByRole("button", { name: "Add window" }).click();
  await owner.getByLabel("Day for window 2").selectOption("2");
  await owner.getByLabel("Start time for window 2").fill("09:00");
  await owner.getByLabel("End time for window 2").fill("13:00");
  await apiWrite(owner, "PUT", `/api/config/providers/${dentist.id}/availability`, { windows: [{ dayOfWeek: 3, startLocal: "10:00", endLocal: "14:00" }], revision: schedule.revision });
  await owner.getByRole("button", { name: "Save weekly hours" }).click();
  await expect(owner.getByText(/This availability was changed elsewhere\. Nothing was overwritten\./)).toBeVisible();
  schedule = await getJson(owner, `/api/config/providers/${dentist.id}/availability`);
  expect(schedule.windows.map((w: { dayOfWeek: number }) => w.dayOfWeek)).toEqual([3]);
  await shot(owner, "W8-availability-conflict.png");
});

test("W9 review and Finish: the summary links back, Finish completes once, the dashboard card is gone", async () => {
  await owner.reload();
  await goToStep(owner, 7);
  await expect(owner.getByTestId("setup-review-step-4")).toContainText("Room 1");
  await expect(owner.getByTestId("setup-review-step-5")).toContainText("Exam (30 min)");
  await shot(owner, "W9-review.png");
  await owner.getByRole("button", { name: "Go back to step 4" }).click();
  await expect(step(owner, 4)).toBeVisible();
  await goToStep(owner, 7);
  await owner.getByRole("button", { name: "Finish setup" }).click();
  await expect(owner.getByText("Practice setup is complete.")).toBeVisible();
  await expect(owner.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(owner.getByRole("link", { name: "Continue practice setup" })).toHaveCount(0);
  const done = await getJson(owner, "/api/setup-wizard");
  expect(done.state).toBe("Completed");
  // a repeated Finish is a no-op: same completion time
  const again = await apiWrite(owner, "PUT", "/api/setup-wizard", { action: "finish", step: null });
  expect(again.completedAtUtc).toBe(done.completedAtUtc);
  await owner.goto("/admin/configuration");
  await expect(owner.getByRole("link", { name: "Open guided setup" })).toHaveCount(0);
  await shot(owner, "W9-finished.png");
});
