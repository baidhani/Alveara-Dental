import { test as plain, expect } from "@playwright/test";
import type { BrowserContext, Route } from "@playwright/test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ChainScanner, MIN_CATALOGUE, failureOf, seedServerCodes, test as harnessed, watchNewContexts } from "../harness";

// ALV-N028 G9 R01 (14.e / 14.f): the harness in a real browser on fabricated responses. Injected violations must be caught by the real listeners,
// and a clean page must pass and leave a record. Origin http://scan.test is never contacted: page.route answers everything.

const ORIGIN = "http://scan.test";
const json = (route: Route, status: number, body: unknown, delayMs = 0) =>
  new Promise((r) => setTimeout(r, delayMs)).then(() => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) }));

async function fakeApp(context: BrowserContext, { slowMs = 0 } = {}) {
  await context.route(`${ORIGIN}/**`, async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === "/") return route.fulfill({ status: 200, contentType: "text/html", body: '<html><body><main id="m">Patients</main></body></html>' });
    if (u.pathname === "/api/patients" && route.request().method() === "GET") return json(route, 200, { items: [{ id: "p1", firstName: "Alice", lastName: "Anderson" }] });
    if (u.pathname === "/api/boom") return route.fulfill({ status: 500, contentType: "text/plain", body: "System.InvalidOperationException: x\n   at Alveara.Api.Foo.Bar() in C:\\src\\Foo.cs:line 9" });
    if (u.pathname === "/api/missing") return json(route, 404, { error: "patient_not_found" });
    if (u.pathname === "/api/slow") return json(route, 200, { ok: true }, slowMs);
    return json(route, 200, {});
  });
}

plain("injected violations are each caught by the real listeners: stack trace, patient name in a URL, raw code shown, over 3 s", async ({ browser }) => {
  const out = mkdtempSync(path.join(tmpdir(), "scan-selftest-"));
  try {
    const scanner = new ChainScanner(out);
    watchNewContexts(browser, scanner);
    const context = await browser.newContext();
    await fakeApp(context, { slowMs: 3300 });
    const page = await context.newPage();
    scanner.begin("[SELF.0001] injected");
    await page.goto(`${ORIGIN}/`);
    await page.evaluate(async () => {
      await fetch("/api/patients");                                  // learns Alice Anderson
      await fetch("/api/patients?q=Alice");                          // the name goes into a URL
      await fetch("/api/boom");                                       // a stack trace in a response
      const r = await (await fetch("/api/missing")).json();         // an expected refusal ...
      document.getElementById("m")!.textContent = `Error: ${r.error}`;   // ... shown verbatim
      await fetch("/api/slow");                                       // over the 3 s budget
    });
    const v = await scanner.end();
    const kinds = v.violations14e.map((x) => x.kind).sort();
    expect(kinds).toEqual(["patient_name_in_url:query:q", "raw_error_code:patient_not_found", "stack_trace"]);
    expect(v.overBudget.map((o) => o.path)).toEqual(["/api/slow"]);
    expect(failureOf(v)).toMatch(/14\.e stack_trace at 500 GET \/api\/boom/);
    const evidence = readFileSync(path.join(out, "scan-14ef.jsonl"), "utf8");
    expect(evidence).not.toMatch(/alice|anderson/i);                 // evidence holds no names and no queries
    await context.close();
  } finally { rmSync(out, { recursive: true, force: true }); }
});

plain("the expected refusal alone (code returned, not shown) is not a violation", async ({ browser }) => {
  const out = mkdtempSync(path.join(tmpdir(), "scan-selftest-"));
  try {
    const scanner = new ChainScanner(out);
    watchNewContexts(browser, scanner);
    const context = await browser.newContext();
    await fakeApp(context);
    const page = await context.newPage();
    scanner.begin("[SELF.0002] refusal only");
    await page.goto(`${ORIGIN}/`);
    await page.evaluate(async () => { await fetch("/api/missing"); document.getElementById("m")!.textContent = "This patient was not found."; });
    const v = await scanner.end();
    expect(failureOf(v)).toBeNull();
    expect(v.responsesScanned).toBeGreaterThan(0);
    await context.close();
  } finally { rmSync(out, { recursive: true, force: true }); }
});

