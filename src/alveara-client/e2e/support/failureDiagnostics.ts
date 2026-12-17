import { createHash } from "node:crypto";
import type { APIRequestContext, APIResponse, BrowserContext, Page, Request, TestInfo } from "@playwright/test";

// ALV-N028 R13, strengthened by Amendment A-H1 (owner approval 2026-12-15; independent review condition 2): failure-only diagnostics for a real-backend
// walkthrough (see realBackendTest.ts). Nothing is printed or attached for a passing test.
//
// What is recorded, per browser context ([ctxN]) and per API request context ([apiN]), with machine UTC times (they line up with the host's
// server-requests.jsonl, written by the chain host for a failed run):
//   #n ->  METHOD route              the request started (API requests; any other request only when it fails or answers >= 400)
//   #n <-  status type +ms           the response HEADERS arrived
//   #n ok  body complete +ms         the response BODY finished
//   #n XX  FAILED <net error> +ms (before|after headers)
//   pending                          requests started and neither finished nor failed when the test failed
//   client-state                     what the page showed at failure (alert texts: allowlisted, else length + hash) and "Failed to load resource" console
//                                    lines: a CAUGHT failure the application handled itself, which raises no page error
//   pageerror (uncaught)             an UNCAUGHT exception: its class and a fail-closed shape of the message, plus a hash to compare occurrences
// Every request carries the header X-Alv-Diag: <run>.<ctxN|apiN> (run = the runner's database suffix), which the host records, so a browser line and a
// server line can be matched by marker, method, route and time.
// Redaction (fail closed): a path segment is kept only when it is a lowercase word (api, patients, follow-ups), anything else is {x}; no query string,
// header, cookie, token, body or URL host is read or written; free text is kept only when it matches a strict allowlist, otherwise only its length and hash.

export const DIAG_HEADER = "x-alv-diag";
const RUN = ((process.env.E2E_DB_NAME ?? "").split("_").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16) || "local";
export const marker = (tag: string) => `${RUN}.${tag.replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 16)}`;

const WORD = /^[a-z]+(-[a-z]+)*$/;
export function routePattern(url: string): string {
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return "(unparsable url)";
  }
  return pathname.split("/").map((s) => (s === "" || WORD.test(s) ? s : "{x}")).join("/");
}

const hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 8);

/** An error/exception class name, or "Error" when it does not look like one. */
export function className(name: string | undefined): string {
  return name && /^[A-Za-z][A-Za-z0-9]{0,40}$/.test(name) ? name : "Error";
}

