import { test as base, expect } from "@playwright/test";
import type { Browser, BrowserContext, Page, Request, Response } from "@playwright/test";
import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { classifyUnread, errorCodeOf, serverErrorCodes, isInteractive, patientNamesIn, safePath, shownCodes, stepVerdict, textHits, urlNameHits } from "../../../scripts/chain/ChainScan.mjs";
import type { Timing, Unread, Violation } from "../../../scripts/chain/ChainScan.mjs";

/**
 * ALV-N028 preflight G9 (readiness review R01, item 2): the chain's cross-cutting checks 14.e and 14.f, on every step of every stage.
 * Every chain spec imports `test` from here instead of "@playwright/test". A worker fixture wraps browser.newContext, so every context a step or a
 * support helper opens (and Playwright's own page fixture) is watched; a test fixture closes each step:
 *   14.e  every response body the browser receives is scanned for stack traces and SQL errors; every URL the browser requests is checked for a patient
 *         name (names learned from the API's own patient JSON); every page's text is scanned (after each navigation and at the end of the step) for stack
 *         traces, SQL errors and error codes shown verbatim - any code in the server's catalogue (read from its source at start-up, U-129 follow-up) or
 *         learned from an API refusal. A refusal code returned by the API is expected behaviour and is not a violation; showing it on the page is.
 *   14.f  every interactive request (documents, fetch/XHR to /api) is timed; over 3 s fails unless ChainScan.LONG_OPERATIONS allows it with a reason.
 * The rules are scripts/chain/ChainScan.mjs (unit-tested). Each step's record is appended to CHAIN_OUT/scan-14ef.jsonl (no names, no queries, no tokens);
 * a violation fails the step. The runner turns the records into the runner steps SCAN-14E and TIMING-14F.
 * Activity outside a step (a beforeAll or afterAll) belongs to the next step; after the run's last step it is recorded as "(after the last step)" and still counts.
 */

type Observation = { title: string; responsesScanned: number; pagesScanned: number; unread: Unread[]; violations: Violation[]; timings: Timing[] };
const fresh = (title: string): Observation => ({ title, responsesScanned: 0, pagesScanned: 0, unread: [], violations: [], timings: [] });

const READABLE = /^(application\/(json|problem\+json)|text\/(html|plain))/i;
const PAGE_SETTLE_MS = 300;
const DRAIN_LIMIT_MS = 10_000;
const SIZE_WAIT_MS = 1_000;

export class ChainScanner {
  readonly names = new Set<string>();
  readonly codes = new Set<string>();
  private obs = fresh("(before the first step)");
  // U-137: what is pending, by the step it belongs to, so a step drains only its own work (an unresolved read of an earlier step cannot use up a
  // later step's drain), and the requests underway (sent, no response headers yet) for the teardown cutoff in close()
  private readonly pending = new Map<Promise<unknown>, Observation>();
  private readonly underway = new Map<Request, { obs: Observation; done: Promise<void>; settle: () => void }>();
  private cutoff: Observation | null = null;                                    // set while close() drains: the final record
  private cutoffRequests = new Set<Request>();                                  // the finite set underway at the cutoff, whichever step sent them
  // G9 readiness R02 item 2: the reads in flight (so one still unfinished at the end of the step is classified, not just counted), each page's main-frame
  // navigation count, and the count a request was made under (a later navigation is why the browser discarded its body)
  // U-137: each read belongs to the step that was open when its response arrived. end() closes that set before draining it, so background polling cannot
  // keep a step's drain open, and a response that arrives during the drain belongs to (and is scanned under) the next step.
  private readonly reading = new Map<Promise<unknown>, { res: Response; obs: Observation }>();
  private readonly navigations = new WeakMap<Page, number>();
  private readonly madeAt = new WeakMap<Request, number>();
  private readonly stepOf = new WeakMap<Request, Observation>();               // U-137: the step a response was assigned to, so its timing joins that step
  private readonly classified = new WeakSet<Response>();                        // a response is recorded once: scanned or unread, never both or twice
  private readonly pages = new Set<Page>();
  private readonly out: string;

