import { test, expect } from "./harness";   // G9 R01: every step runs under the 14.e / 14.f checks
import type { Locator, Page } from "@playwright/test";
import { ADMIN, ADMIN_PASSWORD, call, clockNow, signIn } from "./stage3-support";
import { R05_PASSWORD } from "./r05Accounts";
import { searchPatients } from "./patientSearch";

// ALV-N028 G9: stage 13 - permissions and audit (R05 1.07-1.09, 2.15, 4.07, 7.12, 10.05, 11.12, 12.04, 13.01-13.02, Part G section 1, steps 116-119, 128-131, 148-150, Q-5cl, L1147;
// manifest S13.0010 to S13.0190). Runs after stage 12 with the injected clock at 22:40 practice time on 2026-01-15.
// "The matrix" is what the server holds now: each account's own GET /api/auth/permissions and the admin's GET /api/permissions/effective, which must agree. Earlier stages changed the
// policy and put it back (stage 4 F-063, stage 10 delegation), so the code defaults are not assumed.
// The developer-only Component Showcase is in the menu only when the chain is served by the development server; the runner serves a production build
// (U-096 Option A, CHAIN_CLIENT_MODE "built"), where every menu must equal the matrix WITHOUT it - so the exact comparison also proves its absence from the build.

test.describe.configure({ mode: "serial" });

const LOGINS = ["admin", "frontdesk1", "billing1", "dentist1", "hygienist1", "assistant1", "manager1"] as const;
type Login = (typeof LOGINS)[number];
const ROLE: Record<Login, string> = { admin: "Admin", frontdesk1: "FrontDesk", billing1: "Billing", dentist1: "Dentist", hygienist1: "Hygienist", assistant1: "Assistant", manager1: "OfficeManager" };
const pages = {} as Record<Login, Page>;
const held = {} as Record<Login, Set<string>>;
const ids: Record<string, string> = {};
const NOBODY = "00000000-0000-4000-8000-00000000c13a";                                              // an id nothing has: an allowed probe is 404/400, never a change

const get = async <T>(page: Page, url: string) => (await (await page.request.get(url)).json()) as T;
const status = async (page: Page, url: string) => (await page.request.get(url)).status();
/** Copied from src/components/PermissionDenied.tsx (pure): the permission as the denied page says it. */
const inWords = (code: string) => code.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").split(" ")
  .map((w, i) => (i === 0 ? w : /^[A-Z]{2,}$/.test(w) ? w : w.toLowerCase())).join(" ");
const deniedPage = async (page: Page, url: string, permission: string) => {
  await page.goto(url);
  await expect(page.getByText("You don't have permission to view this"), `${url} is refused on the page`).toBeVisible();
  await expect(page.getByText(`This requires the "${inWords(permission)}" permission`), `${url} names ${permission}`).toBeVisible();
};

// The side menu, copied from src/app/moduleRegistry.ts (the frozen D-05 list; the source for the client's own per-role menu test). [label, rule]: a permission, any of several, a role, or none.
type Rule = string | string[] | { role: string } | null;
const MENU: [string, string, Rule][] = [
  ["Dashboard", "/", null], ["Patients", "/patients", "ViewPatientRecords"], ["Register patient", "/patients/register", "RegisterPatients"],
  ["Duplicate patients", "/admin/patient-merge", "MergePatients"], ["Import a patient", "/admin/patient-import", "ImportPatientData"],
  ["Export patient data", "/admin/exports", ["ExportPatientData", "ExportAllPatientData", "ExportPatientReadableRecord"]],
  ["Calendar", "/calendar", "ViewSchedule"], ["Visit board", "/flow", "ViewSchedule"], ["Schedule", "/schedule", "ViewSchedule"],
  ["Work queue", "/work-queue", "ViewFollowUps"], ["My follow-ups", "/follow-ups", "ViewFollowUps"], ["Referrals & labs", "/external-cases", "ViewExternalCases"], ["Messages", "/messages", null],
  ["Reports", "/reports", ["ViewOperationalReports", "ViewFinancialReports", "ViewClinicalReports", "ViewMeasurementReports"]],
  ["Practice configuration", "/admin/configuration", "ManagePracticeConfiguration"], ["Procedures & fees", "/procedures", "ViewBilling"], ["Billing settings", "/admin/billing-settings", "ManageBilling"],
  ["Patient registration requirements", "/admin/patient-registration", "ManagePracticeConfiguration"], ["Form templates", "/admin/form-templates", "ManageFormTemplates"],
  ["Recall settings", "/admin/recall", "ManageRecallSettings"], ["Outside parties", "/admin/external-parties", "ManageExternalParties"], ["Document settings", "/admin/documents", "ManageDocumentSettings"],
  ["Security administration", "/admin/users", ["ManageUsers", "ManageAccountStatus", "RevokeSessions"]], ["Permission matrix", "/admin/permissions", "ViewPermissionMatrix"],
  ["Audit log", "/admin/audit-log", "ViewAuditLog"], ["Notification history", "/admin/notifications", "ViewNotificationAuditHistory"], ["Data import", "/admin/data-import", "BulkImportData"],
  ["Document storage", "/admin/document-storage", "ManageDocumentStorage"], ["Backup & recovery", "/admin/backup", "ViewBackupStatus"], ["System status", "/system-status", { role: "Admin" }],
  ["Multi-factor authentication", "/settings/mfa", null], ...(process.env.CHAIN_CLIENT_MODE === "dev" ? [["Component Showcase", "/showcase", null] as [string, string, Rule]] : []),
];
const allowedBy = (login: Login, rule: Rule) =>
  rule === null ? true : typeof rule === "string" ? held[login].has(rule) : Array.isArray(rule) ? rule.some((p) => held[login].has(p)) : ROLE[login] === rule.role;
