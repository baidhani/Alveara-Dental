// ALV-N028 preflight G9 (readiness review R01, item 2): the chain's two cross-cutting obligations from R05 section 6.2.
//   14.e  "No stack trace, SQL error, patient name in a URL or raw error code" - automated scan of every response and page in every stage.
//   14.f  "Anything slower than 3 seconds" - per-step timing budget recorded and asserted.
//
// Pure rules (unit-tested in tests/stabilization/chain-scan.test.mjs); src/alveara-client/chain/harness.ts feeds them from the browser, and the runner
// summarizes the per-step records with --summarize into the runner steps SCAN-14E and TIMING-14F (the manifest's S00.0100 and S00.0110 require them).
//
// What counts, and what does not:
//   - An API refusal that returns an error code (403 permission_denied, 404 patient_not_found, ...) is EXPECTED behaviour, not a violation. Showing that
//     code verbatim in the page text is the violation (14.e "raw error code").
//   - A stack trace or SQL error text is a violation in ANY response body the browser received and in any page text, whatever the status.
//   - A patient name in a URL is checked on the requests the BROWSER makes to the product (page navigations, fetch/XHR to /api) - what a user, a proxy log or
//     a browser history sees. Dev-server module and asset paths are not product URLs (run 68 false positive: a Vite module path matched a patient's name).
//     The test code's own direct API calls (page.request) are not the product's URLs and are not scanned.
//   - 14.f times the browser's interactive requests (documents, fetch/XHR) from request start to response end. A deliberate long operation (a backup,
//     an export package, a report or PDF render) is allowed only when it matches LONG_OPERATIONS, each with its reason; everything else over 3 s fails.
//     Vite dev-server module and asset requests are not timed: production serves a built bundle, the dev server's first compile is a harness artefact.
// Evidence holds no patient names, no query strings and no tokens: only paths with the query removed and the kind of each hit.

export const BUDGET_MS = 3000;

/** Deliberate long operations: [method, path pattern, reason]. Additions need a reason; the list is evidence. */
export const LONG_OPERATIONS = [];

