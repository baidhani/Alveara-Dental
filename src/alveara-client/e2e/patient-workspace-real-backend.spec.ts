import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Locator, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createAccount } from "./support/testAccounts";

// ALV-003-C01 demo, un-mocked: a real Chromium against the real Vite proxy -> real Alveara.Api -> real SQL Server.
// Like the other real-backend specs it is excluded from the default mocked run (playwright.config.ts) and run with
// playwright.workspace.config.ts against an API the caller started (see docs/testing/REAL_BACKEND_E2E.md).
// It walks the story's acceptance items as a front-desk user would: duplicate warning without a silent merge, household and
// guarantor held independently, active/inactive preserved, a concurrent edit that cannot overwrite, keyboard-first
// registration, and switching between two patients with no stale identity - then scans the screens with axe in both themes.

test.describe.configure({ mode: "serial" });

const OUT = process.env.WORKSPACE_E2E_OUT ?? path.join(process.cwd(), "workspace-e2e-out");
mkdirSync(OUT, { recursive: true });
const evidence: Record<string, unknown> = { axe: {} };
const shot = (page: Page, name: string) => page.screenshot({ path: path.join(OUT, name), fullPage: true });

let adminContext: BrowserContext;
let admin: Page;
let deskContext: BrowserContext;
let desk: Page;
let deskUsername: string;
const ids: Record<string, string> = {};

async function csrf(page: Page) {
  return (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;
}

async function createUser(role: string, username: string) {
  const token = await csrf(admin);
  const reg = await createAccount(admin.request, { username, password: "front-desk-pass-1!", role: "Unassigned" });
  expect(reg.ok(), `register ${role}`).toBeTruthy();
  const { id } = await reg.json();
  expect((await admin.request.put(`/api/auth/${id}/role`, { headers: { "X-CSRF-Token": token }, data: { role } })).ok()).toBeTruthy();
  expect((await admin.request.put(`/api/auth/${id}/enabled`, { headers: { "X-CSRF-Token": token }, data: { enabled: true } })).ok()).toBeTruthy();
}

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

async function setTheme(page: Page, theme: "light" | "dark") {
  await page.getByRole("button", { name: /Light|Dark/ }).waitFor();
  if ((await page.locator("html").getAttribute("data-theme")) !== theme) await page.getByRole("button", { name: /Light|Dark/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.waitForTimeout(300); // let finite colour transitions finish so axe samples settled colours
}

/** Scans the page as it currently is, in both themes. */
async function scanBothThemes(page: Page, label: string) {
  for (const theme of ["light", "dark"] as const) {
    await setTheme(page, theme);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const blocking = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
    (evidence.axe as Record<string, unknown>)[`${label}-${theme}`] = { blocking: blocking.length, violations: results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })), passes: results.passes.length };
    expect(blocking.map((v) => `${v.id}:${v.nodes.map((n) => `${n.target.join(" ")} ${(n.any[0]?.message ?? n.failureSummary ?? "").slice(0, 160)}`).join(" | ")}`), `${label} (${theme}): critical/serious axe violations`).toEqual([]);
  }
  await setTheme(page, "light");
}

async function fillPatient(page: Page, p: { first: string; last: string; dob: string; phone: string; email?: string }) {
  await page.getByLabel("First name *").fill(p.first);
  await page.getByLabel("Last name *").fill(p.last);
  await page.getByLabel("Date of birth *").fill(p.dob);
  await page.getByLabel("Phone *").fill(p.phone);
  if (p.email) await page.getByLabel("Email").fill(p.email);
  await page.getByLabel("Address *").fill("1 Main St");
  await page.getByLabel("City *").fill("Austin");
  await page.getByLabel("State *").selectOption("TX");   // ALV-N025 (F-033): a US state is chosen from the list
  await page.getByLabel("Postal code *").fill("78701");
}

// ALV-N027 (U-024): the success message shows only the MRN, so the internal id comes from its "Open patient workspace" link
async function registeredId(done: Locator): Promise<string> {
  const href = (await done.getByRole("link", { name: "Open patient workspace" }).getAttribute("href")) ?? "";
  const id = href.replace(/^\/patients\//, "");
  expect(id).toMatch(/^[0-9a-f-]{36}$/i);
  return id;
}

async function registerViaUi(p: { first: string; last: string; dob: string; phone: string; email?: string }, key: string) {
  await desk.goto("/patients/register");
  await fillPatient(desk, p);
  await desk.getByRole("button", { name: "Register patient" }).click();
  const done = desk.getByRole("status", { name: "Registration complete" });
  await expect(done).toContainText(`${p.first} ${p.last}`);
  const id = await registeredId(done);
  ids[key] = id;
  return id;
}

const header = (page: Page) => page.getByRole("region", { name: "Patient context" });

/**
 * ALV-N027 F6 (test-mechanics fix, diagnosed from a trace 2026-12-01): a click that triggers the leave question cannot finish until the question is answered
 * (Playwright waits for the navigation the guard is holding), so the question is answered INSIDE a handler that runs while the click is still pending.
 */
async function answerLeaveQuestion(page: Page, click: () => Promise<void>, answer: "accept" | "dismiss") {
  await Promise.all([
    (async () => {
      const dialog = await page.waitForEvent("dialog");
      expect(dialog.message()).toBe("You have unsaved changes. Discard them?");
      await (answer === "accept" ? dialog.accept() : dialog.dismiss());
    })(),
    click(),
  ]);
}
/** ALV-N027 F6 (row 12): a value on the read-only Details view, by its label. */
const fact = (page: Page, label: string) => page.locator("dt", { hasText: new RegExp(`^${label}$`) }).locator("xpath=following-sibling::dd[1]");

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  const stamp = Date.now();
  deskUsername = `desk-${stamp}`;
  adminContext = await browser.newContext();
  admin = await adminContext.newPage();
  expect((await createAccount(admin.request, { username: `admin-${stamp}`, password: "admin-password-1!", role: "Admin" })).ok()).toBeTruthy();
  await signIn(admin, `admin-${stamp}`, "admin-password-1!");
  await createUser("FrontDesk", deskUsername);
  await createUser("FrontDesk", `desk2-${stamp}`);
  await createUser("Dentist", `dentist-${stamp}`);
  evidence.users = { frontDesk: deskUsername, secondFrontDesk: `desk2-${stamp}`, dentist: `dentist-${stamp}` };
  (evidence as Record<string, unknown>).stamp = stamp;
  deskContext = await browser.newContext();
  desk = await deskContext.newPage();
  await signIn(desk, deskUsername, "front-desk-pass-1!");
});

