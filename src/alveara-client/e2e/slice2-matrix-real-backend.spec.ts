import { test, expect } from "./support/realBackendTest";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { seedLegacyCompletion } from "./support/legacyCompletion";
import { createAccount, staffMemberNames } from "./support/testAccounts";
import { openBillingSection } from "./support/billingSections";

// ALV-N027 slice 2, un-mocked: the fixed 10-page visual matrix (docs/design/ALV-N027_SLICE2_VISUAL_MATRIX.md) in a real Chromium against the real Vite
// proxy -> real API -> real SQL Server on a throwaway database. Every page in BOTH themes at 1280 px, 390 px and 200 % zoom (a 1280 px window at 2x =
// 640 CSS px). For each: no critical/serious axe violation (WCAG 2 A/AA), no sideways page scroll, a full-page screenshot, and the page's named
// measurements (contrast computed from the rendered colours, geometry from the rendered boxes). F-162 and F-163 are re-measured, not assumed.

test.describe.configure({ mode: "serial" });

const OUT = process.env.SLICE2_MATRIX_E2E_OUT ?? path.join(process.cwd(), "slice2-matrix-e2e-out");
mkdirSync(OUT, { recursive: true });
const evidence: Record<string, unknown> = { measurements: {}, axe: {} };
const record = (key: string, value: unknown) => { (evidence.measurements as Record<string, unknown>)[key] = value; };

const ADMIN_PASSWORD = "slice2-admin-pass-1!";
const VIEWPORTS = [
  { name: "1280", viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  { name: "390", viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 },
  { name: "zoom200", viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 },
] as const;
const THEMES = ["light", "dark"] as const;
type Cell = { vp: (typeof VIEWPORTS)[number]; theme: (typeof THEMES)[number]; context: BrowserContext; page: Page };

let stamp = 0;
let adminContext: BrowserContext;
let admin: Page;
let patientId = "";
const cells: Cell[] = [];

const csrf = async (page: Page) => (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;
async function api(page: Page, method: "post" | "put" | "get", url: string, data?: unknown, headers: Record<string, string> = {}) {
  const h = method === "get" ? headers : { "X-CSRF-Token": await csrf(page), ...headers };
  const response = await page.request[method](url, method === "get" ? { headers: h } : { headers: h, data });
  return { status: response.status(), body: (await response.json().catch(() => ({}))) as any };
}

/** WCAG contrast of an element's text against the first opaque background behind it, computed in the page from the rendered colours. */
async function contrastOf(page: Page, selector: string, pseudo?: string): Promise<number> {
  return page.locator(selector).first().evaluate((el, pseudoEl) => {
    const parse = (c: string) => { const m = c.match(/[\d.]+/g)!.map(Number); return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 }; };
    const lum = ({ r, g, b }: { r: number; g: number; b: number }) => {
      const f = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const style = getComputedStyle(el, pseudoEl ?? undefined);
    const fg = parse(style.color);
    let node: Element | null = el;
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    const layers: { r: number; g: number; b: number; a: number }[] = [];
    const first = pseudoEl ? parse(style.backgroundColor) : null;
    if (first && first.a > 0) layers.push(first);
    while (node) {
      const b = parse(getComputedStyle(node).backgroundColor);
      if (b.a > 0) { layers.push(b); if (b.a >= 1) break; }
      node = node.parentElement;
    }
    if (layers.length) { bg = layers[layers.length - 1]; for (let i = layers.length - 2; i >= 0; i--) { const l = layers[i]; bg = { r: l.r * l.a + bg.r * (1 - l.a), g: l.g * l.a + bg.g * (1 - l.a), b: l.b * l.a + bg.b * (1 - l.a), a: 1 }; } }
    const text = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) };
    const [hi, lo] = [lum(text), lum(bg)].sort((x, y) => y - x);
    return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
  }, pseudo ?? null);
}