const expectedMenu = (login: Login) => MENU.filter(([, , rule]) => allowedBy(login, rule)).map(([label]) => label).sort();
const shownMenu = async (page: Page) => (await page.locator('nav[aria-label="Primary navigation"] a').allTextContents()).map((t) => t.trim()).sort();

// The patient workspace tabs, copied from src/app/patientWorkspaceTabs.ts and workspaceLayouts.ts (Grouped layout): group -> [tab label, permission or null].
const TABS: [string, [string, string | null][]][] = [
  ["Patient", [["Details", null], ["Household & guarantor", null], ["Record history", null]]],
  ["Visits & Orders", [["Appointments", "ViewSchedule"], ["Follow-ups", "ViewFollowUps"], ["Referrals & labs", "ViewExternalCases"]]],
  ["Clinical", [["Safety", "ViewClinicalDocumentation"], ["Clinical notes", "ViewClinicalDocumentation"], ["Diagnoses", "ViewClinicalDocumentation"], ["Treatment plan", "ViewClinicalDocumentation"]]],
  ["Tooth chart", [["Odontogram", "ViewClinicalDocumentation"], ["Periodontal", "ViewClinicalDocumentation"]]],
  ["Prescriptions", [["Prescriptions", "ViewPrescriptions"]]],                                                // ALV-N042: one tab ("Write a prescription" retired)
  ["Documents & forms", [["Documents", "ViewDocuments"], ["Forms", "ViewSignedForms"]]],
  ["Billing", [["Billing", "ViewBilling"]]],
];
async function tabsShown(login: Login) {
  const page = pages[login];
  const expected = TABS.map(([group, tabs]) => [group, tabs.filter(([, p]) => !p || held[login].has(p)).map(([t]) => t)] as const).filter(([, t]) => t.length > 0);
  await page.goto(`/patients/${ids.alice}`);
  const top = page.getByRole("tablist", { name: "Patient workspace sections" }).getByRole("tab");
  await expect(top.first()).toBeVisible();
  await expectTabNames(top, expected.map(([g]) => g), `${login}: the groups`);
  for (const [group, tabs] of expected) {
    await page.getByRole("tablist", { name: "Patient workspace sections" }).getByRole("tab", { name: group, exact: true }).click();
    if (tabs.length > 1) await expectTabNames(page.getByRole("tablist", { name: `${group} sections` }).getByRole("tab"), tabs, `${login}: ${group}`);
    else await expect(page.getByRole("tablist", { name: `${group} sections` }), `${login}: ${group} has one tab, so no second row`).toHaveCount(0);
  }
}
// ALV-N039 Phase B: a tab may carry a count pill (aria-hidden, announced through aria-describedby), so its text is not its name. Compare the exact
// accessible names, in order, and the exact number of tabs.
async function expectTabNames(tabs: Locator, names: readonly string[], what: string) {
  await expect(tabs, `${what}: the number of tabs`).toHaveCount(names.length);
  for (let i = 0; i < names.length; i++) await expect(tabs.nth(i), `${what}: tab ${i + 1}`).toHaveAccessibleName(names[i]);
}