test.afterAll(async () => {
  writeFileSync(path.join(OUT, "patient-workspace-e2e.json"), JSON.stringify(evidence, null, 2));
  await adminContext.close();
  await deskContext.close();
});

test("registers a family and a guarantor through the form (STORY-003's flow, now with the workspace links)", async () => {
  await registerViaUi({ first: "Mia", last: "Lee", dob: "1980-01-01", phone: "555-010-0001", email: "mia@example.test" }, "mia");
  await expect(desk.getByRole("link", { name: "Open patient workspace" })).toHaveAttribute("href", `/patients/${ids.mia}`);
  await expect(desk.getByRole("link", { name: "Add household or guarantor" })).toHaveAttribute("href", `/patients/${ids.mia}/household`);
  await registerViaUi({ first: "Cal", last: "Lee", dob: "2015-01-01", phone: "555-010-0001" }, "cal"); // shares Mia's phone: a family, not a duplicate
  await registerViaUi({ first: "Gus", last: "Hale", dob: "1950-01-01", phone: "555-010-0003" }, "gus");
  await registerViaUi({ first: "Ann", last: "Park", dob: "1985-03-09", phone: "555-010-0100" }, "ann");
  evidence.relativesSharingAPhoneWereNotWarned = true;
});

test("DUPLICATE WARNING: a likely duplicate is shown side by side and nothing is merged; an exact one is blocked", async () => {
  await desk.goto("/patients/register");
  await fillPatient(desk, { first: "Anna", last: "Park", dob: "1985-03-09", phone: "555-777-0000" }); // same birth date + last name as Ann Park
  await desk.getByRole("button", { name: "Register patient" }).click();

  const panel = desk.getByRole("region", { name: "These patients may be the same person" });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("columnheader", { name: "Existing: Ann Park" })).toBeVisible();
  await expect(panel).toContainText("Same last name and date of birth");
  await expect(desk.getByRole("status", { name: "Registration complete" })).toHaveCount(0); // not registered yet
  await shot(desk, "10-duplicate-comparison.png");
  await scanBothThemes(desk, "duplicate-comparison");

  // choose to register anyway: a human decided it is a different person
  await panel.getByLabel("Why is this a different person? (required)").fill("Different person: checked ID");   // ALV-N025 (D-02a)
  await panel.getByRole("button", { name: /Register anyway/ }).click();
  const done = desk.getByRole("status", { name: "Registration complete" });
  await expect(done).toContainText("Anna Park");
  ids.anna = await registeredId(done);

  // the existing patient was not touched or merged
  const ann = await (await desk.request.get(`/api/patients/${ids.ann}`)).json();
  expect(ann).toMatchObject({ firstName: "Ann", lastName: "Park", phone: "555-010-0100" });
  expect(ids.anna).not.toBe(ids.ann);

  // an exact match (same name and birth date) is blocked outright
  await desk.getByRole("button", { name: "Register another patient" }).click();
  await fillPatient(desk, { first: "ann", last: "PARK", dob: "1985-03-09", phone: "555-999-9999" });
  await desk.getByRole("button", { name: "Register patient" }).click();
  const blocked = desk.getByRole("region", { name: "This patient is already registered" });
  await expect(blocked).toBeVisible();
  await expect(blocked.getByRole("button", { name: /Register anyway/ })).toHaveCount(0);
  await expect(desk.getByRole("alert")).toContainText(`Existing patient ID: ${ids.ann}`);
  evidence.duplicateHandling = { likelyWarnedThenOverridden: true, existingRecordUntouched: true, exactBlocked: true };
});

test("SEARCH: by name words, birth date and phone (any formatting); inactive hidden unless asked", async () => {
  await desk.goto("/patients");
  await desk.getByLabel("Search patients").fill("lee");
  await expect(desk.getByRole("link", { name: "Mia Lee" })).toBeVisible();
  await expect(desk.getByRole("link", { name: "Cal Lee" })).toBeVisible();
  await expect(desk.getByRole("link", { name: "Gus Hale" })).toHaveCount(0);

  await desk.getByLabel("Search patients").fill("1950-01-01");
  await expect(desk.getByRole("link", { name: "Gus Hale" })).toBeVisible();
  await expect(desk.getByRole("link", { name: "Mia Lee" })).toHaveCount(0);

  await desk.getByLabel("Search patients").fill("(555) 010 0003");
  await expect(desk.getByRole("link", { name: "Gus Hale" })).toBeVisible();
  await shot(desk, "11-search.png");
  await scanBothThemes(desk, "search");
  evidence.search = "name, birth date and differently formatted phone all found the right patient";
});

