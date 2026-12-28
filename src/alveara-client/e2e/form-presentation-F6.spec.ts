import { test, expect } from "@playwright/test";
import type { Page, Route } from "@playwright/test";
import { signedInSession } from "./support/signedInSession";

// ALV-N027 S3-11 (Amendment A4 R03, F6): real-browser proof of the own-page pattern, against mocked API responses with the shapes the unit tests use.
// Row 60, the form template editor: opened from the list and by a direct load or refresh of its address; save returns to the list with focus on the
// row; Cancel returns focus to the opener; the router asks before unsaved typing is lost; a 375 px width has no horizontal scroll.

const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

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
const version = (n: number, title: string) => ({ id: `v${n}`, versionNumber: n, title, body: "We protect your information.", fields: [], contentHash: `h${n}`, changeNote: null, createdAtUtc: "2026-10-01T00:00:00Z", integrityVerified: true });

async function mockTemplates(page: Page, puts: unknown[]) {
  let current = version(1, "Privacy notice");
  let count = 1;
  const summary = () => ({ id: "t1", key: "privacy-notice", category: "Privacy", isActive: true, rowVersion: `r${count}`, current, versionCount: count, createdAtUtc: "2026-10-01T00:00:00Z", updatedAtUtc: null, requiredAtCheckIn: false });
  await page.route("**/api/auth/permissions", (route) => json(route, signedInSession({ username: "e2e-manager", role: "OfficeManager", permissions: ["ManageFormTemplates"], sessionExpiresAtUtc: new Date(Date.now() + 8 * 3600_000).toISOString() })));
  await page.route("**/api/auth/csrf-token", (route) => json(route, { token: "e2e-csrf" }));
  await page.route("**/api/health", (route) => json(route, { status: "ok" }));
  await page.route(/\/api\/forms\/templates(\?.*)?$/, (route) => json(route, [summary()]));
  await page.route(/\/api\/forms\/templates\/t1$/, async (route) => {
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as { title: string };
      puts.push(body);
      count += 1;
      current = version(count, body.title);
    }
    return json(route, { template: summary(), versions: [current] });
  });
}

test("template editor page: opened from the list, published once, back on the list with focus on the row", async ({ page }) => {
  const puts: unknown[] = [];
  await mockTemplates(page, puts);
  await page.goto("/admin/form-templates");
  const row = page.getByRole("button", { name: /^Privacy notice/ });
  await expect(row).toBeVisible();
  await expect(page.getByLabel("Title *")).toHaveCount(0);                                              // the list holds no editor
  await row.click();
  await expect(page).toHaveURL(/\/admin\/form-templates\/t1$/);
  await page.getByLabel("Title *").fill("Privacy notice (revised)");
  await page.getByRole("button", { name: "Publish new version" }).click();
  await expect(page.getByText("Version 2 published.")).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/form-templates$/);
  await expect(page.getByRole("button", { name: /^Privacy notice \(revised\)/ })).toBeFocused();
  expect(puts).toHaveLength(1);
});

test("template editor page: a direct load and a refresh read the template; Cancel returns focus to the row; unsaved typing asks first", async ({ page }) => {
  const puts: unknown[] = [];
  await mockTemplates(page, puts);
  await page.goto("/admin/form-templates/t1");
  await expect(page.getByLabel("Title *")).toHaveValue("Privacy notice");
  await page.reload();
  await expect(page.getByLabel("Title *")).toHaveValue("Privacy notice");

  await page.getByLabel("Title *").fill("Half typed");
  await answerLeaveQuestion(page, () => page.getByRole("button", { name: "Cancel" }).click(), "dismiss");   // decline: stay
  await expect(page).toHaveURL(/\/admin\/form-templates\/t1$/);
  await expect(page.getByLabel("Title *")).toHaveValue("Half typed");
  await answerLeaveQuestion(page, () => page.getByRole("button", { name: "Cancel" }).click(), "accept");    // discard
  const row = page.getByRole("button", { name: /^Privacy notice/ });
  await expect(row).toBeVisible();
  await expect(row).toBeFocused();
  expect(puts).toHaveLength(0);
});

