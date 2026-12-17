import { test as plain, expect } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ChainScanner, failureOf, watchNewContexts } from "../harness";
import { summarize } from "../../../../scripts/chain/ChainScan.mjs";

// ALV-N028 U-137 controls (owner orders 2026-12-15): the real ChainScanner against a local 127.0.0.1 server that can send response headers and hold
// the body back (page.route cannot). Two overlapping polls keep requests in flight at every moment, as the chain's open pages do. Each step's set of
// reads is closed when end() starts: a late response belongs to the next step, a body in the closed set that never finishes still fails 14.e, and
// responses after the last step are checked by close(). Bodies are fabricated; nothing in the chain, the API or the database is touched.

const STACK = "System.InvalidOperationException: x\n   at Alveara.Api.Foo.Bar() in C:\\src\\Foo.cs:line 9";
type Verdict = Awaited<ReturnType<ChainScanner["end"]>>;

function startServer() {
  const served = { readable: 0 };
  const held: ServerResponse[] = [];
  const server: Server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const u = new URL(req.url ?? "/", "http://x");
    served.readable++;                                                             // every response here is text/html or JSON: all readable
    if (u.pathname === "/api/early-late-headers") {                              // sent in the last step, headers only during the final drain
      setTimeout(() => { res.writeHead(500, { "content-type": "text/plain" }); res.end(STACK); }, 1500);
      return;
    }
    if (u.pathname === "/api/late-headers") {                                    // headers only after 400 ms: they arrive during the final drain
      setTimeout(() => { res.writeHead(500, { "content-type": "text/plain" }); res.end(STACK); }, 400);
      return;
    }
    if (u.pathname === "/") { res.writeHead(200, { "content-type": "text/html" }); res.end("<html><body><main>Control</main></body></html>"); return; }
    res.writeHead(u.pathname === "/api/late-bad" ? 500 : 200, { "content-type": u.pathname === "/api/late-bad" ? "text/plain" : "application/json" });
    res.flushHeaders();                                                            // headers now; body later (or never)
    const after = (ms: number, body: string) => setTimeout(() => res.end(body), ms);
    if (u.pathname === "/api/poll") return after(400, '{"poll":true}');
    if (u.pathname === "/api/hold") return after(2000, '{"hold":true}');        // keeps the closed set draining for 2 s
    if (u.pathname === "/api/slow") return after(3300, '{"slow":true}');        // over the 14.f budget
    if (u.pathname === "/api/late") return after(300, '{"late":true}');
    if (u.pathname === "/api/late-bad") return after(300, STACK);
    if (u.pathname === "/api/hang") { res.write('{"hang":'); held.push(res); return; }
    res.end("{}");
  });
  return new Promise<{ server: Server; origin: string; served: typeof served; held: ServerResponse[] }>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve({ server, origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, served, held })));
}

