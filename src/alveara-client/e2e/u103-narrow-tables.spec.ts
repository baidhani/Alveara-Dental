import { test, expect } from "@playwright/test";
import type { Locator, Page, Route } from "@playwright/test";
import { signedInSession } from "./support/signedInSession";

// ALV-N028 preflight G8 (U-103, owner approval 2026-12-13): the five bare tables related to the Staff list fixed in ALV-N027 are checked at a
// 390 px phone width in light and dark mode. A table passes when the page itself does not scroll sideways and the table either fits the
// viewport or sits inside the approved contained-scrolling region (.alv-table-scroll: labelled, focusable, scrolls inside). Each table is
// asserted to render real rows first, so an empty page cannot pass. API responses are mocked with the shapes the pages' unit tests use.

const PHONE = { width: 390, height: 844 };
test.use({ viewport: PHONE });

const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
const BACKUP_ID = "0b0b0b0b-0000-4000-8000-0000000000b1";
const longName = (n: number) => `dentalkeep-backup-20260930T08000${n}Z-0b0b0b0b00004000800000000000b${n}.abk`;
const record = (n: number) => ({ id: `${BACKUP_ID.slice(0, -1)}${n}`, kind: "Manual", status: "Succeeded", startedAtUtc: "2026-09-30T08:00:00Z", completedAtUtc: "2026-09-30T08:01:00Z", fileName: longName(n), sizeBytes: 5242880, sha256: "ff", includedAssetClasses: ["database", "documents", "dataProtectionKeys"], schemaMigration: "2026", appVersion: "1", failureCode: null, failureMessage: null, verificationStatus: "HashVerified", verifiedAtUtc: "2026-09-30T08:01:00Z", verificationFailureCode: null, restoreProven: false, archiveDefectCode: null });
const settings = { scheduleEnabled: true, scheduleIntervalHours: 24, retentionCount: 7, destinationDirectory: "D:\\Backups", destinationIsDefault: false, recoveryKeyConfigured: true, recoveryKeyFingerprint: "abcdef0123456789abcdef", recoveryKeyConfiguredAtUtc: "2026-09-01T10:00:00Z", requiredSuccessfulVerifications: 2, verificationCadenceDays: 30, rowVersion: "AAAA" };
const status = { settings, lastSuccess: record(1), lastFailure: null, latestAttemptFailed: false, successfulVerificationCount: 2, trusted: true, lastFullVerificationAtUtc: "2026-09-30T09:02:00Z", verificationOverdue: false, requiredAssetClasses: ["database", "documents", "dataProtectionKeys"], lastSuccessCoversAllAssetClasses: true, missingAssetClasses: [] };
const drill = (n: number) => ({ id: `d${n}`, backupRecordId: record(n).id, sourceKind: "History", archiveFileName: longName(n), archiveSha256: null, startedAtUtc: "2026-09-30T09:00:00Z", completedAtUtc: "2026-09-30T09:02:00Z", outcome: "Succeeded", failureCode: null, failureMessage: null, targetDatabase: `AlveraRestore_${n}`, targetDirectory: `C:\\restore\\${n}`, targetRemoved: false, checks: [{ name: "documents_complete", passed: true, detail: "Every document listed in the manifest is present.", blocking: true }] });
const archive = (n: number) => ({ ref: `destination:${longName(n)}`, location: "destination", fileName: longName(n), sizeBytes: 5242880, modifiedUtc: "2026-09-30T08:01:00Z", readable: true, recipientKeyId: "abcdef", keyMatchesConfiguredRecoveryKey: true, inHistory: true });

async function session(page: Page, theme: "light" | "dark", permissions: string[]) {
  await page.addInitScript((t) => localStorage.setItem("alveara-theme", t), theme);
  await page.route("**/api/auth/permissions", (route) => json(route, signedInSession({ username: "e2e-admin", role: "Admin", permissions, sessionExpiresAtUtc: new Date(Date.now() + 8 * 3600_000).toISOString() })));
  await page.route("**/api/auth/csrf-token", (route) => json(route, { token: "e2e-csrf" }));
  await page.route("**/api/health", (route) => json(route, { status: "ok" }));
}

async function mockBackup(page: Page) {
  await page.route(/\/api\/backup\/status(\?.*)?$/, (route) => json(route, status));
  await page.route(/\/api\/backup\/history(\?.*)?$/, (route) => json(route, [record(1), record(2), record(3)]));
  await page.route(/\/api\/backup\/restore-drills(\?.*)?$/, (route) => json(route, [drill(1), drill(2)]));
  await page.route(/\/api\/backup\/archives(\?.*)?$/, (route) => json(route, [archive(1), archive(2)]));
  await page.route(/\/api\/backup\/notifications(\?.*)?$/, (route) => json(route, []));
}