// One probe per permission guarded by [RequirePermission] (generated from the controllers, then checked by hand): an allowed role is anything but 403 permission_denied; a refused one is
// exactly that. Bodies are well-formed (model binding runs before the permission filter) and point at nothing, or are refused by validation before any effect.
type Probe = [method: "get" | "post" | "put", url: string, body?: unknown];
const R = "?from=2026-01-15&to=2026-01-15";
const PROBES: Record<string, Probe> = {
  ManageUsers: ["get", "/api/practice-owner"], ManageRoles: ["put", `/api/auth/${NOBODY}/role`, { role: "Dentist" }], ManageAccountStatus: ["put", `/api/auth/${NOBODY}/enabled`, { enabled: true }],
  IssuePasswordResets: ["post", `/api/auth/${NOBODY}/reset-password`, {}], RevokeSessions: ["post", `/api/auth/${NOBODY}/revoke-sessions`, {}], ViewAuditLog: ["get", "/api/auth/audit-log?take=1"],
  ViewPermissionMatrix: ["get", "/api/permissions/effective"], ViewPatientRecords: ["get", "/api/patients/demographic-options"],
  ManageClinicalNotes: ["post", `/api/patients/${NOBODY}/encounters`, {}], ManageTreatmentPlans: ["get", `/api/treatment-plans/${NOBODY}/completion-readiness`],
  ManageAppointments: ["post", `/api/appointments/${NOBODY}/cancel`, { category: "patient", note: "probe", rowVersion: "AAAAAAAAAAA=" }], ViewSchedule: ["get", "/api/appointments?from=2026-01-15"],
  ViewBilling: ["get", "/api/billing/payment-methods"], ManageBilling: ["post", `/api/billing/payment-methods/${NOBODY}/active`, { active: true }],
  ManagePracticeConfiguration: ["get", "/api/config/practice"], ManageBackups: ["get", "/api/backup/restore-drills"], ViewBackupStatus: ["get", "/api/backup/status"],
  RegisterPatients: ["post", "/api/patients/duplicate-check", {}], EditPatients: ["get", "/api/patients/demographic-review"], ManageFormTemplates: ["get", "/api/forms/templates"],
  CompleteForms: ["get", "/api/forms/templates/available"], ViewSignedForms: ["get", `/api/forms/${NOBODY}`], ViewClinicalDocumentation: ["get", "/api/clinical/templates"],
  ManageClinicalTemplates: ["post", `/api/clinical/templates/${NOBODY}/active`, { active: true }], ManagePrescriptions: ["post", `/api/prescription-drafts/${NOBODY}/discard`, {}],
  ViewPrescriptions: ["get", "/api/prescriptions/options"], ViewDocuments: ["get", "/api/document-categories"], ManageDocumentSettings: ["get", "/api/document-settings"],
  ManageDocumentStorage: ["get", "/api/document-storage"], SendMessages: ["get", "/api/messages/recipients"], ViewNotificationAuditHistory: ["get", "/api/admin/notifications/history?pageSize=1"],
  ManagePermissionGrants: ["get", "/api/permissions/delegations"], ViewFollowUps: ["get", "/api/follow-ups/mine"], ManageFollowUps: ["post", `/api/follow-ups/${NOBODY}/cancel`, { reason: "probe", rowVersion: "AAAAAAAAAAA=" }],
  ManageRecallSettings: ["put", "/api/recall/settings", { defaultIntervalDays: 0, rowVersion: "AAAAAAAAAAA=" }], ViewExternalCases: ["get", "/api/external-parties"],
  ManageExternalCases: ["put", `/api/referrals/${NOBODY}`, {}], ManageExternalParties: ["post", `/api/external-parties/${NOBODY}/active`, { active: true }],
  MergePatients: ["get", "/api/patient-merges/duplicates"], ExportPatientData: ["get", `/api/patients/${NOBODY}/export`], ImportPatientData: ["post", "/api/patients/import", {}],
  ExportAllPatientData: ["post", "/api/patient-exports/all-patients/package", { folderNaming: "chain-probe" }],                    // refused as invalid_folder_naming before anything is read or recorded
  ExportPatientReadableRecord: ["post", `/api/patient-exports/patients/${NOBODY}/readable-record`, {}], BulkImportData: ["get", "/api/import-batches"],
  ViewOperationalReports: ["get", `/api/reports/schedule${R}`], ViewFinancialReports: ["get", `/api/reports/production${R}`], ViewClinicalReports: ["get", `/api/reports/treatment-plans${R}`],
  ViewMeasurementReports: ["get", `/api/reports/measurement/metrics${R}`], ManageMeasurementBaselines: ["post", "/api/reports/measurement/baselines", { name: "", from: "2026-01-01", to: "2026-01-02" }],
  ManageDocuments: ["post", `/api/documents/${NOBODY}/reactivate`, { rowVersion: "AAAAAAAAAAA=" }], ResetAccountMfa: ["post", `/api/auth/${NOBODY}/mfa/reset`, {}],
};
// Checked inside services or screens rather than by a [RequirePermission] attribute; their cells are compared between the two matrix views and proven by the stages that use them.
const NOT_PROBED = ["ManageMfaPolicy", "VoidForms", "UpdateVisitFlow", "UpdateChairsideFlow", "ViewSafetyIndicator", "ReceiveDocumentNotifications", "CompleteOwnStartedVisit",
  "ReassignAppointmentProvider", "CollectPayments",
  "ViewMessageAuditContent",   // S13.0070 (break-glass is audited even when refused, so it is not used as a probe)
  "ImportDocuments"];         // a multipart upload: a probe body is refused at binding for every role; proven in S10.0130 (refused while stopped)
async function probe(page: Page, [method, url, body]: Probe) {
  if (method === "get") { const r = await page.request.get(url); return { status: r.status(), body: (await r.json().catch(() => ({}))) as { error?: string; required?: string } }; }
  const r = await call(page, method, url, body ?? {});
  return { status: r.status, body: r.body as { error?: string; required?: string } };
}

test.beforeAll(async ({ browser }) => {
  for (const login of LOGINS) {
    pages[login] = await (await browser.newContext()).newPage();
    await signIn(pages[login], login === "admin" ? ADMIN : login, login === "admin" ? ADMIN_PASSWORD : R05_PASSWORD);
    held[login] = new Set((await get<{ permissions: string[] }>(pages[login], "/api/auth/permissions")).permissions);
  }
  type P = { id: string; firstName: string; lastName: string };
  const found = await searchPatients<P>(pages.admin, "Alice");
  ids.alice = found.find((p) => p.firstName === "Alice" && p.lastName === "Anderson")!.id;
  expect((await clockNow(pages.admin)).utcNow.startsWith("2026-01-16T04:"), "the chain clock is still 22:40 practice time on 2026-01-15").toBe(true);
});

test("[S13.0010] 1.07 each role's menu equals the matrix", async () => {
  for (const login of LOGINS) {
    await pages[login].goto("/");
    await expect(pages[login].locator('nav[aria-label="Primary navigation"] a').first()).toBeVisible();
    expect(await shownMenu(pages[login]), `${login} (${ROLE[login]})`).toEqual(expectedMenu(login));
  }
});

