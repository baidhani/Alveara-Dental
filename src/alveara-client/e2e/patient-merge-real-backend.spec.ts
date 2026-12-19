import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { sqlServer } from "./support/sqlServer";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createAccount } from "./support/testAccounts";

// STORY-017 demo, un-mocked: a real Chromium against the real Vite proxy -> real Alveara.Api -> real SQL Server.
// Excluded from the default mocked run (playwright.config.ts) and run with playwright.patient-merge.config.ts against an API the caller started (see docs/testing/REAL_BACKEND_E2E.md).
// The front desk has registered the same person twice (Ann and Anne Alder, the same birth date, different phone and address); each chart holds an allergy. Only the administrator can see the duplicate review;
// it suggests the pair with its reasons; the review shows the two records side by side and will not merge until every differing field is answered, a reason is written and the merge is confirmed; the merge moves
// the retired chart's allergy to the surviving record without losing either, leaves the retired record in place and uneditable, and is in the merge log and the audit log with the administrator's id and a time;
// asking again with the same key changes nothing. ALV-017-C01 adds: a pair can be dismissed as not a duplicate and restored; the retired record says so on its own page and links to the one that carries on; and the merge
// can be undone from the log: a review shows what goes back, the undo is confirmed with a reason, the data and the fields the merge changed return, the record is active again and the page no longer says merged.

test.describe.configure({ mode: "serial" });

const OUT = process.env.PATIENT_MERGE_E2E_OUT ?? path.join(process.cwd(), "patient-merge-e2e-out");
mkdirSync(OUT, { recursive: true });
const evidence: Record<string, unknown> = { axe: {} };
const shot = (page: Page, name: string) => page.screenshot({ path: path.join(OUT, name), fullPage: true });

const PASSWORD = "plan-pass-1!";
type Ctx = { context: BrowserContext; page: Page };
const sessions: Record<string, Ctx> = {};
let adminContext: BrowserContext;
let admin: Page;
let stamp = 0;
const ids: Record<string, string> = {};

const csrf = async (page: Page) => (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;

async function api(page: Page, method: "post" | "put" | "get", url: string, data?: unknown, headers: Record<string, string> = {}, withCsrf = true) {
  const h = method === "get" || !withCsrf ? headers : { "X-CSRF-Token": await csrf(page), ...headers };
  const response = await page.request[method](url, method === "get" ? { headers: h } : { headers: h, data });
  return { status: response.status(), body: (await response.json().catch(() => ({}))) as any };
}

function sql(statement: string) {
  const db = process.env.E2E_DB_NAME;
  if (!db) throw new Error("E2E_DB_NAME must name the database the API is using");
  execFileSync("sqlcmd", ["-S", sqlServer, "-d", db, "-I", "-b", "-Q", statement], { stdio: "pipe" });
}

async function createUser(role: string, username: string): Promise<string> {
  const token = await csrf(admin);
  const reg = await createAccount(admin.request, { username, password: PASSWORD, role: "Unassigned" });
  expect(reg.ok(), `register ${role}`).toBeTruthy();
  const { id } = await reg.json();
  expect((await admin.request.put(`/api/auth/${id}/role`, { headers: { "X-CSRF-Token": token }, data: { role } })).ok()).toBeTruthy();
  expect((await admin.request.put(`/api/auth/${id}/enabled`, { headers: { "X-CSRF-Token": token }, data: { enabled: true } })).ok()).toBeTruthy();
  return id as string;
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
  await page.waitForTimeout(300);
}

async function scanBothThemes(page: Page, label: string) {
  for (const theme of ["light", "dark"] as const) {
    await setTheme(page, theme);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const blocking = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
    (evidence.axe as Record<string, unknown>)[`${label}-${theme}`] = { blocking: blocking.length, violations: results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })) };
    expect(blocking.map((v) => `${v.id}:${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`), `${label} (${theme}): critical/serious axe violations`).toEqual([]);
  }
  await setTheme(page, "light");
}