  constructor(outDir: string) { this.out = path.join(outDir, "scan-14ef.jsonl"); mkdirSync(outDir, { recursive: true }); }

  // URLs the browser requested in this step, held in memory only and checked at the end of the step against every name known by then (a name can be
  // learned from a response body that is read after the request carrying it was sent: the self-test found that race)
  private urls: { method: string; url: string }[] = [];

  private flag(kind: string, where: string, obs: Observation = this.obs) {
    if (!obs.violations.some((v) => v.kind === kind && v.where === where)) obs.violations.push({ kind, where });
  }
  private track<T>(p: Promise<T>, obs: Observation) { this.pending.set(p, obs); void p.finally(() => this.pending.delete(p)); }
  private settled(r: Request) { const u = this.underway.get(r); if (u) { this.underway.delete(r); u.settle(); } }

  watch(context: BrowserContext) {
    context.on("request", (r) => this.onRequest(r));
    context.on("requestfinished", (r) => { this.settled(r); this.onFinished(r); });
    context.on("requestfailed", (r) => this.settled(r));
    context.on("response", (r) => {
      // the step open when the response arrived; during the teardown drain, a request sent before the cutoff stays with the final record
      const obs = this.cutoff !== null && this.cutoffRequests.has(r.request()) ? this.cutoff : this.obs;
      this.settled(r.request());
      this.stepOf.set(r.request(), obs);
      const p = this.onResponse(r, obs);
      this.reading.set(p, { res: r, obs });
      void p.finally(() => this.reading.delete(p));
      this.track(p, obs);
    });
    context.on("page", (p) => this.watchPage(p));
    for (const p of context.pages()) this.watchPage(p);
  }

  private watchPage(page: Page) {
    if (this.pages.has(page)) return;
    this.pages.add(page);
    page.on("close", () => this.pages.delete(page));
    page.on("framenavigated", (frame) => {
      if (frame !== page.mainFrame()) return;
      this.navigations.set(page, (this.navigations.get(page) ?? 0) + 1);
      const obs = this.obs;
      this.track(new Promise((resolve) => setTimeout(resolve, PAGE_SETTLE_MS)).then(() => this.scanPage(page, obs)), obs);
    });
  }

  private pageOf(r: Request): Page | null {
    try { return r.frame().page(); }
    catch (e) { if (e instanceof Error && /service worker|frame/i.test(e.message)) return null; throw e; }   // a service-worker request has no frame
  }

  /** Records why a body was not read (explained classes are counted; "unexplained" fails 14.e). Never logs the body, query or a name. */
  private async unread(res: Response, obs: Observation) {
    if (this.classified.has(res)) return;
    this.classified.add(res);
    const req = res.request();
    const page = this.pageOf(req);
    const facts = {
      failed: req.failure() !== null,
      pageClosed: page === null ? false : page.isClosed(),
      navigatedSince: page !== null && (this.navigations.get(page) ?? 0) > (this.madeAt.get(req) ?? 0),
      bodySize: null as number | null,
    };
    // the body size only when nothing else explains it: request.sizes() waits for the request to finish, and a dropped one never does (the R02
    // self-test hung on it), so the wait is capped and no answer means "unknown" - which classifies as unexplained
    if (!facts.failed && !facts.pageClosed && !facts.navigatedSince)
      facts.bodySize = await Promise.race([req.sizes().then((z) => z.responseBodySize, () => null), new Promise<null>((r) => setTimeout(() => r(null), SIZE_WAIT_MS))]);
    const cls = classifyUnread(facts);
    obs.unread.push({ cls, method: req.method(), path: safePath(res.url()), status: res.status() });
  }

