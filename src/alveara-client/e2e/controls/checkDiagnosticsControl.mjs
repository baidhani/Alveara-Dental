// ALV-N028 A-H1: checks the output of the diagnostics control (diagnostics.ctl.ts). Usage: node e2e/controls/checkDiagnosticsControl.mjs <log file> [browser]
// Firefox logs no "Failed to load resource" console line for a failed fetch (measured 2026-12-15); its network lines carry the same facts.
// Each deliberate failure must print the lines that tell its failure class apart; the passing test must print nothing; no planted value may appear in
// any diagnostics line (Playwright's own code frame around the deliberate throw is not a diagnostics line and is not checked here).
import { readFileSync } from "node:fs";

const raw = readFileSync(process.argv[2], "utf8").replace(/\x1b\[[0-9;]*m/g, "");
const lines = raw.split(/\r?\n/);
// Diagnostics blocks: from a DIAGNOSTICS header (unindented, as console.log printed it) to the first line that is neither a timed line nor a pending line.
const blocks = new Map();
for (let i = 0; i < lines.length; i++) {
  const m = /^DIAGNOSTICS walkthrough run \S+ for failed test "(.*)" \(\d+ lines, \d+ pending\)$/.exec(lines[i]);
  if (!m) continue;
  const body = [];
  for (let j = i + 1; j < lines.length && /^(\d{2}:\d{2}:\d{2}\.\d{3} |  pending #)/.test(lines[j]); j++) body.push(lines[j]);
  blocks.set(m[1], body);
}
const problems = [];
const block = (prefix) => {
  const key = [...blocks.keys()].find((k) => k.startsWith(prefix));
  if (!key) { problems.push(`no diagnostics for "${prefix}"`); return []; }
  const all = blocks.get(key);
  const start = all.findLastIndex((l) => l.includes(`--- test "${key.slice(0, 40)}`));   // this test's own lines
  return start >= 0 ? all.slice(start) : all;
};
const need = (name, body, re) => { if (!body.some((l) => re.test(l))) problems.push(`${name}: no line matching ${re}`); };
const never = (name, body, re) => { const hit = body.find((l) => re.test(l)); if (hit) problems.push(`${name}: unexpected ${re}: ${hit}`); };

if ([...blocks.keys()].some((k) => k.startsWith("PASS control"))) problems.push("the passing test printed diagnostics");
let b = block("CONTROL non-2xx");
need("non-2xx", b, /\] #\d+ <- 500 application\/problem\+json \+\d+ms \(headers\)$/);
const firefox = process.argv[3] === "firefox";
if (!firefox) need("non-2xx", b, /client-state console error: Failed to load resource \(status 500\)$/);
need("non-2xx", b, /client-state at failure: page \/page; 2 alert\(s\): "Could not load the record" \| \(41 chars, #[0-9a-f]{8}\)$/);
never("non-2xx", b, /pageerror/);
b = block("CONTROL network failure");
need("network", b, /\] #\d+ XX FAILED \S.* \+\d+ms \(before headers\)$/);
never("network", b, /<- \d{3}/);
b = block("CONTROL malformed 2xx");
need("malformed", b, /\] #\d+ <- 200 application\/json/);
need("malformed", b, /\] #\d+ ok body complete/);
need("malformed", b, /pageerror \(uncaught\) TypeError: .*\(#[0-9a-f]{8}\)$/);
need("malformed", b, /1 alert\(s\): "Could not load the record"$/);
b = block("CONTROL unreadable 2xx");
need("unreadable", b, /\] #\d+ <- 200 application\/json/);
need("unreadable", b, /\] #\d+ XX FAILED \S.* \(after headers\)$/);
never("unreadable", b, /ok body complete/);
b = block("CONTROL cancellation and pending");
need("cancellation", b, /\] #\d+ XX FAILED \S.* \(before headers\)$/);
need("cancellation", b, /^  pending #\d+ GET \/api\/never for \d+ms \(no response headers\)$/);
b = block("CONTROL standalone API contexts");
need("standalone", b, /\[api\d+\] #\d+ <- 500 application\/problem\+json \+\d+ms \(headers and body\)$/);
need("standalone", b, /\[api\d+\] #\d+ XX FAILED [A-Za-z]+ \+\d+ms$/);

const every = [...blocks.values()].flat();
for (const planted of [/3f2b8c1e/i, /smith/i, /1988/, /secret/i, /surname/i, /\?/, /127\.0\.0\.1/, /bearer/i, /cookie/i]) never("all diagnostics", every, planted);
for (const p of problems) console.log(`  ${p}`);
console.log(`${problems.length ? "FAIL" : "PASS"} diagnostics control: ${blocks.size} failure blocks, ${every.length} lines checked`);
process.exitCode = problems.length ? 1 : 0;