test("WORKSPACE: the header shows the identity and every screen keeps it; edits are saved with history", async () => {
  await desk.goto("/patients");
  await desk.getByLabel("Search patients").fill("mia");
  await desk.getByRole("link", { name: "Mia Lee" }).click();

  await expect(header(desk)).toContainText("Mia Lee");
  await expect(header(desk)).toContainText("DOB 01/01/1980");   // ALV-N027 slice 8 step 5: the practice date format (default MDY)
  await expect(header(desk)).toContainText("555-010-0001");
  await expect(fact(desk, "First name")).toHaveText("Mia");   // ALV-N027 F6 (row 12): Details is read-only
  await desk.getByRole("tab", { name: "Record history" }).click();
  await expect(header(desk)).toContainText("Mia Lee"); // the patient stays in context across tabs
  await desk.getByRole("tab", { name: "Details" }).click();

  await desk.getByRole("button", { name: "Edit details" }).click();   // ALV-N027 F6 (row 12): editing is its own page
  await desk.getByLabel("City *").fill("Dallas");
  await desk.getByRole("button", { name: "Save changes" }).click();
  await expect(fact(desk, "City")).toHaveText("Dallas");
  await expect(desk.getByText("Unsaved changes")).toHaveCount(0);

  await desk.getByRole("tab", { name: "Record history" }).click();
  const row = desk.getByRole("row").filter({ hasText: "City" });
  await expect(row).toContainText("Austin");
  await expect(row).toContainText("Dallas");
  await shot(desk, "12-history.png");
  await scanBothThemes(desk, "history");
  evidence.edit = "city Austin -> Dallas saved, recorded in history";
});

test("CONCURRENCY: a stale edit cannot silently overwrite another user's change", async ({ browser }) => {
  await desk.goto(`/patients/${ids.cal}`);
  await desk.getByRole("button", { name: "Edit details" }).click();   // ALV-N027 F6 (row 12): editing is its own page
  await expect(desk.getByLabel("City *")).toHaveValue("Austin");

  // a second front-desk user saves a change to the same patient first
  const ctx2 = await browser.newContext();
  const other = await ctx2.newPage();
  await signIn(other, `desk2-${evidence.stamp}`, "front-desk-pass-1!");
  await other.goto(`/patients/${ids.cal}`);
  await other.getByRole("button", { name: "Edit details" }).click();   // ALV-N027 F6 (row 12): editing is its own page
  await other.getByLabel("City *").fill("Houston");
  await other.getByRole("button", { name: "Save changes" }).click();
  await expect(other.getByRole("status").filter({ hasText: "Patient details saved." })).toBeVisible(); // wait for the save to land before closing their session
  await ctx2.close();

  // the first user, still holding the old version, tries to save
  await desk.getByLabel("City *").fill("Waco");
  await desk.getByRole("button", { name: "Save changes" }).click();
  await expect(desk.getByText("Someone else changed this while you were editing")).toBeVisible();
  await shot(desk, "13-conflict.png");
  await scanBothThemes(desk, "conflict-banner");

  const stored = await (await desk.request.get(`/api/patients/${ids.cal}`)).json();
  expect(stored.city).toBe("Houston"); // the other user's change survived

  await desk.getByRole("button", { name: "Reload current version" }).click();
  await expect(desk.getByLabel("City *")).toHaveValue("Houston");
  evidence.concurrency = { staleSaveRefused: true, otherUsersChangeKept: true, reloadShowsCurrent: true };
});

test("HOUSEHOLD AND GUARANTOR are independent: Cal is in Mia's household, but Gus (outside it) is Cal's guarantor", async () => {
  await desk.goto(`/patients/${ids.mia}/household`);
  await expect(desk.getByText("This patient is not in a household.")).toBeVisible();

  // add Cal to Mia's household (ALV-N027 S3-11, A4 F2b: in the "Start a household" side panel)
  const startHousehold = desk.getByRole("button", { name: "Start a household" });
  await startHousehold.click();
  const memberPanel = desk.getByRole("dialog", { name: "Start a household" });
  await memberPanel.getByLabel("Choose a patient to add").fill("cal");
  await memberPanel.getByRole("button", { name: /Cal Lee/ }).click();
  await memberPanel.getByLabel("Their relationship to this household").selectOption("Child");
  await memberPanel.getByRole("button", { name: "Add to household" }).click();
  await expect(memberPanel).toHaveCount(0);
  const members = desk.getByRole("table", { name: "Household members" });
  await expect(members).toContainText("Cal Lee");
  await expect(members).toContainText("Mia Lee (this patient)");
  await expect(members.getByRole("row", { name: /Cal Lee/ })).toContainText("Just saved");
  await expect(desk.getByRole("button", { name: "Add household member" })).toBeFocused();

  // Gus, who is not in the household, becomes Cal's guarantor
  await desk.goto(`/patients/${ids.cal}/household`);
  await expect(header(desk)).toContainText("Cal Lee");
  await desk.getByRole("button", { name: "Add a guarantor" }).click();                                // A4 F2b: the "Set guarantor" side panel
  const guarantorPanel = desk.getByRole("dialog", { name: "Set guarantor" });
  await guarantorPanel.getByLabel("Choose a guarantor").fill("gus");
  await guarantorPanel.getByRole("button", { name: /Gus Hale/ }).click();
  await guarantorPanel.getByRole("button", { name: "Set guarantor" }).click();
  await expect(guarantorPanel).toHaveCount(0);
  await expect(desk.getByTestId("current-guarantor")).toContainText("Gus Hale is responsible for this patient.");
  await expect(desk.getByTestId("current-guarantor")).toContainText("Just saved");
  await expect(header(desk)).toContainText("Guarantor: Gus Hale");

  // independence, read back from the API: Cal's household has Mia and Cal but not Gus
  const cal = await (await desk.request.get(`/api/patients/${ids.cal}`)).json();
  expect(cal.household.members.map((m: { displayName: string }) => m.displayName).sort()).toEqual(["Cal Lee", "Mia Lee"]);
  expect(cal.guarantor.displayName).toBe("Gus Hale");
  const gus = await (await desk.request.get(`/api/patients/${ids.gus}`)).json();
  expect(gus.household).toBeNull();
  expect(gus.guaranteeFor.map((p: { displayName: string }) => p.displayName)).toEqual(["Cal Lee"]);
  const mia = await (await desk.request.get(`/api/patients/${ids.mia}`)).json();
  expect(mia.guarantor).toBeNull(); // Mia is in the household but responsible for herself
  await shot(desk, "14-household-guarantor.png");
  await scanBothThemes(desk, "household-guarantor");
  evidence.independence = { calHousehold: ["Cal Lee", "Mia Lee"], calGuarantor: "Gus Hale", gusHousehold: null, miaGuarantor: null };
});