  private onRequest(r: Request) {
    let settle = () => {};
    const done = new Promise<void>((resolve) => { settle = resolve; });
    this.underway.set(r, { obs: this.obs, done, settle });
    const page = this.pageOf(r);
    if (page) this.madeAt.set(r, this.navigations.get(page) ?? 0);
    // what a user, a browser history or a proxy log sees: page navigations and API calls. Dev-server module paths are build artefacts (run 68: a Vite
    // module path "react_jsx-dev-runtime" matched the patient "Dev" Dalton), not product URLs.
    if (isInteractive(r.resourceType(), r.url())) this.urls.push({ method: r.method(), url: r.url() });
    const body = r.postData();
    if (body && safePath(r.url()).startsWith("/api/")) {
      try { patientNamesIn(JSON.parse(body), this.names); }
      catch (e) { if (!(e instanceof SyntaxError)) throw e; }   // a non-JSON body (a file upload, a form) holds no patient JSON to learn from
    }
  }

  private onFinished(r: Request) {
    if (!isInteractive(r.resourceType(), r.url())) return;
    const t = r.timing();
    if (t.responseEnd >= 0) (this.stepOf.get(r) ?? this.obs).timings.push({ method: r.method(), url: r.url(), ms: t.responseEnd });
  }

  private async onResponse(res: Response, obs: Observation) {
    const status = res.status();
    if (status >= 300 && status < 400) return;
    const type = res.headers()["content-type"] ?? "";
    if (!READABLE.test(type)) return;
    let text: string;
    try { text = await res.text(); }
    catch (e) {
      if (!(e instanceof Error)) throw e;
      await this.unread(res, obs);
      return;
    }
    if (this.classified.has(res)) return;                                       // already recorded as unread when its step ended
    this.classified.add(res);
    obs.responsesScanned++;
    for (const kind of textHits(text)) this.flag(kind, `${status} ${res.request().method()} ${safePath(res.url())}`, obs);
    if (!safePath(res.url()).startsWith("/api/") || !/json/i.test(type)) return;
    if (status >= 400) { const code = errorCodeOf(text); if (code) this.codes.add(code); }
    try { patientNamesIn(JSON.parse(text), this.names); }
    catch (e) { if (!(e instanceof SyntaxError)) throw e; }   // an empty 204-style body declared as JSON: nothing to learn
  }

  async scanPage(page: Page, obs: Observation = this.obs) {
    if (page.isClosed()) return;
    let text: string;
    try { text = await page.evaluate(() => document.body?.innerText ?? ""); }
    catch (e) {
      // the page navigated or closed between the event and the read; the next navigation or the end-of-step scan reads it again
      if (page.isClosed() || /Execution context was destroyed|Target (page, context or browser )?(has been )?closed|navigat/i.test((e as Error).message)) return;
      throw e;
    }
    obs.pagesScanned++;
    const where = `page ${safePath(page.url())}`;
    for (const kind of textHits(text)) this.flag(kind, where, obs);
    for (const code of shownCodes(text, this.codes)) this.flag(`raw_error_code:${code}`, where, obs);
  }

  begin(title: string) { this.obs.title = title; }