const mergeButton = (page: Page) => page.getByRole("button", { name: "Merge the records" });
const auditMerges = async () => ((await api(admin, "get", "/api/auth/audit-log?take=500")).body as any[]).filter((e) => e.eventType === "PatientMerged");
const recordOf = async (page: Page, patient: string) => JSON.stringify((await api(page, "get", `/api/patients/${patient}/clinical-record`)).body);

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  stamp = Date.now();
  adminContext = await browser.newContext();
  admin = await adminContext.newPage();
  expect((await createAccount(admin.request, { username: `admin-${stamp}`, password: "admin-password-1!", role: "Admin" })).ok()).toBeTruthy();
  await signIn(admin, `admin-${stamp}`, "admin-password-1!");
  ids.adminUser = ((await api(admin, "get", "/api/auth/users")).body as any[]).find((u) => u.username === `admin-${stamp}`).id;
  for (const role of ["Dentist", "FrontDesk"]) {
    await createUser(role, `${role.toLowerCase()}-${stamp}`);
    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, `${role.toLowerCase()}-${stamp}`, PASSWORD);
    sessions[role] = { context, page };
  }
  evidence.stamp = stamp;
});

test.afterAll(async () => {
  writeFileSync(path.join(OUT, "patient-merge-evidence.json"), JSON.stringify(evidence, null, 2));
  for (const s of Object.values(sessions)) await s.context.close();
  await adminContext?.close();
});

test("SETUP: the same person was registered twice, and each chart holds an allergy", async () => {
  const front = sessions.FrontDesk.page;
  const dentist = sessions.Dentist.page;
  const patient = async (firstName: string, key: string, phone: string, address: string, email: string | null) => {
    const r = await api(front, "post", "/api/patients", { firstName, lastName: `Alder${stamp}`, dateOfBirth: firstName === "Ann" ? "1985-03-09" : "1985-03-10", sex: "Female", phone, email, addressLine1: address, city: "Austin", state: "TX", postalCode: "78701" }, { "Idempotency-Key": key });
    expect(r.status).toBe(201);
    return r.body.id as string;
  };
  ids.ann = await patient("Ann", `pm-ann-${stamp}`, "555-010-0100", "1 Main St", null);
  ids.anne = await patient("Anne", `pm-anne-${stamp}`, "555-010-0222", "9 Oak Ave", "anne@example.org");
  sql(`UPDATE [Patients] SET [DateOfBirth] = '1985-03-09' WHERE [Id] = '${ids.anne}'`);                       // the front desk typed the day wrong the second time
  for (const [patientId, name] of [[ids.ann, "Penicillin"], [ids.anne, "Latex"]]) {
    expect((await api(dentist, "post", `/api/patients/${patientId}/clinical-record/items`, { kind: "Allergy", name, reaction: "Rash", severity: "Mild" })).status, name).toBe(200);
  }
});

test("ONLY THE ADMINISTRATOR: the dentist and the front desk do not see the review and the API refuses them", async () => {
  for (const role of ["Dentist", "FrontDesk"]) {
    const page = sessions[role].page;
    expect((await api(page, "get", "/api/patient-merges/duplicates")).status).toBe(403);
    expect((await api(page, "post", "/api/patient-merges", {}, { "Idempotency-Key": `x-${role}` })).status).toBe(403);
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Duplicate patients", includeHidden: true })).toHaveCount(0);
  }
  const anonymous = await adminContext.browser()!.newContext();
  expect((await anonymous.request.get("/api/patient-merges/duplicates")).status()).toBe(401);
  await anonymous.close();
  evidence.access = { dentist: 403, frontDesk: 403, anonymous: 401 };
});