const STACK = [
  /\bat [\w.$<>`]+\s*\([^)\n]*:\d+(?::\d+)?\)/,                 // JavaScript / Node stack frames
  /^\s+at [A-Z][\w.`<>]+\.[\w<>`|]+\(.*\)( in .+:line \d+)?$/m,  // .NET stack frames
  /\bSystem\.[A-Z]\w*(?:\.[A-Z]\w*)*Exception\b/,
  /\bMicrosoft\.[A-Z]\w*(?:\.[A-Z]\w*)*Exception\b/,
  /"stackTrace"\s*:|\bStackTrace\b:/,
];
const SQL = [
  /\bSqlException\b/, /Microsoft\.Data\.SqlClient/, /Invalid object name '/, /Incorrect syntax near/i, /Violation of (?:PRIMARY|UNIQUE) KEY constraint/i,
  /The (?:INSERT|UPDATE|DELETE) statement conflicted with/i, /was deadlocked on lock resources/i, /Cannot insert (?:duplicate key|the value NULL)/i,
];
const ERROR_CODE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/;

/** Stack-trace and SQL-error hits in a text (a response body or the page's text): ["stack_trace" | "sql_error", ...]. */
export function textHits(text) {
  const t = String(text ?? "");
  const hits = [];
  if (STACK.some((r) => r.test(t))) hits.push("stack_trace");
  if (SQL.some((r) => r.test(t))) hits.push("sql_error");
  return hits;
}

/** The API error code a refusal carried ({ error: "patient_not_found" }), or null. Only snake_case codes count. */
export function errorCodeOf(body) {
  let j = body;
  if (typeof body === "string") { try { j = JSON.parse(body); } catch { return null; } }
  const c = j && typeof j === "object" ? j.error ?? j.code : null;
  return typeof c === "string" && ERROR_CODE.test(c) ? c : null;
}

/** Patient names learned from a JSON value: every object with firstName and lastName (and preferredName). Tokens of 3+ letters, lowercase. */
export function patientNamesIn(value, into = new Set()) {
  const walk = (v, depth) => {
    if (depth > 8 || v === null || typeof v !== "object") return;
    if (Array.isArray(v)) { for (const x of v) walk(x, depth + 1); return; }
    if (typeof v.firstName === "string" && typeof v.lastName === "string")
      for (const n of [v.firstName, v.lastName, v.preferredName]) for (const tok of String(n ?? "").toLowerCase().split(/[^\p{L}]+/u)) if (tok.length >= 3) into.add(tok);
    for (const k of Object.keys(v)) walk(v[k], depth + 1);
  };
  walk(value, 0);
  return into;
}

/** Percent-decoded text; an undecodable sequence (a stray '%') is checked as it stands, which is the stricter reading. */
function decoded(s) {
  try { return decodeURIComponent(s); }
  catch (e) { if (e instanceof URIError) return s; throw e; }
}

/** Which part of a URL names a patient: [] or e.g. ["query:q", "path"]. The values themselves are never returned. */
export function urlNameHits(url, names) {
  if (!names || names.size === 0) return [];
  let u;
  try { u = new URL(url); } catch { return []; }
  const has = (s) => { const words = String(s).toLowerCase().split(/[^\p{L}]+/u); return words.some((w) => names.has(w)); };
  const hits = [];
  if (has(decoded(u.pathname))) hits.push("path");
  for (const [k, v] of u.searchParams) if (has(v)) hits.push(`query:${k}`);   // URLSearchParams has already decoded the values
  if (u.hash && has(decoded(u.hash))) hits.push("fragment");
  return [...new Set(hits)];
}

/** Codes from API refusals that the page shows verbatim. */
export function shownCodes(pageText, codes) {
  const t = String(pageText ?? "");
  return [...codes].filter((c) => new RegExp(`(^|[^a-z0-9_])${c}($|[^a-z0-9_])`).test(t)).sort();
}

/**
 * U-129 follow-up (owner 2026-12-13): 14.e must catch a raw error code on a page whether or not the API returned that code earlier in the run. The catalogue is
 * every code the server can send, read from its source at the start of the run: XxxException("code", ...), error = "code", ("code", "Message ...") pairs and
 * failure/code assignments. Deterministic for a given tree; codes learned from API refusals during the run are added to it.
 */
const CODE = "[a-z][a-z0-9]*(?:_[a-z0-9]+)+";
const CODE_PATTERNS = [
  new RegExp(`Exception\\(\\s*"(${CODE})"`, "g"),
  new RegExp(`\\berror\\s*=\\s*"(${CODE})"`, "g"),
  new RegExp(`\\(\\s*"(${CODE})"\\s*,\\s*"[A-Z]`, "g"),
  new RegExp(`\\b(?:failure|failureCode|code|Code)\\s*=\\s*"(${CODE})"`, "g"),
];
export function errorCodesInSource(text) {
  const out = new Set();
  for (const r of CODE_PATTERNS) for (const m of String(text ?? "").matchAll(r)) out.add(m[1]);
  return out;
}
export async function serverErrorCodes(apiDir) {
  const { readdirSync, readFileSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const codes = new Set();
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) { if (!/^(bin|obj|Migrations)$/.test(name)) walk(full); }
      else if (name.endsWith(".cs")) for (const c of errorCodesInSource(readFileSync(full, "utf8"))) codes.add(c);
    }
  };
  walk(apiDir);
  return codes;
}

/** The URL with its query and fragment removed: what evidence may hold. */
export const safePath = (url) => { try { return new URL(url).pathname; } catch { return "(unparsable)"; } };

/** Is this request timed by 14.f? Documents, and fetch/XHR to the API. */
export function isInteractive(resourceType, url) {
  if (resourceType === "document") return true;
  if (resourceType !== "fetch" && resourceType !== "xhr") return false;
  return safePath(url).startsWith("/api/");
}

/** The LONG_OPERATIONS entry that allows this request, or null. */
export function longOperation(method, url, list = LONG_OPERATIONS) {
  const p = safePath(url);
  return list.find(([m, re]) => m === method && re.test(p)) ?? null;
}

/** One step's verdict from what the harness observed. Pure. */
/**
 * G9 readiness R02 item 2: why a response body the scanner wanted could not be read. Explained classes are recorded and counted; "unexplained" fails 14.e, so a
 * completed, readable response is never silently counted as scanned. Facts come from the browser: the request failed (net error, abort), the page that made it was
 * closed or navigated after the request (the browser discards the body), or the body was empty (bodySize 0, for example a 5xx from the dev proxy while the API
 * is stopped). A read still unfinished at the end of the step is unexplained unless one of those facts holds.
 */
export const UNREAD_CLASSES = ["request_failed", "page_closed", "discarded_by_navigation", "empty_body", "unexplained"];
export function classifyUnread({ failed = false, pageClosed = false, navigatedSince = false, bodySize = null } = {}) {
  if (failed) return "request_failed";
  if (pageClosed) return "page_closed";
  if (navigatedSince) return "discarded_by_navigation";
  if (bodySize === 0) return "empty_body";
  return "unexplained";
}

export function stepVerdict(obs, { budgetMs = BUDGET_MS, longOps = LONG_OPERATIONS } = {}) {
  const violations14e = [...(obs.violations ?? [])];
  const timed = obs.timings ?? [];
  const over = [];
  const allowed = [];
  for (const t of timed) {
    if (!(t.ms > budgetMs)) continue;
    const lo = longOperation(t.method, t.url, longOps);
    (lo ? allowed : over).push({ method: t.method, path: safePath(t.url), ms: Math.round(t.ms), ...(lo ? { reason: lo[2] } : {}) });
  }
  const unread = obs.unread ?? [];                                   // [{ cls, method, path, status }]
  const unreadByClass = Object.fromEntries(UNREAD_CLASSES.map((c) => [c, unread.filter((u) => u.cls === c).length]));
  for (const u of unread) if (u.cls === "unexplained") violations14e.push({ kind: "unread_body", where: `${u.status ?? "?"} ${u.method} ${u.path}` });
  return {
    title: obs.title,
    responsesScanned: obs.responsesScanned ?? 0, pagesScanned: obs.pagesScanned ?? 0, unreadBodies: unread.length, unreadByClass,
    violations14e,
    timed: timed.length, maxInteractiveMs: timed.reduce((m, t) => Math.max(m, Math.round(t.ms)), 0), overBudget: over, allowedLong: allowed,
    pass14e: violations14e.length === 0, pass14f: over.length === 0,
  };
}

/** The run-level summary the runner records: every executed chain test needs a scan record, and every record must pass. */
export function summarize(records, executedTitles) {
  const byTitle = new Map(records.map((r) => [r.title, r]));
  const missing = executedTitles.filter((t) => !byTitle.has(t));
  const e = records.filter((r) => !r.pass14e);
  const f = records.filter((r) => !r.pass14f);
  const stepId = (t) => (/^\[(S\d{2}\.\d{4,6})\]/.exec(t)?.[1] ?? t.slice(0, 40));
  const total = (k) => records.reduce((n, r) => n + (r[k] ?? 0), 0);
  return {
    scan14e: {
      passed: executedTitles.length > 0 && missing.length === 0 && e.length === 0,
      detail: `${records.length} step records; ${total("responsesScanned")} responses and ${total("pagesScanned")} page texts scanned; ${total("unreadBodies")} unread bodies (${UNREAD_CLASSES.map((c) => `${c} ${records.reduce((n, r) => n + (r.unreadByClass?.[c] ?? 0), 0)}`).join(", ")}); ${missing.length} executed step(s) without a record${missing.length ? ` (${missing.slice(0, 5).map(stepId).join(" ")})` : ""}; ${e.length} step(s) with violations${e.length ? `: ${e.slice(0, 5).map((r) => `${stepId(r.title)} ${r.violations14e.map((v) => v.kind).join("+")}`).join("; ")}` : ""}`,
    },
    timing14f: {
      passed: executedTitles.length > 0 && missing.length === 0 && f.length === 0,
      detail: `${total("timed")} interactive requests timed against ${BUDGET_MS} ms; slowest ${records.reduce((m, r) => Math.max(m, r.maxInteractiveMs ?? 0), 0)} ms; ${records.reduce((n, r) => n + (r.allowedLong?.length ?? 0), 0)} allowed long operation(s); ${f.length} step(s) over budget${f.length ? `: ${f.slice(0, 5).map((r) => `${stepId(r.title)} ${r.overBudget.map((o) => `${o.method} ${o.path} ${o.ms}ms`).join(", ")}`).join("; ")}` : ""}`,
    },
  };
}

// CLI (the runner): --summarize <scan.jsonl> <playwright-report.json> prints { scan14e, timing14f } as JSON; exit 0 even when a check fails (the runner records it).
if (process.argv[1] && (await import("node:url")).fileURLToPath(import.meta.url) === (await import("node:path")).resolve(process.argv[1])) {
  const { readFileSync, existsSync } = await import("node:fs");
  const [cmd, scanFile, reportFile] = process.argv.slice(2);
  if (cmd !== "--summarize" || !reportFile) { console.log("usage: --summarize <scan.jsonl> <playwright-report.json>"); process.exitCode = 2; }
  else {
    const { executedTests } = await import("./ChainManifest.mjs");
    const report = JSON.parse(readFileSync(reportFile, "utf8").replace(/^\uFEFF/, ""));
    const titles = executedTests(report).map((t) => t.title);
    const records = existsSync(scanFile) ? readFileSync(scanFile, "utf8").split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l)) : [];
    console.log(JSON.stringify(summarize(records, titles)));
  }
}
