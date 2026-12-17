import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createAccount, staffMemberNames } from "./support/testAccounts";

// ALV-N027 slice 6 Part B (Addendum 05 rev 4, section 8 "Walkthrough"), un-mocked: real Chromium -> Vite proxy -> real API -> real SQL Server on a
// throwaway database. Provider configuration with the coded specialty: P1 a standard code, P2 a custom one, P6 the scheduling preview's display
// strings, P3 a refused ineligible staff member (UI and API, strict), P4 "Needs review" after a role change, P5 an edit back to a standard code;
// then the visual matrix (3 viewports x 2 themes). All names are disposable test values.
//
// Business checks are always hard. Presentation checks (axe, sideways overflow, contrast, in-viewport) are hard unless
// PROVIDER_SPECIALTY_PRESENTATION_SOFT=1 (the owner-approved run on the unchanged product, kept alongside the after-run).
//
// The "zoom200" cell: a 640 x 400 CSS-pixel viewport at device scale factor 2. This is Playwright emulation, NOT the browser's zoom control. Chromium's
// 200 % zoom of a 1280 x 800 window gives a 640 x 400 CSS-pixel layout viewport with devicePixelRatio 2, and media queries are evaluated in CSS
// pixels (rem stays 16 px). The cell therefore records and asserts those layout values (innerWidth, innerHeight, devicePixelRatio, the root font size
// and every max-width/max-height breakpoint the app's CSS uses) against what 200 % zoom of 1280 x 800 gives, before it is reported as a zoom check.

test.describe.configure({ mode: "default" });   // each scenario runs even if an earlier one fails (the unchanged-product run records them all)

/**
 * PROVIDER_SPECIALTY_BASELINE=1: the run on the unchanged product (owner decision 2026-12-03). Setup completes with the old free-text "Specialty"
 * field; a check of a feature that did not exist yet is recorded as an EXPECTED DIFFERENCE (evidence.expectedDifferences) instead of failing; storage
 * and no-unintended-write checks stay hard where they apply. Presentation checks are soft in that run.
 */
const BASELINE = process.env.PROVIDER_SPECIALTY_BASELINE === "1";
const SOFT = BASELINE || process.env.PROVIDER_SPECIALTY_PRESENTATION_SOFT === "1";
const presentation = SOFT ? expect.soft : expect;
const OUT = process.env.PROVIDER_SPECIALTY_E2E_OUT ?? path.join(process.cwd(), "provider-specialty-e2e-out");
mkdirSync(OUT, { recursive: true });
const evidence: Record<string, unknown> = { baseline: BASELINE, soft: SOFT, measurements: {}, axe: {}, zoom: {}, expectedDifferences: [] };
/** A check of a slice-6 feature: hard on the current product; on the unchanged product, recorded (observed vs current) as an expected difference. */
function expected(what: string, observed: unknown, current: unknown) {
  if (!BASELINE) { expect(observed, what).toEqual(current); return; }
  (evidence.expectedDifferences as unknown[]).push({ what, observed, current, differs: JSON.stringify(observed) !== JSON.stringify(current) });
}
const record = (key: string, value: unknown) => { (evidence.measurements as Record<string, unknown>)[key] = value; };