harnessed("a clean step through the harness fixture (Playwright's own page fixture is watched) passes and is recorded", async ({ page }) => {
  await fakeApp(page.context());
  await page.goto(`${ORIGIN}/`);
  await page.evaluate(() => fetch("/api/patients"));
  await expect(page.locator("#m")).toHaveText("Patients");
});

// G9 readiness R02 item 2: a body the browser drops because its page navigated or closed is recorded as explained (counted, not failed); every response the
// scanner saw is either scanned or classified, never silently lost.
plain("a body dropped by a navigation or a closed page is classified as explained, counted, and does not fail the step", async ({ browser }) => {
  const out = mkdtempSync(path.join(tmpdir(), "scan-selftest-"));
  try {
    const scanner = new ChainScanner(out);
    watchNewContexts(browser, scanner);
    const context = await browser.newContext();
    await fakeApp(context, { slowMs: 400 });
    const page = await context.newPage();
    scanner.begin("[SELF.0004] dropped bodies");
    await page.goto(`${ORIGIN}/`);
    for (let i = 0; i < 5; i++) { await page.evaluate(() => { void fetch("/api/slow"); void fetch("/api/patients"); }); await page.goto(`${ORIGIN}/?n=${i}`); }
    const closing = await context.newPage();
    await closing.goto(`${ORIGIN}/`);
    await closing.evaluate(() => { void fetch("/api/slow"); });
    await closing.close();
    const v = await scanner.end();
    expect(failureOf(v)).toBeNull();
    expect(v.unreadByClass.discarded_by_navigation + v.unreadByClass.page_closed + v.unreadByClass.request_failed, "the step really dropped bodies").toBeGreaterThan(0);
    expect(v.unreadByClass.unexplained).toBe(0);
    expect(v.unreadBodies).toBe(Object.values(v.unreadByClass).reduce((a, b) => a + b, 0));
    await context.unrouteAll({ behavior: "ignoreErrors" });           // the delayed fake answers would land on pages that are gone
    await context.close();
  } finally { rmSync(out, { recursive: true, force: true }); }
});

// U-129 follow-up (owner 2026-12-13): negative control - a raw server error code on the page is caught with NO earlier API refusal carrying it.
plain("a raw server error code shown on a page is caught even when no API refusal carried it (catalogue from the server source)", async ({ browser }) => {
  const out = mkdtempSync(path.join(tmpdir(), "scan-selftest-"));
  try {
    const scanner = new ChainScanner(out);
    const size = await seedServerCodes(scanner);
    expect(size).toBeGreaterThan(MIN_CATALOGUE);
    watchNewContexts(browser, scanner);
    const context = await browser.newContext();
    await fakeApp(context);
    const page = await context.newPage();
    scanner.begin("[SELF.0005] code without refusal");
    await page.goto(`${ORIGIN}/`);
    await page.evaluate(() => { document.getElementById("m")!.textContent = "Backup 1a2b FAILED (destination_unavailable): x"; });   // no API call returned it
    const v = await scanner.end();
    expect(v.violations14e.map((x) => x.kind)).toEqual(["raw_error_code:destination_unavailable"]);
    const clean = new ChainScanner(out);                                     // the same page without the catalogue: the old, timing-dependent behaviour missed it
    watchNewContexts(browser, clean);
    const c2 = await browser.newContext();
    await fakeApp(c2);
    const p2 = await c2.newPage();
    clean.begin("[SELF.0006] no catalogue");
    await p2.goto(`${ORIGIN}/`);
    await p2.evaluate(() => { document.getElementById("m")!.textContent = "Backup 1a2b FAILED (destination_unavailable): x"; });
    expect((await clean.end()).violations14e).toEqual([]);
    await context.close(); await c2.close();
  } finally { rmSync(out, { recursive: true, force: true }); }
});