test("INVALID RELATIONSHIPS are refused with the server's reason shown next to the control", async () => {
  // a guarantor must be responsible for themselves: Cal has a guarantor, so Cal cannot be Mia's
  await desk.goto(`/patients/${ids.mia}/household`);
  await desk.getByRole("button", { name: "Add a guarantor" }).click();                                // A4 F2b: the refusal shows in the panel, which stays open
  const guarantorPanel = desk.getByRole("dialog", { name: "Set guarantor" });
  await guarantorPanel.getByLabel("Choose a guarantor").fill("cal");
  await guarantorPanel.getByRole("button", { name: /Cal Lee/ }).click();
  await guarantorPanel.getByRole("button", { name: "Set guarantor" }).click();
  await expect(guarantorPanel.getByRole("alert")).toContainText("guarantor of their own");
  await guarantorPanel.getByRole("button", { name: "Cancel" }).click();
  await desk.getByRole("alertdialog", { name: "Discard unsaved changes?" }).getByRole("button", { name: "Discard changes" }).click();
  await expect(guarantorPanel).toHaveCount(0);
  await expect(desk.getByTestId("current-guarantor")).toContainText("responsible for themselves");

  // a guarantor of others cannot be inactivated
  await desk.goto(`/patients/${ids.gus}`);
  await desk.getByRole("button", { name: "Deactivate patient" }).click();
  await desk.getByRole("alertdialog").getByRole("button", { name: "Deactivate patient" }).click();   // ALV-N025 (F-042): the app's own dialog
  await expect(desk.getByRole("alert")).toContainText("guarantor for 1 active patient");
  await expect(header(desk)).not.toContainText("Inactive");
  evidence.invalidRelationships = ["guarantor_with_own_guarantor_refused", "guarantor_in_use_inactivation_refused"];
});

test("ACTIVE/INACTIVE: an inactivated patient is kept, hidden from default search, flagged in the header, and can be reactivated", async () => {
  await desk.goto(`/patients/${ids.ann}`);
  await desk.getByRole("button", { name: "Deactivate patient" }).click();
  await desk.getByRole("alertdialog").getByRole("button", { name: "Deactivate patient" }).click();   // ALV-N025 (F-042): the app's own dialog
  await expect(header(desk)).toContainText("Inactive");

  // later edits do not reactivate them
  await desk.getByRole("button", { name: "Edit details" }).click();   // ALV-N027 F6 (row 12): editing is its own page
  await desk.getByLabel("City *").fill("Plano");
  await desk.getByRole("button", { name: "Save changes" }).click();
  await expect(fact(desk, "City")).toHaveText("Plano");
  await expect(header(desk)).toContainText("Inactive");

  await desk.goto("/patients");
  await desk.getByLabel("Search patients").fill("park");
  await expect(desk.getByRole("link", { name: "Anna Park" })).toBeVisible();
  await expect(desk.getByRole("link", { name: "Ann Park" })).toHaveCount(0);
  await desk.getByLabel("Include inactive patients").check();
  await expect(desk.getByRole("link", { name: "Ann Park" })).toBeVisible();
  await shot(desk, "15-inactive-search.png");

  await desk.goto(`/patients/${ids.ann}`);
  await desk.getByRole("button", { name: "Reactivate patient" }).click();
  await expect(header(desk)).not.toContainText("Inactive");
  evidence.activeState = "inactivated, preserved through an edit, hidden then shown by the filter, reactivated";
});