test("THE LIST: the administrator sees the pair with its reasons and a suggested record to keep", async () => {
  await admin.goto("/admin/patient-merge");
  await expect(admin.getByRole("heading", { name: "Duplicate patient records" })).toBeVisible();
  const row = admin.getByRole("row", { name: new RegExp(`Ann Alder${stamp}.*Anne Alder${stamp}`) });
  await expect(row).toContainText("Same last name and date of birth");
  await shot(admin, "01-possible-duplicates.png");
  await scanBothThemes(admin, "list");
});

test("NOT A DUPLICATE: the administrator can dismiss a suggested pair with a reason and restore it, and the pair leaves and returns", async () => {
  await admin.goto("/admin/patient-merge");
  const pair = new RegExp(`^Mark Ann Alder${stamp} and Anne Alder${stamp} as not duplicates$`);   // ALV-N027 U-025 wording
  await admin.getByRole("button", { name: pair }).click();
  await admin.getByRole("button", { name: /^Confirm:/ }).click();
  await expect(admin.getByRole("alert")).toContainText("Write why these are different people");                       // a reason is required
  await admin.getByLabel("Reason (required)").fill("They are twins");
  await shot(admin, "01b-dismiss-reason.png");
  await admin.getByRole("button", { name: /^Confirm:/ }).click();
  await expect(admin.getByText(/are no longer suggested/)).toBeVisible();
  await expect(admin.getByText(/No possible duplicates found/)).toBeVisible();
  const dismissed = admin.getByRole("table", { name: "Pairs dismissed as not a duplicate" });
  await expect(dismissed).toContainText("They are twins");
  await shot(admin, "01c-dismissed.png");
  expect((await api(admin, "get", "/api/auth/audit-log?take=100")).body.filter((e: any) => e.eventType === "PatientDuplicateDismissed" && e.performedByUserAccountId === ids.adminUser)).toHaveLength(2);
  await admin.getByRole("button", { name: /^Suggest Ann Alder.* again$/ }).click();
  await expect(admin.getByText(/are suggested again/)).toBeVisible();
  await expect(admin.getByRole("button", { name: new RegExp(`Compare records for Ann Alder${stamp} and Anne Alder${stamp}`) })).toBeVisible();
  evidence.dismissal = { dismissedAndRestored: true };
});