test("template editor page: New template opens its own page and Cancel focuses New template", async ({ page }) => {
  await mockTemplates(page, []);
  await page.goto("/admin/form-templates");
  await page.getByRole("button", { name: "New template" }).click();
  await expect(page).toHaveURL(/\/admin\/form-templates\/new$/);
  await expect(page.getByRole("heading", { level: 1, name: "New template" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  const opener = page.getByRole("button", { name: "New template" });
  await expect(opener).toBeVisible();
  await expect(opener).toBeFocused();
});

test("template editor page: at a 375 px phone width there is no horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await mockTemplates(page, []);
  await page.goto("/admin/form-templates/t1");
  await expect(page.getByLabel("Title *")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

// ALV-N027 F6 row 82 (Addendum 01): the restore wizard's own page - deep link and refresh read the source once; an invalid source starts nothing;
// Cancel after a direct deep link returns to the Backup & recovery heading; 375 px has no horizontal scroll.
const BACKUP = "0b0b0b0b-0000-4000-8000-0000000000b1";
async function mockRestore(page: Page, reads: string[], actions: string[]) {
  await page.route("**/api/auth/permissions", (route) => json(route, signedInSession({ username: "e2e-admin", role: "Admin", permissions: ["ViewBackupStatus", "ManageBackups"], sessionExpiresAtUtc: new Date(Date.now() + 8 * 3600_000).toISOString() })));
  await page.route("**/api/auth/csrf-token", (route) => json(route, { token: "e2e-csrf" }));
  await page.route("**/api/health", (route) => json(route, { status: "ok" }));
  await page.route(/\/api\/backup\/backups\/[^/]+$/, (route) => {
    reads.push(route.request().url());
    return json(route, { id: BACKUP, kind: "Manual", status: "Succeeded", startedAtUtc: "2026-09-30T08:00:00Z", completedAtUtc: "2026-09-30T08:01:00Z", verificationStatus: "HashVerified", restoreProven: false });
  });
  await page.route(/\/(preflight|verify|restore-drill)$/, (route) => { actions.push(route.request().url()); return json(route, {}, 500); });
  await page.route(/\/api\/backup\/status$/, (route) => json(route, { error: "unavailable" }, 500));   // the backup page itself is not under test here
}

test("restore page: a deep link and a refresh read the backup once each and show the wizard; nothing is started", async ({ page }) => {
  const reads: string[] = [], actions: string[] = [];
  await mockRestore(page, reads, actions);
  await page.goto(`/admin/backup/restore?backupId=${BACKUP}`);
  await expect(page.getByRole("region", { name: "Restore wizard" })).toContainText("backup of");
  await page.reload();
  await expect(page.getByRole("region", { name: "Restore wizard" })).toContainText("backup of");
  expect(reads).toHaveLength(2);
  expect(actions).toHaveLength(0);
});

test("restore page: an invalid source is explained and reads nothing; Cancel after a direct deep link focuses the Backup & recovery heading", async ({ page }) => {
  const reads: string[] = [], actions: string[] = [];
  await mockRestore(page, reads, actions);
  await page.goto(`/admin/backup/restore?backupId=${BACKUP}&backupId=${BACKUP}`);
  await expect(page.getByText("This is not a valid restore source")).toBeVisible();
  expect(reads).toHaveLength(0);
  await page.goto(`/admin/backup/restore?backupId=${BACKUP}`);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page).toHaveURL(/\/admin\/backup$/);
  await expect(page.getByRole("heading", { level: 1, name: "Backup & recovery" })).toBeFocused();
  expect(actions).toHaveLength(0);
});

test("restore page: at a 375 px phone width there is no horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await mockRestore(page, [], []);
  await page.goto(`/admin/backup/restore?backupId=${BACKUP}`);
  await expect(page.getByRole("region", { name: "Restore wizard" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

// ALV-N027 F6 row 12: Details is read-only; Edit details opens /patients/{id}/details/edit. Save and Cancel return to Details with focus on
// Edit details (ALV-N039 addendum R02); a deep link and a refresh load the form; 375 px has no horizontal scroll. Other workspace reads get empty answers (not under test).
const PATIENT = "aaaaaaaa-0000-0000-0000-000000000001";
async function mockPatient(page: Page, puts: unknown[]) {
  const patient = { id: PATIENT, mrn: 1001, firstName: "Ann", middleName: "", lastName: "Lee", dateOfBirth: "1985-03-09", sex: "Female", phone: "555-010-0100", email: "",
    addressLine1: "1 Main St", addressLine2: "", city: "Austin", state: "TX", postalCode: "78701", country: "US", createdAtUtc: "2026-10-01T12:00:00Z", updatedAtUtc: null,
    isActive: true, rowVersion: "v1", guarantorId: null, householdId: null, householdRelationship: null, mergedAtUtc: null };
  await page.route(/\/api\//, (route) => json(route, route.request().url().includes("?") ? [] : {}));   // everything else: empty (registered first, so the routes below win)
  await page.route("**/api/auth/permissions", (route) => json(route, signedInSession({ username: "e2e-desk", role: "FrontDesk", permissions: ["ViewPatientRecords", "EditPatients"], sessionExpiresAtUtc: new Date(Date.now() + 8 * 3600_000).toISOString() })));
  await page.route("**/api/auth/csrf-token", (route) => json(route, { token: "e2e-csrf" }));
  await page.route(new RegExp(`/api/patients/${PATIENT}$`), async (route) => {
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      puts.push(body);
      Object.assign(patient, body, { rowVersion: "v2" });
    }
    return json(route, patient);
  });
}

test("patient details: Edit details opens its own page; Save is sent once and returns with focus on Edit details", async ({ page }) => {
  const puts: unknown[] = [];
  await mockPatient(page, puts);
  await page.goto(`/patients/${PATIENT}`);
  await expect(page.getByRole("textbox", { name: "City *" })).toHaveCount(0);                              // read-only
  await page.getByRole("button", { name: "Edit details" }).click();
  await expect(page).toHaveURL(new RegExp(`/patients/${PATIENT}/details/edit$`));
  await page.getByLabel("City *").fill("Dallas");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(new RegExp(`/patients/${PATIENT}$`));
  await expect(page.getByText("Patient details saved.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit details" })).toBeFocused();   // ALV-N039 addendum R02: Save, like Cancel, returns focus to Edit details
  expect(puts).toHaveLength(1);
  expect(puts[0]).toMatchObject({ city: "Dallas", rowVersion: "v1" });
});

test("patient details: a deep link and a refresh load the edit page; Cancel focuses Edit details", async ({ page }) => {
  await mockPatient(page, []);
  await page.goto(`/patients/${PATIENT}/details/edit`);
  await expect(page.getByLabel("City *")).toHaveValue("Austin");
  await page.reload();
  await expect(page.getByLabel("City *")).toHaveValue("Austin");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  const opener = page.getByRole("button", { name: "Edit details" });
  await expect(opener).toBeVisible();
  await expect(opener).toBeFocused();
});

test("patient details: at a 375 px phone width the edit page has no horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await mockPatient(page, []);
  await page.goto(`/patients/${PATIENT}/details/edit`);
  await expect(page.getByLabel("City *")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