const PUNCT = /^[()[\]{}:;,.'"`=<>/\\|!?]$/;
/** The fail-closed shape of a free-text message: only lowercase words and punctuation survive; every other token becomes "…". */
export function messageShape(text: string): string {
  const shape = text.slice(0, 300).split(/(\s+|[()[\]{}:;,.'"`=<>/\\|!?])/)
    .map((t) => (t === "" || /^\s+$/.test(t) || PUNCT.test(t) || /^[a-z]{1,20}$/.test(t) ? t : "…")).join("");
  return `${shape.replace(/…(\s*…)+/g, "…").replace(/\s+/g, " ").trim().slice(0, 160)} (#${hash(text)})`;
}

/** Alert text is kept only when it is a short generic sentence (no digits, no capital after the first letter, so no names or values); else length + hash. */
export function alertText(text: string): string {
  const t = text.replace(/\s+/g, " ").trim();
  return /^[A-Z]?[a-z ,.'()-]{1,119}$/.test(t) && /[a-z]/.test(t) ? `"${t}"` : `(${t.length} chars, #${hash(t)})`;
}

/** Only the browser's own "Failed to load resource" wording, with its status or net error; any other console error is length + hash. */
export function consoleText(text: string): string {
  const m = /^Failed to load resource: (?:the server responded with a status of (\d{3})|(net::[A-Z_]+))/.exec(text);
  return m ? `Failed to load resource (${m[1] ? `status ${m[1]}` : m[2]})` : `(${text.length} chars, #${hash(text)})`;
}

const netError = (text: string | undefined) => (text && /^[A-Za-z_:.\- ]{1,60}$/.test(text) ? text : "error");
const now = () => new Date().toISOString().slice(11, 23);
const isApi = (url: string) => { try { return new URL(url).pathname.startsWith("/api/"); } catch { return false; } };

type Open = { n: number; t0: number; label: string; headers: boolean };
const API_METHODS = ["fetch", "get", "post", "put", "patch", "delete", "head"];

export class FailureDiagnostics {
  private readonly lines: string[] = [];
  private readonly open = new Map<Request, Open>();
  private readonly apiOpen = new Map<number, Open>();
  private readonly contexts = new Map<BrowserContext, string>();
  private readonly snapshotted = new Set<BrowserContext>();
  private seq = 0;
  private readonly label: string;
  private readonly max: number;

  constructor(label: string, max = 600) {
    this.label = label;
    this.max = max;
  }

  private push(line: string) {
    this.lines.push(`${now()} ${line}`);
    if (this.lines.length > this.max) this.lines.shift();
  }

  /** A boundary line, so lines kept from an earlier test of the same worker are told apart (the title is the spec's own text). */
  testStarted(title: string) {
    this.push(`--- test "${title.slice(0, 60)}"`);
  }

  /** Options for a new browser or API context: the caller's, plus the correlation header. */
  withMarker<T extends { extraHTTPHeaders?: Record<string, string> }>(options: T | undefined, tag: string): T {
    return { ...(options ?? ({} as T)), extraHTTPHeaders: { ...(options?.extraHTTPHeaders ?? {}), [DIAG_HEADER]: marker(tag) } };
  }

  /** Records the context's requests, responses, failures, console resource errors and uncaught page errors; wraps context.request. */
  attach(context: BrowserContext, tag: string) {
    const t = `[${tag}]`;
    this.contexts.set(context, tag);
    context.on("close", () => this.contexts.delete(context));
    context.on("request", (q) => {
      const n = ++this.seq;
      const label = `${q.method()} ${routePattern(q.url())}`;
      this.open.set(q, { n, t0: Date.now(), label, headers: false });
      if (isApi(q.url())) this.push(`${t} #${n} -> ${label}`);
    });
    context.on("response", (r) => {
      const o = this.open.get(r.request());
      if (!o) return;
      o.headers = true;
      if (isApi(r.url()) || r.status() >= 400) {
        if (!isApi(r.url())) this.push(`${t} #${o.n} -> ${o.label}`);
        this.push(`${t} #${o.n} <- ${r.status()} ${(r.headers()["content-type"] ?? "-").split(";")[0]} +${Date.now() - o.t0}ms (headers)`);
      }
    });
    context.on("requestfinished", (q) => {
      const o = this.open.get(q);
      this.open.delete(q);
      if (o && isApi(q.url())) this.push(`${t} #${o.n} ok body complete +${Date.now() - o.t0}ms`);
    });
    context.on("requestfailed", (q) => {
      const o = this.open.get(q);
      this.open.delete(q);
      if (!o) return;
      if (!isApi(q.url())) this.push(`${t} #${o.n} -> ${o.label}`);
      this.push(`${t} #${o.n} XX FAILED ${netError(q.failure()?.errorText)} +${Date.now() - o.t0}ms (${o.headers ? "after" : "before"} headers)`);
    });
    let pages = 0;
    const watch = (p: Page) => {
      const pt = `${t}[p${++pages}]`;
      p.on("pageerror", (e) => this.push(`${pt} pageerror (uncaught) ${className(e.name)}: ${messageShape(e.message)}`));
      p.on("console", (m) => { if (m.type() === "error") this.push(`${pt} client-state console error: ${consoleText(m.text())}`); });
    };
    context.on("page", watch);
    for (const p of context.pages()) watch(p);
    const api = context.request;
    Object.defineProperty(context, "request", { value: this.wrapApi(api, `${tag}.request`, marker(tag)), configurable: true });
  }

  /** Wraps an API request context: start, answer (status, type; Playwright reads the whole body before it resolves) or failure, with the marker header. */
  wrapApi(api: APIRequestContext, tag: string, mark = marker(tag)): APIRequestContext {
    const diag = this;
    return new Proxy(api, {
      get(target, prop) {
        const value = Reflect.get(target, prop, target);
        if (typeof value !== "function") return value;
        if (typeof prop !== "string" || !API_METHODS.includes(prop)) return value.bind(target);
        return async (urlOrRequest: string | Request, options?: { headers?: Record<string, string>; method?: string }) => {
          const n = ++diag.seq;
          const url = typeof urlOrRequest === "string" ? urlOrRequest : urlOrRequest.url();
          const method = (prop === "fetch" ? options?.method ?? (typeof urlOrRequest === "string" ? "GET" : urlOrRequest.method()) : prop).toUpperCase();
          const label = `${method} ${routePattern(new URL(url, "http://127.0.0.1").href)}`;
          const t0 = Date.now();
          diag.apiOpen.set(n, { n, t0, label, headers: false });
          diag.push(`[${tag}] #${n} -> ${label}`);
          try {
            const r: APIResponse = await value.call(target, urlOrRequest, { ...(options ?? {}), headers: { ...(options?.headers ?? {}), [DIAG_HEADER]: mark } });
            diag.push(`[${tag}] #${n} <- ${r.status()} ${(r.headers()["content-type"] ?? "-").split(";")[0]} +${Date.now() - t0}ms (headers and body)`);
            return r;
          } catch (e) {
            diag.push(`[${tag}] #${n} XX FAILED ${className((e as Error)?.name)} +${Date.now() - t0}ms`);
            throw e;
          } finally {
            diag.apiOpen.delete(n);
          }
        };
      },
    });
  }

  /** At a failure: what each open page of the context shows (alerts), within 2 s; once per context per test. */
  async snapshot(context: BrowserContext) {
    const tag = this.contexts.get(context);
    if (!tag || this.snapshotted.has(context)) return;
    this.snapshotted.add(context);
    let i = 0;
    for (const p of context.pages()) {
      i++;
      if (p.isClosed()) continue;
      const texts = await Promise.race([
        p.locator('[role="alert"]').allInnerTexts().catch((e: Error) => [`(could not read: ${className(e?.name)})`]),
        new Promise<string[]>((r) => setTimeout(() => r(["(timed out reading alerts)"]), 2000)),
      ]);
      const shown = texts.map((x) => (x.startsWith("(") && x.endsWith(")") && !x.includes(" chars, #") ? x : alertText(x)));
      this.push(`[${tag}][p${i}] client-state at failure: page ${routePattern(p.url())}; ${texts.length} alert(s)${texts.length ? ": " + shown.join(" | ") : ""}`);
    }
  }

  async snapshotAll() {
    for (const c of [...this.contexts.keys()]) await this.snapshot(c);
  }

  /** The recent lines and the pending requests for a test that did not end as expected, else null. Resets the per-test snapshot state. */
  failureText(testInfo: TestInfo): string | null {
    this.snapshotted.clear();
    if (testInfo.status === testInfo.expectedStatus) return null;
    const pending = [...this.open.values(), ...this.apiOpen.values()].sort((a, b) => a.n - b.n)
      .map((o) => `  pending #${o.n} ${o.label} for ${Date.now() - o.t0}ms (${o.headers ? "headers received, body not complete" : "no response headers"})`);
    return [`DIAGNOSTICS ${this.label} run ${RUN} for failed test "${testInfo.title.slice(0, 60)}" (${this.lines.length} lines, ${pending.length} pending)`,
      ...this.lines, ...pending].join("\n");
  }
}