async function withScanner(browser: Browser, body: (s: ChainScanner, page: Page, origin: string) => Promise<void>) {
  const out = mkdtempSync(path.join(tmpdir(), "scan-drain-control-"));
  const srv = await startServer();
  try {
    const scanner = new ChainScanner(out);
    watchNewContexts(browser, scanner);
    const context = await browser.newContext();
    const page = await context.newPage();
    await body(scanner, page, srv.origin);
    const stopPolls = page.evaluate(() => { (window as unknown as { stop: () => void }).stop?.(); });
    await stopPolls;
    const records = readFileSync(path.join(out, "scan-14ef.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as Verdict);
    await context.close();
    return { records, served: srv.served.readable };
  } finally {
    for (const r of srv.held.splice(0)) r.destroy();
    srv.server.closeAllConnections();
    srv.server.close();
    rmSync(out, { recursive: true, force: true });
  }
}

const startPolls = (page: Page) => page.evaluate(() => {
  const ids: number[] = [];
  for (const off of [0, 125]) setTimeout(() => ids.push(window.setInterval(() => { void fetch("/api/poll").then((r) => r.text()); }, 250)), off);
  (window as unknown as { stop: () => void }).stop = () => ids.forEach((i) => clearInterval(i));
});
const fire = (page: Page, p: string) => page.evaluate((x) => { void fetch(x).then((r) => r.text()).catch(() => undefined); }, p);
const unexplained = (v: Verdict) => v.violations14e.filter((x) => x.kind === "unread_body").map((x) => x.where);
const summary = (v: Verdict) => ({ title: v.title, scanned: v.responsesScanned, unread: v.unreadBodies, e: v.violations14e.map((x) => `${x.kind} ${x.where}`), f: v.overBudget.map((o) => `${o.path} ${o.ms}`) });

plain("late responses during the drain belong to the next step: scanned once, 14.e and 14.f still caught, counts reconcile", async ({ browser }) => {
  plain.setTimeout(90_000);
  const { records, served } = await withScanner(browser, async (scanner, page, origin) => {
    await page.goto(`${origin}/`);
    scanner.begin("[CTRL.0001] step one");
    await startPolls(page);
    await new Promise((r) => setTimeout(r, 1000));
    await fire(page, "/api/hold");                       // in step one's closed set: the drain lasts about 2 s
    await fire(page, "/api/slow");                       // in step one's closed set, finishes later: its timing must still reach 14.f
    await new Promise((r) => setTimeout(r, 100));
    const ending = scanner.end();
    await new Promise((r) => setTimeout(r, 200));
    await fire(page, "/api/late");                       // arrives during step one's drain
    await fire(page, "/api/late-bad");                   // arrives during the drain and carries a stack trace
    const one = await ending;
    scanner.begin("[CTRL.0002] step two");
    await new Promise((r) => setTimeout(r, 4000));       // the slow body finishes; polls continue
    await page.evaluate(() => (window as unknown as { stop: () => void }).stop());
    await new Promise((r) => setTimeout(r, 600));
    const two = await scanner.end();
    console.log(JSON.stringify({ one: summary(one), two: summary(two) }));
    expect(unexplained(one)).toEqual([]);
    expect(one.violations14e).toEqual([]);
    expect(two.violations14e.map((x) => `${x.kind} ${x.where}`)).toEqual(["stack_trace 500 GET /api/late-bad"]);
  });
  const total = records.reduce((n, r) => n + r.responsesScanned + r.unreadBodies, 0);
  console.log(JSON.stringify({ served, records: records.map(summary), total }));
  expect(records).toHaveLength(2);
  expect(total).toBe(served);                                                    // every readable response recorded exactly once across steps
  expect(records.flatMap((r) => r.overBudget.map((o) => o.path))).toEqual(["/api/slow"]);
});

plain("a body in the closed set that never finishes is unexplained and fails 14.e", async ({ browser }) => {
  plain.setTimeout(90_000);
  await withScanner(browser, async (scanner, page, origin) => {
    await page.goto(`${origin}/`);
    scanner.begin("[CTRL.0003] hang");
    await startPolls(page);
    await fire(page, "/api/hang");                        // starts before end(): in the closed set
    await new Promise((r) => setTimeout(r, 500));
    const started = Date.now();
    const v = await scanner.end();
    console.log(JSON.stringify({ drainMs: Date.now() - started, v: summary(v) }));
    expect(unexplained(v)).toEqual(["200 GET /api/hang"]);
    expect(failureOf(v)).toMatch(/14\.e unread_body at 200 GET \/api\/hang/);
  });
});

plain("a response after the last step is still checked by close()", async ({ browser }) => {
  plain.setTimeout(90_000);
  const { records } = await withScanner(browser, async (scanner, page, origin) => {
    await page.goto(`${origin}/`);
    scanner.begin("[CTRL.0004] last step");
    await page.evaluate(() => fetch("/api/late").then((r) => r.text()));
    await scanner.end();
    await fire(page, "/api/late-bad");                    // after the last step, still in flight when close() runs
    await new Promise((r) => setTimeout(r, 50));
    await scanner.close();
  });
  console.log(JSON.stringify(records.map(summary)));
  expect(records).toHaveLength(2);
  expect(records[1].title).toBe("(after the last step)");
  expect(records[1].violations14e.map((x) => `${x.kind} ${x.where}`)).toEqual(["stack_trace 500 GET /api/late-bad"]);
});

plain("teardown cutoff: a request sent before close() whose headers arrive during the final drain is checked, and the run summary fails", async ({ browser }) => {
  plain.setTimeout(90_000);
  const { records } = await withScanner(browser, async (scanner, page, origin) => {
    await page.goto(`${origin}/`);
    scanner.begin("[CTRL.0005] last step");
    await page.evaluate(() => fetch("/api/late").then((r) => r.text()));
    await scanner.end();
    await fire(page, "/api/late-headers");                // underway at the cutoff: no headers yet
    await new Promise((r) => setTimeout(r, 50));
    await scanner.close();
  });
  console.log(JSON.stringify(records.map(summary)));
  expect(records).toHaveLength(2);
  expect(records[0].violations14e).toEqual([]);
  expect(records[1].title).toBe("(after the last step)");
  expect(records[1].violations14e.map((x) => `${x.kind} ${x.where}`)).toEqual(["stack_trace 500 GET /api/late-headers"]);
  const run = summarize(records, ["[CTRL.0005] last step"]);
  console.log(JSON.stringify(run.scan14e));
  expect(run.scan14e.passed).toBe(false);
});

plain("an unresolved read from an earlier step does not use up the next step's drain", async ({ browser }) => {
  plain.setTimeout(90_000);
  await withScanner(browser, async (scanner, page, origin) => {
    await page.goto(`${origin}/`);
    scanner.begin("[CTRL.0006] hang");
    await fire(page, "/api/hang");
    await new Promise((r) => setTimeout(r, 300));
    const a = await scanner.end();
    expect(unexplained(a)).toEqual(["200 GET /api/hang"]);
    scanner.begin("[CTRL.0007] next");
    await page.evaluate(() => fetch("/api/late").then((r) => r.text()));
    const started = Date.now();
    const b = await scanner.end();
    const drainMs = Date.now() - started;
    console.log(JSON.stringify({ drainMs, a: summary(a), b: summary(b) }));
    expect(b.violations14e).toEqual([]);
    expect(drainMs).toBeLessThan(2000);                  // the hang still open from CTRL.0006 is not waited for again
  });
});

plain("teardown cutoff: a request sent before the last step's end(), headers during the final drain, is checked exactly once and the run fails", async ({ browser }) => {
  plain.setTimeout(90_000);
  const { records } = await withScanner(browser, async (scanner, page, origin) => {
    await page.goto(`${origin}/`);
    scanner.begin("[CTRL.0008] last step");
    await fire(page, "/api/early-late-headers");          // sent in the step; no headers until about 1.5 s later
    await new Promise((r) => setTimeout(r, 100));
    await scanner.end();                                   // the step's own drain does not wait for headers
    await new Promise((r) => setTimeout(r, 200));
    await scanner.close();                                 // headers arrive about 1.2 s into the final drain
  });
  console.log(JSON.stringify(records.map(summary)));
  const hits = records.flatMap((r, i) => r.violations14e.filter((x) => x.where.endsWith("/api/early-late-headers")).map((x) => `${i} ${x.kind} ${x.where}`));
  expect(records).toHaveLength(2);
  expect(records[1].title).toBe("(after the last step)");
  expect(hits).toEqual(["1 stack_trace 500 GET /api/early-late-headers"]);
  const run = summarize(records, ["[CTRL.0008] last step"]);
  console.log(JSON.stringify(run.scan14e));
  expect(run.scan14e.passed).toBe(false);
});