// ALV-N027 S3-11 (A4 F5, row 16; owner 2026-11-30): dismissing a pair through its dialog, proven in the browser. A cancelled dismissal stores nothing; a confirmed one
// removes the pair and shows the existing notice. Written to run on the pre-conversion screen too: the opener is found by its old or its U-025 name, and the A4
// expectations (dialog, discard step, focus) are soft.
test("DISMISS DIALOG: a typed reason makes closing ask and Keep editing keeps it; Cancel stores nothing; a confirmed dismissal removes the pair with the notice", async () => {
  const outcome: Record<string, unknown> = {};
  const who = `Ann Alder${stamp} and Anne Alder${stamp}`;
  const dismissalsOf = async () => ((await api(admin, "get", "/api/patient-merges/dismissals")).body as any[]).length;
  await admin.goto("/admin/patient-merge");
  const before = await dismissalsOf();
  const opener = admin.getByRole("button", { name: new RegExp(`^(Mark ${who} as not duplicates|${who} are not duplicates)$`) });
  const dialog = admin.getByRole("dialog", { name: new RegExp(`^Mark ${who} as not duplicates\\?$`) });

  // 1. type a reason, try to close, keep editing, then cancel for good
  await opener.click();
  outcome.isModalDialog = (await dialog.count()) === 1 && (await dialog.getAttribute("aria-modal")) === "true";
  expect.soft(outcome.isModalDialog, "the dismissal opens as a modal dialog named after the pair").toBe(true);
  await admin.getByLabel("Reason (required)").fill("Different parents, checked ID");
  await admin.keyboard.press("Escape");
  outcome.discardStepShown = (await admin.getByRole("button", { name: "Keep editing" }).count()) === 1;
  expect.soft(outcome.discardStepShown, "a typed reason makes closing ask").toBe(true);
  if (outcome.discardStepShown) await admin.getByRole("button", { name: "Keep editing" }).click();
  await expect(admin.getByLabel("Reason (required)")).toHaveValue("Different parents, checked ID");      // the reason is kept
  await admin.getByRole("button", { name: "Cancel" }).click();
  if ((await admin.getByRole("button", { name: "Discard changes" }).count()) === 1) await admin.getByRole("button", { name: "Discard changes" }).click();
  await expect(admin.getByLabel("Reason (required)")).toHaveCount(0);
  expect(await dismissalsOf()).toBe(before);                                                             // nothing stored
  await expect(opener).toBeVisible();                                                                    // the pair is still suggested

  // 2. a confirmed dismissal
  await opener.click();
  await admin.getByLabel("Reason (required)").fill("Different parents, checked ID");
  await admin.getByRole("button", { name: /^Confirm/ }).click();
  await expect(admin.getByText(/are no longer suggested/)).toBeVisible();                                // the existing notice
  await expect(opener).toHaveCount(0);                                                                   // the pair left the list
  expect(await dismissalsOf()).toBe(before + 1);
  outcome.dialogClosed = (await dialog.count()) === 0;
  // focus moves one tick after the dialog closes, so the check retries (stricter than a single read: it must arrive and stay on the heading)
  const pairsHeading = admin.getByRole("heading", { name: /^Possible duplicates/ });
  outcome.focusOnHeading = await expect(pairsHeading).toBeFocused({ timeout: 3000 }).then(() => true, () => false);
  outcome.focusedElement = await admin.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName}#${a.id}|${(a.textContent ?? "").slice(0, 60)}` : "none"; });
  expect.soft(outcome.focusOnHeading, `focus goes to the Possible duplicates heading (focused: ${outcome.focusedElement})`).toBe(true);

  // restore the pair for the review and merge that follow
  await admin.getByRole("button", { name: /^Suggest Ann Alder.* again$/ }).click();
  await expect(admin.getByText(/are suggested again/)).toBeVisible();
  evidence.dismissDialog = outcome;
});