test("[S13.0020] 1.08 frontdesk1 typing the audit log and user administration addresses gets the denied page naming the permission; the API refuses", async () => {
  const desk = pages.frontdesk1;
  await deniedPage(desk, "/admin/audit-log", "ViewAuditLog");
  await deniedPage(desk, "/admin/users", "ManageUsers");
  for (const url of ["/api/auth/audit-log", "/api/auth/users"]) {
    const r = await desk.request.get(url);
    expect([r.status(), ((await r.json()) as { error?: string }).error], url).toEqual([403, "permission_denied"]);
  }
});

test("[S13.0030] 1.09 every probed matrix cell: the real API response for that role equals the matrix", async () => {
  test.setTimeout(300_000);
  const all = Object.keys(PROBES);
  const effective = await get<{ roles: { role: string; permissions: { permission: string; effective: boolean }[] }[] }>(pages.admin, "/api/permissions/effective");
  const mismatches: string[] = [];
  for (const login of LOGINS) {
    const cells = effective.roles.find((r) => r.role === ROLE[login])!.permissions;
    for (const c of cells) if (c.effective !== held[login].has(c.permission)) mismatches.push(`${login} ${c.permission}: matrix ${c.effective}, own list ${!c.effective}`);
    for (const permission of all) {
      const r = await probe(pages[login], PROBES[permission]);
      const refused = r.status === 403 && r.body.error === "permission_denied";
      if (refused === held[login].has(permission)) mismatches.push(`${login} ${permission}: holds=${held[login].has(permission)} but ${r.status} ${JSON.stringify(r.body).slice(0, 120)}`);
      if (refused) expect(r.body.required, `${login} ${permission}: the refusal names it`).toBe(permission);
      expect(r.status, `${login} ${permission}: no server error`).toBeLessThan(500);
    }
  }
  expect(mismatches, "matrix vs real responses").toEqual([]);
  const covered = new Set([...all, ...NOT_PROBED]);
  expect(effective.roles[0].permissions.map((c) => c.permission).filter((p) => !covered.has(p)), "every permission is probed or listed as not probed").toEqual([]);
});

test("[S13.0040] 2.15 billing1 and assistant1 open a patient and see exactly the tabs the matrix allows", async () => {
  await tabsShown("billing1");
  await tabsShown("assistant1");
});

test("[S13.0050] 4.07 frontdesk1 and billing1 are refused Alice's clinical and safety records, on the API and on the page", async () => {
  for (const login of ["frontdesk1", "billing1"] as const) {
    for (const url of [`/api/patients/${ids.alice}/safety`, `/api/patients/${ids.alice}/encounters`, `/api/patients/${ids.alice}/diagnoses`]) {
      const r = await pages[login].request.get(url);
      expect([r.status(), ((await r.json()) as { error?: string }).error], `${login} ${url}`).toEqual([403, "permission_denied"]);
    }
    for (const sub of ["safety", "clinical"]) await deniedPage(pages[login], `/patients/${ids.alice}/${sub}`, "ViewClinicalDocumentation");
  }
});

test("[S13.0060] 7.12 frontdesk1 cannot change a fee: the API refuses and the catalog screen is read-only", async () => {
  const desk = pages.frontdesk1;
  const l3000 = (await get<{ id: string; code: string }[]>(desk, "/api/procedures")).find((p) => p.code === "L3000")!;
  type Detail = { summary: { rowVersion: string; codeSystem: string; code: string; version: Record<string, unknown> } };
  const detail = await get<Detail>(desk, `/api/procedures/${l3000.id}`);
  const v = detail.summary.version as { description: string; category: string; scope: string; dentition: string | null; fee: number };
  const r = await call(desk, "post", `/api/procedures/${l3000.id}/revise`, { codeSystem: detail.summary.codeSystem, code: detail.summary.code, description: v.description, category: v.category,
    scope: v.scope, dentition: v.dentition, fee: v.fee + 1, effectiveFrom: "2026-01-15", reason: "Front desk try", rowVersion: detail.summary.rowVersion });
  expect([r.status, (r.body as { error?: string }).error]).toEqual([403, "permission_denied"]);
  expect((await get<Detail>(desk, `/api/procedures/${l3000.id}`)).summary.rowVersion, "nothing changed").toBe(detail.summary.rowVersion);
  await desk.goto("/procedures");
  await expect(desk.getByText("You can read the catalog but your role cannot change it.")).toBeVisible();
  await expect(desk.getByRole("button", { name: "Add a procedure" })).toHaveCount(0);
});