const provider = { id: "p1", staffProfileId: "s1", displayName: "Dr. Alexandra Montgomery-Richardson", specialty: "General dentistry", specialtyCode: "general", specialtyCustomText: null, needsReview: false, isActive: true, rowVersion: "v" };
const block = (n: number) => ({ id: `b${n}`, startUtc: "2026-10-05T17:00:00Z", endUtc: "2026-10-05T18:00:00Z", startLocal: `2026-10-0${n}T12:00`, endLocal: `2026-10-0${n}T13:00`, reason: "Continuing-education seminar on implant restorations", calendarLabel: "training" });
const overlaps = [1, 2].map((n) => ({ appointmentId: `a${n}`, startLocal: `2026-10-0${n}T12:00`, endLocal: `2026-10-0${n}T12:30`, providerName: provider.displayName, operatoryName: "Operatory 3 (east wing)", flowState: "Scheduled", patientName: "Bartholomew Featherstonehaugh" }));

async function mockAvailability(page: Page) {
  await page.route(/\/api\/config\/practice(\?.*)?$/, (route) => json(route, { id: null, name: null, phone: null, addressLine: null, timeZoneId: "America/Chicago", currency: "USD", configured: false, rowVersion: null }));
  await page.route(/\/api\/config\/locations(\?.*)?$/, (route) => json(route, []));
  await page.route(/\/api\/config\/providers(\?.*)?$/, (route) => json(route, [provider]));
  await page.route(/\/api\/config\/providers\/p1\/availability$/, (route) => json(route, { revision: 3, windows: [{ dayOfWeek: 2, startLocal: "09:00", endLocal: "17:00" }] }));
  await page.route(/\/api\/config\/providers\/p1\/blocked-time$/, (route) =>
    route.request().method() === "POST"
      ? json(route, { error: "block_overlaps_appointments", message: "The blocked time covers booked appointments.", overlaps }, 409)
      : json(route, [block(1), block(2)]));
}

/** The page must not scroll sideways, and the table must fit the viewport unless the approved scroll region contains it. */
async function expectContained(page: Page, table: Locator, what: string) {
  await expect(table.locator("tbody tr").first(), `${what}: rows rendered`).toBeVisible();
  const m = await table.evaluate((t) => {
    const doc = document.documentElement;
    const region = t.closest(".alv-table-scroll");
    return {
      pageOverflow: doc.scrollWidth - doc.clientWidth,
      tableRight: Math.round(t.getBoundingClientRect().right),
      contained: !!region && getComputedStyle(region).overflowX === "auto" && region.getAttribute("role") === "region" && !!region.getAttribute("aria-label") && region.getAttribute("tabindex") === "0",
    };
  });
  expect.soft(m.pageOverflow, `${what}: the page scrolls sideways by ${m.pageOverflow} px`).toBeLessThanOrEqual(0);
  expect.soft(m.contained || m.tableRight <= PHONE.width, `${what}: the table reaches ${m.tableRight} px outside a scroll region`).toBe(true);
}

for (const theme of ["light", "dark"] as const) {
  test(`U-103: backup history, restore drills and backup files stay contained at 390 px (${theme})`, async ({ page }) => {
    await session(page, theme, ["ViewBackupStatus", "ManageBackups"]);
    await mockBackup(page);
    await page.goto("/admin/backup");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expectContained(page, page.getByRole("region", { name: "Backup history" }).locator("table"), "backup history");
    await expectContained(page, page.getByRole("region", { name: "Restore drills" }).locator("table"), "restore drills");
    await expectContained(page, page.locator("table").filter({ has: page.getByRole("columnheader", { name: "Folder" }) }), "backup files");
  });

  test(`U-103: blocked time and the blocked-time overlap list stay contained at 390 px (${theme})`, async ({ page }) => {
    await session(page, theme, ["ManagePracticeConfiguration"]);
    await mockAvailability(page);
    await page.goto("/admin/configuration?tab=availability");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await page.getByLabel("Provider").selectOption("p1");
    await expectContained(page, page.locator("table").filter({ has: page.getByRole("columnheader", { name: /Reason/ }) }).first(), "blocked time");
    await page.getByRole("button", { name: "Add blocked time" }).click();
    const form = page.getByRole("form", { name: "Add blocked time" });
    await form.getByLabel("Blocked from").fill("2026-10-01T12:00");
    await form.getByLabel("Blocked until").fill("2026-10-01T13:00");
    await form.getByLabel(/Shown on the calendar as/).selectOption("training");
    await form.getByRole("button", { name: "Add blocked time" }).click();
    await expectContained(page, page.locator("table").filter({ has: page.locator("caption", { hasText: "Appointments the blocked time would cover" }) }), "blocked-time overlap list");
  });
}