// ALV-N027 S3-11 (A4 F5, row 13; owner 2026-11-30): inactivating a patient through the confirmation, proven in the browser. The refusal is deterministic: Gus is
// Cal's guarantor (set above), and the server refuses to inactivate an active patient's guarantor (guarantor_in_use). The conflict is deterministic: a second
// front-desk user saves a change to Mia after the dialog has the old version. Written to run on the pre-conversion screen too: the A4 expectations are soft.
test("INACTIVATE DIALOG: a refusal stays inside and can be retried; a conflict offers Reload inside; success shows the patient inactive with focus on Reactivate", async ({ browser }) => {
  const outcome: Record<string, unknown> = {};
  const ask = desk.getByRole("alertdialog", { name: /^Deactivate .*\?$/ });

  // 1. a refusal (guarantor in use)
  await desk.goto(`/patients/${ids.gus}`);
  await desk.getByRole("button", { name: "Deactivate patient" }).click();
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: "Deactivate patient" }).click();
  await expect(desk.getByText(/is the guarantor for 1 active patient/)).toBeVisible();                 // the server's refusal is shown
  expect((await (await desk.request.get(`/api/patients/${ids.gus}`)).json()).isActive).toBe(true);      // and nothing changed
  outcome.refusalInsideDialog = (await ask.count()) === 1 && (await ask.getByText(/is the guarantor for 1 active patient/).count()) === 1;
  expect.soft(outcome.refusalInsideDialog, "the refusal is said inside the open dialog").toBe(true);
  outcome.refusalShownOnce = await desk.getByText(/is the guarantor for 1 active patient/).count();
  expect.soft(outcome.refusalShownOnce, "the refusal is said once").toBe(1);
  if ((await ask.count()) === 1) {
    await ask.getByRole("button", { name: "Deactivate patient" }).click();                              // retry: refused again, still open
    await expect(ask.getByText(/is the guarantor for 1 active patient/)).toBeVisible();
    await ask.getByRole("button", { name: "Keep active" }).click();
  }
  await expect(ask).toHaveCount(0);
  expect((await (await desk.request.get(`/api/patients/${ids.gus}`)).json()).isActive).toBe(true);

  // 2. a conflict, then Reload (the patient is still active: kept), then success
  await desk.goto(`/patients/${ids.mia}`);
  await desk.getByRole("button", { name: "Deactivate patient" }).click();
  await expect(ask).toBeVisible();
  const ctx2 = await browser.newContext();
  const other = await ctx2.newPage();
  await signIn(other, `desk2-${evidence.stamp}`, "front-desk-pass-1!");
  await other.goto(`/patients/${ids.mia}`);
  await other.getByRole("button", { name: "Edit details" }).click();   // ALV-N027 F6 (row 12): editing is its own page
  await other.getByLabel("City *").fill("Irving");
  await other.getByRole("button", { name: "Save changes" }).click();
  await expect(other.getByRole("status").filter({ hasText: "Patient details saved." })).toBeVisible();
  await ctx2.close();
  await ask.getByRole("button", { name: "Deactivate patient" }).click();
  await expect(desk.getByText("Someone else changed this while you were editing")).toBeVisible();
  expect((await (await desk.request.get(`/api/patients/${ids.mia}`)).json()).isActive).toBe(true);      // the stale call changed nothing
  outcome.conflictInsideDialog = (await ask.count()) === 1 && (await ask.getByRole("button", { name: "Reload current version" }).count()) === 1;
  expect.soft(outcome.conflictInsideDialog, "the conflict and its Reload are inside the open dialog").toBe(true);
  if (outcome.conflictInsideDialog) {
    await ask.getByRole("button", { name: "Reload current version" }).click();
    await expect(ask.getByText("Someone else changed this while you were editing")).toHaveCount(0);   // kept: the dialog stays, with the fresh version
    await expect(ask).toBeVisible();
  } else {
    if ((await ask.count()) === 1) await ask.getByRole("button", { name: "Keep active" }).click();
    await desk.getByRole("button", { name: "Reload current version" }).click();
    await desk.getByRole("button", { name: "Deactivate patient" }).click();
  }
  await expect(fact(desk, "City")).toHaveText("Irving");                                                // the refreshed version is on screen (ALV-N027 F6 row 12: the read-only view)
  await ask.getByRole("button", { name: "Deactivate patient" }).click();
  await expect(ask).toHaveCount(0);
  await expect(header(desk)).toContainText("Inactive");                                                  // the UI shows the patient inactive
  await expect(desk.getByRole("button", { name: "Reactivate patient" })).toBeVisible();
  outcome.focusOnReactivate = await desk.getByRole("button", { name: "Reactivate patient" }).evaluate((el) => el === document.activeElement);
  expect.soft(outcome.focusOnReactivate, "focus reaches the Reactivate patient button").toBe(true);
  expect((await (await desk.request.get(`/api/patients/${ids.mia}`)).json()).isActive).toBe(false);

  // 3. reactivation stays immediate (no confirmation)
  await desk.getByRole("button", { name: "Reactivate patient" }).click();
  await expect(header(desk)).not.toContainText("Inactive");
  await expect(desk.getByRole("alertdialog")).toHaveCount(0);
  evidence.inactivateDialog = outcome;
});