test("[S13.0070] 10.05 break-glass access to a message needs a reason and is recorded in the audit log", async () => {
  const admin = pages.admin;
  const sent = await get<{ items?: { id: string; subject: string }[] }>(pages.dentist1, "/api/messages?box=sent");
  ids.message = (sent.items ?? (sent as unknown as { id: string; subject: string }[])).find((m) => m.subject === "About a patient")!.id;
  const count = async (type: string) => (await get<unknown[]>(admin, `/api/auth/audit-log?take=500&eventType=${type}`)).length;
  const before = { attempted: await count("MessageBreakGlassAttempted"), refused: await count("MessageBreakGlassRefused"), succeeded: await count("MessageBreakGlassSucceeded") };
  const noReason = await call(admin, "post", "/api/admin/messages/break-glass", { messageId: ids.message, threadId: null, reason: "", confirmed: true });
  expect([noReason.status, (noReason.body as { error?: string }).error]).toEqual([400, "break_glass_reason_required"]);
  const opened = await call(admin, "post", "/api/admin/messages/break-glass", { messageId: ids.message, threadId: null, reason: "Chain audit check of a reported message", confirmed: true });
  expect(opened.status, JSON.stringify(opened.body)).toBe(200);
  expect(JSON.stringify(opened.body)).toContain("Please call about the crown estimate.");
  expect([await count("MessageBreakGlassAttempted"), await count("MessageBreakGlassRefused"), await count("MessageBreakGlassSucceeded")], "both attempts recorded; one refused, one succeeded")
    .toEqual([before.attempted + 2, before.refused + 1, before.succeeded + 1]);
  for (const login of ["manager1", "dentist1"] as const) {
    const r = await call(pages[login], "post", "/api/admin/messages/break-glass", { messageId: ids.message, threadId: null, reason: "x", confirmed: true });
    expect([r.status, (r.body as { error?: string }).error], `${login} may not break glass`).toEqual([403, "permission_denied"]);
  }
});

test("[S13.0080] 11.12 frontdesk1 is refused the merge, import and export screens and their API", async () => {
  const desk = pages.frontdesk1;
  await deniedPage(desk, "/admin/patient-merge", "MergePatients");
  await deniedPage(desk, "/admin/patient-import", "ImportPatientData");
  await deniedPage(desk, "/admin/exports", "ExportPatientData");
  for (const permission of ["MergePatients", "ImportPatientData", "ExportPatientData", "ExportAllPatientData", "ExportPatientReadableRecord"]) {
    const r = await probe(desk, PROBES[permission]);
    expect([r.status, r.body.error, r.body.required], permission).toEqual([403, "permission_denied", permission]);
  }
});

test("[S13.0090] 12.04 a role without report permission is refused the report address; frontdesk1 may see the Schedule report", async () => {
  for (const login of ["hygienist1", "assistant1"] as const) {
    expect(await status(pages[login], `/api/reports/schedule${R}`), login).toBe(403);
    await deniedPage(pages[login], `/reports/schedule${R}`, "ViewOperationalReports");
  }
  expect(await status(pages.frontdesk1, `/api/reports/schedule${R}`)).toBe(200);
  expect(await status(pages.frontdesk1, `/api/reports/production${R}`)).toBe(403);
});

test("[S13.0100] 13.01 the audit log holds the sign-in, a registration and a document import with actor name and time, and no patient names or file names", async () => {
  type Row = { eventType: string; details: string; timestampUtc: string; performedByName: string | null; entityType: string | null };
  const read = async (type: string) => get<Row[]>(pages.admin, `/api/auth/audit-log?take=500&eventType=${type}`);
  const signIns = await read("LoginSucceeded");
  expect(signIns.some((r) => r.performedByName === ADMIN || (r.performedByName ?? "").length > 0), "a sign-in with the actor's name").toBe(true);
  const registered = await read("PatientRegistered");
  const imported = await read("DocumentImported");
  for (const [label, rows] of [["sign-in", signIns], ["registration", registered], ["document import", imported]] as const) {
    expect(rows.length, `${label} rows exist`).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.performedByName, `${label}: names its actor`).toBeTruthy();
      expect(Number.isNaN(Date.parse(r.timestampUtc)), `${label}: has a time`).toBe(false);
    }
  }
  const text = JSON.stringify([...registered, ...imported].map((r) => r.details));
  for (const word of ["Alice", "Anderson", "Daniel", "xray-sample", "referral-letter", "insurance-card", ".png", ".pdf"]) expect(text, `no patient or file name: ${word}`).not.toContain(word);
  await pages.admin.goto("/admin/audit-log");
  await expect(pages.admin.getByRole("heading", { name: "Audit log", level: 1 })).toBeVisible();
});

test("[S13.0110] 13.02 audit filters and paging return the expected rows", async () => {
  type Row = { id: string; eventType: string; timestampUtc: string };
  const admin = pages.admin;
  const types = await get<string[]>(admin, "/api/auth/audit-log/event-types");
  expect(types).toEqual(expect.arrayContaining(["LoginSucceeded", "PatientRegistered", "DocumentImported"]));
  const imports = await get<Row[]>(admin, "/api/auth/audit-log?take=500&eventType=DocumentImported");
  expect(imports.every((r) => r.eventType === "DocumentImported"), "an event-type filter returns only that type").toBe(true);
  const times = imports.map((r) => Date.parse(r.timestampUtc));
  expect([...times].sort((a, b) => b - a), "most recent first").toEqual(times);
  const first = await get<Row[]>(admin, "/api/auth/audit-log?take=2&eventType=DocumentImported");
  expect(first.map((r) => r.id), "take limits the page to the newest rows").toEqual(imports.slice(0, 2).map((r) => r.id));
  const oldest = imports.at(-1)!;
  const window = await get<Row[]>(admin, `/api/auth/audit-log?take=500&eventType=DocumentImported&toUtc=${encodeURIComponent(oldest.timestampUtc)}`);
  expect(window.map((r) => r.id), "a time range bounds the rows").toContain(oldest.id);
  expect(window.every((r) => Date.parse(r.timestampUtc) <= Date.parse(oldest.timestampUtc))).toBe(true);
  const future = await get<Row[]>(admin, "/api/auth/audit-log?take=500&fromUtc=2031-01-01T00:00:00Z");
  expect(future, "a range with nothing in it is empty, not an error").toEqual([]);
  // The page size is bounded to 1-500 (AuditLogReader: clamped, not refused): 0 returns one row, 10000 at most 500.
  expect((await get<Row[]>(admin, "/api/auth/audit-log?take=0")).length, "take 0 is raised to 1").toBe(1);
  expect((await get<Row[]>(admin, "/api/auth/audit-log?take=10000")).length, "take is capped at 500").toBeLessThanOrEqual(500);
});