test("THE REVIEW: two records side by side; the merge stays off until every differing field is answered, a reason is written and it is confirmed", async () => {
  await admin.goto("/admin/patient-merge");
  await admin.getByRole("button", { name: new RegExp(`Compare records for Ann Alder${stamp} and Anne Alder${stamp}`) }).click();
  await expect(admin.getByRole("heading", { name: `Merge Anne Alder${stamp} into Ann Alder${stamp}` })).toBeVisible();
  await expect(admin.getByText(/Filled in from the retired record.*Email/)).toBeVisible();
  await expect(mergeButton(admin)).toBeDisabled();
  await shot(admin, "02-review-side-by-side.png");
  await admin.getByRole("group", { name: "Phone" }).getByLabel(/Take the retired record's/).check();
  await expect(mergeButton(admin)).toBeDisabled();
  await admin.getByRole("group", { name: "Address line 1" }).getByLabel(/Keep the kept record's/).check();
  await admin.getByLabel(/Reason for the merge/).fill("The front desk registered the same person twice");
  await expect(mergeButton(admin)).toBeDisabled();                                                              // not confirmed yet
  await admin.getByLabel(/I have compared the two records/).check();
  await expect(mergeButton(admin)).toBeEnabled();
  await shot(admin, "03-review-answered-and-confirmed.png");
  await scanBothThemes(admin, "review");
  expect((await api(admin, "get", "/api/auth/audit-log?take=50")).body.filter((e: any) => e.eventType === "PatientMerged")).toHaveLength(0);       // nothing has happened yet
});

test("THE MERGE: it is made once, the chart is whole on the surviving record, the retired record stays in place and cannot be edited", async () => {
  const beforeAnn = await recordOf(admin, ids.ann); const beforeAnne = await recordOf(admin, ids.anne);
  expect(beforeAnn).toContain("Penicillin"); expect(beforeAnne).toContain("Latex");
  await mergeButton(admin).click();
  await expect(admin.getByRole("status").filter({ hasText: "Merged Anne" })).toContainText(`Merged Anne Alder${stamp} into Ann Alder${stamp}`);
  await shot(admin, "04-merged.png");

  const survivor = await recordOf(admin, ids.ann);
  expect(survivor).toContain("Penicillin"); expect(survivor).toContain("Latex");                                // nothing lost, nothing left behind
  expect(await recordOf(admin, ids.anne)).not.toContain("Latex");
  const kept = (await api(admin, "get", `/api/patients/${ids.ann}`)).body;
  expect([kept.phone, kept.email, kept.addressLine1]).toEqual(["555-010-0222", "anne@example.org", "1 Main St"]);   // the answers, and the email that was empty
  const retired = (await api(admin, "get", `/api/patients/${ids.anne}`)).body;
  expect(retired.isActive).toBe(false);                                                                         // still there, marked
  const edit = await api(admin, "put", `/api/patients/${ids.anne}`, { firstName: "Anne", lastName: `Alder${stamp}`, dateOfBirth: "1985-03-09", phone: "555-999-0000", addressLine1: "9 Oak Ave", city: "Austin", state: "TX", postalCode: "78701", rowVersion: retired.rowVersion });
  expect([edit.status, edit.body.error]).toEqual([409, "patient_merged"]);
  evidence.merge = { survivorHasBothAllergies: true, retiredStillThere: true, retiredEdit: edit.status };
});

test("THE RETIRED RECORD SAYS SO: its own page tells in words that it was merged and links to the record that carries on, which lists it", async () => {
  await admin.goto(`/patients/${ids.anne}`);
  const alert = admin.getByRole("alert").filter({ hasText: "was merged into another" });
  await expect(alert).toContainText(`Ann Alder${stamp}`);
  await expect(alert).toContainText("The front desk registered the same person twice");
  await shot(admin, "04b-retired-record-banner.png");
  await scanBothThemes(admin, "retired-record");
  await alert.getByRole("link", { name: `Ann Alder${stamp}` }).click();
  await expect(admin.getByText("Records merged into this one:")).toBeVisible();
  await expect(admin.getByRole("link", { name: new RegExp(`Anne Alder${stamp} on`) })).toBeVisible();
  await shot(admin, "04c-surviving-record-lineage.png");
  const edit = await api(admin, "post", `/api/patients/${ids.anne}/clinical-record/items`, { kind: "Allergy", name: "Aspirin", reaction: "Rash", severity: "Mild" });
  expect(edit.status).toBe(409);                                                                                       // a retired record takes no new records
  evidence.retiredRecord = { bannerShown: true, newRecord: edit.status, error: edit.body.error };
});

test("TRUST: the merge log and the audit log say who and when; asking again with the same key changes nothing", async () => {
  const log = (await api(admin, "get", "/api/patient-merges/log")).body as any[];
  expect(log).toHaveLength(1);
  expect(log[0].mergedByUserId).toBe(ids.adminUser);
  expect(Number.isNaN(Date.parse(log[0].mergedAtUtc))).toBe(false);
  const audit = await auditMerges();
  expect(audit).toHaveLength(2);
  expect(audit.every((e) => e.performedByUserAccountId === ids.adminUser && !Number.isNaN(Date.parse(e.timestampUtc)) && e.correlationId === log[0].mergeId)).toBe(true);
  expect(JSON.stringify(audit)).not.toMatch(/Penicillin|Latex|555-010/);                                         // the audit text carries no patient values

  const body = { sourcePatientId: ids.anne, survivorPatientId: ids.ann, reason: "again", sourceRowVersion: null, survivorRowVersion: null, fieldChoices: {}, confirmed: true, confirmIdentityDifference: false };
  const again = await api(admin, "post", "/api/patient-merges", body, { "Idempotency-Key": "will-not-match" });
  expect([again.status, again.body.error]).toEqual([409, "already_merged"]);
  expect(await auditMerges()).toHaveLength(2);

  await admin.goto("/admin/patient-merge");
  await expect(admin.getByRole("table", { name: "Merges made" })).toContainText("The front desk registered the same person twice");
  await shot(admin, "05-merge-log.png");
  await scanBothThemes(admin, "log");
  evidence.trust = { logEntries: log.length, auditEntries: audit.length };
});

test("UNDO: the merge is undone from the log after a review; the data and the fields return, the record is active again and the page no longer says merged", async () => {
  await admin.goto("/admin/patient-merge");
  const table = admin.getByRole("table", { name: "Merges made" });
  await expect(table).toContainText("In force");
  await admin.getByRole("button", { name: new RegExp(`Undo the merge of Anne Alder${stamp} into Ann Alder${stamp}`) }).click();
  await expect(admin.getByRole("heading", { name: new RegExp(`Undo the merge of Anne Alder${stamp}`) })).toBeVisible();
  await expect(admin.getByText(/rows? moves? back to Anne Alder/)).toBeVisible();
  await expect(admin.getByText(/Put back on Ann Alder.*Phone/)).toBeVisible();
  const undo = admin.getByRole("button", { name: "Undo the merge" });
  await expect(undo).toBeDisabled();
  await shot(admin, "06-undo-review.png");
  await scanBothThemes(admin, "undo-review");
  await admin.getByLabel(/Reason for the undo/).fill("They turned out to be two people");
  await expect(undo).toBeDisabled();                                                                                   // not confirmed yet
  await admin.getByLabel(/I have reviewed what goes back/).check();
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect(admin.getByText(/Undid the merge of Anne Alder.* is active again/)).toBeVisible();
  await expect(table).toContainText(/Undone .* by admin-/);
  await shot(admin, "07-undone.png");

  const kept = (await api(admin, "get", `/api/patients/${ids.ann}`)).body;
  expect([kept.phone, kept.email, kept.addressLine1]).toEqual(["555-010-0100", null, "1 Main St"]);                      // the survivor's own values are back; the filled email is gone
  const returned = (await api(admin, "get", `/api/patients/${ids.anne}`)).body;
  expect(returned.isActive).toBe(true);
  expect(await recordOf(admin, ids.anne)).toContain("Latex");                                                           // the allergy went home
  expect(await recordOf(admin, ids.ann)).not.toContain("Latex");
  expect(await recordOf(admin, ids.ann)).toContain("Penicillin");
  const history = (await api(admin, "get", `/api/patients/${ids.anne}/merge-history`)).body;
  expect(history.mergedInto).toBeNull();
  await admin.goto(`/patients/${ids.anne}`);
  await expect(admin.getByRole("heading", { name: "Patient workspace" })).toBeVisible();
  await expect(admin.getByText("was merged into another")).toHaveCount(0);
  const unmerged = ((await api(admin, "get", "/api/auth/audit-log?take=500")).body as any[]).filter((e) => e.eventType === "PatientUnmerged");
  expect(unmerged).toHaveLength(2);
  expect(unmerged.every((e) => e.performedByUserAccountId === ids.adminUser && !Number.isNaN(Date.parse(e.timestampUtc)))).toBe(true);
  const edit = await api(admin, "put", `/api/patients/${ids.anne}`, { firstName: "Anne", lastName: `Alder${stamp}`, dateOfBirth: "1985-03-09", phone: "555-010-0222", addressLine1: "9 Oak Ave", city: "Austin", state: "TX", postalCode: "78701", rowVersion: returned.rowVersion });
  expect(edit.status).toBe(200);                                                                                       // an ordinary record again
  evidence.undo = { unmergeAuditEntries: unmerged.length, allergyReturned: true, active: true, editable: edit.status };
});

// ALV-N027 slice 6 Part D (U-026, U-027; owner 2026-12-03: D1 sentence, D3 option (a), D4 no default). Its own pair, whose first names differ enough to raise the identity warning, so the
// same-person checkbox shows. Business checks are hard: nothing merges until every differing field, the reason and both confirmations are in, and the kept record ends with exactly the
// chosen values. Presentation checks are soft (they record the unchanged screen on the baseline run): the approved sentence, the checkbox outside the red alert in normal text, one table
// with the choices in it and no separate "Fields that differ" section, the radio groups keeping their names and arrow-key behaviour, and no sideways scroll at 1280 and 390 px in both themes.
test("PART D: one table with the choices in it; the identity checkbox stands on its own line; the merge result is unchanged", async () => {
  test.setTimeout(120_000);                                                                             // two themes x two widths with an axe scan each
  const outcome: Record<string, unknown> = {};
  const front = sessions.FrontDesk.page;
  const make = async (firstName: string, key: string, phone: string, address: string, postal: string, email: string | null) => {
    const r = await api(front, "post", "/api/patients", { firstName, lastName: `Birch${stamp}`, dateOfBirth: firstName === "Bea" ? "1990-04-04" : "1990-04-05", sex: "Female", phone, email, addressLine1: address, city: "Austin", state: "TX", postalCode: postal }, { "Idempotency-Key": key });
    expect(r.status).toBe(201);
    return r.body.id as string;
  };
  ids.bea = await make("Bea", `pm-bea-${stamp}`, "555-020-0100", "4 Elm St", "78701", null);
  ids.rosalind = await make("Rosalind", `pm-rosalind-${stamp}`, "555-020-0222", "8 Pine Rd", "78702", "rosalind@example.org");
  sql(`UPDATE [Patients] SET [DateOfBirth] = '1990-04-04' WHERE [Id] = '${ids.rosalind}'`);                // registered a day off, as in SETUP: the API refuses a same-name-and-birth-date registration

  await admin.setViewportSize({ width: 1280, height: 900 });
  await admin.goto("/admin/patient-merge");
  await admin.getByRole("button", { name: new RegExp(`Compare records for Bea Birch${stamp} and Rosalind Birch${stamp}`) }).click();
  await expect(admin.getByRole("heading", { name: `Merge Rosalind Birch${stamp} into Bea Birch${stamp}` })).toBeVisible();
  const form = admin.locator("form.alv-merge");

  // presentation (soft)
  outcome.sentence = await admin.getByTestId("merge-identity-rule").textContent();
  expect.soft(outcome.sentence, "the approved U-026 sentence").toBe("The surviving record keeps its own name and date of birth. If the other record has the correct identity, use \"Keep the other record instead\" to make it the surviving record.");
  const sameAnyway = admin.getByLabel(/I confirm they are the same person despite these differences/);
  outcome.checkboxInsideAlert = await sameAnyway.evaluate((el) => !!el.closest("[role=alert]"));
  expect.soft(outcome.checkboxInsideAlert, "the identity checkbox is not inside the red alert").toBe(false);
  const colours = await sameAnyway.evaluate((el) => {
    const label = el.closest("label")!; const alert = document.querySelector(".alv-merge__identity");
    return { label: getComputedStyle(label).color, alert: alert ? getComputedStyle(alert).color : null, body: getComputedStyle(document.body).color };
  });
  outcome.checkboxColours = colours;
  expect.soft(colours.label !== colours.alert && colours.label === colours.body, "the identity checkbox is in normal text, not the alert colour").toBe(true);
  outcome.tables = await form.locator("table").count();
  outcome.separateSection = await admin.getByRole("heading", { name: /^Fields that differ/ }).count();
  expect.soft([outcome.tables, outcome.separateSection], "one table and no separate Fields that differ section").toEqual([1, 0]);
  const groups = ["Phone", "Address line 1", "Postal code"];
  outcome.groupsInTable = await Promise.all(groups.map((g) => form.locator("table").getByRole("group", { name: g }).count()));
  expect.soft(outcome.groupsInTable, "each differing field is a named group inside the table").toEqual([1, 1, 1]);
  const phone = admin.getByRole("group", { name: "Phone" });
  await phone.getByRole("radio").first().focus();
  await admin.keyboard.press("ArrowRight");
  outcome.arrowKeyChecksOne = await phone.getByRole("radio", { checked: true }).count();
  expect.soft(outcome.arrowKeyChecksOne, "arrow keys move the choice inside the Phone group").toBe(1);
  outcome.noDefault = true;   // asserted hard below on a fresh load: nothing is chosen before the user answers
  outcome.overflow = {} as Record<string, boolean>;
  for (const theme of ["light", "dark"] as const) {
    await admin.setViewportSize({ width: 1280, height: 900 });
    await setTheme(admin, theme);                                                                       // the theme button is only on screen at the wide layout
    for (const width of [1280, 390]) {
      await admin.setViewportSize({ width, height: 900 });
      const sideways = await admin.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      (outcome.overflow as Record<string, boolean>)[`${width}-${theme}`] = sideways;
      expect.soft(sideways, `no sideways scroll at ${width} px (${theme})`).toBe(false);
      const blocking = (await new AxeBuilder({ page: admin }).include("form.alv-merge").withTags(["wcag2a", "wcag2aa"]).analyze()).violations.filter((v) => v.impact === "critical" || v.impact === "serious");
      (outcome as Record<string, unknown>)[`axe-${width}-${theme}`] = blocking.map((v) => v.id);
      expect.soft(blocking.map((v) => v.id), `axe at ${width} px (${theme})`).toEqual([]);
      await shot(admin, `08-partd-review-${width}-${theme}.png`);
    }
  }
  await admin.setViewportSize({ width: 1280, height: 900 });
  await setTheme(admin, "light");

  // business (hard): reload so the arrow-key answer above is gone, then nothing is chosen by default
  await admin.goto("/admin/patient-merge");
  await admin.getByRole("button", { name: new RegExp(`Compare records for Bea Birch${stamp} and Rosalind Birch${stamp}`) }).click();
  await expect(admin.getByRole("heading", { name: `Merge Rosalind Birch${stamp} into Bea Birch${stamp}` })).toBeVisible();
  for (const g of groups) await expect(admin.getByRole("group", { name: g }).getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(mergeButton(admin)).toBeDisabled();
  await admin.getByRole("group", { name: "Phone" }).getByLabel(/Take the retired record's/).check();
  await admin.getByRole("group", { name: "Address line 1" }).getByLabel(/Keep the kept record's/).check();
  await admin.getByLabel(/Reason for the merge/).fill("Part D: the same person registered twice");
  await admin.getByLabel(/I have compared the two records/).check();
  await expect(mergeButton(admin)).toBeDisabled();                                                      // Postal code is still unanswered
  await admin.getByRole("group", { name: "Postal code" }).getByLabel(/Take the retired record's/).check();
  await expect(mergeButton(admin)).toBeDisabled();                                                      // the identity difference is not confirmed yet
  await sameAnyway.check();
  await expect(mergeButton(admin)).toBeEnabled();
  await mergeButton(admin).click();
  await expect(admin.getByRole("status").filter({ hasText: "Merged Rosalind" })).toContainText(`Merged Rosalind Birch${stamp} into Bea Birch${stamp}`);
  const kept = (await api(admin, "get", `/api/patients/${ids.bea}`)).body;
  expect([kept.firstName, kept.dateOfBirth?.slice(0, 10), kept.phone, kept.addressLine1, kept.postalCode, kept.email]).toEqual(["Bea", "1990-04-04", "555-020-0222", "4 Elm St", "78702", "rosalind@example.org"]);
  expect((await api(admin, "get", `/api/patients/${ids.rosalind}`)).body.isActive).toBe(false);
  evidence.partD = outcome;
});