const PASSWORD = "provider-specialty-pass-1!";
const VIEWPORTS = [
  { name: "1280", viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  { name: "390", viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 },
  { name: "zoom200", viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 },
] as const;
const THEMES = ["light", "dark"] as const;
type Cell = { vp: (typeof VIEWPORTS)[number]; theme: (typeof THEMES)[number]; context: BrowserContext; page: Page };

/** Every width/height breakpoint in the app's CSS (grep of @media in src, 2026-12-03), with what a 640 x 400 CSS-pixel viewport (200 % of 1280 x 800) gives. */
const ZOOM_BREAKPOINTS: [string, boolean][] = [
  ["(max-width: 900px)", true], ["(max-width: 820px)", true], ["(max-width: 52rem)", true], ["(max-width: 800px)", true], ["(max-width: 760px)", true],
  ["(max-width: 700px)", true], ["(max-width: 40rem)", true], ["(max-width: 520px)", false], ["(max-width: 480px)", false], ["(max-height: 600px)", true],
];

/** Set in beforeAll with a per-worker suffix: Playwright starts a new worker (and reruns beforeAll) after a failure, so names must not repeat. */
const NAMES = { dentist: "", hygienist: "", desk: "" };
const NEEDS_REVIEW = "This provider needs review: only a dentist or hygienist can be a provider. Change the staff member's account role to Dentist or Hygienist first.";
const INELIGIBLE = "Only a dentist or hygienist can be a provider. Give this staff member a Dentist or Hygienist account first.";
const CATALOGUE_FAILED = "The list of specialties could not be loaded. Try again, or close the form and open it again.";

let stamp = 0;
let adminContext: BrowserContext;
let admin: Page;
const staff: Record<keyof typeof NAMES, { staffProfileId: string; userAccountId: string }> = {} as never;
const cells: Cell[] = [];

const csrf = async (page: Page) => (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;
async function api(page: Page, method: "post" | "put" | "get", url: string, data?: unknown, headers: Record<string, string> = {}) {
  const h = method === "get" ? headers : { "X-CSRF-Token": await csrf(page), ...headers };
  const response = await page.request[method](url, method === "get" ? { headers: h } : { headers: h, data });
  return { status: response.status(), body: (await response.json().catch(() => ({}))) as any };
}
const providers = async () => (await api(admin, "get", "/api/config/providers?includeInactive=true")).body as any[];
const providerOf = async (key: keyof typeof NAMES) => (await providers()).find((p) => p.staffProfileId === staff[key].staffProfileId);
const setRole = async (key: keyof typeof NAMES, role: string) => expect((await api(admin, "put", `/api/auth/${staff[key].userAccountId}/role`, { role })).status).toBe(200);

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

async function openProviders(page: Page) {
  await page.goto("/admin/configuration?tab=providers");
  await expect(page.getByRole("button", { name: "Add provider" })).toBeVisible();
}
const row = (page: Page, name: string) => page.locator("tr", { hasText: name });
const form = (page: Page) => page.getByRole("form", { name: /provider/ });

/** Opens "Add provider" and waits until the specialty catalogue is Ready (the select is enabled). */
async function openAdd(page: Page) {
  await page.getByRole("button", { name: "Add provider" }).click();
  await expect(form(page)).toBeVisible();
  await expect(form(page).getByLabel("Specialty", { exact: true })).toBeEnabled();
}

/** WCAG contrast of an element's text against the first opaque background behind it, computed in the page from the rendered colours. */
async function contrastOf(page: Page, selector: string): Promise<number> {
  return page.locator(selector).first().evaluate((el) => {
    const parse = (c: string) => { const m = c.match(/[\d.]+/g)!.map(Number); return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 }; };
    const lum = ({ r, g, b }: { r: number; g: number; b: number }) => {
      const f = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const fg = parse(getComputedStyle(el).color);
    const layers: { r: number; g: number; b: number; a: number }[] = [];
    for (let node: Element | null = el; node; node = node.parentElement) {
      const b = parse(getComputedStyle(node).backgroundColor);
      if (b.a > 0) { layers.push(b); if (b.a >= 1) break; }
    }
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    if (layers.length) { bg = layers[layers.length - 1]; for (let i = layers.length - 2; i >= 0; i--) { const l = layers[i]; bg = { r: l.r * l.a + bg.r * (1 - l.a), g: l.g * l.a + bg.g * (1 - l.a), b: l.b * l.a + bg.b * (1 - l.a), a: 1 }; } }
    const text = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) };
    const [hi, lo] = [lum(text), lum(bg)].sort((x, y) => y - x);
    return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
  });
}