test("[S13.0120] Part G section 1 menus equal the matrix and every route left off a menu is refused naming its permission", async () => {
  test.setTimeout(240_000);
  for (const login of LOGINS) {
    expect(await shownMenu(pages[login]), login).toEqual(expectedMenu(login));
    for (const [label, path, rule] of MENU) {
      if (allowedBy(login, rule) || rule === null || (typeof rule === "object" && !Array.isArray(rule))) continue;
      const shown = typeof rule === "string" ? rule : rule[0];
      if (path === "/reports" || path === "/admin/users" || path === "/admin/exports") {
        await pages[login].goto(path);
        await expect(pages[login].getByText("You don't have permission to view this"), `${login} ${label}`).toBeVisible();
      } else await deniedPage(pages[login], path, shown);
    }
  }
});

test("[S13.0130] Step 116 billing1's patient tabs equal the matrix", async () => {
  await tabsShown("billing1");
  await pages.billing1.goto(`/patients/${ids.alice}/billing`);
  await expect(pages.billing1.getByRole("heading", { name: /Billing|Account/ }).first()).toBeVisible();
});

test("[S13.0140] Step 117 manager1 sees the delegation rules; permissions it may not delegate offer no change", async () => {
  const manager = pages.manager1;
  type Delegation = { permission: string; targets: { role: string; allowed: boolean }[] };
  const mine = await get<Delegation[] | { delegations: Delegation[] }>(manager, "/api/permissions/my-delegations");
  const list = Array.isArray(mine) ? mine : mine.delegations;
  expect(list.map((d) => d.permission), "only ImportDocuments is delegated to the office manager").toEqual(["ImportDocuments"]);
  await manager.goto("/admin/permissions");
  await expect(manager.getByRole("heading", { name: "Who may import documents" })).toBeVisible();
  const region = manager.getByRole("region", { name: "Who may import documents (table)" });
  for (const t of list[0].targets) await expect(region.getByRole("button", { name: `${t.allowed ? "Stop" : "Allow"} ${t.role} importing documents` })).toBeVisible();
  await expect(manager.getByRole("button", { name: /^(Allow|Stop) / })).toHaveCount(list[0].targets.length);
  await expect(manager.getByRole("button", { name: /^Change / }), "no matrix editor").toHaveCount(0);
  expect((await call(manager, "put", "/api/permissions/delegations", { rules: [], reason: "x", expectedVersion: 0 })).status, "the delegation rules are the administrator's").toBe(403);
});

test("[S13.0150] Step 118-119 a delegated grant needs reason and confirmation, changes only what the delegate holds, and is audited", async () => {
  const manager = pages.manager1;
  type Item = { kind: string; role: string; permission: string; viaDelegation: boolean; reason: string; changedByName: string | null; newEffective: boolean };
  const history = (await get<{ items: Item[] }>(pages.admin, "/api/permissions/history?pageSize=200")).items.filter((h) => h.viaDelegation);
  const stage10 = history.filter((h) => h.role === "Dentist" && h.permission === "ImportDocuments");
  expect(stage10.map((h) => [h.newEffective, h.reason]), "stage 10's stop and allow, with their reasons, in the audited history")
    .toEqual(expect.arrayContaining([[false, "Front office imports only"], [true, "Dentists scan their own radiographs"]]));
  expect(stage10.every((h) => (h.changedByName ?? "").includes("manager1")), "each names manager1").toBe(true);
  const version = (await get<{ version: number }>(pages.admin, "/api/permissions/effective")).version;
  const before = JSON.stringify((await get<{ roles: unknown[] }>(pages.admin, "/api/permissions/effective")).roles);
  for (const [body, why] of [[{ reason: "", confirmed: true }, "a reason"], [{ reason: "Check", confirmed: false }, "confirmation"]] as const) {
    const r = await call(manager, "post", "/api/permissions/delegated-grants", { targetRole: "Dentist", permission: "ImportDocuments", allowed: false, expectedVersion: version, ...body },
      { "Idempotency-Key": `chain-s13-${why.replace(/\W/g, "")}` });
    expect(r.status, `${why} is required`).toBe(400);
  }
  expect(JSON.stringify((await get<{ roles: unknown[] }>(pages.admin, "/api/permissions/effective")).roles), "nothing changed").toBe(before);
  expect(held.dentist1.has("ImportDocuments"), "dentist1 holds ImportDocuments again after stage 10").toBe(true);
});

