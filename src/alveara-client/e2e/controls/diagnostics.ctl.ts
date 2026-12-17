import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { test, expect, request } from "../support/realBackendTest";

// ALV-N028 Amendment A-H1, review condition 2: synthetic controls for the walkthrough failure diagnostics (support/failureDiagnostics.ts).
// Run: npx playwright test --config e2e/controls/diagnostics.control-config.ts, then node e2e/controls/checkDiagnosticsControl.mjs <log>.
// Every test but the first FAILS ON PURPOSE (last line) so that its diagnostics are printed; the checker reads them. No real backend is used: a local
// server answers a non-2xx, drops a connection before headers, sends malformed JSON, drops a body after its headers, and never answers (cancel/pending).
// Planted values (a GUID, a surname in a query string and in alert/exception text, a cookie, a token) must never appear in the output.

const GUID = "3f2b8c1e-0d4a-4b6e-9a51-7c2d9e8f1a23";
let server: Server;
let base = "";
const seen: string[] = [];


test.beforeAll(async () => {
  server = createServer((req, res) => {
    const path = (req.url ?? "").split("?")[0];
    if (path.startsWith("/api/")) seen.push(`${req.method} ${path.split("/").slice(0, 3).join("/")} ${req.headers["x-alv-diag"] ?? "-"}`);
    if (path === "/page") { res.writeHead(200, { "content-type": "text/html", "set-cookie": "alv.session=secret-cookie-value" }); res.end("<!doctype html><title>control</title><main id=m></main>"); return; }
    if (path === "/api/ok") { res.writeHead(200, { "content-type": "application/json" }); res.end('{"ok":true}'); return; }
    if (path.startsWith("/api/patients/")) { res.writeHead(500, { "content-type": "application/problem+json" }); res.end('{"title":"Smith"}'); return; }
    if (path === "/api/drop") { req.socket.destroy(); return; }
    if (path === "/api/malformed") { res.writeHead(200, { "content-type": "application/json" }); res.end("{not json"); return; }
    if (path === "/api/unreadable") { res.writeHead(200, { "content-type": "application/json", "content-length": "500" }); res.write('{"partial":'); setTimeout(() => req.socket.destroy(), 200); return; }
    if (path === "/api/seen") { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(seen)); return; }
    if (path === "/api/never") return;   // no answer: cancelled, or pending at the failure
    res.writeHead(404); res.end();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); });

/** The page catches the failure and shows an alert, as the application does: a caught client error state, no page error. */
async function caughtLoad(page: import("@playwright/test").Page, url: string, read: "json" | "text" = "json", alert = "Could not load the record") {
  return page.evaluate(async ([u, how, text]) => {
    try { const r = await fetch(u, { headers: { authorization: "Bearer secret-token-value" } }); if (!r.ok) throw new Error("status"); await (how === "json" ? r.json() : r.text()); return "loaded"; }
    catch {
      const a = document.createElement("div"); a.setAttribute("role", "alert"); a.textContent = text; document.getElementById("m")!.append(a); return "caught";
    }
  }, [url, read, alert] as const);
}

test("PASS control: a passing test prints nothing; every request carries the run marker", async ({ page, request: fixture }) => {
  await page.goto(`${base}/page`);
  expect(await caughtLoad(page, "/api/ok")).toBe("loaded");
  expect((await fixture.get(`${base}/api/ok`)).status()).toBe(200);
  expect((await page.request.get(`${base}/api/ok`)).status()).toBe(200);
  const api = await request.newContext();
  expect((await api.get(`${base}/api/ok`)).status()).toBe(200);
  await api.dispose();
  const markers = (await (await fetch(`${base}/api/seen`)).json()) as string[];
  expect(markers.filter((m) => m.startsWith("GET /api/ok")).every((m) => /\slocal\.(ctx|api)\d+$/.test(m)), markers.join("; ")).toBe(true);
});

test("CONTROL non-2xx: a 500 the page catches (alert, no page error); planted values stay out", async ({ page }) => {
  await page.goto(`${base}/page`);
  expect(await caughtLoad(page, `/api/patients/${GUID}?surname=Smith`)).toBe("caught");
  await caughtLoad(page, "/api/ok", "json", "Smith, John 1988-04-02 could not be saved");   // an alert carrying values: only its length and hash may be printed
  await page.evaluate(() => { const a = document.createElement("div"); a.setAttribute("role", "alert"); a.textContent = "Smith, John 1988-04-02 could not be saved"; document.getElementById("m")!.append(a); });
  throw new Error("deliberate control failure");
});

test("CONTROL network failure: the connection drops before any headers", async ({ page }) => {
  await page.goto(`${base}/page`);
  expect(await caughtLoad(page, "/api/drop")).toBe("caught");
  throw new Error("deliberate control failure");
});

test("CONTROL malformed 2xx: a 200 with unparsable JSON the page catches; an uncaught error with a planted name", async ({ page }) => {
  await page.goto(`${base}/page`);
  expect(await caughtLoad(page, "/api/malformed")).toBe("caught");
  await page.evaluate(() => { setTimeout(() => { throw new TypeError("Cannot read properties of undefined (reading 'Smith')"); }, 0); });
  await page.waitForTimeout(100);
  throw new Error("deliberate control failure");
});

test("CONTROL unreadable 2xx: headers arrive, the body never completes", async ({ page }) => {
  await page.goto(`${base}/page`);
  expect(await caughtLoad(page, "/api/unreadable", "text")).toBe("caught");
  throw new Error("deliberate control failure");
});

test("CONTROL cancellation and pending: one request cancelled on purpose, one still open at the failure", async ({ page }) => {
  await page.goto(`${base}/page`);
  await page.evaluate(async () => { const c = new AbortController(); const p = fetch("/api/never", { signal: c.signal }).catch(() => "aborted"); setTimeout(() => c.abort(), 100); return p; });
  await page.evaluate(() => { void fetch("/api/never").catch(() => undefined); });
  await page.waitForTimeout(200);
  throw new Error("deliberate control failure");
});

test("CONTROL standalone API contexts: request.newContext and the request fixture, a non-2xx and a dropped connection", async ({ request: fixture }) => {
  const api = await request.newContext();
  expect((await api.get(`${base}/api/patients/${GUID}?surname=Smith`)).status()).toBe(500);
  await fixture.get(`${base}/api/drop`).catch(() => undefined);
  await api.dispose();
  throw new Error("deliberate control failure");
});