/** Presentation checks for one screen in one cell: axe (no critical/serious), no sideways scroll, full-page screenshot, named contrasts, in-viewport boxes. */
async function checkScreen(cell: Cell, label: string, contrasts: [string, string][], inView: [string, string][]) {
  const key = `${label}/${cell.vp.name}/${cell.theme}`;
  await expect(cell.page.locator("html")).toHaveAttribute("data-theme", cell.theme);
  await cell.page.waitForTimeout(150);
  const results = await new AxeBuilder({ page: cell.page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const blocking = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  (evidence.axe as Record<string, unknown>)[key] = { blocking: blocking.length, violations: results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })) };
  presentation(blocking.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`), `${key}: critical/serious axe violations`).toEqual([]);
  const overflow = await cell.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  record(`${key}/sideways-overflow-px`, overflow);
  presentation(overflow, `${key}: the page scrolls sideways`).toBeLessThanOrEqual(1);
  for (const [what, selector] of contrasts) {
    const ratio = await contrastOf(cell.page, selector).catch(() => -1);
    record(`${key}/${what}`, ratio);
    presentation(ratio, `${key}: ${what} contrast`).toBeGreaterThanOrEqual(4.5);
  }
  for (const [what, selector] of inView) {
    const box = await cell.page.locator(selector).first().evaluate((el) => { el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, width: document.documentElement.clientWidth }; }).catch(() => null);
    record(`${key}/${what}-box`, box);
    presentation(box !== null && box.left >= 0 && box.right <= box.width + 1, `${key}: ${what} is inside the viewport horizontally`).toBe(true);
  }
  await cell.page.screenshot({ path: path.join(OUT, `${label}-${cell.vp.name}-${cell.theme}.png`), fullPage: true });
}

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  stamp = Date.now();
  const suffix = String(stamp).slice(-6);
  NAMES.dentist = `Dr. Test Dentist ${suffix}`; NAMES.hygienist = `Test Hygienist ${suffix}`; NAMES.desk = `Test Desk ${suffix}`;
  adminContext = await browser.newContext();
  admin = await adminContext.newPage();
  const username = `ps-admin-${stamp}`;
  expect((await createAccount(admin.request, { username, password: PASSWORD, role: "Admin" })).ok()).toBeTruthy();
  await signIn(admin, username, PASSWORD);
  // one location per practice: a worker restarted after a failure finds the first worker's location already there
  if (((await api(admin, "get", "/api/config/locations")).body as unknown[]).length === 0)
    expect((await api(admin, "post", "/api/config/locations", { name: `Test Location ${suffix}` })).status).toBe(201);
  for (const [key, role] of [["dentist", "Dentist"], ["hygienist", "Hygienist"], ["desk", "FrontDesk"]] as const) {
    const s = await api(admin, "post", "/api/config/staff-members", { ...staffMemberNames(NAMES[key]), jobTitle: "Test", username: `ps-${key}-${stamp}`, role }, { "Idempotency-Key": `ps-${key}-${stamp}` });
    expect(s.status, JSON.stringify(s.body)).toBe(201);
    staff[key] = { staffProfileId: s.body.staffProfileId, userAccountId: s.body.userAccountId };
  }
  const storage = await adminContext.storageState();
  for (const vp of VIEWPORTS)
    for (const theme of THEMES) {
      const context = await browser.newContext({ storageState: storage, viewport: vp.viewport, deviceScaleFactor: vp.deviceScaleFactor });
      await context.addInitScript((t) => { try { localStorage.setItem("alveara-theme", t); } catch { /* the page falls back to the system theme */ } }, theme);
      const page = await context.newPage();
      page.on("dialog", (d) => d.accept());   // leaving an unsaved form between screens
      cells.push({ vp, theme, context, page });
    }
  evidence.stamp = stamp;
});

test.afterAll(async () => {
  writeFileSync(path.join(OUT, `provider-specialty-evidence-${stamp}.json`), JSON.stringify(evidence, null, 2));   // one file per worker (a restart after a failure starts a new one)
  for (const c of cells) await c.context.close();
  await adminContext?.close();
});

// ---------- helpers shared by the scenarios ----------

/** Chooses a specialty in the open form: the catalogue select now; on the unchanged product, the old free-text "Specialty" field. */
async function chooseSpecialty(page: Page, label: string, customText?: string) {
  const field = form(page).getByLabel("Specialty", { exact: true });
  if (BASELINE) { await field.fill(customText ?? label); return; }
  await field.selectOption({ label });
  if (customText !== undefined) await form(page).getByLabel("Custom specialty").fill(customText);
}

/**
 * P5 and M set up their own provider through the API when an earlier scenario did not leave one (owner decision 2026-12-03), so one failure no longer
 * hides the rest. The body carries both forms: the current API resolves the coded fields (the legacy text agrees), the unchanged product reads `specialty`.
 */
async function ensureProvider(key: keyof typeof NAMES, code: string, legacy: string, customText: string | null) {
  const existing = await providerOf(key);
  if (existing) return existing;
  const r = await api(admin, "post", "/api/config/providers", { staffProfileId: staff[key].staffProfileId, specialty: legacy, specialtyCode: code, specialtyCustomText: customText });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  evidence[`setup-${key}-via-api`] = true;
  return r.body;
}

// ---------- scenarios ----------

test("P1 add a provider with a standard specialty", async () => {
  await openProviders(admin);
  await openAdd(admin);
  await form(admin).getByLabel("Staff member").selectOption({ label: NAMES.dentist });
  await chooseSpecialty(admin, "General Dentistry");
  if (!BASELINE) await expect(form(admin).getByLabel("Custom specialty")).toHaveCount(0);
  await form(admin).getByRole("button", { name: "Add provider" }).click();
  await expect(row(admin, NAMES.dentist)).toContainText("General Dentistry");
  await expect(row(admin, NAMES.dentist)).not.toContainText("Needs review");
  const p = await providerOf("dentist");
  expect(p.specialty).toBe("General Dentistry");                                   // storage: hard in both
  expected("P1 coded fields", [p.specialtyCode, p.specialtyCustomText, p.needsReview], ["GEN", null, false]);
});

test("P2 add a provider with a custom specialty: the field errors first, then saved", async () => {
  await openProviders(admin);
  await openAdd(admin);
  await form(admin).getByLabel("Staff member").selectOption({ label: NAMES.hygienist });
  if (!BASELINE) {
    await chooseSpecialty(admin, "Other / custom specialty");
    const custom = form(admin).getByLabel("Custom specialty");
    await form(admin).getByRole("button", { name: "Add provider" }).click();
    await expect(form(admin).getByText("Custom specialty is required.")).toBeVisible();
    await custom.fill("S");
    await form(admin).getByRole("button", { name: "Add provider" }).click();
    await expect(form(admin).getByText("Custom specialty must be at least 2 characters.")).toBeVisible();
    expect(await providerOf("hygienist")).toBeUndefined();                          // no write on a refused form: hard
    await custom.fill("Sleep care");
  } else {
    expected("P2 custom-specialty select and its 2-100 validation", "absent (free-text field)", "present");
    await chooseSpecialty(admin, "", "Sleep care");
  }
  await form(admin).getByRole("button", { name: "Add provider" }).click();
  await expect(row(admin, NAMES.hygienist)).toContainText("Sleep care");
  const p = await providerOf("hygienist");
  expected("P2 display string", p.specialty, "Custom: Sleep care");
  expected("P2 coded fields", [p.specialtyCode, p.specialtyCustomText], ["CUSTOM", "Sleep care"]);
  if (BASELINE) expect(p.specialty).toBe("Sleep care");                              // storage on the unchanged product: hard
});

test("P6 the scheduling preview shows the display strings", async () => {
  await ensureProvider("dentist", "GEN", "General Dentistry", null);
  await ensureProvider("hygienist", "CUSTOM", "Sleep care", "Sleep care");
  await admin.goto("/admin/configuration?tab=preview");
  await expect(admin.getByText(NAMES.dentist).first()).toBeVisible();
  await expect(admin.getByText("(General Dentistry)").first()).toBeVisible();
  const custom = await admin.getByText("(Custom: Sleep care)").count();
  expected("P6 custom display string in the preview", custom > 0 ? "(Custom: Sleep care)" : (await admin.getByText("(Sleep care)").count()) > 0 ? "(Sleep care)" : "neither", "(Custom: Sleep care)");
});

test("P3 an ineligible staff member is refused (UI beside the field, and the API strictly) and no provider is created", async () => {
  const before = (await providers()).length;
  await openProviders(admin);
  await openAdd(admin);
  const offered = await form(admin).getByLabel("Staff member").locator("option", { hasText: NAMES.desk }).count();
  evidence.frontDeskOffered = offered;
  if (offered > 0) {
    await form(admin).getByLabel("Staff member").selectOption({ label: NAMES.desk });
    await chooseSpecialty(admin, "General Dentistry");
    await form(admin).getByRole("button", { name: "Add provider" }).click();
    if (!BASELINE) await expect(form(admin).locator("#cfg-staffProfileId-error")).toHaveText(INELIGIBLE);
    else await expect(row(admin, NAMES.desk)).toBeVisible();                         // the unchanged product had no eligibility rule
  }
  if (BASELINE) {
    // eligibility did not exist: the write the current product refuses happened; recorded as an expected difference
    expected("P3 ineligible staff refused", (await providerOf("desk")) ? "created" : "refused", "refused");
    return;
  }
  // strict, whatever the UI offers: the server refuses and creates nothing
  const r = await api(admin, "post", "/api/config/providers", { staffProfileId: staff.desk.staffProfileId, specialtyCode: "GEN", specialtyCustomText: null });
  expect(r.status).toBe(400);
  expect(r.body.error).toBe("provider_role_ineligible");
  expect(r.body.fieldErrors).toEqual({ staffProfileId: INELIGIBLE });
  expect(await providerOf("desk")).toBeUndefined();
  expect((await providers()).length).toBe(before);
});

test("P4 a role change makes a provider need review: badge and sentence, no Edit, Inactivate works, no Reactivate; restoring the role restores both", async () => {
  await ensureProvider("dentist", "GEN", "General Dentistry", null);
  await setRole("dentist", "FrontDesk");
  await openProviders(admin);
  const r = row(admin, NAMES.dentist);
  await expect(r).toBeVisible();
  expected("P4 Needs review badge", await r.getByText("Needs review", { exact: true }).count(), 1);
  expected("P4 needs-review sentence", await r.getByText(NEEDS_REVIEW).count(), 1);
  expected("P4 Edit offered", await r.getByRole("button", { name: /^Edit/ }).count(), 0);
  expected("P4 needsReview field", (await providerOf("dentist")).needsReview, true);
  await r.getByRole("button", { name: `Deactivate ${NAMES.dentist}` }).click();
  await admin.getByLabel("Show inactive").check();                                  // the quick toggle (U-087) is kept on purpose
  await expect(r).toContainText("Inactive");
  expect((await providerOf("dentist")).isActive).toBe(false);                        // storage: hard
  expected("P4 Reactivate offered", await r.getByRole("button", { name: /^Reactivate/ }).count(), 0);
  const p = await providerOf("dentist");
  const reactivate = await api(admin, "put", `/api/config/providers/${p.id}/active`, { isActive: true, rowVersion: p.rowVersion });
  expected("P4 server reactivation while ineligible", reactivate.status, 409);
  if (!BASELINE) expect((await providerOf("dentist")).isActive).toBe(false);         // the refused reactivation wrote nothing: hard
  await setRole("dentist", "Dentist");
  await openProviders(admin);
  await admin.getByLabel("Show inactive").check();
  await expect(r.getByText("Needs review", { exact: true })).toHaveCount(0);
  if (!(await providerOf("dentist")).isActive) await r.getByRole("button", { name: `Reactivate ${NAMES.dentist}` }).click();
  await expect(r).toContainText("Active");
  await expect(r.getByRole("button", { name: `Edit ${NAMES.dentist}` })).toBeVisible();
  expect((await providerOf("dentist")).isActive).toBe(true);
});

test("P5 edit the custom provider to a standard specialty", async () => {
  await ensureProvider("hygienist", "CUSTOM", "Sleep care", "Sleep care");
  await openProviders(admin);
  await row(admin, NAMES.hygienist).getByRole("button", { name: `Edit ${NAMES.hygienist}` }).click();
  if (!BASELINE) {
    await expect(form(admin).getByLabel("Specialty", { exact: true })).toBeEnabled();
    await expect(form(admin).getByLabel("Custom specialty")).toHaveValue("Sleep care");
    await chooseSpecialty(admin, "Dental Hygiene");
    await expect(form(admin).getByLabel("Custom specialty")).toHaveCount(0);
  } else {
    await expect(form(admin).getByLabel("Specialty", { exact: true })).toHaveValue("Sleep care");
    await chooseSpecialty(admin, "Dental Hygiene");
  }
  await form(admin).getByRole("button", { name: "Save changes" }).click();
  await expect(row(admin, NAMES.hygienist)).toContainText("Dental Hygiene");
  const p = await providerOf("hygienist");
  expect(p.specialty).toBe("Dental Hygiene");                                       // storage: hard in both
  expected("P5 coded fields", [p.specialtyCode, p.specialtyCustomText], ["HYG", null]);
});

test("M the visual matrix: list with the badge, form with a field error, catalogue failure (3 viewports x 2 themes)", async () => {
  await ensureProvider("dentist", "GEN", "General Dentistry", null);
  await setRole("dentist", "FrontDesk");   // a provider that needs review, shown in every cell
  for (const cell of cells) {
    const page = cell.page;
    if (cell.vp.name === "zoom200") {
      const layout = await page.evaluate((queries) => ({
        innerWidth, innerHeight, devicePixelRatio, rootFontPx: parseFloat(getComputedStyle(document.documentElement).fontSize),
        media: Object.fromEntries(queries.map((q) => [q, matchMedia(q).matches])),
      }), ZOOM_BREAKPOINTS.map(([q]) => q));
      (evidence.zoom as Record<string, unknown>)[cell.theme] = layout;
      expect([layout.innerWidth, layout.innerHeight, layout.devicePixelRatio, layout.rootFontPx], "zoom200 emulation: the layout values of 200 % zoom of a 1280 x 800 window").toEqual([640, 400, 2, 16]);
      expect(layout.media, "zoom200 emulation: every app breakpoint evaluates as at 200 % zoom of 1280 x 800").toEqual(Object.fromEntries(ZOOM_BREAKPOINTS));
    }
    // (a) the list with the "Needs review" badge
    await openProviders(page);
    await expect(row(page, NAMES.dentist)).toBeVisible();
    if (BASELINE) {
      expected(`M ${cell.vp.name}/${cell.theme} Needs review badge`, await row(page, NAMES.dentist).getByText("Needs review", { exact: true }).count(), 1);
      await checkScreen(cell, "a-list", [], []);
      expected(`M ${cell.vp.name}/${cell.theme} catalogue form and failure alert`, "not part of the unchanged product", "present");
      continue;
    }
    await expect(row(page, NAMES.dentist).getByText("Needs review", { exact: true })).toBeVisible();
    await checkScreen(cell, "a-list", [["badge text", ".alv-status-badge--review"], ["needs-review sentence", "tr .alv-form-field__hint"]], [["badge", ".alv-status-badge--review"]]);
    // (b) the add form with the custom field and one field error beside it
    await openAdd(page);
    await form(page).getByLabel("Specialty", { exact: true }).selectOption({ label: "Other / custom specialty" });
    await form(page).getByRole("button", { name: "Add provider" }).click();
    await expect(form(page).getByText("Custom specialty is required.")).toBeVisible();
    await checkScreen(cell, "b-form", [["field error", "form .alv-form-field__error"]], [["field error", "form .alv-form-field__error"]]);
    // (c) the catalogue read refused (this cell's browser context only)
    await page.goto("about:blank");
    await cell.context.route("**/api/config/provider-specialties", (r) => r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "server_error", message: "x" }) }));
    await openProviders(page);
    await page.getByRole("button", { name: "Add provider" }).click();
    const alert = form(page).getByRole("alert");
    await expect(alert).toContainText(CATALOGUE_FAILED);
    await expect(form(page).getByLabel("Specialty", { exact: true })).toHaveCount(0);
    await expect(form(page).getByRole("button", { name: "Add provider" })).toBeDisabled();
    await checkScreen(cell, "c-catalogue-failed", [["alert text", "form [role=alert] .alv-form-field__error"]], [["alert", "form [role=alert]"]]);
    await cell.context.unroute("**/api/config/provider-specialties");
    await page.goto("about:blank");
  }
  await setRole("dentist", "Dentist");
});