test("[S13.0160] Step 128-131 answers, revisions and audit rows agree", async () => {
  const dentist = pages.dentist1;
  type Item = { id: string; itemNumber: number; procedureCode: string; acceptance: string };
  type Plan = { id: string; items: Item[]; rowVersion: string; currentRevision: number; referenceCode: string | null };
  const plan = async (id: string) => get<Plan>(dentist, `/api/treatment-plans/${id}`);
  const procedures = await get<{ id: string; code: string }[]>(dentist, "/api/procedures");
  const code = (c: string) => procedures.find((p) => p.code === c)!.id;
  const dx = (await get<{ items?: { id: string }[]; diagnoses?: { id: string }[] }>(dentist, `/api/patients/${ids.alice}/diagnoses`));
  const diagnosisId = (dx.diagnoses ?? dx.items ?? (dx as unknown as { id: string }[]))[0].id;
  // Step 128: a new plan with one procedure; adding a second creates a revision.
  const created = await call(dentist, "post", `/api/patients/${ids.alice}/treatment-plans`, { idempotencyKey: "chain-s13-revise-test", title: "Revise test",
    items: [{ diagnosisId, procedureId: code("L1000"), toothKey: null, surface: null }] });
  expect(created.status, JSON.stringify(created.body)).toBe(200);
  const id = (created.body as Plan).id;
  const added = await call(dentist, "post", `/api/treatment-plans/${id}/items`, { idempotencyKey: "chain-s13-revise-l2000", diagnosisId, procedureId: code("L2000"), toothKey: null, rowVersion: (await plan(id)).rowVersion });
  expect(added.status, JSON.stringify(added.body)).toBe(200);
  const revisions = async () => (await get<{ revisionNumber: number; changeType: string }[]>(dentist, `/api/treatment-plans/${id}/revisions`)).map((r) => r.changeType);
  expect(await revisions(), "adding a procedure is a revision").toEqual(["Created", "ItemAdded"]);
  const [first, second] = (await plan(id)).items.sort((a, b) => a.itemNumber - b.itemNumber);
  const answer = async (itemId: string, decision: string, reason: string | null) => {
    const r = await call(dentist, "post", `/api/treatment-plans/${id}/items/${itemId}/decision`, { decision, reason, decidedByName: "", rowVersion: (await plan(id)).rowVersion });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  };
  // Step 129: a single accept; DR-4 (owner decision, supersedes R05's "refused"): Decline all pending answers only the unanswered procedure and says how many.
  await answer(first.id, "Accepted", null);
  const all = await call(dentist, "post", `/api/treatment-plans/${id}/decision`, { decision: "Declined", reason: "Patient wants to wait", rowVersion: (await plan(id)).rowVersion });
  expect(all.status, JSON.stringify(all.body)).toBe(200);
  expect((all.body as { changedCount?: number }).changedCount, "one unanswered procedure was declined").toBe(1);
  expect((await plan(id)).items.find((i) => i.id === first.id)!.acceptance, "the earlier answer is never overwritten").toBe("Accepted");
  const none = await call(dentist, "post", `/api/treatment-plans/${id}/decision`, { decision: "Declined", reason: "Again", rowVersion: (await plan(id)).rowVersion });
  expect([none.status, (none.body as { error?: string }).error], "with nothing unanswered it is refused").toEqual([409, "nothing_unanswered"]);
  // Step 130: changing answers both ways; a decline needs a reason.
  const noReason = await call(dentist, "post", `/api/treatment-plans/${id}/items/${first.id}/decision`, { decision: "Declined", reason: "", rowVersion: (await plan(id)).rowVersion });
  expect(noReason.status, "a decline needs a reason").toBe(400);
  await answer(first.id, "Declined", "Cost");
  await answer(first.id, "Accepted", null);
  await answer(second.id, "Accepted", null);
  type Event = { changeType: string; itemId: string | null; reason: string | null; actorName: string | null; occurredAtUtc: string };
  const h = await get<Event[] | { events: Event[] }>(dentist, `/api/treatment-plans/${id}/history`);
  const events = Array.isArray(h) ? h : h.events;
  const answers = (itemId: string) => events.filter((e) => e.itemId === itemId && /Item(Accepted|Declined)/.test(e.changeType)).map((e) => e.changeType).sort();
  expect(answers(first.id), "every answer to item 1 is kept (F-190)").toEqual(["ItemAccepted", "ItemAccepted", "ItemDeclined"]);
  expect(answers(second.id), "item 2's own answer").toEqual(["ItemAccepted"]);
  expect(events.filter((e) => e.changeType === "PlanDeclined").length, "the bulk decline is in the history").toBe(1);
  expect(events.every((e) => e.actorName && !Number.isNaN(Date.parse(e.occurredAtUtc))), "each with its actor and time").toBe(true);
  expect(await revisions(), "answers are not revisions; the history holds them").toEqual(["Created", "ItemAdded"]);
  // Step 131: the audit rows agree and say codes and names, never the title (F-192, DR-7).
  type Row = { eventType: string; details: string; performedByName: string | null; timestampUtc: string };
  const audit = async (type: string) => (await get<Row[]>(pages.admin, `/api/auth/audit-log?take=500&eventType=${type}`));
  const ref = (await plan(id)).referenceCode;
  const mineOnly = (rows: Row[]) => rows.filter((r) => !ref || r.details.includes(ref));
  const accepted = mineOnly(await audit("TreatmentPlanItemAccepted")), declined = mineOnly(await audit("TreatmentPlanItemDeclined")), bulk = mineOnly(await audit("TreatmentPlanDeclined"));
  if (ref) expect([accepted.length, declined.length, bulk.length], "one audit row per answer").toEqual([3, 1, 1]);
  for (const r of [...accepted, ...declined, ...bulk]) {
    expect(r.details, "no plan title in the audit text").not.toContain("Revise test");
    expect(r.performedByName, "names the actor").toContain("dentist1");
  }
  expect(bulk.map((r) => r.details).join(" "), "the bulk row names the item and its code").toMatch(/item 2 L2000/);
});