test("PATIENT SWITCH: moving from Mia to Cal on a slow connection never shows Mia's identity or data under Cal", async () => {
  await desk.goto(`/patients/${ids.mia}/household`);
  await expect(header(desk)).toContainText("Mia Lee");
  await expect(desk.getByRole("table", { name: "Household members" })).toBeVisible();

  // make Cal's record slow to arrive
  await desk.route(`**/api/patients/${ids.cal}`, async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await desk.getByRole("table", { name: "Household members" }).getByRole("link", { name: "Cal Lee" }).click();

  // while Cal loads, nothing of Mia's is on screen
  await expect(header(desk)).toContainText("Loading patient…");
  await expect(header(desk)).not.toContainText("Mia");
  await expect(desk.locator("main")).not.toContainText("Mia Lee");
  await expect(desk.locator("main")).not.toContainText("555-010-0001");
  await shot(desk, "16-switch-loading.png");

  await expect(header(desk)).toContainText("Cal Lee", { timeout: 10_000 });
  await expect(header(desk)).not.toContainText("Mia");
  await expect(desk.locator("main")).not.toContainText("Mia Lee (this patient)");
  await desk.unroute(`**/api/patients/${ids.cal}`);

  // and Close patient drops the context entirely
  await header(desk).getByRole("button", { name: "Close patient" }).click();
  await expect(header(desk)).toContainText("No patient selected");
  evidence.patientSwitch = { duringLoadMiaVisible: false, afterLoadCalShown: true };
});

test("CONFIGURABLE REQUIREMENTS: a practice manager can require email; the form marks it, the server enforces it, and relaxing it restores the old behavior", async () => {
  await admin.goto("/admin/patient-registration");
  await admin.getByLabel("An email address").check();
  await admin.getByRole("button", { name: "Save requirements" }).click();
  await expect(admin.getByText("Registration requirements saved.")).toBeVisible();
  await shot(admin, "17-registration-settings.png");
  await scanBothThemes(admin, "registration-settings");

  // the front-desk form now marks Email as required and prompts for it
  await desk.goto("/patients/register");
  await expect(desk.getByLabel("Email *")).toBeVisible();
  await fillPatient(desk, { first: "Req", last: "Test", dob: "1999-09-09", phone: "555-050-0500" });
  await desk.getByRole("button", { name: "Register patient" }).click();
  await expect(desk.getByText("Email is required.")).toBeVisible();
  await expect(desk.getByLabel("Email *")).toBeFocused();
  await expect(desk.getByRole("status", { name: "Registration complete" })).toHaveCount(0);
  await shot(desk, "18-email-required-prompt.png");

  // the SERVER enforces it independently of the form: a direct call without an email is refused with the same message
  const token = await csrf(desk);
  const direct = await desk.request.post("/api/patients", {
    headers: { "X-CSRF-Token": token, "Idempotency-Key": "k-direct" },
    data: { firstName: "Req", lastName: "Test", dateOfBirth: "1999-09-09", phone: "555-050-0500", addressLine1: "1 Main St", city: "Austin", state: "TX", postalCode: "78701" },
  });
  expect(direct.status()).toBe(400);
  expect((await direct.json()).fieldErrors.email).toBe("Email is required.");

  // an existing patient without an email is asked for one the next time they are edited
  await desk.goto(`/patients/${ids.gus}`);
  await desk.getByRole("button", { name: "Edit details" }).click();   // ALV-N027 F6 (row 12): editing is its own page
  await desk.getByLabel("City *").fill("Plano");
  await desk.getByRole("button", { name: "Save changes" }).click();
  await expect(desk.getByText("Email is required.")).toBeVisible();
  await desk.getByLabel("Email *").fill("gus@example.test");
  await desk.getByRole("button", { name: "Save changes" }).click();
  await expect(desk.getByRole("status").filter({ hasText: "Patient details saved." })).toBeVisible();

  // relaxing the requirement restores STORY-003's behavior
  await admin.goto("/admin/patient-registration");
  await admin.getByLabel("An email address").uncheck();
  await admin.getByRole("button", { name: "Save requirements" }).click();
  await expect(admin.getByText("Registration requirements saved.")).toBeVisible();
  await desk.goto("/patients/register");
  await expect(desk.getByLabel("Email")).toBeVisible();
  await expect(desk.getByLabel("Email *")).toHaveCount(0);
  evidence.configurableRequirements = { formMarkedRequired: true, serverRefusedDirectCall: true, existingPatientPromptedOnEdit: true, relaxedRestoresOptional: true };
});

test("KEYBOARD-FIRST: a patient can be registered and found without a mouse", async () => {
  await desk.goto("/patients/register");
  await desk.getByLabel("First name *").focus();
  // One field = type then Tab. Chromium's date input has an extra tab stop (its calendar button) after the year segment.
  // ALV-N025 (slice 4): Country (already set) sits between City and State, so it is passed with an empty Tab
  const keys = ["Kay", "", "Board", "12311990", "", "", "555-020-0200", "", "2 Elm St", "", "Dallas", "", "TX", "75001"];
  for (const text of keys) {
    if (text) await desk.keyboard.type(text);
    await desk.keyboard.press("Tab");
  }
  await desk.keyboard.press("Enter");
  await expect(desk.getByRole("status", { name: "Registration complete" })).toContainText("Kay Board");

  await desk.goto("/patients");
  await expect(desk.getByLabel("Search patients")).toBeFocused(); // search is ready to type into on arrival
  await desk.keyboard.type("board");
  await expect(desk.getByRole("link", { name: "Kay Board" })).toBeVisible();
  await desk.keyboard.press("Tab"); // include-inactive checkbox
  await desk.keyboard.press("Tab"); // ALV-N027 slice 2 (F-162): the results table's own scroll region takes focus first
  await desk.keyboard.press("Tab"); // first result
  await expect(desk.getByRole("link", { name: "Kay Board" })).toBeFocused();
  await desk.keyboard.press("Enter");
  await expect(header(desk)).toContainText("Kay Board");
  evidence.keyboardFirst = "registered, searched and opened a patient using only the keyboard";
});

test("AUDIT: registrations, edits, status, household and guarantor changes are all in the audit trail with user and time, no patient details", async () => {
  const entries = (await (await admin.request.get("/api/auth/audit-log?take=200")).json()) as { eventType: string; performedByUserAccountId: string | null; timestampUtc: string; details: string }[];
  const byType = (t: string) => entries.filter((e) => e.eventType === t);
  expect(byType("PatientRegistered").length).toBeGreaterThanOrEqual(6);
  for (const t of ["PatientUpdated", "PatientStatusChanged", "PatientHouseholdChanged", "PatientGuarantorChanged", "PatientRegistrationSettingsChanged"]) expect(byType(t).length, t).toBeGreaterThan(0);
  for (const e of entries.filter((x) => x.eventType.startsWith("Patient"))) {
    expect(e.performedByUserAccountId).toBeTruthy();
    expect(Date.now() - Date.parse(e.timestampUtc)).toBeLessThan(30 * 60_000);
    expect(e.details).not.toMatch(/Mia|Cal|Gus|Ann|Anna|Kay|Lee|Hale|Park|Board|555-|example\.test|Dallas|Houston|Plano|Waco|gus@/);
  }
  evidence.audit = Object.fromEntries(["PatientRegistered", "PatientUpdated", "PatientStatusChanged", "PatientHouseholdChanged", "PatientGuarantorChanged", "PatientRegistrationSettingsChanged"].map((t) => [t, byType(t).length]));
});

test("PERMISSIONS: a dentist can find and read patients but has no register or edit controls, and the API refuses their writes", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signIn(page, String((evidence.users as Record<string, string>).dentist), "front-desk-pass-1!");
  await expect(page.getByRole("link", { name: "Patients" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Register patient" })).toHaveCount(0);

  await page.goto(`/patients/${ids.cal}`);
  await expect(header(page)).toContainText("Cal Lee");
  await expect(page.getByText("You can view this patient but not change them.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit details" })).toHaveCount(0);   // ALV-N027 F6 (row 12): read-only view, no way into editing
  await expect(page.getByLabel("First name *")).toHaveCount(0);
  await page.goto(`/patients/${ids.cal}/household`);
  await expect(page.getByText("You can view this patient's household and guarantor but not change them.")).toBeVisible();   // the tab is drawn
  await expect(page.getByRole("button", { name: "Set guarantor" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^(Add a|Change) guarantor$|^Add household member$|^Start a household$/ })).toHaveCount(0);   // A4 F2b: no openers
  await page.goto("/patients");
  await expect(page.getByRole("link", { name: "Register new patient" })).toHaveCount(0);
  await page.goto("/patients/register");
  await expect(page.getByText(/don't have permission/i)).toBeVisible();

  const token = await csrf(page);
  const cal = await (await page.request.get(`/api/patients/${ids.cal}`)).json();
  const put = await page.request.put(`/api/patients/${ids.cal}`, { headers: { "X-CSRF-Token": token }, data: { ...cal, city: "Nope", rowVersion: cal.rowVersion } });
  expect(put.status()).toBe(403);
  const stored = await (await desk.request.get(`/api/patients/${ids.cal}`)).json();
  expect(stored.city).toBe("Houston");
  evidence.dentist = { canSearchAndRead: true, registerControls: false, editControls: false, apiWriteStatus: put.status() };
  await ctx.close();
});

test("ACCESSIBILITY: the registration form, details and not-found states have no critical/serious axe violations in both themes", async () => {
  await desk.goto("/patients/register");
  await expect(desk.getByRole("heading", { name: "Register patient" })).toBeVisible();
  await scanBothThemes(desk, "register-form");

  await desk.goto(`/patients/${ids.cal}`);
  await expect(fact(desk, "First name")).toHaveText("Cal");   // ALV-N027 F6 (row 12): the read-only Details view
  await scanBothThemes(desk, "workspace-details");

  await desk.goto("/patients/00000000-0000-0000-0000-000000000000");
  await expect(desk.getByText("That patient was not found", { exact: false }).first()).toBeVisible();
  await scanBothThemes(desk, "workspace-not-found");
});

/**
 * ALV-N027 S3-11 (A4 R03 F6, row 12; owner 2026-11-30): Details is a read-only view; "Edit details" opens /patients/{id}/details/edit. Hard checks are
 * business facts (the save is stored once with the same fields, Cancel and a declined leave store nothing, a dentist's edit address sends nothing).
 * Soft checks record the A4 differences (read-only view, own URL, focus targets, deep link and refresh, permission page, 375 px).
 */
test("DETAILS PAGE: Details is read-only; the edit page saves once, Cancel and a declined leave store nothing; a dentist cannot reach editing", async ({ browser }) => {
  const outcome: Record<string, unknown> = {};
  const id = ids.gus;
  const stored = async () => (await (await desk.request.get(`/api/patients/${id}`)).json()) as { city: string; firstName: string; rowVersion: string };
  const puts: string[] = [];
  const onRequest = (r: import("@playwright/test").Request) => { if (r.method() === "PUT" && new URL(r.url()).pathname === `/api/patients/${id}`) puts.push(r.postData() ?? ""); };
  desk.on("request", onRequest);
  const editPath = `/patients/${id}/details/edit`;
  const focusedText = () => desk.evaluate(() => (document.activeElement as HTMLElement | null)?.textContent?.trim() ?? "");
  const openEditor = async () => {
    const opener = desk.getByRole("button", { name: "Edit details" });
    if ((await opener.count()) === 1) await opener.click();   // the converted product; the unchanged one edits in place
  };

  // 1. Details is read-only, with Edit details
  await desk.goto(`/patients/${id}`);
  await expect(header(desk)).toContainText("Gus Hale");
  outcome.readOnly = (await desk.getByRole("textbox", { name: "First name *" }).count()) === 0 && (await desk.getByRole("button", { name: "Edit details" }).count()) === 1;
  expect.soft(outcome.readOnly, "Details shows the fields read-only with an Edit details action").toBe(true);

  // (an earlier test leaves Gus in Plano) 2. Edit, save: stored once with the change; back on Details, focus on its heading
  await openEditor();
  outcome.editUrl = new URL(desk.url()).pathname === editPath;
  expect.soft(outcome.editUrl, "Edit details opens /patients/{id}/details/edit").toBe(true);
  outcome.detailsTabCurrent = (await desk.getByRole("tab", { name: "Details" }).getAttribute("aria-selected")) === "true";
  expect.soft(outcome.detailsTabCurrent, "the Details tab stays current on the edit page").toBe(true);
  await desk.getByLabel("City *").fill("Garland");
  await desk.getByRole("button", { name: "Save changes" }).click();
  await expect(desk.getByRole("status").filter({ hasText: "Patient details saved." })).toBeVisible();
  await expect.poll(async () => (await stored()).city).toBe("Garland");
  expect(puts, "the save is sent once").toHaveLength(1);
  expect(JSON.parse(puts[0])).toMatchObject({ city: "Garland", firstName: "Gus", lastName: "Hale" });
  outcome.saveReturns = new URL(desk.url()).pathname === `/patients/${id}` && new URL(desk.url()).search === "";   // path and query (no "?index")
  expect.soft(outcome.saveReturns, "Save returns to Details").toBe(true);
  outcome.saveFocus = await expect(desk.getByRole("heading", { name: "Details", exact: true })).toBeFocused().then(() => true, () => false);
  expect.soft(outcome.saveFocus, "after Save focus is on the Details heading").toBe(true);

  // 3. Cancel with typing: the leave question; discarding stores nothing; focus on Edit details
  await openEditor();
  await desk.getByLabel("City *").fill("Irving");
  const cancel = desk.getByRole("button", { name: "Cancel", exact: true });
  outcome.cancelOffered = (await cancel.count()) === 1;
  expect.soft(outcome.cancelOffered, "the edit page offers Cancel").toBe(true);
  if (outcome.cancelOffered) {
    await answerLeaveQuestion(desk, () => cancel.click(), "accept");
    const opener = desk.getByRole("button", { name: "Edit details" });
    await expect(opener).toBeVisible();
    outcome.cancelFocus = await expect(opener).toBeFocused().then(() => true, () => false);
    expect.soft(outcome.cancelFocus, "after Cancel focus is on Edit details").toBe(true);
  } else {
    await desk.getByRole("button", { name: "Discard changes" }).click();
  }
  expect((await stored()).city, "Cancel stored nothing").toBe("Garland");

  // 4. Deep link and refresh load the edit page; a declined leave keeps the typing and stores nothing
  await desk.goto(editPath);
  outcome.deepLink = await desk.getByRole("textbox", { name: "City *" }).waitFor({ timeout: 5000 }).then(async () => (await desk.getByLabel("City *").inputValue()) === "Garland", () => false);
  expect.soft(outcome.deepLink, "a deep link to the edit page loads the form").toBe(true);
  if (outcome.deepLink) {
    await desk.reload();
    outcome.refresh = (await desk.getByLabel("City *").inputValue()) === "Garland";
    expect.soft(outcome.refresh, "a refresh of the edit page reloads the form").toBe(true);
    await desk.getByLabel("City *").fill("Frisco");
    await answerLeaveQuestion(desk, () => desk.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Dashboard" }).click(), "dismiss");
    outcome.leaveKept = new URL(desk.url()).pathname === editPath && (await desk.getByLabel("City *").inputValue()) === "Frisco";
    expect.soft(outcome.leaveKept, "declining the leave question keeps the page and the typing").toBe(true);
    await answerLeaveQuestion(desk, () => desk.getByRole("button", { name: "Cancel", exact: true }).click(), "accept");
  }
  expect((await stored()).city, "nothing else was stored").toBe("Garland");
  expect(puts, "still exactly one save").toHaveLength(1);
  desk.off("request", onRequest);

  // 5. A dentist (no EditPatients) reads Details with no Edit details, and the edit address shows the permission page and sends nothing
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signIn(page, String((evidence.users as Record<string, string>).dentist), "front-desk-pass-1!");
  const dentistPuts: string[] = [];
  page.on("request", (r) => { if (r.method() === "PUT" && new URL(r.url()).pathname.startsWith("/api/patients/")) dentistPuts.push(r.url()); });
  await page.goto(`/patients/${id}`);
  await expect(header(page)).toContainText("Gus Hale");
  expect(await page.getByRole("button", { name: "Edit details" }).count(), "no Edit details for a dentist").toBe(0);
  await page.goto(editPath);
  outcome.dentistDenied = await page.getByText(/don't have permission/i).first().waitFor({ timeout: 5000 }).then(() => true, () => false)
    && (await page.getByRole("textbox", { name: "City *" }).count()) === 0;
  expect.soft(outcome.dentistDenied, "the edit address shows the permission page and no form to a dentist").toBe(true);
  expect(dentistPuts, "a dentist's visit sends no update").toHaveLength(0);
  await ctx.close();

  // 6. 375 px: no horizontal scroll on the edit page
  await desk.setViewportSize({ width: 375, height: 800 });
  await desk.goto(editPath);
  await expect(desk.getByRole("heading", { level: 1 }).first()).toBeVisible();
  outcome.narrow = await desk.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect.soft(outcome.narrow, "no horizontal scroll at 375 px").toBe(true);
  await desk.setViewportSize({ width: 1280, height: 720 });
  void focusedText;
  console.log(`DETAILS PAGE outcome ${JSON.stringify(outcome)}`);
  evidence.detailsPage = outcome;
});