  /** Ends the current step: waits for its pending reads, scans the open pages, records the verdict and starts the next observation. */
  async end(final = false): Promise<ReturnType<typeof stepVerdict>> {
    // U-137: close the step first. Everything pending now (its reads and page-settle scans) is a finite set; anything that arrives from here on is
    // recorded under the next observation, so open pages that keep polling can no longer hold this drain open until the limit.
    // At teardown (final) the cutoff is explicit: requests already underway when close() starts belong to the final record even when their headers
    // arrive during the drain and whichever step sent them, so their reads join this drain; requests sent after the cutoff are not checked.
    const obs = this.obs;
    const urls = this.urls;
    if (final) { this.cutoff = obs; this.cutoffRequests = new Set(this.underway.keys()); }
    this.obs = fresh("(after the last step)");
    this.urls = [];
    const own = () => [
      ...[...this.pending].filter(([, o]) => o === obs).map(([p]) => p),
      ...(final ? [...this.cutoffRequests].flatMap((r) => { const u = this.underway.get(r); return u ? [u.done] : []; }) : []),
    ];
    const deadline = Date.now() + DRAIN_LIMIT_MS;
    try {
      for (let work = own(); work.length > 0 && Date.now() < deadline; work = own())
        await Promise.race([Promise.allSettled(work), new Promise((r) => setTimeout(r, 250))]);
    } finally { if (final) { this.cutoff = null; this.cutoffRequests = new Set(); } }
    // still unfinished reads of this step: classified (unexplained fails 14.e), never silently counted as scanned; a later step's reads stay in flight
    for (const [p, r] of [...this.reading]) if (r.obs === obs) { await this.unread(r.res, obs); this.reading.delete(p); }
    for (const p of [...this.pages]) await this.scanPage(p, obs);
    for (const { method, url } of urls) for (const part of urlNameHits(url, this.names)) this.flag(`patient_name_in_url:${part}`, `${method} ${safePath(url)}`, obs);
    const verdict = stepVerdict(obs);
    appendFileSync(this.out, JSON.stringify(verdict) + "\n", "utf8");
    return verdict;
  }

  /** Worker teardown: whatever happened after the last step is recorded too (only when something was seen). */
  async close() {
    // U-137: reads and requests underway after the last step are drained and checked too
    const inFlight = [...this.reading.values()].some((r) => r.obs === this.obs) || this.underway.size > 0;
    if (inFlight || this.obs.responsesScanned + this.obs.pagesScanned + this.obs.unread.length + this.obs.violations.length + this.obs.timings.length > 0) await this.end(true);
  }
}

/** U-129 follow-up: the server's error-code catalogue, so 14.e catches a raw code on a page even when no API refusal carried it earlier (deterministic). */
export const MIN_CATALOGUE = 100;
export async function seedServerCodes(scanner: ChainScanner, apiDir = process.env.CHAIN_API_SOURCE ?? path.resolve("..", "Alveara.Api")) {
  const codes = await serverErrorCodes(apiDir);
  if (codes.size < MIN_CATALOGUE) throw new Error(`14.e: the server error-code catalogue from ${apiDir} has ${codes.size} codes; expected at least ${MIN_CATALOGUE}`);
  for (const c of codes) scanner.codes.add(c);
  return codes.size;
}

export function failureOf(v: ReturnType<typeof stepVerdict>): string | null {
  const lines = [
    ...v.violations14e.map((x) => `14.e ${x.kind} at ${x.where}`),
    ...v.overBudget.map((o) => `14.f ${o.method} ${o.path} took ${o.ms} ms (budget 3000 ms)`),
  ];
  return lines.length ? lines.join("\n") : null;
}

export function watchNewContexts(browser: Browser, scanner: ChainScanner) {
  const original = browser.newContext.bind(browser);
  browser.newContext = (async (...args: Parameters<Browser["newContext"]>) => {
    const context = await original(...args);
    scanner.watch(context);
    return context;
  }) as Browser["newContext"];
}

export const test = base.extend<{ chainScanStep: void }, { chainScanner: ChainScanner }>({
  chainScanner: [async ({ browser }, use) => {
    const scanner = new ChainScanner(process.env.CHAIN_OUT ?? "chain-output");
    await seedServerCodes(scanner);
    watchNewContexts(browser, scanner);
    await use(scanner);
    await scanner.close();
  }, { scope: "worker", auto: true }],
  // depends on Playwright's context fixture so that it ends BEFORE that context closes (fixtures tear down in reverse order): otherwise a step using the
  // page fixture loses its last response bodies ("Test ended", found by the self-test)
  chainScanStep: [async ({ chainScanner, context }, use, testInfo) => {
    void context;
    chainScanner.begin(testInfo.title);
    await use();
    const failure = failureOf(await chainScanner.end());
    if (failure) throw new Error(`cross-cutting check failed (R05 14.e / 14.f):\n${failure}`);
  }, { auto: true }],
});

export { expect };