async function check(cell: Cell, label: string, opts: { allowSidewaysScroll?: boolean } = {}) {
  const key = `${label}/${cell.vp.name}/${cell.theme}`;
  await expect(cell.page.locator("html")).toHaveAttribute("data-theme", cell.theme);
  await cell.page.waitForTimeout(150);
  const results = await new AxeBuilder({ page: cell.page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const blocking = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  (evidence.axe as Record<string, unknown>)[key] = { blocking: blocking.length, violations: results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })) };
  expect(blocking.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`), `${key}: critical/serious axe violations`).toEqual([]);
  const overflow = await cell.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  record(`${key}/sideways-overflow-px`, overflow);
  if (overflow > 1) {
    // name the outermost elements that stick out past the window, so a failure says what to fix
    const culprits = await cell.page.evaluate(() => {
      const w = document.documentElement.clientWidth;
      const out = Array.from(document.querySelectorAll("body *")).filter((el) => el.getBoundingClientRect().right > w + 1);
      const describe = (el: Element) => `${el.tagName.toLowerCase()}.${(el.getAttribute("class") ?? "").split(" ").join(".")}`;
      return out.filter((el) => !out.includes(el.parentElement!)).slice(0, 6).map((el) => {
        const chain: string[] = [];
        for (let p = el.parentElement, i = 0; p && i < 4; p = p.parentElement, i++) chain.push(`${describe(p)}[overflow-x=${getComputedStyle(p).overflowX},w=${Math.round(p.getBoundingClientRect().width)}]`);
        return `${describe(el)} right=${Math.round(el.getBoundingClientRect().right)} parents: ${chain.join(" < ")}`;
      });
    });
    record(`${key}/overflow-culprits`, culprits);
    if (!opts.allowSidewaysScroll) expect(overflow, `${key}: the page scrolls sideways; outermost culprits: ${culprits.join("; ")}`).toBeLessThanOrEqual(1);
  }
  await cell.page.screenshot({ path: path.join(OUT, `${label}-${cell.vp.name}-${cell.theme}.png`), fullPage: true });
}

const AA = 4.5;
async function expectContrast(cell: Cell, label: string, what: string, selector: string, min = AA, pseudo?: string) {
  const ratio = await contrastOf(cell.page, selector, pseudo);
  record(`${label}/${cell.vp.name}/${cell.theme}/${what}`, ratio);
  expect(ratio, `${label} ${cell.vp.name} ${cell.theme}: ${what} contrast`).toBeGreaterThanOrEqual(min);
}

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

/** ALV-N027 S3-11 (A4 F2i): the payment, adjustment and responsibility forms open from a button in a side panel; opened here when not open yet. */
const BILLING_OPENER: Record<string, string> = { "Record a payment": "Record a payment", "Record an adjustment": "Record an adjustment", "Record who is responsible": "Change responsibility" };
async function openBillingForm(page: Page, form: string) {
  if ((await page.getByRole("form", { name: form }).count()) > 0) return;
  await page.getByRole("button", { name: BILLING_OPENER[form], exact: true }).click();
  await expect(page.getByRole("form", { name: form })).toBeVisible();
}
test.beforeAll(async ({ browser }: { browser: Browser }) => {
  stamp = Date.now();
  adminContext = await browser.newContext();
  admin = await adminContext.newPage();
  const username = `admin-${stamp}`;
  const adminReg = await createAccount(admin.request, { username, password: ADMIN_PASSWORD, role: "Admin" });
  expect(adminReg.ok()).toBeTruthy();
  const adminId = (await adminReg.json()).id as string;
  await signIn(admin, username, ADMIN_PASSWORD);

  // data the pages need: a patient with two completed, billed procedures and a payment (page 8), an urgent message to the administrator (page 3)
  const p = await api(admin, "post", "/api/patients", { firstName: "Ann", lastName: "Alder", dateOfBirth: "1985-03-09", sex: "Female", phone: "555-010-0100", addressLine1: "1 Main St", city: "Austin", state: "TX", postalCode: "78701" }, { "Idempotency-Key": `s2m-ann-${stamp}` });
  expect(p.status).toBe(201);
  patientId = p.body.id;
  const e = await api(admin, "post", `/api/patients/${patientId}/encounters`, {}, { "Idempotency-Key": `s2m-enc-${stamp}` });
  expect([200, 201]).toContain(e.status);
  const d = await api(admin, "post", `/api/patients/${patientId}/diagnoses`, { idempotencyKey: `s2m-dx-${stamp}`, encounterId: e.body.id, label: "Chronic periodontitis", toothKey: null, notes: null, treatmentPlanReference: null });
  expect(d.status).toBe(200);
  const a = await api(admin, "post", "/api/procedures", { codeSystem: "Local", code: "PERIO-1", description: "Periodontal maintenance", category: "Periodontic", scope: "WholeMouth", fee: 120 });
  const b = await api(admin, "post", "/api/procedures", { codeSystem: "Local", code: "SCALE-1", description: "Scaling", category: "Periodontic", scope: "WholeMouth", fee: 70 });
  expect([a.status, b.status]).toEqual([200, 200]);
  const plan = await api(admin, "post", `/api/patients/${patientId}/treatment-plans`, {
    idempotencyKey: `s2m-plan-${stamp}`, title: "Gum health plan", items: [a, b].map((x) => ({ diagnosisId: d.body.id, procedureId: x.body.summary.id, toothKey: null, surface: null })),
  });
  expect(plan.status).toBe(200);
  let version = plan.body.rowVersion;
  for (const item of plan.body.items) {
    const step = await api(admin, "post", `/api/treatment-plans/${plan.body.id}/items/${item.id}/decision`, { decision: "Accepted", rowVersion: version });
    expect(step.status).toBe(200);
    version = step.body.rowVersion;
    seedLegacyCompletion(plan.body.id, item.id);
  }
  await admin.goto(`/patients/${patientId}/billing`);
  await openBillingSection(admin, "Procedures to bill");                                   // ALV-N027 slice 4: billing is done on its own sub-tab
  await admin.getByRole("button", { name: "Bill PERIO-1" }).click();
  await expect(admin.getByText(/PERIO-1 billed for \$120\.00/)).toBeVisible();
  await admin.getByRole("button", { name: "Bill SCALE-1" }).click();
  await expect(admin.getByText(/SCALE-1 billed/)).toBeVisible();                           // slice 4: the second charge is recorded before leaving the sub-tab
  await openBillingSection(admin, "Account");
  await expect(admin.getByText(/^Balance owed: \$190\.00/).first()).toBeVisible();
  await openBillingForm(admin, "Record a payment");                                   // A4 F2i
  const pay = admin.getByRole("form", { name: "Record a payment" });
  await pay.getByLabel(/^Amount/).fill("50");
  await pay.getByLabel("How it was received").selectOption("Cash");
  await pay.getByRole("button", { name: "Record payment" }).click();
  await expect(admin.getByText(/Payment of \$50\.00 recorded/)).toBeVisible();
  await admin.getByRole("button", { name: /^Receipt for payment/ }).first().click();
  await admin.getByRole("button", { name: "Issue this receipt" }).click();
  await expect(admin.getByText(/Receipt \d+ issued\./)).toBeVisible();

  const sender = `sender-${stamp}`;
  expect((await createAccount(admin.request, { username: sender, password: ADMIN_PASSWORD, role: "Admin" })).ok()).toBeTruthy();
  const senderContext = await browser.newContext();
  const senderPage = await senderContext.newPage();
  await signIn(senderPage, sender, ADMIN_PASSWORD);
  const m = await api(senderPage, "post", "/api/messages", { recipientUserIds: [adminId], subject: "Matrix urgent check", body: "Visual matrix banner.", priority: "Urgent" }, { "Idempotency-Key": `s2m-msg-${stamp}` });
  evidence.urgentMessageStatus = m.status;
  await senderContext.close();

  const storage = await adminContext.storageState();
  for (const vp of VIEWPORTS)
    for (const theme of THEMES) {
      const context = await browser.newContext({ storageState: storage, viewport: vp.viewport, deviceScaleFactor: vp.deviceScaleFactor });
      await context.addInitScript((t) => { try { localStorage.setItem("alveara-theme", t); } catch { /* the page falls back to the system theme */ } }, theme);
      cells.push({ vp, theme, context, page: await context.newPage() });
    }
  evidence.stamp = stamp;
});

test.afterAll(async () => {
  writeFileSync(path.join(OUT, "slice2-matrix-evidence.json"), JSON.stringify(evidence, null, 2));
  for (const c of cells) await c.context.close();
  await adminContext?.close();
});

test("1 Sign-in: themed controls and button (S2-01) at every width", async ({ browser }) => {
  for (const cell of cells) {
    const context = await browser.newContext({ viewport: cell.vp.viewport, deviceScaleFactor: cell.vp.deviceScaleFactor });
    await context.addInitScript((t) => { try { localStorage.setItem("alveara-theme", t); } catch { /* system theme */ } }, cell.theme);
    const page = await context.newPage();
    await page.goto("/login");
    const own = { ...cell, page, context };
    await expect(page.getByLabel("Username")).toBeVisible();
    await check(own, "01-sign-in");
    await expectContrast(own, "01-sign-in", "username box text", "#login-username, input[name=username], input[autocomplete=username]");
    await context.close();
  }
});

test("2 Setup page after setup: the Go to sign in link (U-044)", async ({ browser }) => {
  for (const cell of cells) {
    const context = await browser.newContext({ viewport: cell.vp.viewport, deviceScaleFactor: cell.vp.deviceScaleFactor });
    await context.addInitScript((t) => { try { localStorage.setItem("alveara-theme", t); } catch { /* system theme */ } }, cell.theme);
    const page = await context.newPage();
    await page.goto("/setup");
    await expect(page.getByRole("link", { name: "Go to sign in" })).toBeVisible();
    const own = { ...cell, page, context };
    await check(own, "02-setup-done");
    await expectContrast(own, "02-setup-done", "Go to sign in link", "a[href='/login']");
    await context.close();
  }
});

test("3 Dashboard: banner tokens (F-168), owner-notice link (U-044), narrow menu (F-161) and F-163", async () => {
  for (const cell of cells) {
    await cell.page.goto("/");
    await expect(cell.page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await check(cell, "03-dashboard");
    const banner = cell.page.locator(".alv-bell-banner");
    record(`03-dashboard/${cell.vp.name}/${cell.theme}/banner-shown`, await banner.count());
    if (await banner.count()) await expectContrast(cell, "03-dashboard", "banner text", ".alv-bell-banner");
    const noticeLink = cell.page.locator(".alv-owner-notice a, [class*=owner] a").first();
    if (await noticeLink.count()) await expectContrast(cell, "03-dashboard", "owner notice link", ".alv-owner-notice a, [class*=owner] a");
    const mainTop = await cell.page.locator("main").evaluate((m) => Math.round(m.getBoundingClientRect().top));
    record(`03-dashboard/${cell.vp.name}/${cell.theme}/main-top-px`, mainTop);
    if (cell.vp.name !== "1280") {
      // F-161: the menu is folded behind one button, so the page starts near the top
      await expect(cell.page.getByRole("button", { name: "Menu" })).toBeVisible();
      await expect(cell.page.getByRole("navigation", { name: "Primary navigation" })).toBeHidden();
      expect(mainTop, `${cell.vp.name}: content starts within the first 220 px (F-161)`).toBeLessThan(220);
      await cell.page.getByRole("button", { name: "Menu" }).click();
      await expect(cell.page.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();
      await cell.page.getByRole("button", { name: "Close menu" }).click();
    } else {
      await expect(cell.page.getByRole("button", { name: "Menu" })).toBeHidden();
      // F-163 re-check: at desktop height, on the register screen, the first menu entry is in view and the menu is not scrolled
      await cell.page.goto("/patients/register");
      const nav = cell.page.getByRole("navigation", { name: "Primary navigation" });
      const f163 = await nav.evaluate((n) => ({ scrollTop: n.scrollTop, firstTop: Math.round(n.querySelector("a")!.getBoundingClientRect().top), innerHeight }));
      record(`F-163/${cell.theme}`, f163);
      expect(f163.scrollTop).toBe(0);
      expect(f163.firstTop).toBeGreaterThanOrEqual(0);
      expect(f163.firstTop).toBeLessThan(f163.innerHeight);
    }
  }
});

test("4 Notifications: the toggles are tabs that do not touch (F-139, F-167)", async () => {
  for (const cell of cells) {
    await cell.page.goto("/notifications");
    const tabs = cell.page.getByRole("tab");
    await expect(tabs.first()).toBeVisible();
    await check(cell, "04-notifications");
    const gap = await cell.page.locator("[role=tablist] [role=tab]").evaluateAll((els) => Math.round(els[1].getBoundingClientRect().left - els[0].getBoundingClientRect().right));
    record(`04-notifications/${cell.vp.name}/${cell.theme}/tab-gap-px`, gap);
    expect(gap).toBeGreaterThanOrEqual(4);
    await expectContrast(cell, "04-notifications", "selected tab", "[role=tab][aria-selected=true]");
    await expectContrast(cell, "04-notifications", "other tab", "[role=tab][aria-selected=false]");
  }
});

test("5 Practice Configuration: read-only fields (F-019, U-097); Add location opens in view with focus (F-020); Staff row cells aligned (U-099)", async () => {
  // U-099: two Staff rows to compare - an ordinary colleague, and a Practice Owner whose row carries the wrapped "Transfer the Practice Owner
  // designation first." note under its buttons. Status-only requests: the response carries a one-time temporary password, so its body is never
  // parsed, read or recorded here (the shared api() helper would parse it).
  for (const [key, member] of [
    ["colleague", { ...staffMemberNames("Matrix Colleague"), jobTitle: "Office Manager", username: `matrix-colleague-${stamp}`, role: "FrontDesk", practiceOwner: false }],
    ["owner", { ...staffMemberNames("Matrix Owner"), jobTitle: "Primary Dentist", username: `matrix-owner-${stamp}`, role: "Admin", practiceOwner: true }],
  ] as const) {
    const created = await admin.request.post("/api/config/staff-members", { headers: { "X-CSRF-Token": await csrf(admin), "Idempotency-Key": `s2m-staff-${key}-${stamp}` }, data: member });
    expect(created.status(), `create staff member ${key}`).toBe(201);
  }
  const ownerNoteLines: { vp: string; theme: string; lines: number }[] = [];             // U-099: rendered text lines of the owner note per cell
  for (const cell of cells) {
    await cell.page.goto("/admin/configuration");
    const tz = cell.page.getByLabel("Time zone");
    await expect(tz).toBeVisible();
    await check(cell, "05-configuration");
    expect(await tz.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe("dashed");
    // U-097: an editable select on the same form keeps the editable look (browsers match :read-only for every select)
    const country = cell.page.getByLabel("Default patient country");
    await expect(country).toBeEnabled();
    expect(await country.evaluate((el) => getComputedStyle(el).borderTopStyle)).not.toBe("dashed");
    await expectContrast(cell, "05-configuration", "read-only value", "input[readonly]");
    // BR-7 (matrix audit review R02): the Location section and its Add location button are on this Practice tab. Wait for the button (the Location
    // panel loads after the tab), then require the F-020 checks in every viewport and theme; the old optional branch could skip them while it loaded.
    const add = cell.page.getByRole("button", { name: "Add location" });
    await expect(add).toBeVisible();
    await add.click();
    const form = cell.page.getByRole("form", { name: "Add location" });
    await expect(form).toBeVisible();
    const top = await form.evaluate((f) => Math.round(f.getBoundingClientRect().top));
    record(`05-configuration/${cell.vp.name}/${cell.theme}/form-top-px`, top);
    expect(top).toBeGreaterThanOrEqual(-1);
    expect(top).toBeLessThan(cell.vp.viewport.height);
    expect(await form.evaluate((f) => f.contains(document.activeElement))).toBe(true);
    await check(cell, "05-configuration-add-location");
    await form.getByRole("button", { name: "Cancel" }).click();
    // U-099: in every Staff row all cells end on the same line, so the row divider is continuous (a flex <td> did not follow the row)
    await cell.page.getByRole("tab", { name: "Staff" }).click();
    const rows = cell.page.locator("table.alv-config-panel__table tbody tr");
    await expect(rows.filter({ hasText: "Matrix Colleague" })).toHaveCount(1);
    const ownerRow = rows.filter({ hasText: "Matrix Owner" });
    await expect(ownerRow).toHaveCount(1);
    await expect(ownerRow.getByText("This person is the Practice Owner. Transfer the Practice Owner designation first.")).toBeVisible();
    // the note sits inside the owner row's actions cell, which makes that cell (and so the row) taller at every width; the cell must contain it
    // fully, whatever the width does to the wrapping, so the divider below that row is the case the spread check must hold for
    const ownerActions = ownerRow.locator("td").last();
    const inside = await ownerActions.evaluate((td) => { const n = [...td.querySelectorAll(".alv-form-field__hint")].find((e) => e.textContent?.startsWith("This person is the Practice Owner")); if (!n) return null; const c = td.getBoundingClientRect(), r = n.getBoundingClientRect(); return { top: r.top - c.top, bottom: c.bottom - r.bottom }; });
    record(`05-configuration-staff/${cell.vp.name}/${cell.theme}/owner-note-inset-px`, inside);
    expect(inside, "the owner note is inside the actions cell").not.toBeNull();
    expect(inside!.top).toBeGreaterThanOrEqual(-1);
    expect(inside!.bottom).toBeGreaterThanOrEqual(-1);
    // count the note's rendered text lines (distinct line-box tops of its text); the wrapped case must occur in at least one narrow viewport
    const lines = await ownerActions.evaluate((td) => { const n = [...td.querySelectorAll(".alv-form-field__hint")].find((e) => e.textContent?.startsWith("This person is the Practice Owner"))!; const r = document.createRange(); r.selectNodeContents(n); return new Set([...r.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top))).size; });
    record(`05-configuration-staff/${cell.vp.name}/${cell.theme}/owner-note-lines`, lines);
    ownerNoteLines.push({ vp: cell.vp.name, theme: cell.theme, lines });
    const spread = await rows.evaluateAll((trs) => Math.max(...trs.map((tr) => { const b = [...tr.children].map((td) => td.getBoundingClientRect().bottom); return Math.max(...b) - Math.min(...b); })));
    record(`05-configuration-staff/${cell.vp.name}/${cell.theme}/row-cell-bottom-spread-px`, spread);
    expect(spread).toBeLessThanOrEqual(1);
    expect(await rows.first().locator("td").last().evaluate((td) => getComputedStyle(td).display)).toBe("table-cell");
    await check(cell, "05-configuration-staff");
  }
  // U-099 (R52): the wrapped owner note (more than one rendered line) is proven in at least one narrow viewport (390 px or 200 % zoom)
  expect(ownerNoteLines.filter((c) => c.vp !== "1280" && c.lines > 1), `owner note lines per cell: ${JSON.stringify(ownerNoteLines)}`).not.toHaveLength(0);
});

test("6 Import a patient: file input on its own line (U-028); no empty status box (U-035)", async () => {
  for (const cell of cells) {
    await cell.page.goto("/admin/patient-import");
    const file = cell.page.locator("input[type=file]");
    await expect(file).toBeVisible();
    await check(cell, "06-import");
    const g = await file.evaluate((input) => {
      const label = document.querySelector(`label[for="${input.id}"]`)!;
      return { gap: Math.round(input.getBoundingClientRect().top - label.getBoundingClientRect().bottom) };
    });
    record(`06-import/${cell.vp.name}/${cell.theme}/label-to-file-gap-px`, g.gap);
    expect(g.gap).toBeGreaterThanOrEqual(0);
    await expectContrast(cell, "06-import", "file button", "input[type=file]", AA, "::file-selector-button");
    const status = cell.page.locator("[role=status].alv-status-line");
    expect(await status.evaluate((s) => ({ h: s.getBoundingClientRect().height, b: getComputedStyle(s).borderTopWidth }))).toEqual({ h: 0, b: "0px" });
  }
});

test("7 Patient workspace: the tab pattern (D-02) and the export status (U-035); F-162 on Patients", async () => {
  for (const cell of cells) {
    await cell.page.goto(`/patients/${patientId}`);
    await expect(cell.page.getByRole("navigation", { name: "Patient workspace sections" })).toBeVisible();
    await check(cell, "07-workspace");
    const tab = cell.page.locator(".alv-tabs > .alv-tab").nth(1);
    expect(await tab.evaluate((t) => getComputedStyle(t).borderTopStyle)).toBe("solid");                // every tab has a shape
    await expectContrast(cell, "07-workspace", "current tab", ".alv-tabs > .alv-tab[aria-current=page]");
    await expectContrast(cell, "07-workspace", "other tab", ".alv-tabs > .alv-tab:not([aria-current=page])");
    const exportStatus = cell.page.locator(".alv-portability-export [role=status]");
    if (await exportStatus.count()) expect(await exportStatus.evaluate((s) => s.getBoundingClientRect().height)).toBe(0);
    if (cell.vp.name !== "1280") {
      // F-162 re-check: the Patients page at narrow width is not wider than the window
      await cell.page.goto("/patients");
      await expect(cell.page.getByRole("heading", { name: /Patients/ }).first()).toBeVisible();
      const width = await cell.page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
      record(`F-162/${cell.vp.name}/${cell.theme}`, width);
      expect(width.scroll - width.client).toBeLessThanOrEqual(1);
    }
  }
});

test("8 Billing: money boxes bounded and refused on save (U-014); the receipt reason field spaced (U-013); busy pattern (F-075)", async () => {
  for (const cell of cells) {
    await cell.page.goto(`/patients/${patientId}/billing`);
    await openBillingForm(cell.page, "Record a payment");                                   // A4 F2i
    const form = cell.page.getByRole("form", { name: "Record a payment" });
    await expect(form).toBeVisible();
    await check(cell, "08-billing");
    const amount = form.getByLabel(/^Amount/);
    const width = await amount.evaluate((i) => Math.round(i.getBoundingClientRect().width));
    record(`08-billing/${cell.vp.name}/${cell.theme}/amount-width-px`, width);
    expect(width).toBeLessThanOrEqual(200);
    await amount.fill("2O.00");
    await form.getByLabel("How it was received").selectOption("Cash");
    await form.getByRole("button", { name: "Record payment" }).click();
    await expect(form.getByText("Enter an amount in dollars and cents, like 25.00")).toBeVisible();
    await check(cell, "08-billing-refused");
    await amount.fill("");

    // ALV-N027 S3-11 (A4 F2i): the payment form is a modal side panel; close it (discarding what was typed) before using the page behind it
    await cell.page.keyboard.press("Escape");
    const ask = cell.page.getByRole("alertdialog", { name: "Discard unsaved changes?" });
    if (await ask.isVisible().catch(() => false)) await ask.getByRole("button", { name: "Discard changes" }).click();
    await expect(cell.page.locator("[aria-modal='true']")).toHaveCount(0);
    // the receipt was issued once in setup (a payment has one receipt); each page opens its replacement form
    await cell.page.getByRole("button", { name: /^Receipt for payment/ }).first().click();          // opens the issued receipt and its actions
    const replace = cell.page.getByRole("button", { name: /Issue a replacement for receipt/ }).first();
    await expect(replace).toBeVisible();
    {
      await replace.click();
      const field = cell.page.locator(".alv-dx__field");
      await expect(field).toBeVisible();
      const gap = await field.evaluate((f) => Math.round(f.querySelector("input")!.getBoundingClientRect().top - f.querySelector("label")!.getBoundingClientRect().bottom));
      record(`08-billing/${cell.vp.name}/${cell.theme}/reason-label-gap-px`, gap);
      expect(gap).toBeGreaterThanOrEqual(2);
      await check(cell, "08-billing-replacement");
    }
  }
});

test("9 Permission matrix: header stays in view; only non-default cells marked (F-213, F-215)", async () => {
  for (const cell of cells) {
    await cell.page.goto("/admin/permissions");
    const table = cell.page.getByRole("table", { name: /Permission matrix/ });
    await expect(table).toBeVisible();
    await check(cell, "09-permissions");
    const box = cell.page.locator(".alv-permission-matrix-scroll").first();
    const stuck = await box.evaluate((b) => {
      b.scrollTop = 400;
      const head = b.querySelector("thead th")!.getBoundingClientRect().top - b.getBoundingClientRect().top;
      const r = Math.round(head);
      b.scrollTop = 0;
      return r;
    });
    record(`09-permissions/${cell.vp.name}/${cell.theme}/header-offset-after-scroll-px`, stuck);
    expect(Math.abs(stuck)).toBeLessThanOrEqual(2);
    expect(await table.locator(".alv-policy-source").evaluateAll((els) => els.filter((e) => e.textContent === "default").length)).toBe(0);
  }
});

test("10 Security Administration: Users list and User details buttons (S2-01, F-075)", async () => {
  for (const cell of cells) {
    await cell.page.goto("/admin/users");
    await expect(cell.page.getByRole("heading", { name: "Security administration" })).toBeVisible();
    await check(cell, "10-users");
    await expectContrast(cell, "10-users", "a list button", "main button");
    await cell.page.locator("main a[href^='/admin/users/']").first().click();
    await expect(cell.page.getByRole("heading", { name: "User details" })).toBeVisible();
    await check(cell, "10-user-details");
    await expectContrast(cell, "10-user-details", "a button", "main .alv-button");
  }
});