test("[S13.0170] Step 148-150 the admin's matrix equals the real API; assistant1 and manager1 see what they hold; the composer is read-only for assistant1", async () => {
  const admin = pages.admin;
  await admin.goto("/admin/permissions");
  await expect(admin.getByRole("heading", { name: "Permission matrix", level: 1 })).toBeVisible();
  const effective = await get<{ roles: { role: string; permissions: { permission: string; effective: boolean }[] }[] }>(admin, "/api/permissions/effective");
  for (const login of ["assistant1", "manager1"] as const) {
    const cells = effective.roles.find((r) => r.role === ROLE[login])!.permissions.filter((c) => c.effective).map((c) => c.permission).sort();
    expect(cells, `${login}: the admin's matrix equals what the account holds`).toEqual([...held[login]].sort());
    for (const p of ["ViewPrescriptions", "ManagePrescriptions"]) {
      const r = await probe(pages[login], PROBES[p]);
      expect(r.status === 403 && r.body.error === "permission_denied", `${login} ${p}`).toBe(!held[login].has(p));
    }
  }
  if (!held.assistant1.has("ViewPermissionMatrix")) await deniedPage(pages.assistant1, "/admin/permissions", "ViewPermissionMatrix");
  const assistant = pages.assistant1;
  expect(held.assistant1.has("ManagePrescriptions"), "the assistant cannot prescribe").toBe(false);
  await assistant.goto(`/patients/${ids.alice}/prescription-composer`);                                     // ALV-N042: the retired URL on purpose - it must replace itself with the list
  await expect(assistant).toHaveURL(new RegExp(`/patients/${ids.alice}/prescriptions$`));
  await expect(assistant.getByText("You can read and print these but your role cannot prescribe.")).toBeVisible();
  await expect(assistant.getByRole("button", { name: /^(Start|New|Finalize|Save)/ })).toHaveCount(0);
});

test("[S13.0180] Q-5cl (raw log line 1147) (A) manager1's matrix is read-only and only the delegation is allowed; (B) PD-24: manager1 opens no clinical document", async () => {
  const manager = pages.manager1;
  const v = (await get<{ version: number }>(pages.admin, "/api/permissions/effective")).version;
  const matrix = await call(manager, "put", "/api/permissions/overrides", { role: "Dentist", permission: "ViewBilling", effect: "Revoke", reason: "x", expectedVersion: v, confirmed: true }, { "Idempotency-Key": "chain-s13-matrix" });
  expect([matrix.status, (matrix.body as { error?: string }).error], "a matrix change outside the delegation").toEqual([403, "permission_denied"]);
  const outside = await call(manager, "post", "/api/permissions/delegated-grants", { targetRole: "Dentist", permission: "ViewBilling", allowed: false, reason: "x", expectedVersion: v, confirmed: true },
    { "Idempotency-Key": "chain-s13-outside" });
  expect([outside.status, (outside.body as { error?: string }).error]).toEqual([403, "delegation_not_allowed"]);
  expect(held.manager1.has("ViewClinicalDocumentation"), "PD-24: the office manager holds no clinical reading").toBe(false);
  type Entry = { id: string; kind: string; title: string };
  const listed = (await get<{ entries: Entry[] }>(manager, `/api/patients/${ids.alice}/documents`)).entries.filter((e) => e.kind === "Document");
  expect(listed.map((e) => e.title), "only the non-clinical card").toEqual(["insurance-card.jpg"]);
  const clinical = (await get<{ entries: Entry[] }>(pages.dentist1, `/api/patients/${ids.alice}/documents`)).entries.filter((e) => e.kind === "Document" && e.title !== "insurance-card.jpg");
  for (const d of clinical) {
    for (const url of [`/api/documents/${d.id}/content`, `/api/documents/${d.id}`]) {
      const r = await manager.request.get(url);
      expect([r.status(), ((await r.json().catch(() => ({}))) as { error?: string }).error], `${d.title} ${url}`).toEqual([404, "document_not_found"]);
    }
  }
});

test("[S13.0190] L1147 manager1's Permission Matrix view and Documents tab, through the screen and the API, against the approved policy", async () => {
  const manager = pages.manager1;
  await manager.goto("/admin/permissions");
  await expect(manager.getByRole("heading", { name: "Who may import documents" })).toBeVisible();
  await expect(manager.getByRole("button", { name: /^Change / })).toHaveCount(0);
  await manager.goto(`/patients/${ids.alice}/documents`);
  await expect(manager.getByText("insurance-card.jpg").first()).toBeVisible();
  for (const title of ["xray-sample.png", "referral-letter.pdf", "lab-report.pdf", "intraoral-sample.jpg"]) await expect(manager.getByText(title), `${title} is not listed`).toHaveCount(0);
  expect(held.manager1.has("ManageDocuments") && held.manager1.has("ViewDocuments") && held.manager1.has("ViewSignedForms"), "the PD-24 office-manager document defaults").toBe(true);
});
